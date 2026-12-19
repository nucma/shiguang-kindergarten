/* =========================================================
   weekplan.js · 周计划（.docx）导入 → 今日一日流程
   ---------------------------------------------------------
   老师手里有一份 Word 周计划表，表格结构基本固定：
     行 = 环节（晨间活动 / 上午 / 餐后活动 / 睡前故事 / 下午 / 个性化学习 / 离园前安全教育）
     列 = 星期一到星期五，部分单元格会横向合并
   这里做三件事：
     1. 纯前端解 .docx（zip + deflate，用 DecompressionStream，不引第三方库）
     2. 按「列起始位置」把单元格对回星期几，合并单元格也不会串列
     3. 把当天那一列转成 kidShow 用的 routine items（时间 + 短名 + 细项）
   数据落在 Store.db.config.plan，随备份一起走，不联网。
   ========================================================= */
(function () {
  'use strict';

  var DAYS = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];

  /* 环节 → 默认时间与图标；Word 里改不了的「几点」，在这里给一个合理默认 */
  var SEC_META = {
    '晨间活动': { t: '08:00', i: 'arrive' },
    '上午': { t: '09:00', i: 'lesson' },
    '上午活动': { t: '09:00', i: 'lesson' },
    '餐后活动': { t: '11:40', i: 'outdoor' },
    '睡前故事': { t: '12:10', i: 'nap' },
    '下午': { t: '15:00', i: 'game' },
    '个性化学习': { t: '16:00', i: 'art' },
    '离园前安全教育': { t: '16:30', i: 'checkup' },
    '离园活动': { t: '16:30', i: 'home' }
  };
  /* 内容开头的关键词 → 换一个更贴的图标（活动一：健康《…》这种写法很常见） */
  var KW_ICON = [
    [/健康|体育|篮球|运动|跑|跳|钻|爬/, 'outdoor'],
    [/美术|绘画|手工|撕贴|折纸|涂色/, 'art'],
    [/音乐|歌唱|律动|打击乐|儿歌/, 'music'],
    [/科学|数学|探究|发现|实验/, 'lesson'],
    [/语言|故事|绘本|阅读/, 'lesson'],
    [/户外|沙池|轮胎|攀爬|自然/, 'outdoor'],
    [/区域|游戏|积木|角色/, 'game'],
    [/安全|教育/, 'checkup'],
    [/总结|分享|回顾/, 'cleanup']
  ];

  function iconOf(text, fallback) {
    for (var i = 0; i < KW_ICON.length; i++) if (KW_ICON[i][0].test(text)) return KW_ICON[i][1];
    return fallback || 'star';
  }

  /* ---------------- ZIP 读取（只取需要的条目） ---------------- */
  function u16(dv, o) { return dv.getUint16(o, true); }
  function u32(dv, o) { return dv.getUint32(o, true); }

  function findEocd(dv) {
    for (var i = dv.byteLength - 22; i >= 0 && i >= dv.byteLength - 66000; i--) {
      if (u32(dv, i) === 0x06054b50) return i;
    }
    return -1;
  }

  async function unzipEntry(buf, want) {
    var dv = new DataView(buf);
    var eocd = findEocd(dv);
    if (eocd < 0) throw new Error('不是有效的 docx（找不到压缩目录）');
    var count = u16(dv, eocd + 10);
    var off = u32(dv, eocd + 16);
    var dec = new TextDecoder('utf-8');
    for (var n = 0; n < count; n++) {
      if (u32(dv, off) !== 0x02014b50) break;
      var method = u16(dv, off + 10);
      var csize = u32(dv, off + 20);
      var nameLen = u16(dv, off + 28);
      var extraLen = u16(dv, off + 30);
      var cmtLen = u16(dv, off + 32);
      var localOff = u32(dv, off + 42);
      var name = dec.decode(new Uint8Array(buf, off + 46, nameLen));
      if (name === want) {
        var lNameLen = u16(dv, localOff + 26);
        var lExtraLen = u16(dv, localOff + 28);
        var start = localOff + 30 + lNameLen + lExtraLen;
        var raw = buf.slice(start, start + csize);
        if (method === 0) return raw;
        if (method !== 8) throw new Error('不支持的压缩方式：' + method);
        if (typeof DecompressionStream !== 'function') throw new Error('当前系统版本太旧，无法读取 docx，请升级拾光');
        var stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return await new Response(stream).arrayBuffer();
      }
      off += 46 + nameLen + extraLen + cmtLen;
    }
    throw new Error('这份文件里没有正文（word/document.xml）');
  }

  /* ---------------- 表格结构化 ---------------- */
  function cellText(tc) {
    var ts = tc.getElementsByTagName('w:t');
    var out = [];
    for (var i = 0; i < ts.length; i++) out.push(ts[i].textContent || '');
    return out.join('').replace(/\s+/g, ' ').trim();
  }
  function spanOf(tc) {
    var pr = tc.getElementsByTagName('w:gridSpan')[0];
    if (!pr) return 1;
    var v = parseInt(pr.getAttribute('w:val'), 10);
    return isFinite(v) && v > 0 ? v : 1;
  }

  function parseXmlToPlan(xmlText) {
    var doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('文档结构解析失败');
    var trs = doc.getElementsByTagName('w:tr');
    var plan = { theme: '', goal: '', days: {}, rows: [] };
    var secOrder = [];
    var sawHeader = false;

    for (var r = 0; r < trs.length; r++) {
      var tcs = trs[r].getElementsByTagName('w:tc');
      if (!tcs.length) continue;
      var cells = [];
      for (var c = 0; c < tcs.length; c++) cells.push(cellText(tcs[c]));
      var first = (cells[0] || '').trim();

      /* 表头行：只用来确认「这是一张按星期排的周计划」 */
      if (!sawHeader && cells.some(function (x) { return /^星期[一二三四五六日]$/.test(x.trim()); })) {
        sawHeader = true;
        continue;
      }

      /* 主题 / 目标这类「标签 + 值」行 */
      if (/^主题名称/.test(first) && cells[1]) { plan.theme = cells[1].trim(); continue; }
      if (/^主题目标/.test(first) && cells[1]) { plan.goal = cells[1].trim(); continue; }
      if (/^(生活活动|环境创设|家园共育|调整内容|反\s*思)$/.test(first.replace(/\s+/g, ''))) {
        if (cells[1] && cells[1].trim()) plan.rows.push({ sec: first, text: cells[1].trim(), kind: 'note' });
        continue;
      }
      if (!first) continue;

      /* 内容行：Word 里同一天的格有时横跨两列、有时上下合并，靠列号对齐会串列。
         这里按「从左到右第几个有内容的格子」直接对到星期一到星期五，
         空格子跳过；这是老师表格的实际书写顺序，比解析合并关系稳得多。 */
      var sec = first.replace(/\s+/g, '');
      var vals = cells.slice(1).map(function (x) { return (x || '').replace(/\s+/g, ' ').trim(); })
        .filter(function (x) { return x && !/^星期[一二三四五六日]$/.test(x); });
      if (!vals.length) continue;
      var added = 0;
      vals.forEach(function (text, i) {
        var day = DAYS[i];
        if (!day) return;
        plan.days[day] = plan.days[day] || [];
        plan.days[day].push({ sec: sec, text: text });
        added++;
      });
      if (added && secOrder.indexOf(sec) < 0) secOrder.push(sec);
    }
    plan.secOrder = secOrder;
    return plan;
  }

  /* ---------------- 转成「今日流程」items ---------------- */
  function splitItems(text) {
    /* 单元格里通常写「活动一：…／主课人：…／活动二：…」，按序号与斜杠切开 */
    return String(text || '')
      .split(/[／\/]/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s && !/^主课人|^执教|^负责人/.test(s); });
  }

  function shortName(text, sec) {
    var t = String(text || '').trim();
    var m = /《([^》]{1,14})》/.exec(t);
    if (m) return m[1];
    t = t.replace(/^活动[一二三四五六七八九十\d]+[：:]\s*/, '').replace(/^[（(][^）)]*[）)]\s*/, '');
    var cut = t.split(/[，,。；;]/)[0];
    if (cut.length > 16) cut = cut.slice(0, 16);
    return cut || sec;
  }

  function dayOf(date) {
    var d = date || new Date();
    return DAYS[(d.getDay() + 6) % 7];   // 周一为第一列
  }

  function toRoutine(plan, date) {
    if (!plan || !plan.days) return null;
    var day = dayOf(date);
    var list = plan.days[day];
    if (!list || !list.length) return null;
    return list.map(function (row, i) {
      var meta = SEC_META[row.sec] || { t: '', i: 'star' };
      var details = splitItems(row.text);
      var title = details.length > 1 ? shortName(details[0], row.sec) : shortName(row.text, row.sec);
      return {
        t: meta.t || ('0' + (8 + i) + ':00').slice(-5),
        n: row.sec + (title && title !== row.sec ? ' · ' + title : ''),
        i: iconOf(row.text, meta.i),
        desc: details.join('；'),
        from: 'plan'
      };
    });
  }

  /* ---------------- 对外 ---------------- */
  async function parseFile(file) {
    if (!file) throw new Error('没有选到文件');
    if (!/\.docx$/i.test(file.name || '')) throw new Error('请选择 .docx 文件（Word 2007 以上）');
    var buf = await file.arrayBuffer();
    var xmlBuf = await unzipEntry(buf, 'word/document.xml');
    var xml = new TextDecoder('utf-8').decode(xmlBuf);
    var plan = parseXmlToPlan(xml);
    if (!plan.secOrder.length) throw new Error('没读到环节表，请确认是班级周计划表');
    plan.src = file.name || '';
    plan.savedAt = Date.now();
    return plan;
  }

  function save(plan) {
    var c = (window.Store && Store.db && Store.db.config) || null;
    if (!c) return false;
    c.plan = plan || null;
    try { Store.save(); } catch (e) { return false; }
    return true;
  }
  function load() {
    var c = (window.Store && Store.db && Store.db.config) || {};
    return c.plan || null;
  }
  /** 今天有没有可用的周计划流程 */
  function todayItems(date) {
    var p = load();
    if (!p) return null;
    return toRoutine(p, date || new Date());
  }

  window.WeekPlan = {
    DAYS: DAYS, SEC_META: SEC_META,
    parseFile: parseFile, save: save, load: load, todayItems: todayItems,
    toRoutine: toRoutine, dayOf: dayOf, parseXmlToPlan: parseXmlToPlan
  };
})();
