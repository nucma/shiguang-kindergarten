/* =========================================================
   showcase.js · 大屏展示中心
   教师后台：配置一日流程 / 班级合作目标 / 离园清单 / 生日 / 节日节气
   教室大屏：只读「今日展示」页（kidShow），自动高亮当前环节与倒计时
   全部数据存在本机 Store.db.config.showcase 与孩子的 birthday 字段
   ========================================================= */
(function () {
  var S = Store, U = UI, esc = UI.esc, $ = UI.$, $$ = UI.$$;
  var App = window.App;
  var timer = null, dayKey = '';
  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  var RICONS = [
    ['arrive', '太阳 · 入园/晨检'], ['breakfast', '早餐 · 早点'], ['circle', '小伙伴 · 晨圈/集体'],
    ['water', '水滴 · 喝水/如厕'], ['outdoor', '小树 · 户外/自然'], ['lesson', '书本 · 教学/阅读'],
    ['lunch', '午餐 · 吃饭'], ['nap', '月亮 · 午睡'], ['wakeup', '闹钟 · 起床/整理'],
    ['snack', '点心 · 加餐'], ['art', '调色盘 · 美术'], ['music', '小鼓 · 音乐'],
    ['game', '积木 · 游戏'], ['sports', '小球 · 运动'], ['cleanup', '收纳箱 · 值日'],
    ['home', '书包 · 离园'], ['checkup', '记录板 · 关爱/晨检']
  ];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) { var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s || '')); if (!m) return null; var d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d) ? null : d; }
  function dateDiffDays(from, to) { return Math.round((new Date(to.getFullYear(), to.getMonth(), to.getDate()) - new Date(from.getFullYear(), from.getMonth(), from.getDate())) / 86400000); }
  function cnDate(d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WEEK[d.getDay()]; }
  function minOf(t) { var m = /^(\d{1,2}):(\d{1,2})$/.exec(String(t || '')); if (!m) return null; var h = +m[1], mi = +m[2]; if (h > 23 || mi > 59) return null; return h * 60 + mi; }
  function normTime(t) { var m = minOf(t); return m == null ? '' : pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function fmtSpan(mins) {
    mins = Math.max(0, Math.round(mins));
    if (mins < 60) return mins + ' 分钟';
    var h = Math.floor(mins / 60), m = mins % 60;
    return h + ' 小时' + (m ? ' ' + m + ' 分钟' : '');
  }
  function fmtTime(v) { var m = minOf(v); if (m == null) return String(v || ''); var h = Math.floor(m / 60), mi = m % 60; var ap = h < 12 ? '上午' : '下午'; var hh = h % 12; if (!hh) hh = 12; return ap + hh + (mi ? ':' + pad(mi) : '点'); }

  function cfg() {
    var c = (S.db && S.db.config) || {};
    if (!c.showcase) c.showcase = {};
    var sc = c.showcase;
    if (!sc.routine || !Array.isArray(sc.routine.items)) sc.routine = { items: [] };
    if (!sc.goal) sc.goal = { title: '一起点亮班级小花园', target: 100, reward: '', start: S.today() };
    /* 合作目标支持多个：老数据只有一个 sc.goal，首次读取时自动迁移成 goals 数组 */
    if (!Array.isArray(sc.goals) || !sc.goals.length) {
      sc.goals = [{ id: 'g1', title: sc.goal.title || '一起点亮班级小花园', target: sc.goal.target || 100, reward: sc.goal.reward || '', start: sc.goal.start || S.today(), on: true }];
    }
    sc.goals = sc.goals.map(function (g, i) {
      g = g || {};
      return {
        id: g.id || ('g' + (i + 1)),
        title: g.title || ('合作目标 ' + (i + 1)),
        target: Math.max(1, Math.round(+g.target || 100)),
        reward: g.reward || '',
        start: g.start || S.today(),
        on: g.on !== false
      };
    });
    if (!sc.goals.some(function (g) { return g.on; })) sc.goals[0].on = true;
    sc.goal = sc.goals.filter(function (g) { return g.on; })[0] || sc.goals[0];
    if (!sc.pack) sc.pack = { title: '今天记得带回家', items: [], note: '' };
    if (!Array.isArray(sc.pack.items)) sc.pack.items = [];
    if (!sc.festival) sc.festival = { enabled: true };
    if (sc.festival.enabled == null) sc.festival.enabled = true;
    return sc;
  }

  /* ---------------- 合作目标统计 ---------------- */
  function goalStats(g) {
    g = g || cfg().goal;
    var target = Math.max(1, Math.round(+g.target || 100));
    var start = parseYmd(g.start) || new Date();
    start.setHours(0, 0, 0, 0);
    var startKey = ymd(start);
    var collected = 0;
    (S.db.ledger || []).forEach(function (l) {
      if (!l || l.void || !(Number(l.delta) > 0)) return;
      /* 自动奖励可能补记到过去的日期（settleDate），以归属日为准，避免补发把今日目标一下顶满 */
      var dayKey = l.settleDate ? String(l.settleDate).slice(0, 10) : ymd(new Date(l.at || l.createdAt || 0));
      if (dayKey && dayKey >= startKey) collected += Number(l.delta);
    });
    var pct = Math.min(100, Math.round(collected / target * 1000) / 10);
    var remain = Math.max(0, target - collected);
    return { target: target, collected: collected, pct: pct, remain: remain, done: collected >= target, start: ymd(start) };
  }

  /* ---------------- 一日流程时间轴状态 ---------------- */
  function routineState(items, now) {
    now = now || new Date();
    var nowMin = now.getHours() * 60 + now.getMinutes();
    var valid = (items || []).map(function (it, i) { return { t: it.t, n: it.n || '活动', i: it.i || 'star', min: minOf(it.t), idx: i }; })
      .filter(function (x) { return x.min != null; })
      .sort(function (a, b) { return a.min - b.min; });
    var curIdx = -1, nextIdx = -1;
    for (var i = 0; i < valid.length; i++) {
      if (valid[i].min <= nowMin) curIdx = i;
      else if (nextIdx < 0) nextIdx = i;
    }
    var cur = curIdx >= 0 ? valid[curIdx] : null;
    var next = nextIdx >= 0 ? valid[nextIdx] : null;
    var countdown = '';
    if (next) countdown = '还有 ' + fmtSpan(next.min - nowMin);
    else if (valid.length) countdown = '今天的活动都完成啦';
    return { list: valid, curIdx: curIdx, nextIdx: nextIdx, cur: cur, next: next, countdown: countdown, nowMin: nowMin };
  }

  /* ---------------- 节日 / 节气（内置 2026–2027） ---------------- */
  var EVENTS = [
    ['2026-01-01', '元旦', '新的一年到啦，一起许下成长小愿望'],
    ['2026-02-04', '立春', '春天开始啦，小草要悄悄发芽了'],
    ['2026-02-16', '除夕', '贴春联、吃团圆饭，迎接新的一年'],
    ['2026-02-17', '春节', '拜年啦！说一句甜甜的新年好'],
    ['2026-03-03', '元宵节', '看花灯、猜灯谜，团团圆圆真热闹'],
    ['2026-03-05', '惊蛰', '小虫子睡醒啦，春雷轻轻响'],
    ['2026-03-20', '春分', '白天和黑夜一样长，适合去踏青'],
    ['2026-04-05', '清明节', '怀念先人，也去看看春天的花草'],
    ['2026-05-01', '劳动节', '自己的事情自己做，劳动最光荣'],
    ['2026-05-05', '立夏', '天气慢慢热啦，记得多喝水'],
    ['2026-06-01', '儿童节', '今天是小朋友们的节日，开心一整天'],
    ['2026-06-19', '端午节', '闻一闻艾草香，尝一尝小粽子'],
    ['2026-06-21', '夏至', '一年里白天最长的一天，注意防晒'],
    ['2026-08-07', '立秋', '秋天来啦，早晚会变得凉快一点'],
    ['2026-09-07', '白露', '清晨的小露珠亮晶晶'],
    ['2026-09-10', '教师节', '对老师说一句：老师辛苦啦'],
    ['2026-09-23', '秋分', '丰收的季节，一起去捡落叶吧'],
    ['2026-09-25', '中秋节', '赏月、吃月饼，和家人团团圆圆'],
    ['2026-10-01', '国庆节', '祝祖国妈妈生日快乐'],
    ['2026-11-07', '立冬', '冬天开始啦，穿暖一点不怕冷'],
    ['2026-12-07', '大雪', '天气更冷了，注意保暖和运动'],
    ['2026-12-21', '冬至', '冬至大如年，记得吃一碗热饺子'],
    ['2027-01-01', '元旦', '新的一年到啦，一起许下成长小愿望'],
    ['2027-01-05', '小寒', '冷空气来啦，出门要戴好小手套'],
    ['2027-01-20', '大寒', '一年里很冷的日子，坚持锻炼身体棒'],
    ['2027-02-04', '立春', '春天开始啦，小草要悄悄发芽了'],
    ['2027-02-05', '除夕', '贴春联、吃团圆饭，迎接新的一年'],
    ['2027-02-06', '春节', '拜年啦！说一句甜甜的新年好'],
    ['2027-02-19', '雨水', '春雨淅淅沥沥，小树喝饱了水'],
    ['2027-02-20', '元宵节', '看花灯、猜灯谜，团团圆圆真热闹'],
    ['2027-03-06', '惊蛰', '小虫子睡醒啦，春雷轻轻响'],
    ['2027-03-21', '春分', '白天和黑夜一样长，适合去踏青'],
    ['2027-04-05', '清明节', '怀念先人，也去看看春天的花草'],
    ['2027-04-20', '谷雨', '雨水变多啦，种子快快长大'],
    ['2027-05-01', '劳动节', '自己的事情自己做，劳动最光荣'],
    ['2027-05-06', '立夏', '天气慢慢热啦，记得多喝水'],
    ['2027-05-21', '小满', '小满小满，麦粒渐渐饱满'],
    ['2027-06-01', '儿童节', '今天是小朋友们的节日，开心一整天'],
    ['2027-06-06', '芒种', '农民伯伯忙种地，我们也要勤动手'],
    ['2027-06-09', '端午节', '闻一闻艾草香，尝一尝小粽子'],
    ['2027-06-21', '夏至', '一年里白天最长的一天，注意防晒'],
    ['2027-07-07', '小暑', '天气开始炎热，多喝水、少贪凉'],
    ['2027-07-23', '大暑', '最热的日子到啦，户外活动要防晒'],
    ['2027-08-08', '立秋', '秋天来啦，早晚会变得凉快一点'],
    ['2027-08-23', '处暑', '暑气慢慢退去，秋高气爽真舒服'],
    ['2027-09-08', '白露', '清晨的小露珠亮晶晶'],
    ['2027-09-10', '教师节', '对老师说一句：老师辛苦啦'],
    ['2027-09-15', '中秋节', '赏月、吃月饼，和家人团团圆圆'],
    ['2027-09-23', '秋分', '丰收的季节，一起去捡落叶吧'],
    ['2027-10-01', '国庆节', '祝祖国妈妈生日快乐'],
    ['2027-10-08', '寒露', '露水变凉啦，早晚记得加外套'],
    ['2027-10-23', '霜降', '草地上有白霜，冬天就要来啦'],
    ['2027-11-07', '立冬', '冬天开始啦，穿暖一点不怕冷'],
    ['2027-11-22', '小雪', '天气转冷，说不定会飘小雪花'],
    ['2027-12-07', '大雪', '天气更冷了，注意保暖和运动'],
    ['2027-12-22', '冬至', '冬至大如年，记得吃一碗热饺子']
  ].map(function (e) { return { date: e[0], name: e[1], tip: e[2] }; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });

  function upcomingEvents(now, count) {
    now = now || new Date();
    var base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var out = [];
    for (var i = 0; i < EVENTS.length; i++) {
      var d = parseYmd(EVENTS[i].date);
      if (!d) continue;
      var diff = dateDiffDays(base, d);
      if (diff >= 0) out.push({ date: EVENTS[i].date, name: EVENTS[i].name, tip: EVENTS[i].tip, diff: diff, d: d });
    }
    out.sort(function (a, b) { return a.diff - b.diff; });
    return out.slice(0, count || 4);
  }

  /* ---------------- 生日墙 ---------------- */
  function monthBirthdays(now) {
    now = now || new Date();
    var mm = pad(now.getMonth() + 1), todayMd = pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    var list = [];
    (S.db.children || []).forEach(function (c) {
      var b = String(c.birthday || '').trim();
      var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(b);
      if (m) b = pad(+m[2]) + '-' + pad(+m[3]);
      else { var m2 = /^(\d{1,2})-(\d{1,2})$/.exec(b); if (m2) b = pad(+m2[1]) + '-' + pad(+m2[2]); }
      if (!/^\d{2}-\d{2}$/.test(b) || b.slice(0, 2) !== mm) return;
      if (+b.slice(3) < 1 || +b.slice(3) > 31) return;
      list.push({ child: c, md: b, day: +b.slice(3), isToday: b === todayMd });
    });
    list.sort(function (a, b) { return (b.isToday ? 1 : 0) - (a.isToday ? 1 : 0) || a.day - b.day; });
    return list;
  }

  function avatarOf(c) {
    var color = c.color || '#FFD2C4';
    var ch = String(c.name || '?').slice(-1);
    if (c.photo) return '<span class="ks-bav"><img src="' + esc(c.photo) + '" alt=""></span>';
    return '<span class="ks-bav" style="background:' + esc(color) + '">' + esc(ch) + '</span>';
  }

  /* =========================================================
     教师后台：大屏展示配置
     ========================================================= */
  App.pages.showcase = function (root) {
    var sc = cfg();
    var meta = S.db.meta || {};
    var st = routineState(sc.routine.items, new Date());
    var gs = goalStats(sc.goal);
    var kids = (S.db.children || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'zh'); });
    var bMonth = monthBirthdays(new Date()).length;
    var nextEv = upcomingEvents(new Date(), 1)[0];

    function rtPreview(it) {
      return (window.KidIllus ? KidIllus.routine(it) : '');
    }
    function rtRow(it) {
      it = it || { t: '09:00', n: '', i: 'arrive' };
      var kid = window.KidIllus;
      var curIcon = kid ? kid.routineIconId(it) : (it.i || 'arrive');
      var opts = RICONS.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === curIcon ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
      return '<div class="sc-rt-row">' +
        '<span class="sc-rt-prev" aria-hidden="true">' + rtPreview(it) + '</span>' +
        '<input class="inp sc-rtime" type="time" value="' + esc(normTime(it.t) || '09:00') + '" aria-label="时间">' +
        '<input class="inp sc-rname" type="text" maxlength="18" value="' + esc(it.n || '') + '" placeholder="例：户外游戏" aria-label="活动名称">' +
        '<select class="sel sc-ricon" aria-label="配图">' + opts + '</select>' +
        '<button type="button" class="btn sm ghost icon-btn sc-rdel" title="删除这一项" aria-label="删除这一项"><svg class="ic"><use href="#ic-trash"/></svg></button>' +
        '</div>';
    }
    function goalCard(g, idx) {
      var gsG = goalStats(g);
      return '<div class="sc-goal-card" data-gid="' + esc(g.id) + '">' +
        '<div class="sc-gc-head">' +
          '<label class="sc-gc-on"><input type="checkbox" class="sc-gon"' + (g.on ? ' checked' : '') + '><i></i><span>在大屏展示</span></label>' +
          '<span class="chip ok sc-gc-chip">' + gsG.collected + ' / ' + gsG.target + ' 朵 · ' + gsG.pct + '%</span>' +
          '<button type="button" class="btn sm ghost icon-btn sc-gdel" title="删除这个目标" aria-label="删除这个目标"><svg class="ic"><use href="#ic-trash"/></svg></button>' +
        '</div>' +
        '<div class="fgrid sc-fgrid">' +
          '<div class="field" style="grid-column:1/-1"><label>目标名称</label><input class="inp sc-gt" maxlength="24" value="' + esc(g.title || '') + '" placeholder="例：一起点亮班级小花园"></div>' +
          '<div class="field"><label>目标小红花数（朵）</label><input class="inp sc-gtarget" type="number" min="1" max="9999" value="' + esc(g.target || 100) + '"></div>' +
          '<div class="field"><label>本轮开始日期</label><input class="inp sc-gstart" type="date" value="' + esc(g.start || S.today()) + '"></div>' +
          '<div class="field" style="grid-column:1/-1"><label>达成后的集体奖励</label><input class="inp sc-greward" maxlength="40" value="' + esc(g.reward || '') + '" placeholder="例：一起去草坪野餐！"></div>' +
        '</div>' +
        '<div class="sc-goal-mini"><span>已收集 <b>' + gsG.collected + '</b> 朵</span><span>完成 <b>' + gsG.pct + '%</b></span><span>' + (gsG.done ? '目标已达成' : '还差 ' + gsG.remain + ' 朵') + '</span></div>' +
      '</div>';
    }
    var onGoals = (sc.goals || []).filter(function (g) { return g.on; }).length;

    var bdayHtml = kids.map(function (c) {
      return '<label class="sc-bday-item"><span class="sc-bday-av" style="background:' + esc(c.color || '#FFD2C4') + '">' + esc(String(c.name || '?').slice(-1)) + '</span>' +
        '<span class="sc-bday-nm">' + esc(c.name) + '</span>' +
        '<input class="inp sc-bday" data-cid="' + esc(c.id) + '" value="' + esc(c.birthday || '') + '" maxlength="5" inputmode="numeric" placeholder="MM-DD" aria-label="' + esc(c.name) + ' 的生日（月-日）"></label>';
    }).join('');

    root.innerHTML =
      '<div class="phead"><div><h1>大屏展示</h1><p class="sub">配置一次，教室大屏「今日展示」页自动生效 · 最后修改 ' + esc(ymd()) + '</p></div>' +
      '<div class="right"><button type="button" class="btn primary" id="scPreview"><svg class="ic"><use href="#ic-screen"/></svg>去大屏看效果</button></div></div>' +
      '<div class="sc-page">' +
        '<div class="sc-grid2">' +
          /* 一日流程 */
          '<section class="panel sc-panel sc-routine-panel">' +
            '<div class="p-h"><span class="ic"><svg><use href="#ic-timer"/></svg></span><h3>一日生活流程</h3>' +
            '<div class="right"><span class="chip">' + (st.cur ? '当前：' + esc(st.cur.n) : '尚未开始') + '</span></div></div>' +
            '<div class="p-b">' +
              '<div class="sc-rt-list" id="scRtList">' + (sc.routine.items || []).map(rtRow).join('') + '</div>' +
              '<div class="sc-row-actions"><button type="button" class="btn sm ghost" id="scRtAdd"><svg class="ic"><use href="#ic-plus"/></svg>添加环节</button>' +
              '<button type="button" class="btn primary" id="scRtSave"><svg class="ic"><use href="#ic-save"/></svg>保存一日流程</button></div>' +
            '</div></section>' +

          /* 合作目标 */
          '<section class="panel sc-panel">' +
            '<div class="p-h"><span class="ic"><svg><use href="#ic-trophy"/></svg></span><h3>班级合作目标</h3>' +
            '<div class="right"><span class="chip ok" id="scGoalChip">大屏展示 ' + onGoals + ' 个</span></div></div>' +
            '<div class="p-b">' +
              '<div class="small muted">可以设置多个合作目标，勾选「在大屏展示」的会显示在大屏上（最多同时勾选 3 个）。</div>' +
              '<div class="sc-goal-list" id="scGoalList">' + (sc.goals || []).map(goalCard).join('') + '</div>' +
              '<div class="sc-row-actions sc-goal-actions"><button type="button" class="btn sm ghost" id="scGoalAdd"><svg class="ic"><use href="#ic-plus"/></svg>添加合作目标</button>' +
              '<button type="button" class="btn primary" id="scGoalSave"><svg class="ic"><use href="#ic-save"/></svg>保存合作目标</button></div>' +
            '</div></section>' +

          /* 离园清单 */
          '<section class="panel sc-panel">' +
            '<div class="p-h"><span class="ic"><svg><use href="#ic-home"/></svg></span><h3>离园物品清单</h3></div>' +
            '<div class="p-b">' +
              '<div class="fgrid sc-fgrid">' +
                '<div class="field" style="grid-column:1/-1"><label>清单标题</label><input class="inp" id="sc_ptitle" maxlength="24" value="' + esc(sc.pack.title || '') + '" placeholder="今天记得带回家"></div>' +
                '<div class="field" style="grid-column:1/-1"><label>要带回家的物品（每行一个，或用逗号分隔）</label>' +
                '<textarea class="ta" id="sc_pitems" rows="3" placeholder="水杯&#10;汗巾&#10;成长册">' + esc((sc.pack.items || []).join('\n')) + '</textarea>' +
                '<div class="sc-pack-prev" id="scPackPrev" aria-label="物品卡通插画预览"></div>' +
                '<div class="small muted">小朋友不认字也能看懂：每个物品会自动配一张彩色卡通插画，没识别到的会用通用小书包图标。</div></div>' +
                '<div class="field" style="grid-column:1/-1"><label>给家长的温馨提示（可留空）</label><input class="inp" id="sc_pnote" maxlength="40" value="' + esc(sc.pack.note || '') + '" placeholder="请家长检查书包，谢谢配合"></div>' +
              '</div>' +
              '<div class="sc-row-actions"><button type="button" class="btn primary" id="scPackSave"><svg class="ic"><use href="#ic-save"/></svg>保存离园清单</button></div>' +
            '</div></section>' +

          /* 节日节气 */
          '<section class="panel sc-panel">' +
            '<div class="p-h"><span class="ic"><svg><use href="#ic-calendar"/></svg></span><h3>节日节气小课堂</h3></div>' +
            '<div class="p-b">' +
              '<label class="sw sc-sw"><input type="checkbox" id="sc_festOn"' + (sc.festival.enabled ? ' checked' : '') + '><i></i>' +
              '<span>在大屏展示下一个节日 / 节气倒计时</span></label>' +
              '<div class="sc-fest-prev">' + (nextEv ? '<span class="sc-fest-d">' + esc(nextEv.name) + '</span><span>' + esc(cnDate(parseYmd(nextEv.date))) + ' · ' + (nextEv.diff === 0 ? '就是今天' : '还有 ' + nextEv.diff + ' 天') + '</span>' : '<span>暂无节日数据</span>') + '</div>' +
              '<div class="small muted mt8">内置 2026–2027 年常见节日与节气，离线可用。</div>' +
              '<div class="sc-row-actions"><button type="button" class="btn primary" id="scFestSave"><svg class="ic"><use href="#ic-save"/></svg>保存节日设置</button></div>' +
            '</div></section>' +

          /* 生日登记 */
          '<section class="panel sc-panel sc-bday-panel">' +
            '<div class="p-h"><span class="ic"><svg><use href="#ic-cake"/></svg></span><h3>生日登记</h3>' +
            '<div class="right"><span class="chip">本月 ' + bMonth + ' 位小寿星</span></div></div>' +
            '<div class="p-b">' +
              '<div class="small muted">填写格式「月-日」，例如 05-12 或 5-12；留空表示暂不登记、不会在大屏展示。</div>' +
              '<div class="sc-bday-grid">' + bdayHtml + '</div>' +
              '<div class="sc-row-actions"><button type="button" class="btn primary" id="scBdaySave"><svg class="ic"><use href="#ic-save"/></svg>保存生日登记</button></div>' +
            '</div></section>' +
        '</div>' +
      '</div>';

    /* 交互 */
    var list = $('#scRtList', root);
    list.addEventListener('click', function (e) {
      var del = e.target.closest ? e.target.closest('.sc-rdel') : null;
      if (!del) return;
      var row = del.closest('.sc-rt-row');
      if (row && list.querySelectorAll('.sc-rt-row').length > 1) row.remove();
      else U.toast('至少保留一个环节', 'bad');
    });
    function syncRtPrev(row) {
      var box = $('.sc-rt-prev', row);
      if (!box) return;
      box.innerHTML = rtPreview({ n: $('.sc-rname', row).value, i: $('.sc-ricon', row).value });
    }
    list.addEventListener('input', function (e) { var row = e.target.closest ? e.target.closest('.sc-rt-row') : null; if (row) syncRtPrev(row); });
    list.addEventListener('change', function (e) { var row = e.target.closest ? e.target.closest('.sc-rt-row') : null; if (row) syncRtPrev(row); });
    $('#scRtAdd', root).onclick = function () {
      var box = document.createElement('div');
      box.innerHTML = rtRow({ t: '09:30', n: '', i: 'game' });
      list.appendChild(box.firstChild);
      var inputs = list.querySelectorAll('.sc-rname');
      if (inputs.length) inputs[inputs.length - 1].focus();
    };
    $('#scRtSave', root).onclick = function () {
      var items = [];
      $$('.sc-rt-row', list).forEach(function (row) {
        var t = normTime($('.sc-rtime', row).value);
        var n = $('.sc-rname', row).value.trim();
        var ic = $('.sc-ricon', row).value || 'arrive';
        if (!t || !n) return;
        items.push({ t: t, n: n, i: ic });
      });
      if (!items.length) { U.toast('请至少填写一个完整的环节', 'bad'); return; }
      items.sort(function (a, b) { return minOf(a.t) - minOf(b.t); });
      sc.routine.items = items;
      S.save();
      U.toast('一日流程已保存', 'ok');
      App.go('showcase');
    };

    /* ---- 合作目标（多个） ---- */
    var gList = $('#scGoalList', root);
    var gChip = $('#scGoalChip', root);
    function syncGoalChip() {
      var n = gList.querySelectorAll('.sc-gon:checked').length;
      gChip.textContent = '大屏展示 ' + n + ' 个';
    }
    if (gList) {
      gList.addEventListener('click', function (e) {
        var del = e.target.closest ? e.target.closest('.sc-gdel') : null;
        if (del) {
          var card = del.closest('.sc-goal-card');
          if (gList.querySelectorAll('.sc-goal-card').length > 1) { card.remove(); syncGoalChip(); }
          else U.toast('至少保留一个合作目标', 'bad');
        }
      });
      gList.addEventListener('change', function (e) {
        if (!e.target.classList || !e.target.classList.contains('sc-gon')) return;
        if (gList.querySelectorAll('.sc-gon:checked').length > 3) {
          e.target.checked = false;
          U.toast('大屏最多同时展示 3 个合作目标', 'bad');
        }
        syncGoalChip();
      });
    }
    $('#scGoalAdd', root).onclick = function () {
      if (gList.querySelectorAll('.sc-goal-card').length >= 6) { U.toast('最多添加 6 个合作目标', 'bad'); return; }
      var ng = { id: 'g' + Date.now().toString(36), title: '', target: 100, reward: '', start: S.today(), on: false };
      var box = document.createElement('div');
      box.innerHTML = goalCard(ng, 0);
      gList.appendChild(box.firstChild);
      var last = gList.querySelectorAll('.sc-goal-card');
      last = last[last.length - 1];
      var inp = $('.sc-gt', last); if (inp) inp.focus();
      syncGoalChip();
    };
    $('#scGoalSave', root).onclick = function () {
      var arr = [], anyOn = false;
      $$('.sc-goal-card', gList).forEach(function (card, i) {
        var on = !!$('.sc-gon', card).checked;
        var title = $('.sc-gt', card).value.trim() || ('合作目标 ' + (i + 1));
        var target = Math.max(1, Math.min(9999, Math.round(+$('.sc-gtarget', card).value || 100)));
        var start = $('.sc-gstart', card).value || S.today();
        var reward = $('.sc-greward', card).value.trim();
        if (on) anyOn = true;
        arr.push({ id: card.dataset.gid || ('g' + (i + 1)), title: title, target: target, reward: reward, start: start, on: on });
      });
      if (!arr.length) { U.toast('请至少添加一个合作目标', 'bad'); return; }
      if (!anyOn) { U.toast('请至少勾选一个「在大屏展示」的目标', 'bad'); return; }
      sc.goals = arr;
      var vis = arr.filter(function (g) { return g.on; });
      sc.goal = vis[0] || arr[0];
      S.save();
      U.toast('合作目标已保存', 'ok');
      App.go('showcase');
    };

    /* ---- 离园清单 ---- */
    var packTa = $('#sc_pitems', root), packPrev = $('#scPackPrev', root);
    function packItemsFrom(v) {
      return String(v || '').split(/[\n,，、;；]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 8);
    }
    function renderPackPrev() {
      if (!packPrev) return;
      var items = packItemsFrom(packTa.value);
      if (!items.length) { packPrev.innerHTML = '<span class="sc-pack-hint">输入物品名称，这里会实时预览小朋友看到的大插画</span>'; return; }
      packPrev.innerHTML = items.map(function (nm) {
        return '<span class="sc-pack-pv">' + (window.KidIllus ? KidIllus.pack(nm) : '') + '<b>' + esc(nm) + '</b></span>';
      }).join('');
    }
    if (packTa) { packTa.addEventListener('input', renderPackPrev); renderPackPrev(); }
    $('#scPackSave', root).onclick = function () {
      var title = $('#sc_ptitle', root).value.trim() || '今天记得带回家';
      var items = packItemsFrom($('#sc_pitems', root).value);
      var note = $('#sc_pnote', root).value.trim();
      sc.pack = { title: title, items: items, note: note };
      S.save();
      U.toast('离园清单已保存', 'ok');
      App.go('showcase');
    };
    $('#scFestSave', root).onclick = function () {
      sc.festival.enabled = !!$('#sc_festOn', root).checked;
      S.save();
      U.toast('节日设置已保存', 'ok');
      App.go('showcase');
    };
    $('#scBdaySave', root).onclick = function () {
      var bad = 0;
      $$('.sc-bday', root).forEach(function (inp) {
        var c = S.child(inp.dataset.cid); if (!c) return;
        var v = String(inp.value || '').trim().replace(/[./]/g, '-').replace(/^(\d)-/, '0$1-').replace(/-(\d)$/, '-0$1');
        if (!v) { c.birthday = ''; return; }
        var m = /^(\d{2})-(\d{2})$/.exec(v);
        if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) { bad++; return; }
        c.birthday = v;
      });
      S.save();
      U.toast(bad ? '已保存，有 ' + bad + ' 个格式不对的日期被忽略' : '生日登记已保存', bad ? 'bad' : 'ok');
      App.go('showcase');
    };
    $('#scPreview', root).onclick = function () {
      try { location.hash = '#/classroom/kidShow'; } catch (e) { }
    };
  };

  /* =========================================================
     教室大屏：今日展示（只读，自动更新当前环节）
     ========================================================= */
  /* 今天的流程：优先用后台导入的周计划（今天这一列），没有再用手工设置的流程 */
  function todayRoutine(sc) {
    try {
      if (window.WeekPlan) {
        var it = WeekPlan.todayItems(new Date());
        if (it && it.length) return it;
      }
    } catch (e) { }
    return sc.routine.items;
  }
  function routineHtml(sc, now) {
    var items = todayRoutine(sc);
    var plan = null;
    try { plan = window.WeekPlan && WeekPlan.load(); } catch (e) { }
    var st = routineState(items, now);
    if (!st.list.length) return '<div class="ks-empty">老师还没有设置一日流程，可在后台「大屏展示」里添加哦</div>';
    var badge = (plan && plan.theme && items === todayRoutine(sc) && items !== sc.routine.items)
      ? '<div class="ks-plan-badge"><svg class="ic"><use href="#ic-book"/></svg>本周主题 · ' + esc(plan.theme) + '</div>' : '';
    var stops = st.list.map(function (it, i) {
      var cls = 'ks-stop';
      if (i < st.curIdx) cls += ' done';
      else if (i === st.curIdx) cls += ' now';
      else if (i === st.nextIdx) cls += ' next';
      return '<div class="' + cls + '" data-i="' + i + '">' +
        '<div class="ks-stop-time">' + esc(fmtTime(it.t)) + '</div>' +
        '<div class="ks-stop-dot"><span class="ks-stop-ill">' + (window.KidIllus ? KidIllus.routine(it) : '<span class="ic"><svg><use href="#ic-' + esc(it.i) + '"/></svg></span>') + '</span>' +
        (i < st.curIdx ? '<i class="ks-stop-tick"><svg class="ic"><use href="#ic-check"/></svg></i>' : '') +
        '</div>' +
        '<div class="ks-stop-name">' + esc(it.n) + '</div>' +
        (i === st.curIdx ? '<div class="ks-stop-tag">现在</div>' : (i === st.nextIdx ? '<div class="ks-stop-tag nexttag">下一个</div>' : '')) +
        '</div>';
    }).join('');
    return badge + '<div class="ks-tl-track" id="ksTlTrack">' + stops + '</div>' +
      '<div class="ks-now-line"><span class="ks-now-pill"><svg class="ic"><use href="#ic-clock"/></svg>' +
      (st.cur ? '现在进行：<b>' + esc(st.cur.n) + '</b>' : '还没到第一个活动') + '</span>' +
      '<span class="ks-next-pill">' + (st.next ? '下一个 <b>' + esc(st.next.n) + '</b> · ' + esc(st.countdown) : esc(st.countdown)) + '</span></div>';
  }

  var FLOWER_POS = [
    { x: '2%', y: '4%', s: '31px', r: '-10deg', d: '.0s' },
    { x: '31%', y: '-1%', s: '26px', r: '12deg', d: '.5s' },
    { x: '62%', y: '6%', s: '32px', r: '16deg', d: '.9s' },
    { x: '9%', y: '38%', s: '29px', r: '20deg', d: '.3s' },
    { x: '41%', y: '33%', s: '31px', r: '-8deg', d: '.8s' },
    { x: '67%', y: '45%', s: '27px', r: '-18deg', d: '.2s' },
    { x: '33%', y: '63%', s: '24px', r: '6deg', d: '.6s' }
  ];
  function realFlowerSvg() {
    var petals = '';
    [0, 72, 144, 216, 288].forEach(function (a, i) {
      petals += '<ellipse cx="20" cy="10" rx="6.2" ry="8.4" fill="' + (i % 2 ? '#FF8FA6' : '#FF6584') +
        '" stroke="rgba(255,255,255,.55)" stroke-width=".7" transform="rotate(' + a + ' 20 20)"/>';
    });
    return '<svg class="ks-flower" viewBox="0 0 40 40" aria-hidden="true"><g>' + petals +
      '<circle cx="20" cy="20" r="5.4" fill="#FFD15C" stroke="#F2A93B" stroke-width=".8"/>' +
      '<circle cx="18.3" cy="18.5" r="1.5" fill="#FFF4BE"/></g></svg>';
  }
  function goalHtml(sc) {
    var list = (sc.goals || []).filter(function (g) { return g && g.on !== false; });
    if (!list.length) list = [sc.goal];
    if (list.length > 1) {
      return '<div class="ks-goals-multi' + (list.length > 2 ? ' three' : '') + '">' + list.slice(0, 3).map(function (g) {
        var gs = goalStats(g);
        return '<div class="ks-gmini' + (gs.done ? ' done' : '') + '">' +
          '<div class="ks-gmini-jar-wrap"><div class="ks-gmini-rim"></div><div class="ks-gmini-jar" style="--p:' + gs.pct + '%">' +
            '<div class="ks-gmini-fill"><i class="ks-wave"></i></div>' +
            '<i class="ks-jar-glare"></i>' +
            '<div class="ks-gmini-pct">' + Math.floor(gs.pct) + '<small>%</small></div>' +
          '</div></div>' +
          '<div class="ks-gmini-info">' +
            '<div class="ks-gmini-title">' + esc(g.title || '班级合作目标') + '</div>' +
            '<div class="ks-gmini-bar"><i style="width:' + gs.pct + '%"></i></div>' +
            '<div class="ks-gmini-meta"><b>' + gs.collected + '</b> / ' + gs.target + ' 朵 · ' + (gs.done ? '达成啦！' : '还差 ' + gs.remain + ' 朵') + '</div>' +
            (g.reward ? '<div class="ks-gmini-reward">' + (gs.done ? '奖励：' : '达成奖励：') + esc(g.reward) + '</div>' : '') +
          '</div></div>';
      }).join('') + '</div>';
    }
    var g = list[0], st = goalStats(g);
    var flowers = FLOWER_POS.map(function (f, i) {
      return '<span class="ks-jf" style="--x:' + f.x + ';--y:' + f.y + ';--s:' + f.s + ';--r:' + f.r + ';--d:' + f.d + '">' + realFlowerSvg() + '</span>';
    }).join('');
    return '<div class="ks-goal' + (st.done ? ' done' : '') + '">' +
      '<div class="ks-jar-wrap"><div class="ks-jar-rim"></div><div class="ks-jar" style="--p:' + st.pct + '%">' +
        '<div class="ks-jar-fill"><i class="ks-wave"></i></div>' +
        '<div class="ks-jar-bloom"><div class="ks-jar-flowers">' + flowers + '</div></div>' +
        '<i class="ks-jar-glare"></i><i class="ks-jar-glare g2"></i>' +
        '<div class="ks-jar-pct">' + Math.floor(st.pct) + '<small>%</small></div>' +
      '</div></div>' +
      '<div class="ks-goal-info">' +
        '<div class="ks-goal-title">' + esc(g.title || '班级合作目标') + '</div>' +
        '<div class="ks-goal-nums"><b>' + st.collected + '</b><span>/ ' + st.target + ' 朵小红花</span></div>' +
        '<div class="ks-goal-bar"><i style="width:' + st.pct + '%"></i></div>' +
        '<div class="ks-goal-reward">' + (st.done ? '<svg class="ic"><use href="#ic-trophy"/></svg>目标达成啦！' + esc(g.reward || '一起庆祝吧') : '<svg class="ic"><use href="#ic-gift"/></svg>还差 <b>' + st.remain + '</b> 朵 · ' + esc(g.reward || '一起加油！')) + '</div>' +
      '</div></div>';
  }

  function packHtml(sc) {
    var items = sc.pack.items || [];
    var body = items.length ? items.map(function (it, i) {
      return '<div class="ks-pack-item" style="--d:' + (i * 60) + 'ms">' +
        '<span class="ks-pack-ill" aria-hidden="true">' + (window.KidIllus ? KidIllus.pack(it) : '') + '</span>' +
        '<span class="ks-pack-name">' + esc(it) + '</span>' +
        '<span class="ks-pack-check" aria-hidden="true"><svg class="ic"><use href="#ic-check"/></svg></span></div>';
    }).join('') : '<div class="ks-empty">老师还没有填写今天的离园物品</div>';
    return '<div class="ks-pack">' + body + '</div>' +
      (sc.pack.note ? '<div class="ks-pack-note"><svg class="ic"><use href="#ic-heart"/></svg>' + esc(sc.pack.note) + '</div>' : '');
  }

  function bdayHtml(now) {
    var list = monthBirthdays(now);
    if (!list.length) return '<div class="ks-empty"><svg class="ic ks-empty-ic"><use href="#ic-cake"/></svg><span>这个月还没有登记生日的小寿星</span></div>';
    var rows = list.map(function (b, i) {
      return '<div class="ks-brow' + (b.isToday ? ' today' : '') + '" style="--d:' + (i * 70) + 'ms">' +
        avatarOf(b.child) +
        '<div class="ks-brow-main"><b>' + esc(b.child.name) + '</b><span>' + (b.isToday ? '今天生日！' : b.md.replace('-', '月') + '日') + '</span></div>' +
        (b.isToday ? '<span class="ks-brow-badge"><svg class="ic"><use href="#ic-crown"/></svg>寿星</span>' : '<span class="ks-brow-cake"><svg class="ic"><use href="#ic-cake"/></svg></span>') +
        '</div>';
    }).join('');
    var todayN = list.filter(function (x) { return x.isToday; }).length;
    return '<div class="ks-bday-list">' + rows + '</div>' +
      (todayN ? '<div class="ks-bday-cheer">今天有 ' + todayN + ' 位小寿星，一起祝生日快乐！</div>' : '');
  }

  function festHtml(sc, now) {
    if (!sc.festival.enabled) return '<div class="ks-empty">节日节气展示已关闭，可在后台打开</div>';
    var evs = upcomingEvents(now, 4);
    if (!evs.length) return '<div class="ks-empty">内置节日节气资料为 2026–2027 年</div>';
    var first = evs[0];
    var countTxt = first.diff === 0 ? '就是今天' : '还有 ' + first.diff + ' 天';
    var pills = evs.slice(1).map(function (e) { return '<span class="ks-fest-pill">' + esc(e.name) + ' · ' + (e.diff === 0 ? '今天' : e.diff + '天') + '</span>'; }).join('');
    return '<div class="ks-fest-hero"><div class="ks-fest-ring"><b>' + (first.diff === 0 ? '今天' : first.diff) + '</b><small>' + (first.diff === 0 ? '' : '天后') + '</small></div>' +
      '<div class="ks-fest-main"><div class="ks-fest-name">' + esc(first.name) + '</div>' +
      '<div class="ks-fest-date">' + esc(cnDate(parseYmd(first.date))) + ' · ' + esc(countTxt) + '</div>' +
      '<div class="ks-fest-tip">' + esc(first.tip) + '</div></div></div>' +
      (pills ? '<div class="ks-fest-next">接下来：' + pills + '</div>' : '');
  }

  function paintRoutineStatus() {
    if (!App.route || App.route !== 'kidShow') { if (timer) { clearInterval(timer); timer = null; } return; }
    var sc = cfg();
    var now = new Date();
    var tk = ymd(now);
    if (tk !== dayKey) { dayKey = tk; App.go('kidShow'); return; }
    var track = $('#ksTlTrack');
    if (track) {
      var st = routineState(sc.routine.items, now);
      $$('.ks-stop', track).forEach(function (el, i) {
        el.classList.toggle('done', i < st.curIdx);
        el.classList.toggle('now', i === st.curIdx);
        el.classList.toggle('next', i === st.nextIdx);
        var tag = $('.ks-stop-tag', el);
        if (tag) { tag.textContent = i === st.curIdx ? '现在' : '下一个'; tag.classList.toggle('nexttag', i !== st.curIdx); }
        var dot = $('.ks-stop-dot', el);
        if (dot) { var tick = $('.ks-stop-tick', dot); if (i < st.curIdx && !tick) { tick = document.createElement('i'); tick.className = 'ks-stop-tick'; tick.innerHTML = '<svg class="ic"><use href="#ic-check"/></svg>'; dot.appendChild(tick); } else if (i >= st.curIdx && tick) tick.remove(); }
      });
      var nowLine = $('.ks-now-line');
      if (nowLine) nowLine.innerHTML = '<span class="ks-now-pill"><svg class="ic"><use href="#ic-clock"/></svg>' +
        (st.cur ? '现在进行：<b>' + esc(st.cur.n) + '</b>' : '还没到第一个活动') + '</span>' +
        '<span class="ks-next-pill">' + (st.next ? '下一个 <b>' + esc(st.next.n) + '</b> · ' + esc(st.countdown) : esc(st.countdown)) + '</span>';
    }
  }

  App.pages.kidShow = function (root) {
    var sc = cfg(), meta = S.db.meta || {}, now = new Date();
    dayKey = ymd(now);
    if (timer) { clearInterval(timer); timer = null; }
    root.innerHTML = '<div class="kid-show">' +
      '<header class="ks-head">' +
        '<div class="ks-brand">' +
          '<span class="ks-logo"><svg class="ic"><use href="#ic-' + esc((window.Theme && Theme.get && Theme.get().luckySymbol) || 'flower') + '"/></svg></span>' +
          '<div><div class="ks-eyebrow">' + esc(meta.school || '幼儿园') + ' · ' + esc(meta.className || '班级') + '</div>' +
          '<h1>今日展示</h1></div>' +
        '</div>' +
        '<div class="ks-head-date"><b>' + esc(cnDate(now)) + '</b><span>' + esc(meta.city || '潍坊') + '</span></div>' +
      '</header>' +
      '<section class="ks-card ks-routine">' +
        '<div class="ks-card-head"><span class="ks-card-ico c-routine"><svg class="ic"><use href="#ic-timer"/></svg></span>' +
        '<h2>一日生活流程</h2><span class="ks-card-sub">跟着时间小火车，一步一步向前走</span></div>' +
        '<div id="ksRoutineBody">' + routineHtml(sc, now) + '</div>' +
      '</section>' +
      '<div class="ks-grid">' +
        '<section class="ks-card ks-card-goal">' +
          '<div class="ks-card-head"><span class="ks-card-ico c-goal"><svg class="ic"><use href="#ic-trophy"/></svg></span>' +
          '<h2>班级合作目标</h2></div>' + goalHtml(sc) +
        '</section>' +
        '<section class="ks-card ks-card-pack">' +
          '<div class="ks-card-head"><span class="ks-card-ico c-pack"><svg class="ic"><use href="#ic-home"/></svg></span>' +
          '<h2>' + esc(sc.pack.title || '今天记得带回家') + '</h2></div>' + packHtml(sc) +
        '</section>' +
        '<div class="ks-col">' +
          '<section class="ks-card ks-card-bday">' +
            '<div class="ks-card-head"><span class="ks-card-ico c-bday"><svg class="ic"><use href="#ic-cake"/></svg></span>' +
            '<h2>' + (now.getMonth() + 1) + '月小寿星</h2></div>' + bdayHtml(now) +
          '</section>' +
          '<section class="ks-card ks-card-fest">' +
            '<div class="ks-card-head"><span class="ks-card-ico c-fest"><svg class="ic"><use href="#ic-calendar"/></svg></span>' +
            '<h2>节日节气</h2></div>' + festHtml(sc, now) +
          '</section>' +
        '</div>' +
      '</div>' +
    '</div>';
    timer = setInterval(paintRoutineStatus, 20000);
    setTimeout(function () { if (window.ClassroomMode && ClassroomMode.say && App.route === 'kidShow') { /* 不自动打扰课堂，留白 */ } }, 0);
  };

  window.Showcase = {
    goalStats: goalStats, routineState: routineState, upcomingEvents: upcomingEvents,
    monthBirthdays: monthBirthdays, cfg: cfg
  };
})();