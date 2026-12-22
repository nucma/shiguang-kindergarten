/* =========================================================
   kid-rail.js · 教室端左侧栏（v2.0.9）
   ---------------------------------------------------------
   把原来固定在窗口上/下沿的三块东西整体搬进左侧一条竖栏里（是「改」不是「复制」）：
     .ctabs     底部导航 7 项            → .kr-nav
     .cdevtag   顶栏胶囊（全屏/夜间/公告） → .kr-foot 里的工具区
     #sgStatus  右上角「后台」换台按钮     → .kr-foot 末尾
   另外把 #sgAmbient（时间/日期/位置/天气）搬到 .kr-amb，把班级名搬进 .kr-head。

   侧栏结构（从上到下）：
     .kr-head    拾光 logo + 标题 + 班级名 + 收起小箭头（点一下：图标档 ↔ 完整档）
     .kr-search  搜索按钮 + 搜索框（在本页卡片里按名字过滤）
     .kr-amb     时间 / 日期 / 位置 / 天气
     .kr-nav     大屏导航 7 项
     .kr-foot    全屏 · 夜间 · 公告 · 设置 · 关于 · 后台

   三档状态：
     mini   只显示图标，宽 76
     full   图标 + 文字，宽度可拖（76–320，默认 232，双击拖条复位）
     hidden 完全隐藏，窗口左沿顶部只留一个小三角（箭头朝右 = 展开）

   桌面端全屏（html.sg-fs）时标题栏隐藏，侧栏改为贴边的悬浮卡片，不再占主区宽度。
   非教室端（后台）自动把这些节点搬回原位，后台布局与这里无关。
   ========================================================= */
