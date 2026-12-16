/* =========================================================
   app.js · 应用框架 + 全班状态 / 幼儿视图 / 积分明细
   ========================================================= */
(function () {
  var S = Store, U = UI, esc = UI.esc, $ = UI.$, $$ = UI.$$;
  /* 全端唯一版本号：侧栏、关于页、更新检测都读这一处，别再散落写死 */
  var APP_VERSION = 'v1.1';
  window.APP_VERSION = APP_VERSION;
  var App = {
    VERSION: APP_VERSION,
    route: 'overview',
    grade: 'all',
    batch: false,
    sel: {},
    state: {},
    pages: {},
    lastTap: {},
    nav: [
      { sec: '班级日常' },
      { r: 'overview', n: '全班状态', i: 'users' },
      { r: 'score', n: '积分明细', i: 'flower' },
      { r: 'attend', n: '每日签到', i: 'calendar' },
      { r: 'water', n: '喝水打卡', i: 'water' },
      { r: 'duty', n: '班级值日', i: 'broom' },
      { r: 'observe', n: '观察速记', i: 'pencil' },
      { r: 'pick', n: '随机选人', i: 'wheel' },
      { r: 'group', n: '随机分组', i: 'group' },
      { r: 'tools', n: '班级工具箱', i: 'timer' },
      { sec: '保育与红花' },
      { r: 'health', n: '晨检与体温', i: 'heart' },
      { r: 'medicine', n: '服药委托', i: 'shield' },
      { r: 'absence', n: '缺勤追踪', i: 'calendar' },
      { r: 'daily', n: '在园动态', i: 'sun' },
      { r: 'gift', n: '兑换台', i: 'gift' },
      { r: 'data', n: '班级数据', i: 'chart' },
      { sec: '管理' },
      { r: 'kids', n: '孩子名册', i: 'users' },
      { r: 'about', n: '关于拾光', i: 'info' },
      { r: 'setting', n: '设置', i: 'cog' }
    ]
  };
  window.App = App;

  /* ---- 应用元信息 + 轻量运行日志（本地 localStorage） ---- */
  App.VERSION = APP_VERSION;
  App.BUILD_DATE = '2026-12-17';
  App.AUTHOR = '拾光工作室';
  var LOG_KEY = 'sg_runlog', LOG_MAX = 200;
  App.logs = function () {
    try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) { return []; }
  };
  App.log = function (action, detail) {
    try {
      var arr = App.logs();
      arr.unshift({ t: Date.now(), action: action, detail: detail || '' });
      if (arr.length > LOG_MAX) arr = arr.slice(0, LOG_MAX);
      localStorage.setItem(LOG_KEY, JSON.stringify(arr));
    } catch (e) { /* 存储不可用时静默，不影响主流程 */ }
  };
  App.clearLogs = function () { try { localStorage.removeItem(LOG_KEY); } catch (e) {} };

  /* ---------------- 导航 ---------------- */
  function renderNav() {
    var alertN = S.zeroAlert(3).length;
    var html = '<div class="brand"><span class="logo"><svg class="ic"><use href="#ic-flowerBig"/></svg></span>' +
      '<div><b>' + esc(S.db.meta.className) + '</b><small>班级工作台 · ' + esc(APP_VERSION) + '</small></div></div>';
    App.nav.forEach(function (it) {
      if (it.sec) { html += '<div class="nav-sec">' + it.sec + '</div>'; return; }
      html += '<button class="nav-item' + (App.route === it.r ? ' on' : '') + '" data-r="' + it.r + '">' +
        '<span class="ic"><svg><use href="#ic-' + it.i + '"/></svg></span>' + it.n +
        (it.r === 'data' && alertN ? '<span class="dot">' + alertN + '</span>' : '') + '</button>';
    });
    html += '<div class="nav-foot">' + esc(S.db.config.term.name) + '<br>数据存在本机浏览器 · 记得定期导出备份</div>';
    var n = $('#nav'); n.innerHTML = html;
    $$('.nav-item', n).forEach(function (b) { b.onclick = function () { App.go(b.dataset.r); }; });
    placeNavUnderline(n);
  }

  /* 竖版 Underline Tabs —— 照抄 DawnUI 的 stretch() 蠕虫滑动：
     前缘(移动方向一侧)用 .5s ease 快速到位，后缘用 .5s spring 延迟 .08s 跟随，
     竖条在选中项间滑动时先拉伸再收拢、贴合每项高度。
     竖条存闭包变量，renderNav 重建 innerHTML 后重新挂载但保留旧位置，滑动才生效。 */
  var _navUnderline = null;
  var SPRING = 'cubic-bezier(.34,1.56,.64,1)';
  function stretchV(bar, T, H, dir, fast, slow) {
    /* DawnUI stretch 竖版：transform(位置) 与 height(贴合高度) 双段时序。
       前缘=先动的边，后缘=弹簧跟随的边，先拉伸再收拢。 */
    var e = 'cubic-bezier(.5,0,.2,1)';
    // 向下：位置(transform)是前缘快速到位、height 后缘弹簧跟随（先拉长再收回贴合）
    var lead = dir > 0 ? 'transform' : 'height';
    var trail = dir > 0 ? 'height' : 'transform';
    bar.style.transition = lead + ' ' + fast + 's ' + e + ', ' + trail + ' ' + slow + 's ' + SPRING + ' .08s';
    bar.style.transform = 'translateY(' + T + 'px)';
    bar.style.height = H + 'px';
  }
  function placeNavUnderline(n) {
    if (!_navUnderline) { _navUnderline = document.createElement('i'); _navUnderline.className = 'nav-underline'; }
    var bar = _navUnderline;
    var cur = n.querySelector('.nav-item.on');
    if (!cur) { bar.style.opacity = '0'; return; }
    var pad = 6;
    var T = cur.offsetTop + pad;          // 目标位置(top)
    var H = cur.offsetHeight - pad * 2;   // 目标高度(贴合选中项)
    var prevT = parseFloat(bar.dataset.t);
    var hasPrev = !isNaN(prevT) && bar.dataset.placed === '1';
    // innerHTML 重建会摘掉竖条 → 先无动画放回旧位置，强制回流确立动画起点
    if (bar.parentNode !== n) {
      bar.style.transition = 'none';
      if (!isNaN(prevT)) {
        bar.style.transform = 'translateY(' + prevT + 'px)';
        bar.style.height = (bar.dataset.h || H) + 'px';
      }
      n.appendChild(bar);
      void bar.offsetHeight; // reflow：让旧位置成为过渡起点
    }
    bar.dataset.placed = '1';
    if (!hasPrev) {
      bar.style.transition = 'none';
      bar.style.transform = 'translateY(' + T + 'px)';
      bar.style.height = H + 'px';
      bar.style.opacity = '1';
      bar.dataset.t = T; bar.dataset.h = H;
      return;
    }
    var dir = T >= prevT ? 1 : -1;
    bar.dataset.t = T; bar.dataset.h = H;
    // 两帧后触发，确保旧位置已渲染确立，滑动才可见
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { stretchV(bar, T, H, dir, 0.28, 0.5); });
    });
  }

  function go(r) {
    if (r === 'tree') r = 'score';          // 历史 hash / 残留调用兜底：不再有空页
    App.route = r; App.sel = {};
    if (r === 'overview') App.state.view = 'teacher';
    document.body.classList.remove('page-tree');
    renderNav();
    var v = $('#view'); v.innerHTML = '';
    var fn = App.pages[r] || App.pages.overview;
    fn(v);
    if (window.UI && UI.enhanceSelects) UI.enhanceSelects(v);
    window.scrollTo(0, 0);
    var m = $('#main'); if (m) m.scrollTop = 0;   // 现在 .main 才是滚动容器
    if (window.SG && window.SG.syncResizer) window.SG.syncResizer();
    if (r !== 'about' && App.log) App.log('页面', r);
  }
  App.go = go;

  /* ---------------- 通用片段 ---------------- */
  /** 不混龄：全班共用一套规则，这里只显示本班，不再提供年级切换 */
  function gradeSeg() {
    var g = S.curGrade();
    return '<span class="chip" style="background:var(--gold-soft);color:#A9761F;border-color:#EBDCBB">' +
      '<svg class="ic"><use href="#ic-users"/></svg>' + esc(S.db.meta.className || '本班') + ' · ' + g.label + '</span>';
  }
  function bindGradeSeg() { /* 单班制，无年级筛选 */ }
  function gradeList() { return ['tuo', 'small', 'mid', 'big']; }
  function kidsOfGrade(g) { return S.activeChildren(g); }
  function avatar(c, cls) {
    return '<span class="av ' + (cls || '') + '" style="background:' + (c.color || '#C97C7E') + '">' +
      (S.img(c.photo) ? '<img src="' + S.img(c.photo) + '" alt="">' : esc(c.name.slice(-1))) + '</span>';
  }
  function pageHead(title, sub, right) {
    return '<div class="phead"><div><h1>' + title + '</h1>' +
      (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>' +
      (right ? '<div class="right">' + right + '</div>' : '') + '</div>';
  }
  App.avatar = avatar; App.pageHead = pageHead; App.gradeSeg = gradeSeg; App.bindGradeSeg = bindGradeSeg;
  App.gradeList = gradeList;

  /* ---------------- 长按辅助 ---------------- */
  function press(el, onTap, onLong) {
    var t = null, long = false, x0 = 0, y0 = 0;
    function down(e) {
      long = false; x0 = e.clientX || 0; y0 = e.clientY || 0;
      t = setTimeout(function () { long = true; onLong && onLong(e); }, 520);
    }
    function up(e) {
      clearTimeout(t);
      if (!long) onTap && onTap(e);
    }
    function move(e) {
      if (t && e.clientX != null && (Math.abs(e.clientX - x0) > 8 || Math.abs(e.clientY - y0) > 8)) {
        clearTimeout(t); t = null;
      }
    }
    el.addEventListener('mousedown', down); el.addEventListener('mouseup', up);
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchend', function (e) { clearTimeout(t); if (!long) onTap && onTap(e); });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); onLong && onLong(e); });
  }
  App.press = press;

  /* =========================================================
     给花核心
     ========================================================= */
  function give(childIds, delta, reason, tags, after) {
    var ids = [].concat(childIds);
    var first = S.child(ids[0]);
    var before = {};
    ids.forEach(function (id) { before[id] = S.bigOf(id); });
    var res = S.addPoints({ childId: ids, delta: delta || 1, reason: reason || '', tags: tags || [] });
    var who = ids.map(function (id) { var c = S.child(id); return c ? c.name : '幼儿'; });
    S.logOp((ids.length > 1 ? '批量给花 · ' : '给花 · ') +
      (who.length > 3 ? who.slice(0, 3).join('、') + ' 等 ' + who.length + ' 人' : who.join('、')) +
      ' +' + (delta || 1) + ' 朵' + (reason ? '（' + reason + '）' : ''));
    // 每日上限提醒
    ids.forEach(function (id) {
      var c = S.child(id), g = S.gradeOf(c), n = S.todayCount(id);
      if (n > g.dailyLimit) U.toast(c.name + ' 今天已得 ' + n + ' 朵，超过' + g.label + '建议上限 ' + g.dailyLimit + ' 朵', 'bad');
    });
    // 合成检测
    var merged = ids.map(function (id) {
      return { c: S.child(id), n: S.bigOf(id), was: before[id] };
    }).filter(function (x) { return x.n > x.was; });
    if (merged.length && !App.waterFlyFrom) {   // 喝水给花优先走飞行分支，避免合成特效吞掉标识
      // 合成特效独占：清掉可能残留的居中 logo 花，避免两朵花叠加卡顿
      if (window.DawnMotion && window.DawnMotion.clear) window.DawnMotion.clear();
      var m = merged[0];
      U.mergeFx(m.c, m.n, function () { after && after(res); });
    } else {
      // 普通给花：先重绘出标识，再让居中花朵飞向喝水卡胶囊旁的标识（其它页面仍居中绽放）
      after && after(res);
      var flyId = null, flyFrom = App.waterFlyFrom || null;
      if (flyFrom && ids.length === 1 && String(flyFrom.id) === String(ids[0])) flyId = String(ids[0]);
      App.waterFlyFrom = null;
      function findBadge(id) {
        var list = document.querySelectorAll('.water-card[data-w]');
        for (var i = 0; i < list.length; i++) {
          if (list[i].getAttribute('data-w') === String(id)) return list[i].querySelector('.wc-flower');
        }
        return null;
      }
      if ((delta || 1) > 0 && window.DawnMotion && window.DawnMotion.bloom) {
        if (flyId) {
          requestAnimationFrame(function () {
            requestAnimationFrame(function () { window.DawnMotion.bloom(flyId, flyFrom); });
          });
          // 兜底：无论动画是否可用，隐藏类都不会残留
          setTimeout(function () { var b = findBadge(flyId); if (b) b.classList.remove('wc-flower-flying'); }, 1900);
        } else {
          window.DawnMotion.bloom(null, flyFrom);
        }
      } else if (flyId) {
        var b0 = findBadge(flyId); if (b0) b0.classList.remove('wc-flower-flying');
      }
      if (ids.length === 1) U.toast(first.name + ' +' + (delta || 1) + ' 朵小红花', 'ok');
      else U.toast(ids.length + ' 位小朋友各 +' + (delta || 1) + ' 朵', 'ok');
    }
    return res;
  }
  App.give = give;

  function tapGive(c, el, rerender) {
    var g = S.gradeOf(c);
    var last = App.lastTap[c.id] || 0;
    var now = Date.now();
    App.lastTap[c.id] = now;
    var needConfirm = g.tapConfirm && (now - last) < (S.db.config.safety.tapWindowSec * 1000);
    if (needConfirm) {
      U.modal({
        title: '再给 ' + c.name + ' 一朵？', icon: 'flower',
        body: '<div class="small muted">刚刚给过一朵了。' + g.label + '的孩子容易连点，确认一下。</div>' +
          '<div class="row mt12"><span class="chip">今天已得 ' + S.todayCount(c.id) + ' 朵</span></div>',
        buttons: [
          { label: '不给了', cls: 'ghost' },
          {
            label: '确认 +1', cls: 'primary', onClick: function () {
              give(c.id, 1, '表现好', [], rerender);
            }
          }
        ]
      });
      return;
    }
    give(c.id, 1, '表现好', [], rerender);
  }
  App.tapGive = tapGive;

  /* ---------------- 孩子快速面板（长按） ---------------- */
  function childQuick(c, rerender) {
    var ls = S.ledgerOf(c.id).slice().reverse().slice(0, 4);
    var g = S.gradeOf(c);
    var body =
      '<div class="row" style="gap:12px">' + avatar(c, 'lg') +
      '<div><div style="font-size:16px;font-weight:600">' + esc(c.name) + '</div>' +
      '<div class="small muted">' + g.label + ' · 共 ' + S.balance(c.id) + ' 朵 · ' + S.bigOf(c.id) + ' 朵大红花</div></div></div>' +
      '<div class="mt16"><div class="small muted" style="margin-bottom:8px">加几朵</div>' +
      '<div class="row tight">' + [1, 2, 3, 5].map(function (n) {
        return '<button class="btn sm" data-n="' + n + '">+' + n + '</button>';
      }).join('') + '<button class="btn sm ghost" data-n="0">自定义</button></div></div>' +
      '<div class="mt16"><div class="small muted" style="margin-bottom:8px">最近记录</div>' +
      (ls.length ? '<div class="tl">' + ls.map(function (l) {
        return '<div class="it"><span class="tm">' + U.relTime(l.at) + '</span>' +
          '<span class="bd"><div class="rs">' + esc(l.reason || '表现好') + '</div></span>' +
          '<button class="btn sm ghost" data-v="' + l.id + '" title="撤销">' +
          '<svg class="ic"><use href="#ic-undo"/></svg></button></div>';
      }).join('') + '</div>' : '<div class="small muted">还没有记录</div>') + '</div>' +
      '<div class="row mt16"><button class="btn sm" data-detail>查看成长详情</button>' +
      '<button class="btn sm ghost" data-leave>今日请假</button></div>';
    var m = U.modal({
      title: c.name, icon: 'flower', body: body,
      buttons: [{ label: '关闭', cls: 'ghost' }],
      onMount: function (mask) {
        $$('[data-n]', mask).forEach(function (b) {
          b.onclick = function () {
            var n = +b.dataset.n;
            if (!n) {
              U.close();
              U.form({
                title: '给 ' + c.name + ' 加花', fields: [
                  { k: 'n', label: '朵数', type: 'number', def: 4, req: true },
                  { k: 'r', label: '理由', ph: '例：主动帮同学收拾' }
                ], onSubmit: function (o) { give(c.id, o.n, o.r || '表现好', [], rerender); }
              });
              return;
            }
            U.close(); give(c.id, n, '表现好', [], rerender);
          };
        });
        $$('[data-v]', mask).forEach(function (b) {
          b.onclick = function () { S.voidEntry(b.dataset.v); U.close(); U.toast('已撤销'); rerender && rerender(); };
        });
        var d = $('[data-detail]', mask); if (d) d.onclick = function () { U.close(); App.go('kids'); setTimeout(function () { App.openKid(c.id); }, 60); };
        var lv = $('[data-leave]', mask); if (lv) lv.onclick = function () {
          S.setAtt(c.id, S.today(), { status: 'leave', at: '', method: 'manual' });
          U.close(); U.toast(c.name + ' 已标记请假'); rerender && rerender();
        };
      }
    });
    return m;
  }
  App.childQuick = childQuick;

  /* =========================================================
     全班状态工作台（教师端首页 · 只读）
     一次聚合 7 张表 → 22 张卡 × 8 槽；卡序 = activeChildren() 原序，渲染不 sort。
     下钻只跳转既有页面，本页不调用任何写入函数。
     ========================================================= */
  var WB_DIMS = [
    { k: 'att', d: '出勤', r: 'attend' },
    { k: 'mood', d: '心情', r: 'daily' },
    { k: 'flower', d: '积分', r: 'score' },
    { k: 'duty', d: '值日', r: 'duty' },
    { k: 'health', d: '健康', r: 'health' },
    { k: 'medicine', d: '待服药', r: 'medicine' },
    { k: 'daily', d: '在园动态', r: 'daily' },
    { k: 'observe', d: '观察', r: 'observe' }
  ];
  var WB_ICON = { att: 'ic-check', mood: 'ic-mood', flower: 'ic-flower', duty: 'ic-broom',
    health: 'ic-shield', medicine: 'ic-timer', daily: 'ic-sun', observe: 'ic-pencil' };

  function wbMoodLevel(rec) {
    if (!rec) return null;
    var v = rec.value || '', n = rec.note || '';
    function lv(s) {
      if (/想哭/.test(s)) return 'cry';
      if (/低落|沮丧|难过|不开心|闹情绪/.test(s)) return 'sad';
      if (/开心|愉快|高兴|快乐/.test(s)) return 'happy';
      if (/平静|安稳|正常|稳定/.test(s)) return 'calm';
      return null;
    }
    return lv(v) || lv(n) || 'calm';
  }

  /** 唯一聚合入口：一次取表建索引，再逐孩子算 8 槽；返回名单顺序的卡片数组与 4 组关注名单。 */
  function wbAggregate(date) {
    var kids = S.activeChildren();                    // 名册原序，绝不 sort
    var attMap = {}, dutyMap = {}, zeroMap = {}, healthMap = {}, healthToday = {}, medMap = {}, dailyMap = {}, obsMap = {};
    S.attOf(date).forEach(function (a) { attMap[a.childId] = a; });
    S.dutyLogOf(date).forEach(function (d) { if (!dutyMap[d.childId] || d.status === 'done') dutyMap[d.childId] = d; });
    S.zeroAlert(3).forEach(function (z) { zeroMap[z.child.id] = z; });
    Care.healthAlerts(date).forEach(function (h) { healthMap[h.childId] = h; });
    Care.list('health', function (h) { return h.date === date; }).forEach(function (h) { healthToday[h.childId] = 1; });
    Care.pendingMedicine(date).forEach(function (m) { medMap[m.childId] = m; });
    Care.dailyByDate(date).forEach(function (d) { (dailyMap[d.childId] = dailyMap[d.childId] || []).push(d); });
    Care.list('observations').forEach(function (o) { obsMap[o.childId] = (obsMap[o.childId] || 0) + 1; });

    var cards = kids.map(function (c) {
      var id = c.id, a = attMap[id], duty = dutyMap[id], daily = dailyMap[id] || [];
      var moodRec = null;
      for (var i = daily.length - 1; i >= 0; i--) if (daily[i].category === 'mood') { moodRec = daily[i]; break; }
      var ml = wbMoodLevel(moodRec), got = S.todayCount(id), zero = zeroMap[id];
      var slots = {
        att: !a ? { tone: 'empty', icon: 'ic-clock', hollow: 1, text: '还没点名', label: '未点名' }
          : a.status === 'ok' ? { tone: 'ink', icon: 'ic-check', text: '到园', label: '到园' }
          : a.status === 'late' ? { tone: 'warn', icon: 'ic-clock', text: '迟到', label: '迟到' }
          : { tone: 'danger', icon: 'ic-close', text: '请假未到', label: '请假' },
        mood: !moodRec ? { tone: 'empty', icon: 'ic-mood', hollow: 1, text: '今天还没记心情', label: '未记' }
          : ml === 'cry' ? { tone: 'danger', icon: 'ic-mood', text: '心情想哭', label: '想哭' }
          : ml === 'sad' ? { tone: 'warn', icon: 'ic-mood', text: '心情低落', label: '低落' }
          : { tone: 'ink', icon: 'ic-mood', text: '心情正常', label: '平静' },
        flower: got > 0 ? { tone: 'gold', icon: 'ic-flower', text: '今天有红花', label: '有花' }
          : zero ? { tone: 'warn', icon: 'ic-flower', text: '3 天没收到红花', label: '3天未夸' }
          : { tone: 'empty', icon: 'ic-flower', hollow: 1, text: '今天还没有红花', label: '无花' },
        duty: !duty ? { tone: 'dot', dot: 1, text: '今天没有值日安排', label: '无值日' }
          : duty.status === 'done' ? { tone: 'success', icon: 'ic-broom', text: '值日已完成', label: '已完成' }
          : { tone: 'warn', icon: 'ic-broom', text: '值日未完成', label: '未完成' },
        health: healthMap[id] ? { tone: 'danger', icon: 'ic-shield', text: '晨检异常' }
          : healthToday[id] ? { tone: 'dot', dot: 1, text: '晨检正常' }
          : { tone: 'empty', icon: 'ic-shield', hollow: 1, text: '今天还没晨检' },
        medicine: medMap[id] ? { tone: 'info', icon: 'ic-timer', text: '有待服药' }
          : { tone: 'dot', dot: 1, text: '今天没有服药委托' },
        daily: daily.length ? { tone: 'ink', icon: 'ic-sun', text: '今天有在园记录' }
          : { tone: 'empty', icon: 'ic-sun', hollow: 1, text: '今天还没有在园记录' },
        observe: obsMap[id] ? { tone: 'ink', icon: 'ic-pencil', text: '有观察记录' }
          : { tone: 'empty', icon: 'ic-pencil', hollow: 1, text: '还没有观察记录' }
      };
      return { child: c, slots: slots };
    });

    var focus = [
      { k: 'absent', label: '未到园', icon: 'ic-close', tone: 'danger',
        list: kids.filter(function (c) { var a = attMap[c.id]; return a && a.status === 'leave'; })
          .map(function (c) { return { child: c, why: '请假 / 未到' }; }) },
      { k: 'health', label: '晨检异常', icon: 'ic-shield', tone: 'danger',
        list: kids.filter(function (c) { return !!healthMap[c.id]; })
          .map(function (c) { return { child: c, why: '晨检异常' }; }) },
      { k: 'medicine', label: '待服药', icon: 'ic-timer', tone: 'info',
        list: kids.filter(function (c) { return !!medMap[c.id]; })
          .map(function (c) { return { child: c, why: '待服药' }; }) },
      { k: 'flower', label: '3 天没收到红花', icon: 'ic-flower', tone: 'warn',
        list: kids.filter(function (c) { return !!zeroMap[c.id]; })
          .map(function (c) { return { child: c, why: zeroMap[c.id].days ? '连续 3 天未获肯定' : '还没有红花记录' }; }) }
    ];
    return { date: date, cards: cards, focus: focus };
  }

  function wbAvatar(c, cls) {
    var link = S.img(c.photo);
    return link
      ? '<img class="wb-av ' + (cls || '') + '" src="' + esc(link) + '" alt="">'
      : '<span class="wb-av wb-av-char ' + (cls || '') + '">' + esc(c.name.slice(0, 1)) + '</span>';
  }
  /** 取 icons-remix.js 注入的 sprite 符号本体（避免与旧 icons.js 的同名 id 冲突）。
      有记录 = 实心，应记未记 = 同一图形的描边空心：只靠形状也能分辨，不依赖颜色。 */
  function wbIconHTML(id, hollow) {
    var host = document.getElementById('__remixSprite');
    var sym = host ? host.querySelector('symbol[id="' + id + '"]') : null;
    var inner = sym ? sym.innerHTML : '';
    if (!inner) return '<svg class="ic" data-wb-icon="' + id + '"><use href="#' + id + '"/></svg>';
    return '<svg class="ic' + (hollow ? ' wb-outline' : '') + '" data-wb-icon="' + id +
      '" viewBox="0 0 24 24" aria-hidden="true" ' +
      (hollow ? 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'
              : 'fill="currentColor"') + '>' + inner + '</svg>';
  }
  /* 幼儿趣味：心情表情脸（三档同族线描，与 Remix 描边一致；未记仍走空心 ic-mood，语义不变）
     依据 .workbuddy/kid-friendly-design.md §2.3 —— 全部 aria-hidden，读屏仍读文字状态。 */
  var FACE_SMILE = '<circle cx="12" cy="12" r="9.3"/>' +
    '<circle cx="9.2" cy="9.9" r="1" fill="currentColor" stroke="none"/>' +
    '<circle cx="14.8" cy="9.9" r="1" fill="currentColor" stroke="none"/>' +
    '<path d="M8.4 13.6c1 2 2.3 3 3.6 3s2.6-1 3.6-3"/>';
  var FACE_FLAT = '<circle cx="12" cy="12" r="9.3"/>' +
    '<circle cx="9.2" cy="9.9" r="1" fill="currentColor" stroke="none"/>' +
    '<circle cx="14.8" cy="9.9" r="1" fill="currentColor" stroke="none"/>' +
    '<path d="M9 15h6"/>';
  var FACE_CRY = '<circle cx="12" cy="12" r="9.3"/>' +
    '<circle cx="9.2" cy="9.9" r="1" fill="currentColor" stroke="none"/>' +
    '<circle cx="14.8" cy="9.9" r="1" fill="currentColor" stroke="none"/>' +
    '<path d="M8.4 15.4c1-1.9 2.3-2.8 3.6-2.8s2.6.9 3.6 2.8"/>' +
    '<path d="M16.4 12.4c0 .85-.62 1.5-1.4 1.5s-1.4-.65-1.4-1.5 1.4-2.1 1.4-2.1 1.4 1.25 1.4 2.1z" fill="currentColor" stroke="none"/>';
  var SPARK_PATH = '<path fill="currentColor" d="M12 1.5l2.1 8.4 8.4 2.1-8.4 2.1-2.1 8.4-2.1-8.4-8.4-2.1 8.4-2.1z"/>';
  function wbMoodFaceHTML(slot) {
    if (slot.hollow) return wbIconHTML(slot.icon, true);   // 未记：保留空心 ic-mood，语义不变
    var d = slot.tone === 'danger' ? FACE_CRY : slot.tone === 'warn' ? FACE_FLAT : FACE_SMILE;
    return '<svg class="ic wb-face" viewBox="0 0 24 24" aria-hidden="true" fill="none" ' +
      'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  }
  function wbSlotHTML(slot, dim, cid) {
    if (slot.dot) return '<span class="wb-slot wb-tone-dot is-dot" data-dim="' + dim + '" data-cid="' + cid + '" aria-hidden="true"></span>';
    return '<span class="wb-slot wb-tone-' + slot.tone + (slot.hollow ? ' is-hollow' : '') +
      '" data-dim="' + dim + '" data-cid="' + cid + '" aria-hidden="true">' +
      wbIconHTML(slot.icon, slot.hollow) + '</span>';
  }
  /** 图文信息行：图标 + 短文案，直接写出这一维度的状态，不用点开 */
  function wbInfoHTML(slot, dim, cid) {
    var ic = slot.dot
      ? '<span class="wb-dot"></span>'
      : dim === 'mood' ? wbMoodFaceHTML(slot)               // 心情 → 表情脸（未记仍空心 ic-mood）
      : wbIconHTML(slot.icon, slot.hollow);
    // 有花庆祝：gold 格图标前加一枚静态星光（每卡至多一枚，不计数不排名）
    var spark = (dim === 'flower' && slot.tone === 'gold')
      ? '<svg class="wb-spark" viewBox="0 0 24 24" aria-hidden="true">' + SPARK_PATH + '</svg>' : '';
    return '<span class="wb-info wb-tone-' + slot.tone + (slot.hollow ? ' is-hollow' : '') +
      '" data-dim="' + dim + '" data-cid="' + cid + '" aria-hidden="true">' +
      '<span class="wb-info-ic">' + spark + ic + '</span>' +
      '<span class="wb-info-tx">' + esc(slot.label || slot.text) + '</span></span>';
  }
  function wbCardAria(row) {
    return WB_DIMS.map(function (d) { return d.d + row.slots[d.k].text; }).join('，');
  }

  /* -------- 下钻与面包屑 -------- */
  function wbReturn() {
    var sc = App.state.wbScroll || 0;
    App.go('overview');
    var m = $('#main'); if (m) m.scrollTop = sc;
  }
  function wbCrumb(cid, dim) {
    var v = $('#view'); if (!v || $('.wb-crumb', v)) return;
    var c = S.child(cid);
    var bar = document.createElement('div');
    bar.className = 'wb-crumb';
    bar.innerHTML = '<button type="button" class="wb-crumb-back" data-wb-back>' +
      '<svg class="ic"><use href="#ic-prev"/></svg>返回班级工作台</button>' +
      '<span class="wb-crumb-path">班级工作台 › ' + esc(c ? c.name : '') + (dim ? ' › ' + esc(dim) : '') + '</span>' +
      '<span class="wb-crumb-src">从工作台的「' + esc(dim || '孩子详情') + '」进来</span>';
    v.insertBefore(bar, v.firstChild);
    $('.wb-crumb-back', bar).onclick = wbReturn;
  }
  function wbMark(cid) {
    var t = $$('[data-cid="' + cid + '"]', $('#view'))[0];
    if (t) { t.classList.add('wb-target'); if (t.scrollIntoView) t.scrollIntoView({ block: 'center' }); }
  }
  function wbDrill(route, cid, dim) {
    var m = $('#main');
    App.state.wbScroll = m ? m.scrollTop : 0;
    App.state.cid = cid; App.state.date = S.today(); App.state.cdate = S.today(); App.state.wbDim = dim;
    App.go(route);
    wbCrumb(cid, dim);
    wbMark(cid);
  }
  function wbOpenChild(cid, from) {
    var c = S.child(cid);
    if (!c) return;
    var agg = wbAggregate(S.today()), row = agg.cards.filter(function (x) { return x.child.id === cid; })[0];
    if (!row) return;
    /* 点卡片 → 就地弹浮层卡片，不跳页；各维度仍可下钻 */
    function tile(d) {
      var s = row.slots[d.k];
      var glyph = s.dot ? '<span class="wb-dot"></span>'
        : d.k === 'mood' ? wbMoodFaceHTML(s) : wbIconHTML(s.icon, s.hollow);
      return '<button type="button" class="kc-tile wb-tone-' + s.tone + (s.hollow ? ' is-hollow' : '') +
        '" data-wb-dim="' + d.k + '" data-cid="' + cid + '">' +
        '<span class="kc-ic">' + glyph + '</span>' +
        '<span class="kc-name">' + d.d + '</span>' +
        '<span class="kc-text">' + esc(s.text) + '</span>' +
        '<svg class="ic kc-next"><use href="#ic-next"/></svg></button>';
    }
    var core = WB_DIMS.slice(0, 4).map(tile).join('');
    var minor = WB_DIMS.slice(4).map(tile).join('');
    var body = '<div class="kc-hero">' +
      '<span class="kc-avatar">' + wbAvatar(c) + '</span>' +
      '<div class="kc-ident"><h2>' + esc(c.name) + '</h2>' +
      '<div class="kc-meta">' + U.cnDate(agg.date) + ' ' + U.weekday(agg.date) + ' · 今日状态</div></div>' +
      '<span class="kc-seal"><svg class="ic"><use href="#ic-bloom"/></svg></span>' +
      '</div>' +
      '<div class="kc-section"><div class="kc-sec-t">今日重点</div><div class="kc-grid">' + core + '</div></div>' +
      '<div class="kc-section"><div class="kc-sec-t">保教记录</div><div class="kc-grid">' + minor + '</div></div>';
    U.modal({
      title: '孩子今日状态', icon: 'users', wide: true, className: 'child-modal', body: body,
      buttons: [{ label: '看积分明细', cls: 'primary', onClick: function () { wbDrill('score', cid, '积分'); } },
                { label: '关闭' }],
      onMount: function (mask) {
        $$('[data-wb-dim]', mask).forEach(function (b) {
          b.onclick = function () {
            var k = b.dataset.wbDim, d = WB_DIMS.filter(function (x) { return x.k === k; })[0];
            if (d) { U.close(); wbDrill(d.r, cid, d.d); }
          };
        });
      }
    });
  }
  App.pages.child = function (root) {
    var cid = App.state.cid || (S.activeChildren()[0] || {}).id;
    var c = S.child(cid); if (!c) { root.innerHTML = '<div class="small muted">没有这个孩子</div>'; return; }
    var agg = wbAggregate(S.today()), row = agg.cards.filter(function (x) { return x.child.id === cid; })[0];
    if (!row) { root.innerHTML = '<div class="small muted">孩子不在名册中</div>'; return; }
    var rows = WB_DIMS.map(function (d) {
      var s = row.slots[d.k];
      return '<button type="button" class="wb-crow" data-wb-dim="' + d.k + '">' +
        '<span class="wb-crow-ic wb-tone-' + s.tone + '">' +
        (s.dot ? '<span class="wb-dot"></span>'
          : d.k === 'mood' ? wbMoodFaceHTML(s)          // 心情 → 表情脸（未记仍空心 ic-mood）
          : wbIconHTML(s.icon, s.hollow)) + '</span>' +
        '<span class="wb-crow-nm">' + d.d + '</span><span class="wb-crow-st">' + esc(s.text) + '</span>' +
        '<svg class="ic wb-crow-next"><use href="#ic-next"/></svg></button>';
    }).join('');
    root.innerHTML = '<div class="wb-head"><h1>' + esc(c.name) + ' · 今日状态</h1>' +
      '<span class="wb-date">' + U.cnDate(agg.date) + ' ' + U.weekday(agg.date) + '</span>' +
      '<span class="wb-spacer"></span><span class="wb-tip">只读总览 · 明细与原操作在各维度页</span></div>' +
      '<div class="wb-child-head">' + wbAvatar(c) + '<div><b>' + esc(c.name) + '</b>' +
      '<div class="small muted">名册固定顺序 · 不显示累计与排名</div></div></div>' +
      '<div class="wb-child">' + rows + '</div>' +
      '<div class="wb-child-foot"><button type="button" class="btn" data-wb-dim="flower">看积分明细</button></div>';
    wbCrumb(cid, App.state.wbDim || '孩子详情');
    $$('[data-wb-dim]', root).forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.wbDim, d = WB_DIMS.filter(function (x) { return x.k === k; })[0];
        wbDrill(d.r, cid, d.d);
      };
    });
  };

  /* -------- 首页：今日关注 + 图例 + 22 卡 -------- */
  var wbPanelOrigin = null;
  function wbClosePanel(restore) {
    var host = $('#wb-panel-host'); if (host) host.innerHTML = '';
    $$('.focus-cell').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    if (restore && wbPanelOrigin) { try { wbPanelOrigin.focus(); } catch (e) { } }
    wbPanelOrigin = null;
  }
  function wbOpenPanel(btn) {
    var k = btn.dataset.k, was = wbPanelOrigin === btn;
    wbClosePanel(false);
    if (was) return;
    var agg = wbAggregate(S.today()), f = agg.focus.filter(function (x) { return x.k === k; })[0];
    if (!f) return;
    var host = $('#wb-panel-host');
    if (!host) return;
    host.innerHTML = '<section class="focus-panel" role="region" aria-label="' + esc(f.label) + '名单">' +
      '<div class="wb-fhead"><b>' + esc(f.label) + ' · ' + f.list.length + ' 人</b>' +
      '<button type="button" class="wb-fclose" id="wbPanelClose" aria-label="收起' + esc(f.label) + '名单">' +
      '<svg class="ic"><use href="#ic-close"/></svg></button></div>' +
      (f.list.length ? f.list.map(function (x) {
        return '<button type="button" class="wb-frow" data-cid="' + x.child.id + '">' +
          wbAvatar(x.child, 'av-sm') + '<span class="nm">' + esc(x.child.name) + '</span>' +
          '<span class="rs">' + esc(x.why) + '</span><svg class="ic wb-fnext"><use href="#ic-next"/></svg></button>';
      }).join('') : '<div class="wb-empty"><svg class="ic"><use href="#ic-check"/></svg>今天这一项都正常</div>') +
      '</section>';
    btn.setAttribute('aria-expanded', 'true');
    wbPanelOrigin = btn;
    var close = $('#wbPanelClose'); if (close) { close.onclick = function () { wbClosePanel(true); }; close.focus(); }
    $$('.wb-frow', host).forEach(function (b) {
      b.onclick = function () { wbOpenChild(b.dataset.cid, f.label); };
    });
  }

  App.pages.overview = function (root) {
    var agg = wbAggregate(S.today());
    var focus = agg.focus.map(function (f) {
      var n = f.list.length;
      return '<button type="button" class="focus-cell wb-tone-' + (n ? f.tone : 'empty') +
        '" data-k="' + f.k + '" aria-expanded="false" aria-controls="wb-panel-' + f.k + '">' +
        '<svg class="ic"><use href="#' + f.icon + '"/></svg><span class="lb">' + esc(f.label) + '</span>' +
        '<b class="ct">' + n + '</b></button>';
    }).join('');
    var legend = function (items) {
      return items.map(function (x) {
        return '<span class="wb-lg"><svg class="ic"><use href="#' + x.i + '"/></svg><span>' + x.n + '</span></span>';
      }).join('');
    };
    var cards = agg.cards.map(function (row) {
      return '<div class="kid-card" role="button" tabindex="0" data-cid="' + row.child.id + '"' +
        ' aria-label="' + esc(row.child.name + '，' + wbCardAria(row)) + '">' +
        '<div class="wb-card-top">' + wbAvatar(row.child) + '<span class="wb-name">' + esc(row.child.name) + '</span></div>' +
        '<div class="wb-infos">' + WB_DIMS.slice(0, 4).map(function (d) {
          return wbInfoHTML(row.slots[d.k], d.k, row.child.id);
        }).join('') + '</div>' +
        '<div class="wb-slots">' + WB_DIMS.slice(4).map(function (d) {
          return wbSlotHTML(row.slots[d.k], d.k, row.child.id);
        }).join('') + '</div></div>';
    }).join('');

    var legendHTML = '<div class="wb-legend" aria-label="槽位图例">' +
      '<div class="wb-lg-group">' + legend([
        { i: 'ic-check', n: '出勤' }, { i: 'ic-mood', n: '心情' }, { i: 'ic-flower', n: '积分' }, { i: 'ic-broom', n: '值日' }
      ]) + '</div><div class="wb-lg-group">' + legend([
        { i: 'ic-shield', n: '健康' }, { i: 'ic-timer', n: '待服药' }, { i: 'ic-sun', n: '在园动态' }, { i: 'ic-pencil', n: '观察' }
      ]) + '</div></div>';
    root.innerHTML = '<div class="wb-head"><h1>全班状态</h1>' +
      '<span class="wb-date">' + U.cnDate(agg.date) + ' ' + U.weekday(agg.date) + ' · ' + esc(S.db.meta.className) + ' · ' + agg.cards.length + ' 人</span>' +
      '<span class="wb-spacer"></span>' + legendHTML + (App.role === 'classroom' ? '' : viewSwitchHTML()) + '</div>' +
      '<div class="wb-focus-wrap">' +
      '<div class="wb-ticket"><div class="focus-bar" role="group" aria-label="今日关注">' + focus + '</div></div>' +
      '<div id="wb-panel-host"></div></div>' +
      '<div class="kid-grid" id="kidGrid">' + cards + '</div>';

    $$('.focus-cell', root).forEach(function (b) { b.onclick = function () { wbOpenPanel(b); }; });
    if (App.role !== 'classroom') bindViewSwitch(root);
    var grid = $('#kidGrid');
    grid.onclick = function (e) {
      var card = e.target.closest ? e.target.closest('.kid-card') : null; if (!card) return;
      var slot = e.target.closest ? e.target.closest('.wb-slot, .wb-info') : null;
      if (slot) {
        var k = slot.dataset.dim, d = WB_DIMS.filter(function (x) { return x.k === k; })[0];
        if (d) wbDrill(d.r, card.dataset.cid, d.d);
      } else wbOpenChild(card.dataset.cid, '孩子详情');
    };
    grid.onkeydown = function (e) {
      var card = e.target.closest ? e.target.closest('.kid-card') : null;
      if (card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); wbOpenChild(card.dataset.cid, '孩子详情'); }
    };
    if (!App._wbKeyBound) {
      App._wbKeyBound = 1;
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        if ($('#modalRoot') && $('#modalRoot').children.length) return;
        if ($('#wb-panel-host') && $('#wb-panel-host').children.length) { e.preventDefault(); wbClosePanel(true); return; }
        if (App.route === 'kidwall' && App.role !== 'classroom') {
          e.preventDefault(); App.state.view = 'teacher'; App.go('overview'); return;
        }
        if (App.route !== 'overview' && $('#view') && $('.wb-crumb', $('#view'))) { e.preventDefault(); wbReturn(); }
      });
    }
  };

  /* =========================================================
     幼儿视图（零文字脸墙）+ 积分明细（替代红花树）
     依据 .workbuddy/preschool-view-design.md §0–§2 / §5
     ========================================================= */
  var KW_GLYPHS = ['ic-star', 'ic-sun', 'ic-flower', 'ic-heart', 'ic-moon',
    'ic-cloud', 'ic-leaf', 'ic-sprout', 'ic-tree', 'ic-crown'];
  var FACE_SAD = '<circle cx="12" cy="12" r="9.3"/>' +
    '<circle cx="9.2" cy="9.9" r="1" fill="currentColor" stroke="none"/>' +
    '<circle cx="14.8" cy="9.9" r="1" fill="currentColor" stroke="none"/>' +
    '<path d="M8.4 15.4c1-1.9 2.3-2.8 3.6-2.8s2.6.9 3.6 2.8"/>';
  var FACE_BLANK = '<circle cx="12" cy="12" r="9.3" stroke-dasharray="2 2"/>';

  /** 取 Remix sprite 的路径本体：线描身份牌与徽章同族，零新素材。 */
  function kwIconHTML(id, outline) {
    var host = document.getElementById('__remixSprite');
    var sym = host ? host.querySelector('symbol[id="' + id + '"]') : null;
    var inner = sym ? sym.innerHTML : '';
    if (!inner) return '<svg class="kw-ico" aria-hidden="true"><use href="#' + id + '"/></svg>';
    return '<svg class="kw-ico" viewBox="0 0 24 24" aria-hidden="true" ' +
      (outline
        ? 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'
        : 'fill="currentColor"') + '>' + inner + '</svg>';
  }
  /** 有照片用照片；无照片用「底色 + 固定图形」身份牌（色×形不撞），不用首字当身份物。 */
  function kwAvatar(c, idx, cls) {
    var src = S.img(c.photo);
    // 桌面壳的 CSP 会剥离 HTML 里的 style 属性，故用 data-bg + CSSOM 补设（见 kidwall 渲染后）
    return '<span class="kw-face ' + (cls || '') + '" data-bg="' + esc(c.color || '#C97C7E') + '">' +
      (src ? '<img src="' + esc(src) + '" alt="">' : kwIconHTML(KW_GLYPHS[idx % KW_GLYPHS.length], true)) +
      '</span>';
  }

  function kwMoodHTML(row) {
    var s = row.slots.mood;
    var face, tone;
    if (s.hollow) { face = FACE_BLANK; tone = 'm-none'; }
    else if (s.tone === 'danger') { face = FACE_CRY; tone = 'm-cry'; }
    else if (s.tone === 'warn') { face = FACE_SAD; tone = 'm-sad'; }
    else { face = FACE_SMILE; tone = 'm-happy'; }
    return '<span class="kw-mood ' + tone + '" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + face + '</svg></span>';
  }
  function kwFlowerHTML(cid) {
    var got = S.todayCount(cid) > 0;
    return '<span class="kw-badge b-flower' + (got ? '' : ' is-hollow') + '" aria-hidden="true">' +
      kwIconHTML('ic-flower', !got) +
      (got ? '<svg class="kw-spark" viewBox="0 0 24 24" aria-hidden="true">' + SPARK_PATH + '</svg>' : '') +
      '</span>';
  }
  function kwDutyHTML(slot) {
    if (slot.dot) return '<span class="kw-badge is-empty" aria-hidden="true"></span>';
    var done = slot.tone === 'success';
    return '<span class="kw-badge b-duty ' + (done ? 'is-done' : 'is-pending') + '" aria-hidden="true">' +
      kwIconHTML('ic-broom', false) +
      (done ? '<svg class="kw-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7" ' +
        'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '') +
      '</span>';
  }
  function kwAttHTML(slot) {
    if (slot.tone === 'danger') return '<span class="kw-badge b-att is-leave" aria-hidden="true">' + kwIconHTML('ic-close', false) + '</span>';
    if (slot.tone === 'warn') return '<span class="kw-badge b-att is-late" aria-hidden="true">' + kwIconHTML('ic-clock', false) + '</span>';
    // 未点名按「到园」处理：点名是老师动作，不是孩子状态
    return '<span class="kw-badge b-att is-ok" aria-hidden="true">' + kwIconHTML('ic-check', false) + '</span>';
  }
  function kwAria(row) {
    var c = row.child, s = row.slots;
    var mood = s.mood.hollow ? '还没记心情' : s.mood.tone === 'danger' ? '心情想哭'
      : s.mood.tone === 'warn' ? '心情低落' : '心情不错';
    var flower = S.todayCount(c.id) > 0 ? '今天有花' : '今天还没有花';
    var duty = s.duty.dot ? '没有值日' : s.duty.tone === 'success' ? '值日做完了' : '值日还没做完';
    var att = s.att.tone === 'danger' ? '今天没来' : s.att.tone === 'warn' ? '今天迟到了' : '到园了';
    return c.name + '，' + mood + '，' + flower + '，' + duty + '，' + att;
  }
  function kwSpeech(row) {
    var c = row.child, s = row.slots;
    var mood = s.mood.hollow ? '还没记心情' : s.mood.tone === 'danger' ? '想哭'
      : s.mood.tone === 'warn' ? '有点难过' : '很开心';
    var flower = S.todayCount(c.id) > 0 ? '今天有花' : '今天还没有花';
    var duty = s.duty.dot ? '今天没有值日' : s.duty.tone === 'success' ? '值日做完了' : '值日还没做完';
    var att = s.att.tone === 'danger' ? '今天没来' : s.att.tone === 'warn' ? '今天迟到啦' : '到园啦';
    return c.name + '，' + mood + '，' + flower + '，' + duty + '，' + att;
  }
  function viewSwitchHTML() {
    var kid = App.state.view === 'kid';
    return '<div class="kw-switch" role="group" aria-label="切换视图">' +
      '<button type="button" data-view="teacher" aria-pressed="' + (kid ? 'false' : 'true') + '">老师看</button>' +
      '<button type="button" data-view="kid" aria-pressed="' + (kid ? 'true' : 'false') + '">小朋友看</button></div>';
  }
  function bindViewSwitch(root) {
    $$('.kw-switch button', root).forEach(function (b) {
      b.onclick = function () {
        App.state.view = b.dataset.view;
        App.go(b.dataset.view === 'kid' ? 'kidwall' : 'overview');
      };
    });
  }
  /** 点卡片只庆祝 + 播报：不下钻、不写入；无语音引擎时用 aria-live 文本兜底，不静默。 */
  function kwCelebrate(card, row) {
    var badge = $('.kw-mood', card);
    if (badge) { badge.classList.remove('pop'); void badge.offsetWidth; badge.classList.add('pop'); }
    var text = kwSpeech(row);
    App._lastSpeech = text;
    var live = $('.kw-live', $('#view'));
    if (live) live.textContent = text;
    if (window.ClassroomMode && typeof ClassroomMode.speak === 'function' && 'speechSynthesis' in window) {
      try { ClassroomMode.speak(text); } catch (e) { /* aria-live 已兜底，不影响孩子点按 */ }
    }
  }

  App.pages.kidwall = function (root) {
    var agg = wbAggregate(S.today());
    var teacher = App.role !== 'classroom';
    var top = '<div class="kw-top">' +
      '<span class="kw-mark" aria-hidden="true"><svg class="ic"><use href="#ic-flowerBig"/></svg></span>' +
      (teacher ? viewSwitchHTML() : '') + '</div>';
    var cards = agg.cards.map(function (row, i) {
      var c = row.child, leave = row.slots.att.tone === 'danger';
      return '<div class="kw-card' + (leave ? ' is-leave' : '') + '" role="button" tabindex="0" data-cid="' + c.id +
        '" data-idx="' + i + '" aria-label="' + esc(kwAria(row)) + '">' +
        '<span class="kw-face-wrap">' + kwAvatar(c, i) + kwMoodHTML(row) + '</span>' +
        '<span class="kw-name">' + esc(c.name) + '</span>' +
        '<span class="kw-badges">' + kwFlowerHTML(c.id) + kwDutyHTML(row.slots.duty) + kwAttHTML(row.slots.att) + '</span>' +
        '</div>';
    }).join('');
    root.innerHTML = '<div class="kw-shell">' + top +
      '<div class="kw-grid" id="kwGrid">' + cards + '</div>' +
      '<div class="kw-live" aria-live="polite"></div></div>';
    // 桌面壳 CSP 剥离 HTML style 属性：用 CSSOM API 补设身份牌底色（CSSOM 设置不受 CSP 限制）
    root.querySelectorAll('.kw-face[data-bg]').forEach(function (el) {
      el.style.background = el.getAttribute('data-bg');
    });
    if (teacher) bindViewSwitch(root);
    var grid = $('#kwGrid');
    function kidAt(el) {
      var card = el && el.closest ? el.closest('.kw-card') : null;
      if (!card) return null;
      return agg.cards[+card.dataset.idx] || null;
    }
    grid.onclick = function (e) {
      var row = kidAt(e.target); if (!row) return;
      kwCelebrate(e.target.closest('.kw-card'), row);
    };
    grid.onkeydown = function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var row = kidAt(e.target); if (!row) return;
      e.preventDefault(); kwCelebrate(e.target.closest('.kw-card'), row);
    };
  };

  /* ---------------- 积分明细：名册序 22 行，无 sort / 无名次 / 无 Top3 ---------------- */
  App.pages.score = function (root) {
    var kids = kidsOfGrade(App.grade);
    var zero = {};
    S.zeroAlert(3).forEach(function (z) { zero[z.child.id] = 1; });
    root.innerHTML = '<div class="score-wrap">' +
      pageHead('积分明细', U.cnDate(S.today()) + ' ' + U.weekday(S.today()) + ' · ' + kids.length +
        ' 人 · 名册顺序，不排名',
        '<button class="btn' + (App.batch ? ' gold' : '') + '" id="scoreBatch" type="button">' +
        '<svg class="ic"><use href="#ic-group"/></svg>' + (App.batch ? '退出批量' : '批量给花') + '</button>') +
      '<div id="scoreGiveBar"></div>' +
      '<div class="score-table" role="table" aria-label="积分明细">' +
      '<div class="score-row score-colhead" role="row">' +
      '<span role="columnheader">头像</span><span role="columnheader">姓名</span>' +
      '<span role="columnheader" class="num">小红花</span><span role="columnheader" class="num">大红花</span>' +
      '<span role="columnheader" class="num">今日</span><span role="columnheader">最近记录</span>' +
      '<span role="columnheader">撤销</span><span role="columnheader">给花</span></div>' +
      '<div id="scoreRows"></div></div></div>';

    function render() {
      var rows = $('#scoreRows'); if (!rows) return;
      rows.innerHTML = kids.map(function (c, i) {
        var ls = S.ledgerOf(c.id), last = ls.length ? ls[ls.length - 1] : null;
        var today = S.todayCount(c.id);
        return '<div class="score-row" role="row" data-cid="' + c.id + '">' +
          '<span class="score-av" role="cell">' + kwAvatar(c, i, 'is-small') +
          (App.batch ? '<input type="checkbox" class="score-sel" data-sel="' + c.id + '" ' +
            (App.sel[c.id] ? 'checked' : '') + ' aria-label="选择 ' + esc(c.name) + '">' : '') + '</span>' +
          '<span class="score-nm" role="cell">' + esc(c.name) +
          (zero[c.id] ? '<span class="score-zero">3 天没夸</span>' : '') + '</span>' +
          '<span class="score-stats" role="cell">' +
          '<span class="score-num num" title="累计小红花">' + S.balance(c.id) + '</span>' +
          '<span class="score-big num" title="已合成大红花"><img src="assets/bloom.svg" class="score-bloom" alt="大红花">' + S.bigOf(c.id) + '</span>' +
          '<span class="score-today num" title="今天获得">' + (today ? '+' + today : '—') + '</span>' +
          '</span>' +
          '<span class="score-why" role="cell" title="' + esc(last ? (last.reason || '表现好') : '') + '">' +
          esc(last ? (last.reason || '表现好') : '—') + '</span>' +
          '<span class="score-actions" role="cell">' +
          '<button type="button" class="score-undo" data-undo="' + c.id +
          '" ' + (last ? '' : 'disabled title="还没有可撤销的记录"') +
          ' aria-label="撤销 ' + esc(c.name) + ' 的最近一笔红花"><svg class="ic"><use href="#ic-undo"/></svg></button>' +
          '<button type="button" class="btn primary score-give" data-give="' + c.id +
          '" aria-label="给 ' + esc(c.name) + ' 加一朵小红花">+1</button></span></div>';
      }).join('');

      $$('[data-give]', rows).forEach(function (b) {
        b.onclick = function () { tapGive(S.child(b.dataset.give), b, render); };
      });
      $$('[data-undo]', rows).forEach(function (b) {
        b.onclick = function () {
          var ls = S.ledgerOf(b.dataset.undo); if (!ls.length) return;
          if (S.voidEntry(ls[ls.length - 1].id)) { U.toast('已撤销，红花已退回', 'ok'); render(); }
          else U.toast('这笔记录已处理，数据未改动', 'bad');
        };
      });
      $$('[data-sel]', rows).forEach(function (b) {
        b.onchange = function () {
          if (b.checked) App.sel[b.dataset.sel] = 1; else delete App.sel[b.dataset.sel];
          renderBar();
        };
      });
      renderBar();
    }
    function renderBar() {
      var el = $('#scoreGiveBar'); if (!el) return;
      if (!App.batch) { el.innerHTML = ''; return; }
      var ids = Object.keys(App.sel);
      var tags = S.db.tags.filter(function (t) {
        return App.grade === 'all' || (t.grades || []).indexOf(S.curLevel()) >= 0;
      });
      el.innerHTML = '<div class="give-bar score-bar">' +
        '<div class="who"><svg class="ic" style="color:var(--gold)"><use href="#ic-flower"/></svg>' +
        (ids.length ? '已选 ' + ids.length + ' 人' : '勾选小朋友，选一个理由，各 +1 朵') + '</div>' +
        '<div class="tags">' + tags.slice(0, 8).map(function (t) {
          return '<button class="tagpick" type="button" data-t="' + t.id + '" style="color:' + esc(t.color || '') + '">' +
            '<svg class="ic"><use href="#ic-' + esc(t.icon || 'star') + '"/></svg>' + esc(t.name) + '</button>';
        }).join('') + '</div><div class="spacer"></div>' +
        '<button class="btn ghost" type="button" id="scoreCancel">清空</button>' +
        '<button class="btn primary" type="button" id="scoreGo"' + (ids.length ? '' : ' disabled') +
        '>给 ' + ids.length + ' 人各 +1</button></div>';
      $$('[data-t]', el).forEach(function (b) {
        b.onclick = function () { b.classList.toggle('on'); };
      });
      var cc = $('#scoreCancel', el);
      if (cc) cc.onclick = function () { App.sel = {}; render(); };
      var gg = $('#scoreGo', el);
      if (gg) gg.onclick = function () {
        if (!ids.length) return;
        var tg = $$('[data-t].on', el).map(function (b) { return b.dataset.t; });
        var reason = tg.length ? tg.map(function (t) { return S.tagName(t); }).join('、') : '表现好';
        give(ids, 1, reason, tg, function () { App.sel = {}; App.batch = false; render(); });
      };
    }
    $('#scoreBatch').onclick = function () {
      App.batch = !App.batch; App.sel = {};
      var b = $('#scoreBatch');
      b.classList.toggle('gold', App.batch);
      b.innerHTML = '<svg class="ic"><use href="#ic-group"/></svg>' + (App.batch ? '退出批量' : '批量给花');
      render();
    };
    render();
  };

  /* ---------------- 启动 ----------------
     由 roles.js 统一接管（先判断端与登录，再渲染），
     避免教师端在未登录时就先把数据渲染出来。 */
})();
