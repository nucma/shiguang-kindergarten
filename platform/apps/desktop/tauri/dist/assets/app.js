/* =========================================================
   app.js · 应用框架 + 今日工作台 / 幼儿视图 / 积分明细
   ========================================================= */
(function () {
  var S = Store, U = UI, esc = UI.esc, $ = UI.$, $$ = UI.$$;
  /* 全端唯一版本号：侧栏、关于页、更新检测都读这一处，别再散落写死 */
  var APP_VERSION = 'v2.0.11';
  window.APP_VERSION = APP_VERSION;
  var App = {
    VERSION: APP_VERSION,
    route: 'data',
    grade: 'all',
    batch: false,
    sel: {},
    state: {},
    pages: {},
    lastTap: {},
    /* 后台与设置合并成「设置中心」：所有旧后台模块（名册 / 大屏展示 / 值日排班 / 记录补录 / 明细 …）
       都收进设置页里的分组页签，导航栏只留一个入口，原页面仍可按路由直达，功能一个不少。 */
    nav: [
      { sec: '管理中心' },
      { r: 'setting', n: '设置中心', i: 'cog' },
      { sec: '帮助与关于' },
      { r: 'help', n: '使用帮助', i: 'book' },
      /* 公告不是页面，是「帮助与关于」组里与使用帮助/关于同级的一个入口，点开就是那条弹窗 */
      { act: 'ann', n: '公告', i: 'info' },
      { r: 'about', n: '关于拾光', i: 'info' }
    ]
  };
  window.App = App;

  /* ---- 应用元信息 + 轻量运行日志（本地 localStorage） ---- */
  App.VERSION = APP_VERSION;
  App.BUILD_DATE = '2026-12-22';
  /* v2.0.2：修复桌面外壳下教室大屏标题栏/设备胶囊遮挡首行与矮窗裁切 */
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
    var meta = S.db.meta || {};
    /* 品牌区固定使用「拾光」软件标识（手捧晨光插画）；
       班级自定义标志仍在主题设置里单独使用，不占用品牌位 */
    var logoHtml = '<img class="bk-logo" src="assets/brand/img/logo-128.png" alt="拾光">';
    var html = '<div class="brand"><span class="logo">' + logoHtml + '</span>' +
      '<div class="brand-text"><b>拾光</b><small>后台 · ' + esc(meta.className || '班级') + '</small></div>' +
      '<button type="button" class="nav-fold" id="navFold" title="收起侧栏" aria-label="收起侧栏"><svg class="ic"><use href="#ic-prev"/></svg></button>' +
      '</div><div id="navAmbient" class="sg-ambient nav-ambient"></div>';
    App.nav.forEach(function (it) {
      if (it.sec) { html += '<div class="nav-sec"><span>' + it.sec + '</span></div>'; return; }
      var _on = !!it.r && App.route === it.r;
      html += '<button class="nav-item' + (_on ? ' on' : '') + '" data-r="' + (it.r || '') + '"' +
        ' data-act="' + (it.act || '') + '"' + (it.act === 'ann' ? ' id="navAnn"' : '') +
        ' aria-current="' + (_on ? 'page' : 'false') + '" aria-label="' + it.n + '" title="' + it.n + '">' +
        '<span class="ic nav-ico" aria-hidden="true"><svg><use href="#ic-' + it.i + '"/></svg></span>' +
        '<span class="nav-label">' + it.n + '</span>' +
        (it.r === 'data' && alertN ? '<span class="dot">' + alertN + '</span>' : '') + '</button>';
    });
    var mode = window.Theme && Theme.resolveMode ? Theme.resolveMode(Theme.get()) : 'light';
    var pinOn = !!(S.pinEnabled && S.pinEnabled());
    html += '<div class="nav-foot"><div class="nav-foot-info"><span class="nav-label">' + esc(S.db.config.term.name) +
      '</span></div>' +
      '<button type="button" class="nav-theme-toggle" id="navThemeToggle" title="' +
      (mode === 'dark' ? '切换日间主题' : '切换夜间主题') + '"><svg class="ic"><use href="#' +
      (mode === 'dark' ? 'ic-sun' : 'ic-moon') + '"/></svg>' +
      '<span class="nav-label">' + (mode === 'dark' ? '切换日间主题' : '切换夜间主题') + '</span></button>' +
      '<div class="foot-links">' +
      '<a href="#" id="themeLinkT"><svg class="ic"><use href="#ic-sticker"/></svg>主题与外观</a>' +
      (pinOn ? '<a href="#" id="logoutT"><svg class="ic"><use href="#ic-logout"/></svg>退出登录</a>' : '') +
      '</div></div>';
    var n = $('#nav'); n.innerHTML = html;
    $$('.nav-item', n).forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.act === 'ann') {
          if (window.Guide) Guide.openAnnounceFast();
          return;
        }
        if (App.route === b.dataset.r) {
          var m = $('#main');
          if (m && m.scrollTo) m.scrollTo({ top: 0, behavior: 'smooth' }); else if (m) m.scrollTop = 0;
          return;
        }
        App.go(b.dataset.r);
      };
    });
    var nt = $('#navThemeToggle', n);
    if (nt && window.Theme) nt.onclick = function () {
      var cur = Theme.resolveMode(Theme.get());
      Theme.save({ mode: cur === 'dark' ? 'light' : 'dark' });
      if (window.UI && UI.toast) UI.toast(cur === 'dark' ? '已切换日间主题' : '已切换夜间主题', 'ok');
    };
    var tl = $('#themeLinkT', n);
    if (tl) tl.onclick = function (e) { e.preventDefault(); App.state.stab = 'theme'; App.go('setting'); };
    var lo = $('#logoutT', n);
    if (lo) lo.onclick = function (e) {
      e.preventDefault();
      if (window.Cloud) { Cloud.signOut(); Cloud.clearRoleSessions(); Cloud.resetLocalChoice(); }
      S.logoutTeacher();
      if (window.Roles) Roles.start('teacher'); else App.go('setting');
    };
    var nf = $('#navFold', n);
    if (nf) nf.onclick = function () { if (window.SG && SG.setNavHidden) SG.setNavHidden(true); };
    /* 后台侧栏已与教室侧栏统一为「白卡选中」样式，不再挂旧版红色滑动竖条 */
    if (_navUnderline && _navUnderline.parentNode) _navUnderline.parentNode.removeChild(_navUnderline);
    if (window.SG && SG.syncResizer) SG.syncResizer();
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

  /* 大屏后台统一「页面顶栏」：把各页 .phead / .wb-head 提升到 #view 之外的独立块，
     与左侧导航、下方滚动内容彻底分层；菜单按钮同时负责侧栏收起/展开。 */
  function clearChrome() {
    var ch = $('#pageChrome');
    if (ch) ch.remove();
    var main = $('#main');
    if (main) main.classList.remove('has-chrome');
    document.body.classList.remove('chrome-on');
  }
  function mountChrome(v) {
    var main = $('#main'); if (!main) return;
    clearChrome();
    /* 关于页自带整块 hero，标题又已经在应用标题栏，不再挂一条重复的页面顶栏；
       侧栏自带的收起按钮（.nav-fold）已经能完成同一件事，这条高度让给内容。 */
    if (App.route === 'about' || App.route === 'help') return;
    var chrome = document.createElement('div');
    chrome.id = 'pageChrome'; chrome.className = 'page-chrome';
    var hid = document.documentElement.classList.contains('nav-hidden');
    chrome.innerHTML = '<button type="button" class="chrome-menu" id="navToggle" title="' +
      (hid ? '展开侧栏' : '收起侧栏') + '（Ctrl+B）" aria-label="' + (hid ? '展开侧栏' : '收起侧栏') + '" aria-expanded="' + (!hid) + '">' +
      '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="17" rx="5.5" fill="currentColor" opacity=".16"/><rect x="4" y="5" width="6.5" height="14" rx="3" fill="currentColor"/><circle cx="15.6" cy="9.2" r="1.35" fill="currentColor"/><rect x="13.2" y="12.4" width="6" height="1.9" rx=".95" fill="currentColor"/><rect x="13.2" y="15.6" width="4" height="1.6" rx=".8" fill="currentColor" opacity=".65"/></svg></button><div class="chrome-head" id="chromeHead"></div>';
    main.insertBefore(chrome, main.firstChild);
    main.classList.add('has-chrome');
    document.body.classList.add('chrome-on');
    var headWrap = chrome.querySelector('#chromeHead');
    var headEl = v.querySelector('.phead, .wb-head');
    if (headEl) {
      headEl.classList.add('in-chrome');
      headWrap.appendChild(headEl);
    } else {
      var cur = null;
      for (var i = 0; i < App.nav.length; i++) if (App.nav[i].r === App.route) { cur = App.nav[i]; break; }
      headWrap.innerHTML = '<div class="phead in-chrome"><div><h1>' + esc(cur ? cur.n : '班级工作台') + '</h1></div></div>';
    }
    var btn = chrome.querySelector('#navToggle');
    if (btn) btn.onclick = function () { if (window.SG && SG.toggleNav) SG.toggleNav(); };
  }
  App.clearChrome = clearChrome;

  function syncHash(r) {
    if (!/(^|\s)role-teacher(\s|$)/.test(document.body.className || '')) return;
    try { history.replaceState(null, '', location.pathname + location.search + '#/teacher/' + r); }
    catch (e) { /* file:// 或受限环境忽略，不影响页面切换 */ }
  }

  /* ---------------- 页面历史（标题栏的 ← → ⌂ 用） ----------------
     只在真正换页时入栈；前进/后退的重放走 replay 分支，不再重复入栈。 */
  var HIST = { stack: [], idx: -1 };
  App.hist = HIST;
  function syncNavBtns() {
    if (window.DesktopShell && DesktopShell.syncNav) DesktopShell.syncNav();
  }
  function pushHist(r) {
    if (HIST.idx >= 0 && HIST.stack[HIST.idx] === r) { syncNavBtns(); return; }
    HIST.stack = HIST.stack.slice(0, HIST.idx + 1);
    HIST.stack.push(r);
    if (HIST.stack.length > 60) HIST.stack.shift();
    HIST.idx = HIST.stack.length - 1;
    syncNavBtns();
  }
  App.back = function () {
    if (HIST.idx <= 0) return false;
    HIST.idx--;
    go(HIST.stack[HIST.idx], true);
    return true;
  };
  App.forward = function () {
    if (HIST.idx >= HIST.stack.length - 1) return false;
    HIST.idx++;
    go(HIST.stack[HIST.idx], true);
    return true;
  };
  App.home = function () {
    var classroom = /(^|\s)role-classroom(\s|$)/.test(document.body.className || '');
    go(classroom ? 'kidwall' : 'data');
  };

  /* 后台已收起的玩法页（都在教室大屏里）：旧书签、旧按钮、老引导跳过来时统一落到「班级数据」 */
  var TEACHER_HIDDEN = { overview: 1, attend: 1, pick: 1, group: 1, gift: 1, countdown: 1, tools: 1 };
  /* 设置中心下挂的后台模块：页面顶部补一条「← 返回设置中心」，功能都在，只是入口收进了设置 */
  var SET_SUB = {
    data: '班级数据', kids: '孩子名册', showcase: '大屏展示', duty: '值日排班',
    absence: '缺勤追踪', health: '晨检与体温', medicine: '服药委托', careBoard: '保育看板',
    observe: '观察速记', daily: '在园动态', score: '小红花明细', help: '使用帮助', about: '关于拾光'
  };
  /* 每个设置子页所属分类，返回设置中心时回到原分类 */
  var SET_SUB_CAT = {
    kids: 'class', showcase: 'class', duty: 'class',
    score: 'score', data: 'score',
    careBoard: 'care', health: 'care', medicine: 'care', absence: 'care', daily: 'care', observe: 'care',
    help: 'help', about: 'help'
  };

  function go(r, replay) {
    if (r === 'tree') r = 'score';          // 历史 hash / 残留调用兜底：不再有空页
    if (!r || !App.pages[r]) r = 'data';
    if (TEACHER_HIDDEN[r] && /(^|\s)role-teacher(\s|$)/.test(document.body.className || '')) r = 'data';
    /* 同一条路由重渲染（比如关于页切「操作日志 / 错误日志」）保留滚动位置：
       否则点一下日志标签就跳回页顶，长页面里根本没法对照后面的记录。 */
    var sameRoute = App.route === r;
    var keepTop = sameRoute ? (($('#main') || {}).scrollTop || 0) : 0;
    if (!replay) pushHist(r);
    /* 礼物屋每次从货架开始：上一次停在哪位小朋友，不能变成下一次的默认画面 */
    if (r === 'kidGift') {
      if (App.route !== 'kidGift') App.state.giftView = { step: 'shelf' };
    } else App.state.giftView = null;
    App.route = r; App.sel = {};
    document.body.dataset.route = r;
    /* 教室端从「关于」点回任意大屏页时撤掉 about-open，避免 max-width 等残留在后续页面 */
    if (r !== 'about' && /(^|\s)role-classroom(\s|$)/.test(document.body.className || '')) document.body.classList.remove('about-open');
    document.body.classList.remove('page-tree');
    renderNav();
    clearChrome();
    /* 换页时收掉上一页还没散场的庆祝礼花，避免动画跟着盖到新页面上 */
    var oldFx = document.querySelectorAll('.sg-fx');
    for (var fi = 0; fi < oldFx.length; fi++) oldFx[fi].remove();
    var v = $('#view'); v.innerHTML = '';
    var fn = App.pages[r] || App.pages.data;
    fn(v);
    /* 教师端：设置中心下挂的后台模块，顶部给一条返回设置中心的面包屑 */
    if (/(^|\s)role-teacher(\s|$)/.test(document.body.className || '') && SET_SUB[r]) {
      var bar = document.createElement('div');
      bar.className = 'set-subbar';
      bar.innerHTML = '<button type="button" class="btn sm ghost" id="setSubBack"><svg class="ic"><use href="#ic-prev"/></svg>返回设置中心</button>' +
        '<span class="set-subbar-t">' + esc(SET_SUB[r]) + '</span>';
      v.insertBefore(bar, v.firstChild);
      var sb = bar.querySelector('#setSubBack');
      if (sb) sb.onclick = function () {
        var cat = SET_SUB_CAT[r];
        if (cat) { App.state.scat = cat; App.state.stab = ''; }
        App.go('setting');
      };
    }
    if (window.UI && UI.enhanceSelects) UI.enhanceSelects(v);
    if (/(^|\s)role-teacher(\s|$)/.test(document.body.className || '')) mountChrome(v);
    if (window.Theme && Theme.apply) Theme.apply();
    if (window.Ambient && Ambient.paint) Ambient.paint();
    syncHash(r);
    var m = $('#main');
    if (keepTop) {
      if (m) m.scrollTop = keepTop;
    } else {
      window.scrollTo(0, 0);
      if (m) m.scrollTop = 0;   // 现在 .main 才是滚动容器
    }
    if (window.SG && window.SG.syncResizer) window.SG.syncResizer();
    if (window.SGStatus && window.SGStatus.sync) window.SGStatus.sync();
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

  /* ---------------- 长按/右键辅助 ----------------
     短按 = onTap；长按 = onLong。
     · 触屏（touch / pen）：按住 520ms 触发，按住期间 .is-pressing 画进度环
     · 鼠标：左键只算短按，长按行为改由右键触发（桌面端不再需要按住不放）
     长按与右键 700ms 内只认一次，避免触屏系统同时派发 contextmenu 时触发两遍。 */
  function press(el, onTap, onLong, ms) {
    var hold = ms || 520;
    var t = null, long = false, x0 = 0, y0 = 0, active = false, mouseHeld = false, lastLongAt = 0;
    function endHold() {
      if (t) { clearTimeout(t); t = null; }
      if (active) { el.classList.remove('is-pressing'); active = false; }
    }
    function fireLong(e) {
      if (Date.now() - lastLongAt < 700) return;
      lastLongAt = Date.now();
      endHold();
      onLong && onLong(e);
    }
    function down(e) {
      if (e.pointerType === 'mouse') {
        if (e.button !== 0) return;
        long = false;
        mouseHeld = true;
        return;
      }
      long = false; x0 = e.clientX || 0; y0 = e.clientY || 0;
      active = true; el.classList.add('is-pressing');
      t = setTimeout(function () {
        t = null; long = true;
        el.classList.remove('is-pressing'); active = false;
        fireLong(e);
      }, hold);
    }
    function up(e) {
      if (mouseHeld) { mouseHeld = false; onTap && onTap(e); return; }
      var wasLong = long;
      endHold();
      if (!wasLong) onTap && onTap(e);
    }
    function move(e) {
      if (!t || e.clientX == null) return;
      if (Math.abs(e.clientX - x0) > 8 || Math.abs(e.clientY - y0) > 8) { endHold(); }
    }
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', endHold);
    el.addEventListener('pointerleave', function () { if (t) endHold(); });
    el.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      e.stopPropagation();
      fireLong(e);
    });
    el.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); down({}); }
    });
    el.addEventListener('keyup', function (e) {
      if (e.key === 'Enter' || e.key === ' ') up({});
    });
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
      if ((delta || 1) > 0 && window.Theme && Theme.celebrate) Theme.celebrate({ type: 'flower' });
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
      if (ids.length === 1) {
        /* 加花时顺手把「离下一朵大红花还差几朵」说清楚，比单纯 +1 更有奔头 */
        var g1 = S.gradeOf(first), rr = (g1 && g1.mergeRatio) || 10;
        var bal = S.balance(first.id), left = rr - (bal % rr);
        U.toast(first.name + ' +' + (delta || 1) + ' 朵 · 共 ' + bal + ' 朵' +
          (left === rr ? '，凑满 ' + rr + ' 朵就有大红花' : '，还差 ' + left + ' 朵合成大红花'), 'ok');
      } else U.toast(ids.length + ' 位小朋友各 +' + (delta || 1) + ' 朵', 'ok');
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
     今日工作台（教师端首页 · 只读）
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
    var wmap = (S.db.ui && S.db.ui.water && S.db.ui.water[date]) || {};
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
      var cups = wmap[id] || 0;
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
    /* 只留一行路径：返回已经在应用标题栏，页面里再放一颗「返回表扬」既占高度又和顶栏重复 */
    var bar = document.createElement('div');
    bar.className = 'wb-crumb wb-crumb-slim';
    bar.innerHTML = '<span class="wb-crumb-path">表扬 › ' + esc(c ? c.name : '') + (dim ? ' › ' + esc(dim) : '') + '</span>';
    v.insertBefore(bar, v.firstChild);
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
    var praiseKids = S.activeChildren().map(function (c) { return { c: c, n: S.todayCount(c.id) }; })
      .filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; });
    var praiseAll = S.activeChildren().slice(0, 8);
    var praiseList = (praiseKids.length ? praiseKids : praiseAll.map(function (c) { return { c: c, n: 0 }; })).slice(0, 8);
    var praiseBar = '<div class="praise-strip" role="region" aria-label="今天的表扬">' +
      '<div class="praise-strip-head"><span class="praise-strip-ico"><svg class="ic"><use href="#ic-redflowerBig"/></svg></span>' +
      '<div><b>今天的表扬</b><small>' + (praiseKids.length ? praiseKids.length + ' 位小朋友今天收到了小红花，点一点再夸夸他们' : '今天还没有人收到小红花，点一位小朋友送出第一朵吧') + '</small></div>' +
      '<button type="button" class="btn sm primary" id="praiseSpeak"><svg class="ic"><use href="#ic-heart"/></svg>夸夸大家</button></div>' +
      '<div class="praise-who">' +
      (praiseList.length ? praiseList.map(function (x) {
        return '<button type="button" class="praise-chip' + (x.n ? ' has' : '') + '" data-praise="' + x.c.id + '" aria-label="给' + esc(x.c.name) + '一朵小红花">' +
          wbAvatar(x.c, 'av-sm') + '<span class="pn">' + esc(x.c.name) + '</span>' +
          (x.n ? '<span class="pc">+' + x.n + '</span>' : '<span class="pc add">+1</span>') + '</button>';
      }).join('') : '<span class="small muted">名册里还没有孩子</span>') + '</div></div>';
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
    root.innerHTML = '<div class="wb-head"><h1>表扬</h1>' +
      '<span class="wb-date">' + U.cnDate(agg.date) + ' ' + U.weekday(agg.date) + ' · ' + esc(S.db.meta.className) + ' · ' + agg.cards.length + ' 人</span>' +
      '<span class="wb-spacer"></span>' + legendHTML + '</div>' +
      praiseBar +
      '<div class="wb-focus-wrap">' +
      '<div class="wb-ticket"><div class="focus-bar" role="group" aria-label="今日关注">' + focus + '</div></div>' +
      '<div id="wb-panel-host"></div></div>' +
      '<div class="kid-grid" id="kidGrid">' + cards + '</div>';

    $$('[data-praise]', root).forEach(function (b) {
      b.onclick = function () {
        App.give(b.dataset.praise, 1, '受到表扬', [], function () { App.go('overview'); });
      };
    });
    var ps = $('#praiseSpeak', root);
    if (ps) ps.onclick = function () {
      if (window.Theme && Theme.celebrate) Theme.celebrate({ type: 'flower' });
      if (window.ClassroomMode && ClassroomMode.speak) ClassroomMode.speak(
        praiseKids.length ? '哇，今天有 ' + praiseKids.length + ' 位小朋友收到了小红花，大家一起为他们鼓掌！' : '小朋友们，今天也要加油哦，老师看好你们！');
      else if (U.toast) U.toast('小朋友们真棒！', 'ok');
    };
    $$('.focus-cell', root).forEach(function (b) { b.onclick = function () { wbOpenPanel(b); }; });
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
    /* 优先用绘本土贴纸图标（自带纸底与配色），孩子看得懂也更有温度；
       没收录的仍回落到 Remix 系统图标，保证任何新图形都不会开天窗 */
    if (window.GlyphIllusHTML) {
      var illus = window.GlyphIllusHTML(id, 'kw-ico kw-ico-illus');
      if (illus) return illus;
    }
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
    /* 没记心情就不渲染那个空心圈：一排排空环看着像没加载完 */
    if (s.hollow) return '';
    if (s.tone === 'danger') { face = FACE_CRY; tone = 'm-cry'; }
    else if (s.tone === 'warn') { face = FACE_SAD; tone = 'm-sad'; }
    else { face = FACE_SMILE; tone = 'm-happy'; }
    return '<span class="kw-mood ' + tone + '" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + face + '</svg></span>';
  }
  function kwFlowerHTML(cid, slot) {
    var got = slot ? slot.tone === 'gold' : S.todayCount(cid) > 0;
    /* 小红花入口始终保留：0 朵显示浅色空心花，方便孩子和老师直接点开表扬面板奖励第一朵 */
    return '<span class="kw-badge b-flower' + (got ? '' : ' is-hollow') + '" aria-hidden="true">' +
      kwIconHTML('ic-flower', false) +
      (got ? '<svg class="kw-spark" viewBox="0 0 24 24" aria-hidden="true">' + SPARK_PATH + '</svg>' : '') +
      '</span>';
  }
  function kwAttHTML(slot) {
    /* 点名角标统一用汉字：到园 / 迟到 / 未点名都显示「签」，请假显示「假」 */
    if (slot.tone === 'danger') return '<span class="kw-badge b-att is-leave kw-att-txt" aria-hidden="true">假</span>';
    if (slot.tone === 'warn') return '<span class="kw-badge b-att is-late kw-att-txt" aria-hidden="true">签</span>';
    if (slot.tone === 'empty') return '<span class="kw-badge b-att is-empty kw-att-txt" aria-hidden="true">签</span>';
    return '<span class="kw-badge b-att is-ok kw-att-txt" aria-hidden="true">签</span>';
  }
  /** 卡片右上角「值日」入口：有值日显示状态色，没值日也保留入口方便直接去值日安排 */
  function kwDutyTextHTML(slot) {
    var has = slot && !slot.dot;
    var cls = has ? (slot.tone === 'success' ? ' is-done' : ' is-pending') : ' is-none';
    return '<span class="kw-duty-txt' + cls + '" aria-hidden="true">值日</span>';
  }
  function kwAria(row) {
    var c = row.child, s = row.slots;
    var mood = s.mood.hollow ? '还没记心情' : s.mood.tone === 'danger' ? '心情想哭'
      : s.mood.tone === 'warn' ? '心情低落' : '心情不错';
    var flowerN = S.todayCount(c.id) || 0;
    var balN = Math.max(0, S.balance(c.id) || 0);
    var ratio = (S.curGrade() && S.curGrade().mergeRatio) || 10;
    var bigN = Math.floor(balN / ratio), smallN = balN % ratio;
    var flower = '今天有 ' + flowerN + ' 朵小红花' +
      (bigN ? '，累计 ' + bigN + ' 朵大红花' + (smallN ? '和 ' + smallN + ' 朵小红花' : '') : '');
    var duty = s.duty.dot ? '没有值日' : s.duty.tone === 'success' ? '值日做完了' : '值日还没做完';
    var att = s.att.tone === 'danger' ? '今天没来' : s.att.tone === 'warn' ? '今天迟到了'
      : s.att.tone === 'empty' ? '还没点名' : '到园了';
    var water = '';
    var health = s.health.tone === 'danger' ? '晨检异常' : s.health.tone === 'dot' ? '晨检正常' : '还没晨检';
    return c.name + '，' + mood + '，' + flower + '，' + duty + '，' + att + '，' + health;
  }
  /** 幼儿播报：只挑 1-2 件好事；不出现数字/「没」/「异常·发烧」，负面温柔带过。段间用 ｜ 分隔。 */
  function kwSpeech(row) {
    var c = row.child, s = row.slots;
    var good = [], soft = [];
    if (S.todayCount(c.id) > 0) good.push('小红花已经等你啦');
    if (!s.duty.dot && s.duty.tone === 'success') good.push('小任务做好啦，真能干');
    if (!s.mood.hollow && s.mood.tone !== 'warn' && s.mood.tone !== 'danger') good.push('今天的笑脸亮亮的');
    if (s.att.tone === 'danger') soft.push('今天在家休息，我们等你回来');
    if (s.att.tone === 'warn') soft.push('你来啦，刚好一起玩');
    if (s.mood.tone === 'danger') soft.push('有点难过，老师陪着你');
    if (!(S.todayCount(c.id) > 0)) soft.push('今天的小红花在等你哦');
    if (!s.duty.dot && s.duty.tone !== 'success') soft.push('小任务还在等你，做完就更棒啦');
    if (s.health && s.health.tone === 'danger') soft.push('今天要多喝温水，好好休息哦');
    var parts = good.length ? good.slice(0, 2) : (soft.length ? soft.slice(0, 1) : ['你来啦，我们等得好开心']);
    return c.name + '，' + parts.join('｜');
  }
  /** 点卡片只庆祝 + 播报：不下钻、不写入；无语音引擎时用 aria-live 文本兜底，不静默。 */
  function kwCelebrate(card, row) {
    var badge = $('.kw-mood', card);
    if (badge) { badge.classList.remove('pop'); void badge.offsetWidth; badge.classList.add('pop'); }
    if (card) {
      card.classList.remove('is-celebrating'); void card.offsetWidth; card.classList.add('is-celebrating');
      clearTimeout(card._celebrateTimer);
      card._celebrateTimer = setTimeout(function () { card.classList.remove('is-celebrating'); }, 900);
    }
    if (window.Theme && Theme.celebrate) {
      var rc = card ? card.getBoundingClientRect() : null;
      Theme.celebrate({ type: 'flower', x: rc ? rc.left + rc.width / 2 : null, y: rc ? rc.top + rc.height * 0.4 : null });
    }
    var text = kwSpeech(row);
    var spoken = '哇，' + text + '！';
    App._lastSpeech = spoken.replace(/｜/g, '，');
    var live = $('.kw-live', $('#view'));
    if (live) live.textContent = spoken.replace(/｜/g, '，');
    if (window.ClassroomMode && typeof ClassroomMode.speak === 'function' && 'speechSynthesis' in window) {
      try { ClassroomMode.speak(spoken, { mood: 'cheer' }); } catch (e) { /* aria-live 已兜底，不影响孩子点按 */ }
    }
  }