(function () {
  'use strict';

  var MIN = 76, MAX = 320, DEF = 232;
  var SKEY = 'sg_kidrail_state', WKEY = 'sg_kidrail_w';
  var html = document.documentElement;
  var rail = null, head = null, searchWrap = null, searchInput = null, searchBtn = null, searchClear = null, searchEmpty = null;
  var ambSlot = null, navSlot = null, footSlot = null;
  var toggle = null, handle = null;
  var dragging = false, startX = 0, startW = 0, busy = false, obs = null;
  var lastShown = 'full';
  var toolsObs = null, toolsBusy = false;
  var viewObs = null, searchTimer = 0;

  function isClassroom() {
    return /(^|\s)role-classroom(\s|$)/.test(document.body.className || '');
  }
  function state() { return html.getAttribute('data-kidrail') || 'mini'; }
  function nextOf(s) { return s === 'mini' ? 'full' : (s === 'full' ? 'hidden' : 'mini'); }

  /* 小三角（#kidRailToggle）：hidden ⇄ 上次停的档位 */
  function toggleHidden() {
    var s = state();
    if (s === 'hidden') apply(lastShown === 'hidden' ? 'full' : lastShown);
    else { lastShown = s; apply('hidden'); }
  }
  /* 唯一收起按钮（#kidRailToggle）三档循环：完整 → 只图标 → 完全隐藏 → 恢复上次档位 */
  function toggleCycle() {
    var s = state();
    if (s === 'full') apply('mini');
    else if (s === 'mini') apply('hidden');
    else apply('full');
  }

  function widthNow() {
    var inline = parseFloat(html.style.getPropertyValue('--kidrail-wu'));
    if (isFinite(inline)) return Math.max(MIN, Math.min(MAX, inline));
    var c = parseFloat(getComputedStyle(document.body).getPropertyValue('--kidrail-wu'));
    return isFinite(c) ? Math.max(MIN, Math.min(MAX, c)) : DEF;
  }
  function setWidth(w, save) {
    w = Math.max(MIN, Math.min(MAX, Math.round(w)));
    html.style.setProperty('--kidrail-wu', w + 'px');
    if (save) { try { localStorage.setItem(WKEY, String(w)); } catch (e) { } }
    queueNarrow();
  }

  /* 窄档（mini 76px，或完整档被拖到 160px 以下）：统一退成「只图标 + 圆钟 + 胶囊」排版。
     旧阈值 110 太窄——124px 左右时文字只裁一半、搜索框只剩半截占位字，是截图里的根因。 */
  var narrowRaf = 0, narrowTimer = 0;
  function measureNarrow() {
    var w = 0;
    if (rail && !rail.hidden) w = rail.getBoundingClientRect().width;
    /* 170px 左右宽档下点阵时钟（带秒）会超出侧栏内宽，统一从 172px 起就切到窄档圆钟 */
    var narrow = w > 0 && (w < 172 || state() === 'mini');
    html.setAttribute('data-kidrail-wn', narrow ? 'narrow' : 'wide');
    /* 110–150px 时底部明暗胶囊藏起文字，只留图标 + 开关，避免挤出胶囊 */
    html.setAttribute('data-kidrail-tq', w > 0 && w < 152 ? 'compact' : 'wide');
    /* 窄档只保留圆形时钟，日期 / 位置天气两行收起 */
    html.setAttribute('data-kidrail-meta', narrow ? 'min' : 'full');
  }
  function queueNarrow() {
    if (narrowRaf) return;
    narrowRaf = requestAnimationFrame(function () {
      narrowRaf = 0;
      measureNarrow();
      clearTimeout(narrowTimer);
      narrowTimer = setTimeout(measureNarrow, 260);
    });
  }

  function apply(s) {
    if (s !== 'mini' && s !== 'full' && s !== 'hidden') s = 'mini';
    if (s !== 'hidden') lastShown = s;
    html.setAttribute('data-kidrail', s);
    try { localStorage.setItem(SKEY, s); } catch (e) { }
    if (toggle) {
      var label = s === 'hidden' ? '展开侧栏' : (s === 'mini' ? '隐藏侧栏' : '收起侧栏');
      toggle.title = label;
      toggle.setAttribute('aria-label', label);
      toggle.setAttribute('aria-expanded', String(s !== 'hidden'));
      toggle.setAttribute('data-dir', s === 'hidden' ? 'open' : 'close');
    }
    if (rail) rail.hidden = s === 'hidden';
    if (toggle) toggle.hidden = !isClassroom();
    if (handle) handle.hidden = !isClassroom() || s === 'hidden';
    queueNarrow();
  }

  /* ---------- 骨架 ---------- */
  function ensureRail() {
    if (rail && document.body.contains(rail)) return rail;

    rail = document.createElement('aside');
    rail.id = 'kidRail';
    rail.className = 'kidrail';
    rail.setAttribute('aria-label', '教室端侧栏');

    head = document.createElement('div');
    head.className = 'kr-head';
    /* 品牌区只做展示：收起/展开统一交给右缘唯一的小三角按钮 #kidRailToggle */
    head.innerHTML =
      '<img class="kr-logo" alt="" src="assets/brand/img/logo-128.png">' +
      '<span class="kr-txt"><b class="kr-title">拾光</b>' +
      '<span class="kr-sub">' + String(window.APP_VERSION || 'v2.0.9') + '</span></span>';

    /* 搜索：按钮 + 输入框 + 清空；按名字过滤本页卡片 */
    searchWrap = document.createElement('div');
    searchWrap.className = 'kr-search';
    searchWrap.innerHTML =
      '<button type="button" class="kr-sbtn" aria-label="搜索小朋友" title="搜索小朋友"><svg class="ic"><use href="#ic-search"/></svg></button>' +
      '<input class="kr-sinput" type="search" autocomplete="off" spellcheck="false" placeholder="搜索小朋友…" aria-label="搜索小朋友">' +
      '<button type="button" class="kr-sclear" aria-label="清空搜索" title="清空"><svg class="ic"><use href="#ic-close"/></svg></button>';
    searchBtn = searchWrap.querySelector('.kr-sbtn');
    searchInput = searchWrap.querySelector('.kr-sinput');
    searchClear = searchWrap.querySelector('.kr-sclear');
    searchEmpty = document.createElement('div');
    searchEmpty.className = 'kr-sempty';
    searchEmpty.hidden = true;
    searchWrap.appendChild(searchEmpty);

    searchBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var curW = rail ? rail.getBoundingClientRect().width : 0;
      if (state() !== 'full') apply('full');
      /* 图标档 / 窄档里输入框是隐藏的：点搜索先把侧栏展开到能放输入框的默认宽度 */
      if (state() === 'mini' || curW < 172) {
        setWidth(DEF, true);
        setTimeout(function () { try { searchInput.focus(); } catch (err) { } }, 240);
      } else {
        try { searchInput.focus(); } catch (err) { }
      }
    });
    searchInput.addEventListener('input', function () { applySearch(); });
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); searchInput.value = ''; applySearch(); searchInput.blur(); }
      if (e.key === 'Enter') { e.preventDefault(); var first = document.querySelector('#main .kw-card:not(.kr-hide), #main .kp-cell:not(.kr-hide), #main .kcell:not(.kr-hide)'); if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    });
    searchClear.addEventListener('click', function (e) {
      e.stopPropagation();
      searchInput.value = ''; applySearch(); try { searchInput.focus(); } catch (err) { }
    });

    ambSlot = document.createElement('div');
    ambSlot.className = 'kr-slot kr-amb';

    navSlot = document.createElement('div');
    navSlot.className = 'kr-slot kr-nav';

    footSlot = document.createElement('div');
    footSlot.className = 'kr-slot kr-foot';

    rail.appendChild(head);
    rail.appendChild(searchWrap);
    rail.appendChild(ambSlot);
    rail.appendChild(navSlot);
    rail.appendChild(footSlot);
    document.body.appendChild(rail);

    buildToggle();
    buildHandle();
    apply(state());
    return rail;
  }

  function buildToggle() {
    if (toggle && document.body.contains(toggle)) return;
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'kidRailToggle';
    toggle.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" ' +
      'stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    toggle.addEventListener('click', function (e) { e.stopPropagation(); toggleCycle(); });
    document.body.appendChild(toggle);
  }

  function buildHandle() {
    if (handle && document.body.contains(handle)) return;
    handle = document.createElement('div');
    handle.id = 'kidRailHandle';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', '拖动调整侧栏宽度，双击复位');
    handle.title = '拖动调整宽度 · 双击复位';
    handle.tabIndex = 0;
    document.body.appendChild(handle);

    handle.addEventListener('pointerdown', function (e) {
      if (state() === 'hidden') return;
      e.preventDefault();
      var w0 = Math.round((rail && rail.getBoundingClientRect().width) || 0);
      if (!(w0 > 2)) w0 = widthNow();
      if (state() !== 'full') apply('full');
      setWidth(w0, false);
      dragging = true;
      startX = e.clientX;
      startW = widthNow();
      try { handle.setPointerCapture(e.pointerId); } catch (err) { }
      document.body.classList.add('kidrail-resizing');
    });
    function onMove(e) {
      if (!dragging) return;
      e.preventDefault();
      setWidth(startW + (e.clientX - startX), false);
    }
    function onEnd() {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('kidrail-resizing');
      try { localStorage.setItem(WKEY, String(widthNow())); } catch (err) { }
    }
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    handle.addEventListener('dblclick', function () {
      html.style.removeProperty('--kidrail-wu');
      try { localStorage.removeItem(WKEY); } catch (e) { }
      queueNarrow();
    });
    handle.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? -16 : (e.key === 'ArrowRight' ? 16 : 0);
      if (d) { e.preventDefault(); setWidth(widthNow() + d, true); }
    });
  }

  /* ---------- 底部工具区：全屏 / 夜间 / 公告 / 设置 / 关于（后台换台按钮在 #sgStatus 里） ---------- */
  var TOOL_ORDER = ['fullToggle', 'themeQuick', 'annBtn', 'krSettings', 'krAbout'];

  function toolBtn(id, icon, text, title, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'cdev-act';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = '<svg class="ic"><use href="#ic-' + icon + '"/></svg><span>' + text + '</span>';
    b.addEventListener('click', function (e) { e.stopPropagation(); onClick(); });
    return b;
  }
  function gotoTeacher(page) {
    var h = '#/teacher' + (page ? '/' + page : '');
    try {
      if (window.Roles && Roles.goHash) Roles.goHash(h);
      else location.hash = h;
    } catch (e) { }
  }

  function normalizeTools() {
    var tag = document.querySelector('.cdevtag');
    if (!tag) return;
    var tools = tag.querySelector('.cdev-tools');
    if (!tools) {
      tools = document.createElement('div');
      tools.className = 'cdev-tools';
      tag.appendChild(tools);
    }
    var map = {
      fullToggle: document.getElementById('fullToggle'),
      themeQuick: document.getElementById('themeQuick'),
      annBtn: document.getElementById('annBtn'),
      krSettings: document.getElementById('krSettings'),
      krAbout: document.getElementById('krAbout')
    };
    /* 设置：进合并后的「设置中心」（原后台 + 原设置的所有页签都在里面，需口令） */
    if (!map.krSettings) map.krSettings = toolBtn('krSettings', 'cog', '设置', '打开设置中心（需口令）', function () { gotoTeacher('setting'); });
    /* 关于：不再绕后台、不再要口令，直接在大屏打开关于页；点侧栏任意导航即可离开 */
    if (!map.krAbout) map.krAbout = toolBtn('krAbout', 'info', '关于', '关于拾光', function () {
      try {
        if (window.ClassroomMode && ClassroomMode.closeLayer) ClassroomMode.closeLayer();
        document.body.classList.add('about-open'); if (window.App && App.go) App.go('about');
      } catch (e) { }
    });

    toolsBusy = true;
    var want = [];
    for (var i = 0; i < TOOL_ORDER.length; i++) { if (map[TOOL_ORDER[i]]) want.push(map[TOOL_ORDER[i]]); }
    var cur = [];
    for (var j = 0; j < tools.children.length; j++) { if (tools.children[j].tagName === 'BUTTON') cur.push(tools.children[j]); }
    var same = cur.length === want.length;
    if (same) for (var k = 0; k < want.length; k++) if (cur[k] !== want[k]) { same = false; break; }
    if (!same) {
      /* 先清掉旧的 .cdev-label（已搬进 .kr-head）和其它零散按钮，再按序放回工具按钮 */
      for (var m = 0; m < want.length; m++) tools.appendChild(want[m]);
    }
    setTimeout(function () { toolsBusy = false; }, 0);
    watchTools(tag);
  }
  function watchTools(tag) {
    if (toolsObs || !window.MutationObserver || !tag) return;
    toolsObs = new MutationObserver(function () { if (!toolsBusy) normalizeTools(); });
    toolsObs.observe(tag, { childList: true });
  }

  /* ---------- 搜索过滤 ---------- */
  var CARD_SEL = '.kw-card, .kp-cell, .kcell, .kg-cell, .kgift-card, .kgift-cell, .kpr-cell, .kid-card';
  function applySearch() {
    if (!searchInput) return;
    var raw = (searchInput.value || '').trim();
    var q = raw.toLowerCase();
    var main = document.getElementById('main') || document.getElementById('view');
    var hit = 0, total = 0;
    if (main) {
      var list = main.querySelectorAll(CARD_SEL);
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (!q) { el.classList.remove('kr-hide'); continue; }
        total++;
        var txt = (el.textContent || '').toLowerCase();
        var ok = txt.indexOf(q) >= 0;
        el.classList.toggle('kr-hide', !ok);
        if (ok) hit++;
      }
    }
    if (searchWrap) searchWrap.classList.toggle('has-q', !!q);
    if (searchEmpty) {
      if (!q) { searchEmpty.hidden = true; }
      else if (total === 0) { searchEmpty.hidden = false; searchEmpty.textContent = '这一页没有可搜索的卡片'; }
      else if (hit === 0) { searchEmpty.hidden = false; searchEmpty.textContent = '没找到「' + raw + '」'; }
      else { searchEmpty.hidden = true; }
    }
  }
  function queueSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applySearch, 60);
  }
  function watchView() {
    if (viewObs || !window.MutationObserver) return;
    var v = document.getElementById('view');
    if (!v) return;
    viewObs = new MutationObserver(function () { if (searchInput && searchInput.value.trim()) queueSearch(); });
    viewObs.observe(v, { childList: true });
  }

  /* 侧栏顶部 Logo：默认软件 Logo，可在设置里切到班级 Logo；未上传/读取失败时回退软件 Logo */
  var APP_LOGO = 'assets/brand/img/logo-128.png';
  function railLogoInfo() {
    var db = (window.Store && Store.db) || {};
    var cfg = db.config || {}, meta = db.meta || {};
    var useClass = cfg.kidRailLogo === 'class' && !!meta.logo;
    return { src: useClass ? meta.logo : APP_LOGO, alt: useClass ? (meta.className || '班级 Logo') : '拾光软件 Logo' };
  }
  function syncLogo() {
    var img = head && head.querySelector('.kr-logo');
    if (!img) return;
    var info = railLogoInfo();
    if (img.getAttribute('src') !== info.src) {
      img.onerror = function () { img.onerror = null; img.src = APP_LOGO; img.alt = '拾光软件 Logo'; };
      img.src = info.src;
    }
    img.alt = info.alt;
  }

  /* ---------- 搬进 / 搬出 ---------- */
  function sync() {
    if (busy) return;
    busy = true;
    try {
      ensureRail();
      syncLogo();
      var on = isClassroom();
      document.body.classList.toggle('kidrail-on', on);

      var ctabs = document.querySelector('.ctabs');
      var tag = document.querySelector('.cdevtag');
      var st = document.getElementById('sgStatus');
      var amb = document.getElementById('sgAmbient');
      var lbl = tag ? tag.querySelector('.cdev-label') : document.querySelector('.cdev-label');
      var txt = head ? head.querySelector('.kr-txt') : null;

      if (on) {
        /* 班级名放进标题下面，替掉写死的「教室大屏」副标题；重进教室时清掉旧标签 */
        if (lbl && txt && lbl.parentNode !== txt) {
          var oldLbls = txt.querySelectorAll('.cdev-label');
          for (var oi = 0; oi < oldLbls.length; oi++) { if (oldLbls[oi] !== lbl) oldLbls[oi].remove(); }
          txt.appendChild(lbl);
        }
        if (txt) txt.classList.toggle('has-class', !!lbl);
        if (ctabs && ctabs.parentNode !== navSlot) navSlot.appendChild(ctabs);
        /* 底部固定顺序：先工具区（全屏…关于），最后才是「后台」入口 */
        if (tag && tag.parentNode !== footSlot) footSlot.appendChild(tag);
        if (st && st.parentNode !== footSlot) footSlot.appendChild(st);
        if (tag && st && tag.parentNode === footSlot && st.parentNode === footSlot &&
            tag.nextElementSibling !== st) footSlot.appendChild(st);
        if (amb && amb.parentNode !== ambSlot) ambSlot.appendChild(amb);
        rail.hidden = state() === 'hidden';
        if (toggle) toggle.hidden = false;
        if (handle) handle.hidden = state() === 'hidden';
        normalizeTools();
        if (searchInput && searchInput.value.trim()) queueSearch();
        watchView();
      } else {
        if (toggle) toggle.hidden = true;
        if (handle) handle.hidden = true;
        if (lbl && txt && lbl.parentNode === txt) txt.removeChild(lbl);
        if (txt) txt.classList.remove('has-class');
        if (ctabs && ctabs.parentNode === navSlot) document.body.appendChild(ctabs);
        if (tag && tag.parentNode === footSlot) document.body.appendChild(tag);
        if (st && st.parentNode === footSlot) document.body.appendChild(st);
        if (amb && amb.parentNode === ambSlot) document.body.appendChild(amb);
        rail.hidden = true;
      }
    } finally {
      busy = false;
      queueNarrow();
    }
  }

  function watch() {
    if (obs) return;
    obs = new MutationObserver(function () { sync(); });
    obs.observe(document.body, { childList: true, subtree: false });
    /* 角色切换只改 body.className，不产生 childList 变化，单独听一下 */
    if (window.MutationObserver) {
      new MutationObserver(function () { sync(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function boot() {
    try {
      var s = localStorage.getItem(SKEY);
      apply(s === 'hidden' || s === 'full' || s === 'mini' ? s : 'full');
      var w = parseInt(localStorage.getItem(WKEY), 10);
      if (w >= MIN && w <= MAX) html.style.setProperty('--kidrail-wu', w + 'px');
    } catch (e) { apply('full'); }

    /* 键盘：Alt+B 收起/展开侧栏（输入框内不拦） */
    document.addEventListener('keydown', function (e) {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key !== 'b' && e.key !== 'B') return;
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      e.preventDefault(); toggleHidden();
    });

    sync();
    watch();
    setTimeout(sync, 400);
    setTimeout(sync, 1200);
    setTimeout(sync, 3000);
    /* 缩放窗口只重新判断窄栏形态；整栏 40+ 个节点不用每帧全量重刷 */
    window.addEventListener('resize', function () { queueNarrow(); }, { passive: true });

    window.SG = window.SG || {};
    SG.kidRail = {
      state: state,
      set: apply,
      next: function () { apply(nextOf(state())); },
      width: widthNow,
      sync: sync,
      refreshLogo: syncLogo
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();