/* =========================================================
     大屏总览（送花 / 表扬 / 点名 合成一页，直接在卡片上操作）
       · 点卡片          → 送花：庆祝动效 + 语音播报
       · 点左上角到园章  → 点名：到园 / 取消到园（请假不动）
       · 点右下角小红花  → 表扬：弹出今天的表扬明细，可再奖励一朵
       · 右键卡片        → 编辑 / 删除（classroom-mode.js 接管）
       · 按住卡片拖动    → 调整位置（classroom-mode.js 接管）
     底部一条「今天的表扬」横带，点谁就开谁的表扬明细。
     ========================================================= */
  App.pages.kidwall = function (root) {
    var agg = null;

    function idxOf(cid) {
      for (var i = 0; i < agg.cards.length; i++) if (agg.cards[i].child.id === cid) return i;
      return 0;
    }
    function todayRows(cid) {
      return S.ledgerOf(cid).filter(function (l) {
        return l.delta > 0 && (l.at || '').slice(0, 10) === S.today();
      });
    }
    function reasonsOf(cid) {
      var seen = {}, out = [];
      todayRows(cid).forEach(function (l) {
        var r = (l.reason || '表现好').replace(/（\d{1,2}:\d{2}）\s*$/, '');
        if (!seen[r]) { seen[r] = 1; out.push(r); }
      });
      return out;
    }
    function statHTML() {
      var list = agg ? agg.cards : [];
      var ok = 0, flower = 0;
      list.forEach(function (r) {
        var a = S.attOne(r.child.id, S.today());
        if (a && (a.status === 'ok' || a.status === 'late')) ok++;
        flower += S.todayCount(r.child.id) || 0;
      });
      return '<span class="kw-stat" role="status">到园 <b>' + ok + '</b>/' + list.length +
        ' · 今天 <b>' + flower + '</b> 朵</span>';
    }
    function refreshStat() {
      var st = $('.kw-stat', root);
      if (st) st.outerHTML = statHTML();
    }
    function stripHTML() {
      var list = agg.cards.filter(function (r) { return (S.todayCount(r.child.id) || 0) > 0; })
        .map(function (r) { return { r: r, n: S.todayCount(r.child.id) || 0 }; })
        .sort(function (a, b) { return b.n - a.n; });
      if (!list.length) return '<div class="kw-strip-empty">今天还没有人收到小红花，点一位小朋友送出第一朵吧</div>';
      /* v2.0.10：不再写死「最多显示 14 个 + N」。全部渲染出来，由 CSS 按窗口宽度自动换行，
         窄了折成两行、宽了一行铺开，窗口尺寸变化时即时跟随 */
      return list.map(function (x) {
        return '<button type="button" class="kw-strip-kid" data-cid="' + x.r.child.id + '" title="' + esc(x.r.child.name) + '">' +
          kwAvatar(x.r.child, idxOf(x.r.child.id), 'sm') +
          '<span class="kw-strip-n">' + x.n + '</span></button>';
      }).join('');
    }
    function cardHTML(row, i) {
      var c = row.child, leave = row.slots.att.tone === 'danger';
      var got = S.todayCount(c.id) || 0;
      var attRec = S.attOne(c.id, S.today());
      var came = !leave && !!(attRec && (attRec.status === 'ok' || attRec.status === 'late'));
      var attTip = leave ? c.name + ' 今天请假' : (came ? '已到园 · 点一下取消' : '还没点名 · 点一下到园');
      var flowerTip = got > 0 ? '今天 ' + got + ' 朵小红花 · 点击奖励一朵' : '今天还没有小红花 · 点击奖励一朵';
      var dutySlot = row.slots.duty;
      var dutyCls = dutySlot.dot ? ' is-none' : (dutySlot.tone === 'success' ? ' is-done' : ' is-pending');
      var dutyTip = dutySlot.dot ? '去值日安排' : (dutySlot.tone === 'success' ? '值日做完了 · 去值日安排' : '今天值日 · 去值日安排');
      return '<div class="kw-card' + (leave ? ' is-leave' : '') + (came ? ' is-came' : ' is-absent') +
        '" role="button" tabindex="0" data-cid="' + c.id + '" data-idx="' + i + '" aria-label="' + esc(kwAria(row)) + '">' +
        '<button type="button" class="kw-corner kw-c-tl kw-att' + (leave ? ' is-off' : '') + '" data-att title="' + esc(attTip) + '" aria-label="' + esc(attTip) + '">' +
        kwAttHTML(row.slots.att) + '</button>' +
        '<button type="button" class="kw-corner kw-c-tr kw-duty-link' + dutyCls + '" data-duty title="' + esc(dutyTip) + '" aria-label="' + esc(dutyTip) + '">' +
        kwDutyTextHTML(dutySlot) + '</button>' +
        '<span class="kw-corner kw-c-br" role="button" tabindex="0" title="' + esc(flowerTip) + '" aria-label="' + esc(flowerTip) + '">' +
        kwFlowerHTML(c.id, row.slots.flower) +
        '<span class="kw-cnt' + (got ? '' : ' is-zero') + '" title="今天 ' + got + ' 朵小红花">' + got + '</span></span>' +
        '<span class="kw-face-wrap">' + kwAvatar(c, i) + '</span>' +
        '<span class="kw-name">' + esc(c.name) + '</span>' +
        '<span class="kw-flv-row">' + flowerCountHTML(Math.max(0, S.balance(c.id) || 0), 'kw-flv', true) + '</span>' +
        '</div>';
    }
    function paintBg() {
      root.querySelectorAll('.kw-face[data-bg]').forEach(function (el) {
        el.style.background = el.getAttribute('data-bg');
      });
    }
    function paint() {
      agg = wbAggregate(S.today());
      root.innerHTML = '<div class="kw-shell">' +
        '<div class="kw-top">' +
        '<span class="kw-mark" aria-hidden="true"><svg class="ic"><use href="#ic-redflowerBig"/></svg></span>' +
        '<span class="kw-hint">点右下角红花直接奖励 · 点左上角点名 · 点右上角值日 · 拖动可换位置</span>' +
        statHTML() + '</div>' +
        '<div class="kw-grid" id="kwGrid">' + agg.cards.map(cardHTML).join('') + '</div>' +
        '<div class="kw-strip" id="kwStrip" aria-label="今天的表扬">' +
        '<span class="kw-strip-t">今天的表扬</span>' + stripHTML() + '</div>' +
        '<div class="kw-psheet" id="kwPsheet" hidden></div>' +
        '<div class="kw-live" aria-live="polite"></div></div>';
      paintBg();
      bindGrid();
      bindStrip();
    }
    function closePsheet() {
      var sh = $('#kwPsheet', root);
      if (!sh) return;
      sh.hidden = true; sh.innerHTML = '';
      document.body.classList.remove('kw-psheet-open');
    }
    function openPsheet(cid) {
      var c = S.child(cid);
      var sh = $('#kwPsheet', root);
      if (!c || !sh) return;
      var rs = reasonsOf(cid), n = S.todayCount(cid) || 0;
      sh.innerHTML = '<div class="kw-psheet-card" role="dialog" aria-label="' + esc(c.name) + '的表扬">' +
        '<button type="button" class="kw-psheet-x" data-x aria-label="关闭"><svg class="ic"><use href="#ic-close"/></svg></button>' +
        '<div class="kw-psheet-hd">' + kwAvatar(c, idxOf(cid), 'sm') +
        '<div><b>' + esc(c.name) + '</b><span class="kw-psheet-sub">今天 ' + n + ' 朵小红花</span></div></div>' +
        (rs.length ? '<div class="kw-psheet-tags">' + rs.slice(0, 8).map(function (r) {
          return '<span class="kw-psheet-tag">' + esc(r) + '</span>';
        }).join('') + '</div>' : '<div class="kw-psheet-empty">今天还没有记录，点下面的按钮送第一朵</div>') +
        '<div class="kw-psheet-f"><button type="button" class="btn sm ghost" data-x>关闭</button>' +
        '<button type="button" class="btn sm primary" data-give><svg class="ic"><use href="#ic-flower"/></svg>奖励一朵</button></div></div>';
      sh.hidden = false;
      document.body.classList.add('kw-psheet-open');
      paintBg();
      $$('[data-x]', sh).forEach(function (b) { b.onclick = closePsheet; });
      var g = $('[data-give]', sh);
      if (g) g.onclick = function () {
        App.give(cid, 1, '表扬奖励', [], function () {
          closePsheet();
          paint();
          var rc = $('.kw-card[data-cid="' + cid + '"]', root);
          if (rc) {
            rc.classList.remove('is-celebrating'); void rc.offsetWidth; rc.classList.add('is-celebrating');
            if (window.Theme && Theme.celebrate) {
              var r2 = rc.getBoundingClientRect();
              Theme.celebrate({ type: 'flower', x: r2.left + r2.width / 2, y: r2.top + r2.height * 0.4 });
            }
          }
          kidSpeak(c.name + '，奖励一朵小红花！');
        });
      };
    }
    function goDuty() {
      closePsheet();
      if (window.ClassroomMode && ClassroomMode.closeLayer) ClassroomMode.closeLayer();
      var tab = document.querySelector('.ctabs button[data-r="duty"]');
      if (tab) { tab.click(); return; }
      if (App && App.go) App.go('duty');
    }
    /* 点卡片右下角红花：直接奖励 1 朵，不再弹表扬面板二次确认 */
    function rewardOne(card, row) {
      var cid = row.child.id, c = row.child;
      App.give(cid, 1, '表扬奖励', [], function () {
        paint();
        var rc = $('.kw-card[data-cid="' + cid + '"]', root);
        if (rc) {
          rc.classList.remove('is-celebrating'); void rc.offsetWidth; rc.classList.add('is-celebrating');
          clearTimeout(rc._celebrateTimer);
          rc._celebrateTimer = setTimeout(function () { rc.classList.remove('is-celebrating'); }, 900);
          if (window.Theme && Theme.celebrate) {
            var r2 = rc.getBoundingClientRect();
            Theme.celebrate({ type: 'flower', x: r2.left + r2.width / 2, y: r2.top + r2.height * 0.4 });
          }
        }
        kidSpeak(c.name + '，奖励一朵小红花！');
      });
    }
    /* 点名：直接点卡片左上角的到园章，到园 ↔ 取消到园；请假的孩子不在这里改 */
    function toggleAtt(card, row) {
      var c = row.child;
      var old = S.attOne(c.id, S.today());
      if (old && old.status === 'leave') { kidSpeak(c.name + '，今天在家休息呢'); return; }
      if (old && old.status === 'ok') {
        S.delAtt(c.id, S.today());
        S.logOp('大屏取消到园 · ' + c.name);
        card.classList.remove('is-came');
        card.classList.add('is-absent');
        var b0 = $('.kw-att', card);
        if (b0) {
          b0.innerHTML = kwAttHTML({ tone: 'empty' });
          b0.title = '还没点名 · 点一下到园';
          b0.setAttribute('aria-label', '还没点名 · 点一下到园');
        }
        kidSpeak(c.name + '，先算没到，等一下再点哦');
        refreshStat();
        return;
      }
      S.setAtt(c.id, S.today(), { status: 'ok', at: S.nowTime(), method: 'manual', temp: '', throat: 'ok', hand: 'ok' });
      S.logOp('大屏点名 · ' + c.name + '（' + S.today() + '）');
      card.classList.remove('is-absent');
      card.classList.add('is-came');
      card.classList.remove('just-came'); void card.offsetWidth; card.classList.add('just-came');
      var b1 = $('.kw-att', card);
      if (b1) {
        b1.innerHTML = kwAttHTML({ tone: 'ok' });
        b1.title = '已到园 · 点一下取消';
        b1.setAttribute('aria-label', '已到园 · 点一下取消');
      }
      kidSpeak('叮咚！' + c.name + '，你到啦！');
      refreshStat();
    }
    function bindGrid() {
      var grid = $('#kwGrid', root);
      if (!grid) return;
      function rowAt(el) {
        var card = el && el.closest ? el.closest('.kw-card') : null;
        if (!card) return null;
        return { card: card, row: agg.cards[+card.dataset.idx] || null };
      }
      grid.onclick = function (e) {
        var hit = rowAt(e.target); if (!hit || !hit.row) return;
        if (e.target.closest('.kw-att')) { e.stopPropagation(); toggleAtt(hit.card, hit.row); return; }
        if (e.target.closest('.kw-duty-link')) { e.stopPropagation(); goDuty(); return; }
        if (e.target.closest('.kw-c-br')) { e.stopPropagation(); rewardOne(hit.card, hit.row); return; }
        kwCelebrate(hit.card, hit.row);
      };
      grid.onkeydown = function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var hit = rowAt(e.target); if (!hit || !hit.row) return;
        e.preventDefault();
        if (e.target.closest('.kw-att')) { toggleAtt(hit.card, hit.row); return; }
        if (e.target.closest('.kw-duty-link')) { goDuty(); return; }
        if (e.target.closest('.kw-c-br')) { rewardOne(hit.card, hit.row); return; }
        kwCelebrate(hit.card, hit.row);
      };
    }
    function bindStrip() {
      var strip = $('#kwStrip', root);
      if (!strip) return;
      strip.onclick = function (e) {
        var b = e.target && e.target.closest ? e.target.closest('.kw-strip-kid') : null;
        if (!b) return;
        openPsheet(b.dataset.cid);
      };
    }
    paint();
  };


  /* =========================================================
     大屏抽签（幼儿向）：全屏大脸 + 一个「开始抽签」大按钮。
     抽人不给花、不写账本；used/pool/pmode 沿用教师版同一份内存状态。
     ========================================================= */  /* =========================================================
     大屏抽签（幼儿向）：全屏大脸 + 一个「开始抽签」大按钮。
     抽人不给花、不写账本；used/pool/pmode 沿用教师版同一份内存状态。
     ========================================================= */
  App.pages.kidPick = function (root) {
    var kids = S.activeChildren(App.grade).filter(function (c) {
      var a = S.attOne(c.id, S.today()); return !a || a.status !== 'leave';
    });
    var ids = kids.map(function (c) { return c.id; });
    var pool = (App.state.pool || ids).filter(function (id) { return ids.indexOf(id) >= 0; });
    if (!pool.length) pool = ids.slice();
    App.state.pool = pool;
    var used = (App.state.used || []).filter(function (id) { return pool.indexOf(id) >= 0; });
    App.state.used = used;
    function avail() { return pool.filter(function (id) { return used.indexOf(id) < 0; }); }
    function idxOf(id) { return ids.indexOf(id); }

    function say(text) {
      App._lastSpeech = text.replace(/｜/g, '，');
      var live = $('.kp-live', root);
      if (live) live.textContent = text.replace(/｜/g, '，');
      if (window.ClassroomMode && typeof window.ClassroomMode.speak === 'function' && 'speechSynthesis' in window) {
        try { window.ClassroomMode.speak(text); } catch (e) { /* aria-live 兜底 */ }
      }
    }
    function paintBg() {
      root.querySelectorAll('.kw-face[data-bg]').forEach(function (el) {
        el.style.background = el.getAttribute('data-bg');
      });
    }
    var cards = kids.map(function (c, i) {
      return '<div class="kp-cell' + (used.indexOf(c.id) >= 0 ? ' is-used' : '') + '" data-pid="' + c.id + '">' +
        kwAvatar(c, i) + '<span class="kp-nm">' + esc(c.name) + '</span></div>';
    }).join('');
    /* 玩法：跑马灯走网格本身，其余五种由 PickStyles 在舞台里演 */
    var PST = (window.PickStyles && typeof PickStyles.list === 'function' && PickStyles.list()) || [{ k: 'lamp', n: '跑马灯', ic: 'wheel', d: '灯沿着小脸一圈圈跑' }];
    if (!PST.length) PST = [{ k: 'lamp', n: '跑马灯', ic: 'wheel', d: '灯沿着小脸一圈圈跑' }];
    var pkey = 'sg_pick_style';
    var cur = 'lamp';
    try { cur = localStorage.getItem(pkey) || 'lamp'; } catch (e) { }
    if (!PST.some(function (s) { return s.k === cur; })) cur = 'lamp';
    root.innerHTML = '<div class="kp-shell">' +
      '<div class="kp-top"><div class="kp-title">抽到谁？</div>' +
      '<div class="kp-sub" id="kpSub">还有谁 · ' + avail().length + ' 位小朋友</div></div>' +
      '<div class="kp-styles" id="kpStyles" role="group" aria-label="抽签玩法">' + PST.map(function (s) {
        return '<button type="button" class="kp-style' + (s.k === cur ? ' on' : '') + '" data-ps="' + s.k + '" title="' + esc(s.d || '') + '">' +
          '<svg class="ic"><use href="#ic-' + esc(s.ic) + '"/></svg><span>' + esc(s.n) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="kp-grid" id="kpGrid">' + cards + '</div>' +
      '<div class="kp-stage" id="kpStage" hidden></div>' +
      '<div class="kp-actions"><button type="button" class="kp-go" id="kpGo"' + (avail().length ? '' : ' disabled') + '>' +
      '<svg class="ic"><use href="#ic-wheel"/></svg>开始抽签</button></div>' +
      '<div class="kp-winner" id="kpWinner" hidden></div>' +
      '<div class="kp-live" aria-live="polite"></div></div>';
    paintBg();
    /* 换玩法要当场看得见：网格退成舞台底、舞台给出这一种玩法的占位与说明，
       副标题同步成「玩法名 · 还剩几位」。以前只改了高亮，页面一动不动。 */
    function applyStyleUI() {
      var meta = PST.filter(function (s) { return s.k === cur; })[0] || PST[0];
      var gridEl = $('#kpGrid', root);
      var stageEl = $('#kpStage', root);
      var subEl = $('#kpSub', root);
      var winEl = $('#kpWinner', root);
      if (winEl) { winEl.hidden = true; winEl.innerHTML = ''; }
      if (gridEl) gridEl.classList.toggle('is-stage', cur !== 'lamp');
      if (stageEl) {
        if (cur === 'lamp') {
          stageEl.hidden = true; stageEl.innerHTML = '';
        } else {
          stageEl.hidden = false;
          /* 老虎机 / 抓娃娃一进入页面就给立体机台预览；跑马灯网格的舞台变体只在切玩法时重建 */
          var pool = avail();
          if (!pool.length) pool = kids.map(function (c) { return c.id; });
          var pvCast = pool.map(function (id) { return S.child(id); }).filter(Boolean);
          var pvHtml = (window.PickStyles && typeof PickStyles.preview === 'function' && PickStyles.preview(cur, pvCast)) || '';
          if (pvHtml) {
            stageEl.className = 'kp-stage ps-stage ps-preview-stage';
            stageEl.innerHTML = pvHtml;
          } else {
            stageEl.className = 'kp-stage';
            stageEl.innerHTML = '<div class="kp-preview"><span class="kp-preview-ic"><svg class="ic"><use href="#ic-' +
              esc(meta.ic) + '"/></svg></span><b>' + esc(meta.n) + '</b><span>' + esc(meta.d || '') +
              '</span><span class="kp-preview-tip">按下面的「开始抽签」开始</span></div>';
          }
        }
      }
      if (subEl) subEl.textContent = meta.n + ' · 还有 ' + avail().length + ' 位小朋友';
    }
    $$('.kp-style', root).forEach(function (b) {
      b.onclick = function () {
        if (b.classList.contains('is-lock')) return;
        if (cur === b.dataset.ps) return;
        cur = b.dataset.ps;
        try { localStorage.setItem(pkey, cur); } catch (e) { }
        $$('.kp-style', root).forEach(function (x) { x.classList.toggle('on', x === b); });
        var g = $('#kpGo', root); if (g) g.disabled = !avail().length;
        applyStyleUI();
      };
    });
    applyStyleUI();
    if (!kids.length) {
      var subEl = $('#kpSub', root);
      if (subEl) subEl.textContent = '还没有小朋友';
      return;
    }

    var resetTimer = null;
    var go = $('#kpGo', root);
    go.onclick = function () {
      var list = avail();
      if (!list.length) return;
      if (resetTimer) { clearTimeout(resetTimer); resetTimer = null; }
      var target = list[Math.floor(Math.random() * list.length)];
      var win = $('#kpWinner', root);
      if (win) { win.hidden = true; win.innerHTML = ''; }
      go.disabled = true;
      var gridEl = $('#kpGrid', root);
      var stageEl = $('#kpStage', root);
      var chipsEl = $('#kpStyles', root);
      if (chipsEl) $$('.kp-style', root).forEach(function (x) { x.classList.add('is-lock'); });

      /* 非跑马灯：把舞台交给 PickStyles，演完再落结果 */
      if (cur !== 'lamp' && window.PickStyles && PickStyles.has(cur) && stageEl) {
        if (gridEl) gridEl.classList.add('is-stage');
        stageEl.hidden = false;
        stageEl.className = 'kp-stage ps-stage';
        stageEl.innerHTML = '';
        var cast = list.map(function (id) { return S.child(id); }).filter(Boolean);
        var tObj = S.child(target);
        if (!cast.length || !tObj) { stageEl.hidden = true; if (gridEl) gridEl.classList.remove('is-stage'); go.disabled = false; return; }
        PickStyles.run(cur, stageEl, cast, tObj, function () {
          if (stageEl) stageEl.hidden = true;
          land(target);
        });
        return;
      }

      if (gridEl) gridEl.classList.add('is-drawing');
      var cells = $$('.kp-cell:not(.is-used)', root);
      var order = cells.map(function (x) { return x.dataset.pid; });
      var seq = [];
      // 跑马灯节奏：先快后慢，最后定格
      var rounds = 2, total = rounds * order.length + Math.max(0, order.indexOf(target));
      for (var j = 0; j < total; j++) seq.push(order[j % order.length]);
      seq.push(target);
      var i = 0, last = null;
      function step() {
        $$('.kp-cell.is-on', root).forEach(function (x) { x.classList.remove('is-on'); });
        var id = seq[i];
        var cell = $('.kp-cell[data-pid="' + id + '"]', root);
        if (cell) cell.classList.add('is-on');
        last = cell; i++;
        if (i < seq.length) {
          var p = i / seq.length;
          setTimeout(step, 28 + p * p * 95);
        } else {
          if (last) { last.classList.remove('is-on'); last.classList.add('is-picked'); }
          land(target);
        }
      }
      step();
    };

    function land(id) {
      if (used.indexOf(id) < 0) used.push(id);
      App.state.used = used; App.state.winner = id; App.state.spin = null;
      var gridEl = $('#kpGrid', root);
      if (gridEl) { gridEl.classList.remove('is-drawing'); gridEl.classList.remove('is-stage'); }
      var stageEl = $('#kpStage', root);
      if (stageEl) { stageEl.hidden = true; stageEl.innerHTML = ''; stageEl.className = 'kp-stage'; }
      $$('.kp-style', root).forEach(function (x) { x.classList.remove('is-lock'); });
      var c = S.child(id);
      if (!c) return;
      var cell = $('.kp-cell[data-pid="' + id + '"]', root);
      if (cell) { cell.classList.add('is-used'); cell.classList.remove('is-picked'); }
      var left = avail().length;
      var subEl = $('#kpSub', root);
      if (subEl) {
        var meta = PST.filter(function (s) { return s.k === cur; })[0] || PST[0];
        subEl.textContent = left ? meta.n + ' · 还有 ' + left + ' 位小朋友' : '这一轮都抽完啦';
      }
      var win = $('#kpWinner', root);
      win.innerHTML = '<div class="kp-win-card">' + kwAvatar(c, idxOf(id)) +
        '<div class="kp-win-name">' + esc(c.name) + '</div>' +
        '<div class="kp-win-tip">' + (left ? '抽到啦！' : '这一轮都抽完啦') + '</div></div>' +
        '<button type="button" class="kp-again" id="kpAgain">' + (left ? '再来一次' : '开始新一轮') + '</button>';
      win.hidden = false;
      paintBg();
      if (window.Theme && Theme.celebrate) {
        var mainBox = (document.querySelector('.main') || document.body).getBoundingClientRect();
        Theme.celebrate({ type: 'pick', x: mainBox.left + mainBox.width / 2, y: mainBox.top + mainBox.height / 2, central: false });
      }
      /* 一轮抽完不再自动清空重来：孩子还没看清最后一位，名单就跳回全员了。
         现在停在结束态，等老师点「开始新一轮」。 */
      $('#kpAgain', win).onclick = function () {
        if (resetTimer) { clearTimeout(resetTimer); resetTimer = null; }
        if (!avail().length) App.state.used = [];
        App.go('kidPick');
      };
      go.disabled = false;
      /* 只播一句「抽到某某啦」，其余不赘述 */
      say('抽到' + c.name + '啦');
    }
  };

  /* =========================================================
     大屏 · 分组（幼儿向）：水果组 + 颜色 + 大头像，直接在大屏重新分
     与教师端「随机分组」共用 App.state.group / nGroup / gmode 与 App.makeGroups
     ========================================================= */
  function kidHydrate(root) {
    root.querySelectorAll('[data-bg]').forEach(function (el) { el.style.background = el.getAttribute('data-bg'); });
    root.querySelectorAll('[data-fg]').forEach(function (el) { el.style.color = el.getAttribute('data-fg'); });
    root.querySelectorAll('[data-w]').forEach(function (el) { el.style.width = el.getAttribute('data-w'); });
  }
  function kidSpeak(text) {
    if (window.ClassroomMode && typeof window.ClassroomMode.speak === 'function' && 'speechSynthesis' in window) {
      try { window.ClassroomMode.speak(text); } catch (e) { }
    }
  }
  /* 卡片底部红花（QQ 等级式）：按累计小红花换算，每满 mergeRatio 朵合成 1 朵大红花，
     余下的小红花逐朵显示；不画空花槽，数量多时由 CSS 自动换行。 */
  function flowerCountHTML(count, extraCls, ariaHidden) {
    var ratio = (S.curGrade() && S.curGrade().mergeRatio) || 10;
    count = Math.max(0, Math.floor(count || 0));
    var big = Math.floor(count / ratio), rem = count % ratio;
    var out = '';
    for (var i = 0; i < big; i++) {
      out += '<span class="flv-big" aria-hidden="true"><svg class="ic"><use href="#ic-redflowerBig"/></svg></span>';
    }
    for (var j = 0; j < rem; j++) {
      out += '<span class="flv-s on" aria-hidden="true"><svg class="ic"><use href="#ic-redflower"/></svg></span>';
    }
    var detail = big + ' 朵大红花' + (rem ? '、' + rem + ' 朵小红花' : '');
    return '<span class="flv flv-count' + (extraCls ? ' ' + extraCls : '') + '"' +
      (ariaHidden ? ' aria-hidden="true"' : ' role="img" aria-label="累计 ' + count + ' 朵小红花，合成 ' + detail + '"') + '>' + out + '</span>';
  }
  /* 小红花等级可视化（QQ 等级式）：每 n 朵小红花填满一排后合成 1 朵大红花。
     给托班/小班不认数字的孩子看：得 1 朵填 1 格，集齐 mergeRatio 朵变 1 朵大红花。
     数字只留在 aria-label 里给读屏和语音用。 */
  function flowerLevelHTML(count, extraCls, ariaHidden) {
    var ratio = (S.curGrade() && S.curGrade().mergeRatio) || 10;
    count = Math.max(0, Math.floor(count || 0));
    var big = Math.floor(count / ratio), rem = count % ratio;
    var out = '';
    for (var i = 0; i < big; i++) {
      out += '<span class="flv-big" aria-hidden="true"><svg class="ic"><use href="#ic-redflowerBig"/></svg></span>';
    }
    if (rem > 0 || big === 0) {
      var row = '';
      for (var j = 0; j < ratio; j++) {
        row += '<span class="flv-s' + (j < rem ? ' on' : '') + '" aria-hidden="true"><svg class="ic"><use href="#ic-redflower"/></svg></span>';
      }
      out += '<span class="flv-row" aria-hidden="true">' + row + '</span>';
    }
    return '<span class="flv' + (extraCls ? ' ' + extraCls : '') + '"' +
      (ariaHidden ? ' aria-hidden="true"' : ' role="img" aria-label="' + count + ' 朵小红花"') + '>' + out + '</span>';
  }
  /* 礼物价格 / 攒花进度：needBig 朵大红花槽位，前 bigHave 朵填色，其余空心 */
  function flowerSlotsHTML(needBig, bigHave, extraCls, ariaText) {
    needBig = Math.max(0, Math.floor(needBig || 0));
    bigHave = Math.max(0, Math.floor(bigHave || 0));
    var out = '';
    for (var i = 0; i < needBig; i++) {
      out += '<span class="flv-big' + (i < bigHave ? '' : ' off') + '" aria-hidden="true"><svg class="ic"><use href="#ic-redflowerBig"/></svg></span>';
    }
    return '<span class="flv' + (extraCls ? ' ' + extraCls : '') + '" role="img" aria-label="' +
      (ariaText || (needBig + ' 朵大红花')) + '">' + out + '</span>';
  }
  /* 换算规则图示：一排 n 朵小红花 → 1 朵大红花 */
  function flowerRuleHTML() {
    var ratio = (S.curGrade() && S.curGrade().mergeRatio) || 10;
    var s = '';
    for (var i = 0; i < ratio; i++) s += '<span class="flv-s on" aria-hidden="true"><svg class="ic"><use href="#ic-redflower"/></svg></span>';
    return '<span class="flv flv-rule" role="img" aria-label="集齐 ' + ratio + ' 朵小红花变 1 朵大红花">' +
      '<span class="flv-row" aria-hidden="true">' + s + '</span>' +
      '<span class="flv-arrow" aria-hidden="true">→</span>' +
      '<span class="flv-big" aria-hidden="true"><svg class="ic"><use href="#ic-redflowerBig"/></svg></span></span>';
  }
  App.pages.kidGroup = function (root) {
    var names = ['苹果组', '香蕉组', '草莓组', '西瓜组', '葡萄组', '桃子组', '橙子组', '樱桃组'];
    var icons = ['flower', 'star', 'heart', 'sun', 'leaf', 'moon', 'sprout', 'cloud'];
    var tones = ['#C97C7E', '#D9A441', '#8FB08F', '#8AA6BE', '#B08BB5', '#D9A441', '#C97C7E', '#8AA6BE'];
    var kids = S.activeChildren(App.grade).filter(function (c) {
      var a = S.attOne(c.id, S.today()); return !a || a.status !== 'leave';
    });
    var idmap = {}; kids.forEach(function (c, i) { idmap[c.id] = i; });
    var nGroup = App.state.nGroup || 5;
    var model = App.state.group || {};
    var total = 0;
    Object.keys(model).forEach(function (k) {
      model[k] = (model[k] || []).filter(function (id) { return idmap[id] != null; });
      total += model[k].length;
    });
    if ((!Object.keys(model).length || total === 0) && kids.length) {
      model = App.makeGroups(kids, nGroup, App.state.gmode || 'random');
      App.state.group = model;
    }
    /* 统一 FLIP：先记住每个孩子旧位置，重绘后从旧位置沿轻微弧线滑到新位置。
       不再随机撒花乱飞，拖动换组和重新分组都是同一条连贯路径。 */
    function captureRects() {
      var map = {};
      $$('.kg-kid', root).forEach(function (el) {
        var r = el.getBoundingClientRect();
        map[el.dataset.cid] = { left: r.left, top: r.top };
      });
      return map;
    }
    function flipFrom(oldRects, movedId) {
      var els = $$('.kg-kid', root), order = 0;
      els.forEach(function (el) {
        var cid = el.dataset.cid, old = oldRects && oldRects[cid];
        if (!old) {
          if (oldRects && el.animate) {
            try {
              el.animate([
                { transform: 'scale(.72)', opacity: 0 },
                { transform: 'scale(1.05)', opacity: 1, offset: .7 },
                { transform: 'none', opacity: 1 }
              ], { duration: 360, delay: Math.min(order * 14, 150), easing: 'cubic-bezier(.2,.85,.3,1)', fill: 'backwards' });
            } catch (e) { }
          }
          order++; return;
        }
        var nr = el.getBoundingClientRect();
        var dx = old.left - nr.left, dy = old.top - nr.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) { order++; return; }
        el.style.animation = 'none';
        if (!el.animate) { order++; return; }
        var dist = Math.sqrt(dx * dx + dy * dy);
        var isMoved = movedId && movedId === cid;
        var arc = Math.min(44, dist * 0.14 + (isMoved ? 10 : 0));
        var mx = dx * 0.55, my = dy * 0.55 - arc;
        try {
          el.animate([
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.92)', opacity: .86 },
            { transform: 'translate(' + mx + 'px,' + my + 'px) scale(1.02)', opacity: 1, offset: .64 },
            { transform: 'none', opacity: 1 }
          ], {
            duration: isMoved ? 560 : 500,
            delay: isMoved ? 0 : Math.min(order * 16, 160),
            easing: 'cubic-bezier(.2,.85,.3,1)',
            fill: 'both'
          });
        } catch (e) { }
        order++;
      });
    }
    function paint(oldRects, movedId) {
      var keys = Object.keys(model);
      var cards = keys.map(function (k, i) {
        var list = model[k] || [];
        return '<div class="kg-card" data-g="' + i + '">' +
          '<div class="kg-hd"><span class="kg-ic" data-bg="' + tones[i % tones.length] + '"><svg class="ic"><use href="#ic-' + icons[i % icons.length] + '"/></svg></span>' +
          '<b class="kg-nm">' + names[i % names.length] + '</b><span class="kg-n">' + list.length + ' 人</span></div>' +
          '<div class="kg-kids">' + list.map(function (id, j) {
            var c = S.child(id); if (!c) return '';
            return '<span class="kg-kid' + (movedId === id ? ' just-moved' : '') + '" data-k="' + j + '" data-cid="' + esc(id) + '" data-g="' + i + '">' +
              kwAvatar(c, idmap[id] != null ? idmap[id] : 0) + '<span class="kg-kn">' + esc(c.name) + '</span></span>';
          }).join('') + '</div></div>';
      }).join('');
      root.innerHTML = '<div class="kg-shell kp-shell">' +
        '<div class="kp-top"><div class="kp-title">我们的小组</div>' +
        '<div class="kp-sub">' + (kids.length ? '全班 ' + kids.length + ' 位小朋友 · 分成 ' + keys.length + ' 组' : '还没有小朋友') + '</div></div>' +
        (keys.length ? '<div class="kg-grid">' + cards + '</div>' :
          '<div class="empty"><img class="empty-mascot" src="assets/brand/img/mascot-128.png" alt="" loading="lazy" decoding="async">点「重新分组」开始</div>') +
        '<div class="kp-actions kg-actions">' +
        '<select class="sel kg-sel" id="kgN" aria-label="分几组">' + [2, 3, 4, 5, 6].map(function (n) {
          return '<option value="' + n + '"' + (n === nGroup ? ' selected' : '') + '>' + n + ' 组</option>';
        }).join('') + '</select>' +
        '<button type="button" class="kp-go" id="kgGo"><svg class="ic"><use href="#ic-refresh"/></svg>重新分组</button></div></div>';
      kidHydrate(root);
      var shell = $('.kg-shell', root);
      if (oldRects) {
        if (shell) shell.classList.add('kg-flip');
        flipFrom(oldRects, movedId);
        setTimeout(function () { if (shell && shell.parentNode) shell.classList.remove('kg-flip'); }, 1000);
      }
      var sel = $('#kgN', root);
      if (sel) sel.onchange = function () { nGroup = +sel.value; App.state.nGroup = nGroup; };
      var go = $('#kgGo', root);
      if (go) go.onclick = function () {
        if (!kids.length || go.disabled) return;
        App.state.nGroup = nGroup;
        drawThenPaint(go);
      };
      bindDrag();
    }

    /* 把孩子从一组拖到另一组：拖动时跟手一颗小头像，目标组整卡高亮；
       松手后沿 FLIP 路径滑到新组里的位置，和重新分组共用同一套动画。 */
    function moveKid(cid, toG) {
      var fromG = null;
      Object.keys(model).forEach(function (k) {
        var i = model[k].indexOf(cid);
        if (i >= 0) { fromG = +k; model[k].splice(i, 1); }
      });
      if (fromG === toG) return;
      if (fromG == null) return;
      var key = Object.keys(model)[toG];
      if (key == null) return;
      var oldRects = captureRects();
      model[key].push(cid);
      paint(oldRects, cid);
      kidSpeak('换到新的一组啦');
    }
    function bindDrag() {
      $$('.kg-kid', root).forEach(function (el) {
        el.style.touchAction = 'none';
        var cid = el.dataset.cid;
        var dragging = false, ghost = null, sx = 0, sy = 0;
        el.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          sx = e.clientX; sy = e.clientY; dragging = false;
          try { el.setPointerCapture(e.pointerId); } catch (err) { }
          function mv(ev) {
            if (!dragging && (Math.abs(ev.clientX - sx) > 6 || Math.abs(ev.clientY - sy) > 6)) {
              dragging = true;
              el.classList.add('is-drag');
              ghost = el.cloneNode(true);
              ghost.className = 'kg-ghost';
              document.body.appendChild(ghost);
            }
            if (!dragging || !ghost) return;
            ghost.style.left = ev.clientX + 'px';
            ghost.style.top = ev.clientY + 'px';
            $$('.kg-card', root).forEach(function (c) {
              var r = c.getBoundingClientRect();
              var over = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
              c.classList.toggle('is-drop', over);
            });
          }
          function up(ev) {
            el.removeEventListener('pointermove', mv);
            el.removeEventListener('pointerup', up);
            el.removeEventListener('pointercancel', up);
            if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
            ghost = null;
            el.classList.remove('is-drag');
            $$('.kg-card', root).forEach(function (c) { c.classList.remove('is-drop'); });
            if (!dragging) return;
            var hit = document.elementFromPoint(ev.clientX, ev.clientY);
            var card = hit && hit.closest ? hit.closest('.kg-card') : null;
            if (card) moveKid(cid, +card.dataset.g);
          }
          el.addEventListener('pointermove', mv);
          el.addEventListener('pointerup', up);
          el.addEventListener('pointercancel', up);
        });
      });
    }
    /* 重新分组：记住每人当前位置，直接按 FLIP 路径滑到新组，不再撒到台面乱飞 */
    function drawThenPaint(go) {
      if (!kids.length) return;
      go.disabled = true;
      var oldRects = captureRects();
      var shell = $('.kg-shell', root);
      if (shell) shell.classList.add('kg-shuffling');
      var ns = $('#kgN', root); if (ns) nGroup = +ns.value || nGroup;
      App.state.nGroup = nGroup;
      setTimeout(function () {
        model = App.makeGroups(kids, nGroup, App.state.gmode || 'random');
        App.state.group = model;
        paint(oldRects);
        kidSpeak('分好组啦｜快找找你在哪一组');
      }, 180);
    }
    paint();
  };

  /* =========================================================
     大屏 · 礼物屋（幼儿向 · 只看不扣）：礼物架 → 点自己头像 → 还差几朵
     只读，不写任何数据；兑换动作仍在教师端「兑换台」完成
     ========================================================= */
  App.pages.kidGift = function (root) {
    var kids = S.activeChildren(App.grade);
    var idmap = {}; kids.forEach(function (c, i) { idmap[c.id] = i; });
    var gifts = S.db.gifts.filter(function (g) { return g.active !== false; });
    var LEVEL = {
      item: { n: '实物', c: '#8AA6BE', bg: '#EDF2F6' },
      honor: { n: '荣誉', c: '#D9A441', bg: '#FBF3E2' },
      activity: { n: '活动', c: '#8FB08F', bg: '#EDF4ED' }
    };
    function stockText(g) {
      if (g.type === 'item') {
        var n = Math.max(0, +g.stock || 0);
        return n > 0 ? '还剩 ' + n + ' 份' : '已换完，等老师补货';
      }
      if (g.weeklyLimit > 0) {
        var left = Math.max(0, g.weeklyLimit - S.redeemCount(g.id, S.weekKey()));
        return left > 0 ? '本周还剩 ' + left + ' 个名额' : '本周名额已满';
      }
      return '不限库存';
    }
    function giftCard(g, kid) {
      var t = LEVEL[g.type] || LEVEL.item;
      var cost = S.costSmall(g);
      var ratio = (S.gradeOf(kid || S.activeChildren(App.grade)[0] || {}) || S.curGrade()).mergeRatio || 10;
      var needBig = Math.max(1, Math.round(cost / ratio));
      var open = !g.grades || !g.grades.length || g.grades.indexOf(S.curLevel()) >= 0;
      var stockOut = g.type === 'item' && g.stock <= 0;
      var tail;
      var okCard = false;
      var haveBig = needBig;
      if (kid) {
        var bal = S.balance(kid.id);
        haveBig = Math.min(needBig, Math.floor(bal / ratio));
        okCard = open && !stockOut && bal >= cost;
        var pct = Math.max(0, Math.min(100, Math.round(bal / cost * 100)));
        tail = '<div class="kgift-bar"><i data-w="' + pct + '%"></i></div>' +
          '<div class="kgift-state' + (okCard ? ' ok' : '') + '">' +
          (!open ? '还没开放' : stockOut ? '换完啦' : okCard ? '可以换啦！点我兑换' : '还没攒够') + '</div>' +
          '<div class="kgift-stock">' + stockText(g) + '</div>';
      } else {
        tail = '<div class="kgift-state">' +
          (!open ? '还没开放' : g.type === 'item' ? (stockOut ? '换完啦' : '有货') : (g.weeklyLimit ? '每周有名额' : ' ')) + '</div>' +
          '<div class="kgift-stock">' + stockText(g) + '</div>';
      }
      var priceAria = kid
        ? (okCard ? '已经攒够 ' + needBig + ' 朵大红花' : '需要 ' + needBig + ' 朵大红花，已攒 ' + haveBig + ' 朵')
        : ('需要 ' + needBig + ' 朵大红花');
      var pic = S.giftPic(g);
      return '<div class="kgift-card' + (okCard ? ' ok' : '') + '" data-gid="' + esc(g.id) + '" data-ok="' + (okCard ? '1' : '0') + '">' +
        '<span class="kgift-chip" data-bg="' + t.bg + '" data-fg="' + t.c + '">' + t.n + '</span>' +
        '<span class="kgift-ico has-pic"><img class="kgift-img" src="' + esc(pic.src) + '" alt="" loading="lazy" decoding="async"></span>' +
        '<div class="kgift-nm">' + esc(g.name) + '</div>' +
        '<div class="kgift-cost kgift-price">' + flowerSlotsHTML(needBig, haveBig, '', priceAria) + '</div>' +
        tail + '</div>';
    }
    function paint() {
      var view = App.state.giftView || { step: 'shelf' };
      var curKid = view.kidId ? S.child(view.kidId) : null;
      var headHtml, bodyHtml, footHtml = '';
      if (view.step === 'kids') {
        var pendingG = view.pendingGid ? S.gift(view.pendingGid) : null;
        headHtml = '<div class="kp-top"><div class="kp-title">看看我的小红花</div><div class="kp-sub">' +
          (pendingG ? '点一下你自己的头像，兑换「' + esc(pendingG.name) + '」' : '点一下你自己的头像') + '</div></div>';
        bodyHtml = '<div class="kgift-kids">' + kids.map(function (c, i) {
          return '<button type="button" class="kgift-kid" data-cid="' + c.id + '">' + kwAvatar(c, i) + '<span class="knm">' + esc(c.name) + '</span></button>';
        }).join('') + '</div>';
        footHtml = '<div class="kp-actions"><button type="button" class="kp-again" id="kfBack">回到礼物屋</button></div>';
      } else if (view.step === 'kid' && curKid) {
        var b = S.balance(curKid.id), r = S.gradeOf(curKid).mergeRatio;
        headHtml = '<div class="kp-top"><div class="kgift-who">' + kwAvatar(curKid, idmap[curKid.id] != null ? idmap[curKid.id] : 0) +
          '<div><div class="kp-title">' + esc(curKid.name) + '的红花</div>' +
          '<div class="kgift-mine">' + flowerLevelHTML(b) + '</div></div></div></div>';
        bodyHtml = '<div class="kgift-grid">' + gifts.map(function (g) { return giftCard(g, curKid); }).join('') + '</div>';
        footHtml = '<div class="kp-actions kgift-foot"><button type="button" class="kp-again" id="kfOther">换个人</button>' +
          '<button type="button" class="kp-again" id="kfBack">回礼物屋</button></div>';
      } else {
        headHtml = '<div class="kp-top"><div class="kp-title">礼物屋</div><div class="kp-sub">攒够小红花，就能换喜欢的礼物</div>' +
          '<div class="kgift-rule">' + flowerRuleHTML() + '</div></div>';
        bodyHtml = gifts.length ? '<div class="kgift-grid">' + gifts.map(function (g) { return giftCard(g, null); }).join('') + '</div>'
          : '<div class="empty"><img class="empty-mascot" src="assets/brand/img/mascot-128.png" alt="" loading="lazy" decoding="async">老师还没上架礼物</div>';
        footHtml = '<div class="kp-actions"><button type="button" class="kp-go" id="kfMine"><svg class="ic"><use href="#ic-redflower"/></svg>看看我的小红花</button></div>';
      }
      root.innerHTML = '<div class="kgift-shell kp-shell">' + headHtml + bodyHtml + footHtml + '</div>';
      kidHydrate(root);
      var m = $('#kfMine', root); if (m) m.onclick = function () { App.state.giftView = { step: 'kids' }; paint(); };
      var bk = $('#kfBack', root); if (bk) bk.onclick = function () { App.state.giftView = { step: 'shelf' }; paint(); };
      var ot = $('#kfOther', root); if (ot) ot.onclick = function () { App.state.giftView = { step: 'kids' }; paint(); };
      $$('.kgift-kid', root).forEach(function (btn) {
        btn.onclick = function () {
          var c = S.child(btn.dataset.cid);
          var pending = view.pendingGid || '';
          App.state.giftView = { step: 'kid', kidId: btn.dataset.cid };
          paint();
          if (!c) return;
          if (pending) {
            setTimeout(function () { doRedeem(pending, c.id); }, 80);
          } else {
            kidSpeak(c.name + '，你有' + S.balance(c.id) + '朵小红花');
          }
        };
      });

      /* 直接兑换：
         · 礼物屋货架上点任何礼物 → 先选「我是谁」→ 选完自动弹出确认框，不用先绕去小红花页；
         · 小朋友视图里攒够的礼物点卡片即可确认兑换，没攒够也会说清还差几朵；
         · 确认后当场扣花、写兑换记录，并刷新余额与库存。 */
      function giftBlockReason(g, kid) {
        var open = !g.grades || !g.grades.length || g.grades.indexOf(S.curLevel()) >= 0;
        if (!open) return '这个礼物还没对当前班级开放';
        if (g.type === 'item' && g.stock <= 0) return '这个礼物已经换完啦，等老师补货';
        if (g.weeklyLimit > 0 && S.redeemCount(g.id, S.weekKey()) >= g.weeklyLimit) return '这个礼物本周名额已经用完了';
        if (kid) {
          var cost = S.costSmall(g), bal = S.balance(kid.id);
          if (bal < cost) {
            var ratio = (S.gradeOf(kid) || S.curGrade()).mergeRatio || 10;
            var need = Math.ceil((cost - bal) / ratio);
            return kid.name + ' 还差 ' + need + ' 朵大红花（或攒够 ' + cost + ' 朵小红花）';
          }
        }
        return '';
      }
      function doRedeem(gid, cid) {
        var g = S.gift(gid), kid = S.child(cid);
        if (!g || !kid) return;
        var why = giftBlockReason(g, kid);
        if (why) { U.toast(why, 'warn'); return; }
        var card = root.querySelector('.kgift-card[data-gid="' + g.id + '"]');
        U.confirm('兑换「' + g.name + '」', kid.name + ' 用 ' + S.costSmall(g) + ' 朵小红花换「' + g.name + '」，换完就扣掉这些花。',
          function () {
            var res = S.redeem(kid.id, g.id);
            if (!res || !res.ok) { U.toast((res && res.msg) || '没换成，再试一次', 'bad'); return; }
            if (card) {
              var rect0 = card.getBoundingClientRect();
              if (window.Theme && Theme.celebrate) Theme.celebrate({ type: 'gift', x: rect0.left + rect0.width / 2, y: rect0.top + rect0.height / 2 });
            }
            U.toast('已兑换：' + g.name + '，还剩 ' + S.balance(kid.id) + ' 朵小红花', 'ok');
            kidSpeak('哇！' + kid.name + '，换到' + g.name + '啦！');
            App.state.giftView = { step: 'kid', kidId: kid.id };
            paint();
          }, '换！');
      }
      var curKid = view.kidId ? S.child(view.kidId) : null;
      $$('.kgift-card', root).forEach(function (card) {
        var gid = card.dataset.gid;
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.classList.add('is-actionable');
        function activate() {
          var g = S.gift(gid);
          if (!g) return;
          if (view.step === 'shelf') {
            var open0 = !g.grades || !g.grades.length || g.grades.indexOf(S.curLevel()) >= 0;
            if (!open0 || (g.type === 'item' && g.stock <= 0)) { U.toast(giftBlockReason(g, null), 'warn'); return; }
            App.state.giftView = { step: 'kids', pendingGid: g.id };
            paint();
            return;
          }
          if (!curKid) return;
          if (card.dataset.ok !== '1') { U.toast(giftBlockReason(g, curKid) || '还没攒够小红花', 'warn'); return; }
          doRedeem(g.id, curKid.id);
        }
        card.onclick = activate;
        card.onkeydown = function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
        };
      });
    }
    paint();
  };

  /* =========================================================
     大屏 · 今日表扬：只展示今天收到的小红花（不排名、不显示扣分）
     数据来自账本当天 delta>0 且未撤销的流水；按名册顺序
     ========================================================= */
  App.pages.kidPraise = function (root) {
    var today = S.today();
    var kids = S.activeChildren(App.grade);
    var rows = [];
    kids.forEach(function (c, i) {
      var ls = S.ledgerOf(c.id).filter(function (l) {
        return l.delta > 0 && (l.at || '').slice(0, 10) === today;
      });
      if (!ls.length) return;
      var sum = ls.reduce(function (s, l) { return s + l.delta; }, 0);
      var seen = {}, reasons = [];
      ls.forEach(function (l) {
        var r = (l.reason || '表现好').replace(/（\d{1,2}:\d{2}）\s*$/, '');
        if (!seen[r]) { seen[r] = 1; reasons.push(r); }
      });
      rows.push({ c: c, idx: i, sum: sum, reasons: reasons });
    });
    var headHtml = '<div class="kp-top"><div class="kp-title">今天的表扬</div>' +
      '<div class="kp-sub">' + U.cnDate(today) + ' ' + U.weekday(today) + ' · ' +
      (rows.length ? '今天有小朋友收到小红花' : '今天还没有人收到小红花，加油呀！') + '</div></div>';
    var bodyHtml = rows.length ? '<div class="kpr-grid">' + rows.map(function (x) {
      var tags = x.reasons.slice(0, 3).map(function (r) { return '<span class="kpr-tag">' + esc(r) + '</span>'; }).join('') +
        (x.reasons.length > 3 ? '<span class="kpr-tag more" title="还有 ' + (x.reasons.length - 3) + ' 个表扬理由">…</span>' : '');
      return '<div class="kpr-card">' + kwAvatar(x.c, x.idx) +
        '<div class="kpr-nm">' + esc(x.c.name) + '</div>' +
        '<div class="kpr-n"><span class="kpr-lbl">今天</span>' + flowerLevelHTML(x.sum) + '</div>' +
        '<div class="kpr-tags">' + tags + '</div></div>';
    }).join('') + '</div>' : '';
    root.innerHTML = '<div class="kpr-shell kp-shell">' + headHtml + bodyHtml + '</div>';
    root.querySelectorAll('[data-bg]').forEach(function (el) { el.style.background = el.getAttribute('data-bg'); });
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


  /* =========================================================
     公共头像裁剪（拍照 / 上传共用）
     FaceDetector 的框基于 CSS 显示尺寸，drawImage 用原始像素；
     坐标缩放漏一步，裁剪就会整体偏移 —— 见 ARCH-bigscreen.md §2。
     ========================================================= */
  function clampNum(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function drawSquareCrop(ctx, source, face, VW, VH, OUT) {
    OUT = OUT || 240;
    var cx, cy, fw, side;
    if (face && VW > 0 && VH > 0) {
      cx = face.x + (face.w != null ? face.w : face.width) / 2;
      cy = face.y + (face.h != null ? face.h : face.height) / 2;
      fw = Math.max(face.w != null ? face.w : face.width, face.h != null ? face.h : face.height);
      side = Math.min(fw * 1.9, Math.min(VW, VH));
    } else {
      cx = VW / 2; cy = VH / 2; side = Math.min(VW, VH);
    }
    if (!(side > 0) || !source) return null;
    var x0 = clampNum(cx - side / 2, 0, VW - side);
    var y0 = clampNum(cy - side / 2, 0, VH - side);
    ctx.drawImage(source, x0, y0, side, side, 0, 0, OUT, OUT);
    return { x: x0, y: y0, side: side };
  }
  App.drawSquareCrop = drawSquareCrop;
  /** faceBox: FaceDetector.boundingBox{x,y,width,height} 或 null；返回 240² JPEG dataURL。 */
  App.cropSquareAvatar = function (faceBox, vw, vh, clientW, clientH, sourceCanvas) {
    var VW = Math.round(+vw || 0), VH = Math.round(+vh || 0), OUT = 240;
    var cv = document.createElement('canvas');
    cv.width = OUT; cv.height = OUT;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, OUT, OUT);
    var face = null;
    if (faceBox && VW && VH) {
      face = {
        x: +faceBox.x || 0, y: +faceBox.y || 0,
        w: +(faceBox.width != null ? faceBox.width : faceBox.w) || 0,
        h: +(faceBox.height != null ? faceBox.height : faceBox.h) || 0
      };
      if (clientW > 0 && clientH > 0) {
        var sx = VW / clientW, sy = VH / clientH;
        face.x *= sx; face.y *= sy; face.w *= sx; face.h *= sy;
      }
      if (!(face.w > 0) || !(face.h > 0)) face = null;
    }
    drawSquareCrop(ctx, sourceCanvas, face, VW, VH, OUT);
    return cv.toDataURL('image/jpeg', 0.72);
  };
  /** 不支持 / 检测失败一律走无脸降级，绝不中断拍照流程。 */
  App.detectFaceBox = function (source) {
    if (typeof window.FaceDetector !== 'function') return Promise.resolve(null);
    try {
      var d = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      return d.detect(source).then(function (faces) {
        return faces && faces.length && faces[0].boundingBox ? faces[0].boundingBox : null;
      }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  };

  /** 头像编辑器：拍照 / 上传 → 居中裁剪，可拖动平移、滑块缩放、旋转后保存。 */
  App.openAvatarEditor = function (childId, onDone) {
    var c = S.child(childId);
    if (!c) { U.toast('没找到这个孩子', 'bad'); return null; }
    var mask = null, stream = null, dataURL = '', camReady = false, editing = false;
    var src = null, sw = 0, sh = 0, baseScale = 1, OUT = 240;
    var zoom = 1, ox = 0, oy = 0, rot = 0, touched = false, drag = null, faceReq = 0, lastFace = null;
    var cv = null, ctx = null, v = null;
    function say(text) {
      if (window.ClassroomMode && typeof window.ClassroomMode.speak === 'function') window.ClassroomMode.speak(text);
    }
    function stopCam() {
      if (stream) { try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) { } }
      stream = null; camReady = false;
    }
    function stop() { stopCam(); }
    function normRot(r) { return ((r + 180) % 360 + 360) % 360 - 180; }
    function clampOffsets() {
      if (!sw || !sh) return;
      var rad = rot * Math.PI / 180;
      var cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
      var s = baseScale * zoom;
      var rx = (cos * sw + sin * sh) * s / 2, ry = (sin * sw + cos * sh) * s / 2;
      var mx = Math.max(0, rx - OUT / 2), my = Math.max(0, ry - OUT / 2);
      ox = clampNum(ox, -mx, mx); oy = clampNum(oy, -my, my);
    }
    function syncCtrl() {
      var zi = $('#avZoom', mask), ri = $('#avRot', mask), zv = $('#avZoomVal', mask), rv = $('#avRotVal', mask);
      if (zi) zi.value = zoom.toFixed(2);
      if (ri) ri.value = Math.round(rot);
      if (zv) zv.textContent = Math.round(zoom * 100) + '%';
      if (rv) rv.textContent = Math.round(rot) + '°';
    }
    function render() {
      if (!cv || !ctx || !src) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, OUT, OUT);
      ctx.save();
      ctx.translate(OUT / 2 + ox, OUT / 2 + oy);
      ctx.rotate(rot * Math.PI / 180);
      var s = baseScale * zoom;
      ctx.scale(s, s);
      ctx.drawImage(src, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();
      dataURL = cv.toDataURL('image/jpeg', 0.82);
      syncCtrl();
    }
    function setMode(ed) {
      editing = !!ed;
      var video = $('#avVideo', mask), ctrl = $('#avControls', mask), tip = $('#avTip', mask), snap = $('#avSnap', mask);
      if (video) video.hidden = editing;
      if (cv) cv.hidden = !editing;
      if (ctrl) ctrl.hidden = !editing;
      if (tip) tip.textContent = editing
        ? '拖动照片调整位置 · 滑块缩放 / 旋转 · 点「用这张头像」保存'
        : (camReady ? '把脸放进方框，点「拍照」' : '摄像头不可用，可改用上传照片');
      if (snap) {
        snap.innerHTML = editing && camReady
          ? '<svg class="ic"><use href="#ic-camera"/></svg>重新拍照'
          : '<svg class="ic"><use href="#ic-camera"/></svg>拍照';
        snap.disabled = !camReady;
      }
      if (editing) say('拖动或缩放照片，裁好点用这张保存');
    }
    function applyFace(face) {
      if (!face || !sw || !sh) return;
      var fw = Math.max(face.width || face.w || 0, face.height || face.h || 0);
      if (!(fw > 0)) return;
      var desiredBase = OUT / (fw * 1.9);
      zoom = clampNum(desiredBase / baseScale, 1, 3.5);
      var cx = (face.x || 0) + (face.width || face.w || 0) / 2;
      var cy = (face.y || 0) + (face.height || face.h || 0) / 2;
      var s = baseScale * zoom;
      ox = -(cx - sw / 2) * s;
      oy = -(cy - sh / 2) * s;
      clampOffsets();
      render();
    }
    function beginEdit(source, w, h) {
      if (!source || !(w > 0) || !(h > 0)) return;
      src = source; sw = w; sh = h;
      baseScale = Math.max(OUT / sw, OUT / sh);
      zoom = 1; ox = 0; oy = 0; rot = 0; touched = false; lastFace = null;
      setMode(true);
      render();
      var token = ++faceReq;
      App.detectFaceBox(source).then(function (face) {
        if (token !== faceReq || touched || !editing) return;
        lastFace = face;
        if (face) applyFace(face);
      });
    }
    function returnToCam() {
      if (!camReady) return;
      setMode(false);
    }
    function snapshotVideo() {
      var vw = v.videoWidth, vh = v.videoHeight;
      if (!vw || !vh) { U.toast('还没有拍到画面', 'bad'); return; }
      var snapCv = document.createElement('canvas');
      snapCv.width = vw; snapCv.height = vh;
      try { snapCv.getContext('2d').drawImage(v, 0, 0, vw, vh); } catch (e) { U.toast('拍照失败，请重试', 'bad'); return; }
      beginEdit(snapCv, vw, vh);
    }
    function failCam(msg) {
      camReady = false;
      var tip = $('#avTip', mask);
      if (tip && !editing) tip.textContent = msg || '摄像头不可用，可改用上传照片';
      var snap = $('#avSnap', mask);
      if (snap && !editing) snap.disabled = true;
      say('摄像头不可用，可以上传照片');
    }
    mask = U.modal({
      title: '给孩子换头像', icon: 'camera', wide: true,
      body: '<div class="av-ed">' +
        '<div class="av-ed-stage" id="avStage">' +
        '<video class="av-ed-video" id="avVideo" autoplay playsinline muted></video>' +
        '<div class="av-ed-frame" aria-hidden="true"></div>' +
        '<canvas class="av-ed-canvas" id="avCanvas" width="240" height="240" aria-label="头像裁剪预览" hidden></canvas>' +
        '<div class="av-ed-tip" id="avTip" role="status">正在启动摄像头…</div>' +
        '</div>' +
        '<div class="av-ed-controls" id="avControls" hidden>' +
        '<div class="av-ed-ctl-row"><label for="avZoom">缩放</label>' +
        '<input type="range" id="avZoom" min="1" max="3.5" step="0.01" value="1">' +
        '<span class="av-ed-val" id="avZoomVal">100%</span>' +
        '<button type="button" class="btn sm ghost" id="avRotL" title="向左旋转 90°">↺ 左转</button>' +
        '<button type="button" class="btn sm ghost" id="avRotR" title="向右旋转 90°">↻ 右转</button></div>' +
        '<div class="av-ed-ctl-row"><label for="avRot">旋转</label>' +
        '<input type="range" id="avRot" min="-180" max="180" step="1" value="0">' +
        '<span class="av-ed-val" id="avRotVal">0°</span>' +
        '<button type="button" class="btn sm ghost" id="avReset">重置</button></div>' +
        '<div class="av-ed-hint">在预览图上按住拖动可平移位置，滚轮也能缩放</div>' +
        '</div>' +
        '<div class="av-ed-row">' +
        '<button type="button" class="btn primary av-ed-big" id="avSnap">' +
        '<svg class="ic"><use href="#ic-camera"/></svg>拍照</button>' +
        '<button type="button" class="btn av-ed-big" id="avPick">' +
        '<svg class="ic"><use href="#ic-edit"/></svg>上传照片</button>' +
        '</div>' +
        '<input type="file" class="av-ed-file" id="avFile" accept="image/*" aria-label="选择头像照片" hidden>' +
        '<p class="av-ed-privacy">照片只保存在这台设备的浏览器里，不上传、不进运行日志；可手动缩放、旋转并裁成正方形。</p>' +
        '</div>',
      buttons: [
        { label: '取消', cls: 'ghost', onClick: stop },
        { label: '用这张头像', cls: 'primary', keep: true, onClick: function (m) {
          if (!dataURL) { U.toast('请先拍照或上传照片', 'bad'); return false; }
          render();
          var old = c.photo;
          var key = S.putImage('c', dataURL);
          c.photo = key;
          var r = S.save();
          if (r && r.ok === false) {
            c.photo = old; S.dropImage(key); S.save();
            U.toast('保存失败，原头像已保留', 'bad');
            return false;
          }
          if (old && old !== key) S.dropImage(old);
          S.save();
          U.toast('头像已更新', 'ok');
          say(c.name + '换照片啦');
          stop(); U.close(m);
          onDone && onDone();
          return false;
        } }
      ],
      onMount: function (m) {
        v = $('#avVideo', m); cv = $('#avCanvas', m); ctx = cv ? cv.getContext('2d') : null;
        var file = $('#avFile', m);
        var x = $('[data-x]', m);
        if (x) x.addEventListener('click', stop, true);
        m.addEventListener('mousedown', function (e) { if (e.target === m) stop(); }, true);
        var snapBtn = $('#avSnap', m);
        snapBtn.disabled = true;
        snapBtn.onclick = function () {
          if (editing) { returnToCam(); return; }
          snapshotVideo();
        };
        $('#avPick', m).onclick = function () { file.click(); };
        file.onchange = function () {
          var f = file.files && file.files[0];
          if (!f) return;
          var r = new FileReader();
          r.onload = function () {
            var img = new Image();
            img.onload = function () { beginEdit(img, img.naturalWidth, img.naturalHeight); };
            img.onerror = function () { U.toast('这张照片打不开，换一张试试', 'bad'); };
            img.src = String(r.result);
          };
          r.onerror = function () { U.toast('读取照片失败，请重试', 'bad'); };
          r.readAsDataURL(f);
        };
        var zi = $('#avZoom', m), ri = $('#avRot', m);
        if (zi) zi.oninput = function () { zoom = clampNum(+this.value || 1, 1, 3.5); touched = true; clampOffsets(); render(); };
        if (ri) ri.oninput = function () { rot = normRot(+this.value || 0); touched = true; clampOffsets(); render(); };
        var rl = $('#avRotL', m), rr = $('#avRotR', m), rs = $('#avReset', m);
        if (rl) rl.onclick = function () { rot = normRot(rot - 90); touched = true; clampOffsets(); render(); };
        if (rr) rr.onclick = function () { rot = normRot(rot + 90); touched = true; clampOffsets(); render(); };
        if (rs) rs.onclick = function () {
          zoom = 1; ox = 0; oy = 0; rot = 0; touched = false;
          if (lastFace) applyFace(lastFace); else { render(); syncCtrl(); }
        };
        if (cv) {
          cv.addEventListener('wheel', function (e) {
            if (!editing) return;
            e.preventDefault(); touched = true;
            zoom = clampNum(zoom - Math.sign(e.deltaY || 0) * 0.08, 1, 3.5);
            clampOffsets(); render();
          }, { passive: false });
          cv.addEventListener('pointerdown', function (e) {
            if (!editing) return;
            e.preventDefault(); touched = true;
            try { cv.setPointerCapture(e.pointerId); } catch (err) { }
            drag = { x: e.clientX, y: e.clientY, ox: ox, oy: oy };
          });
          cv.addEventListener('pointermove', function (e) {
            if (!drag || !editing) return;
            var k = OUT / Math.max(1, cv.clientWidth);
            ox = drag.ox + (e.clientX - drag.x) * k;
            oy = drag.oy + (e.clientY - drag.y) * k;
            clampOffsets(); render();
          });
          var endDrag = function (e) {
            if (!drag) return;
            try { cv.releasePointerCapture(e.pointerId); } catch (err) { }
            drag = null;
          };
          cv.addEventListener('pointerup', endDrag);
          cv.addEventListener('pointercancel', endDrag);
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { failCam(); return; }
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640 }, audio: false })
          .then(function (st) {
            stream = st; v.srcObject = st;
            v.onloadedmetadata = function () {
              camReady = true;
              var tip = $('#avTip', m);
              if (tip && !editing) tip.textContent = '把脸放进方框，点「拍照」';
              snapBtn.disabled = editing;
              say('把脸放进方框，点拍照');
            };
          }).catch(function () { failCam(); });
      }
    });
    return mask;
  };

  /* ---------------- 启动 ----------------
     由 roles.js 统一接管（先判断端与登录，再渲染），
     避免教师端在未登录时就先把数据渲染出来。 */
})();
