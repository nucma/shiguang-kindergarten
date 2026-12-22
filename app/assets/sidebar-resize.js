/* =========================================================
   sidebar-resize.js · 侧栏宽度拖拽 / 收起隐藏 / 紧凑图标栏 / 窗口自适应
   - 纯原生 Pointer Events，零依赖；浏览器单机版与 Tauri 桌面端共用
   - 宽度写进 --nav-w（inline on <html>），覆盖 CSS 的 --nav-w-auto 自动档
   - 宽度 < 184px 自动进入紧凑图标栏；支持收起/展开并记忆状态；Ctrl+B 快捷键
   - 只在教师端、侧栏可见、宽度 > 720px 时激活拖拽手柄
   - resize / 拖拽后复用 App.fitTree() 重算花朵尺寸（100ms debounce）
   ========================================================= */
(function () {
  'use strict';

  var MIN = 96, MAX = 360, DEF = 228, RAIL_BREAK = 184;
  var KEY = 'sg_nav_w', HIDE_KEY = 'sg_nav_hidden';
  var html = document.documentElement;
  var nav = null, handle = null, reveal = null, dragging = false, startX = 0, startW = 0, resizeTimer = 0;

  function clamp(w) { return Math.max(MIN, Math.min(MAX, Math.round(w))); }
  function isTeacher() { return /(^|\s)role-teacher(\s|$)/.test(document.body.className || ''); }
  function isHidden() { return html.classList.contains('nav-hidden'); }

  function cssNum(name, fallback) {
    var v = parseFloat(getComputedStyle(html).getPropertyValue(name));
    return isFinite(v) ? v : fallback;
  }

  /** 生效宽度：用户 inline --nav-w 优先，否则用 CSS 自动档 */
  function currentWidth() {
    var inline = html.style.getPropertyValue('--nav-w');
    if (inline) { var w = parseFloat(inline); if (isFinite(w)) return clamp(w); }
    return clamp(cssNum('--nav-w-auto', DEF));
  }

  function fitTree() {
    if (window.App && typeof App.fitTree === 'function') App.fitTree();
  }

  function syncCompact() {
    /* 用户拖过的宽度写在 --nav-w 上，但其它层可能把 nav 压得更窄；
       两个都取，以真实渲染宽度为准，免得组名被挤到溢出还没切图标栏。 */
    var w = currentWidth();
    nav = nav || document.getElementById('nav');
    if (nav) { var aw = nav.getBoundingClientRect().width; if (aw > 0) w = aw; }
    var compact = !isHidden() && window.innerWidth > 720 && w < RAIL_BREAK;
    html.classList.toggle('nav-compact', compact);
  }

  function updateToggleUi() {
    var btn = document.getElementById('navToggle');
    if (!btn) return;
    var hidden = isHidden();
    btn.title = (hidden ? '展开侧栏' : '收起侧栏') + '（Ctrl+B）';
    btn.setAttribute('aria-label', hidden ? '展开侧栏' : '收起侧栏');
    btn.setAttribute('aria-expanded', String(!hidden));
  }

  function syncResizer() {
    nav = nav || document.getElementById('nav');
    syncCompact();
    updateToggleUi();
    /* 侧栏收起后，nav 自身被隐藏，原本挂在 nav 里的收起钮一起消失 → 用一个独立的
       左上角浮动按钮负责「展开」，任何端、任何宽度都能点回来。 */
    if (reveal) {
      var showReveal = isHidden() && isTeacher();
      reveal.hidden = !showReveal;
      reveal.setAttribute('aria-expanded', 'false');
    }
    if (!handle) return;
    if (!nav) { handle.hidden = true; return; }
    var visible = isTeacher() && !isHidden() &&
      getComputedStyle(nav).display !== 'none' && window.innerWidth > 720;
    handle.hidden = !visible;
  }

  /** 写宽度；save=true 时落 localStorage（拖拽结束 / 键盘 / 双击） */
  function setWidth(w, save) {
    w = clamp(w);
    html.style.setProperty('--nav-w', w + 'px');
    if (save) { try { localStorage.setItem(KEY, String(w)); } catch (e) { } }
    syncCompact();
    fitTree();
  }

  function setNavHidden(h, save) {
    html.classList.toggle('nav-hidden', !!h);
    if (save) { try { localStorage.setItem(HIDE_KEY, h ? '1' : '0'); } catch (e) { } }
    syncResizer();
    fitTree();
  }

  function toggleNav(force) {
    setNavHidden(force === undefined ? !isHidden() : !force, true);
  }

  function build() {
    if (handle) return;
    nav = document.getElementById('nav');
    if (!nav) return;

    // 恢复用户上次的宽度与收起状态
    try {
      var saved = parseInt(localStorage.getItem(KEY), 10);
      if (saved >= MIN && saved <= MAX) html.style.setProperty('--nav-w', saved + 'px');
      if (localStorage.getItem(HIDE_KEY) === '1') html.classList.add('nav-hidden');
    } catch (e) { }

    handle = document.createElement('div');
    handle.id = 'navResizer';    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', '调整侧栏宽度，左右方向键微调，双击复位');
    handle.tabIndex = 0;
    handle.title = '拖动调整侧栏宽度 · 双击复位 · 收窄自动变为图标栏';
    document.body.appendChild(handle);

    /* 侧栏收起后仍可一键唤回：独立浮动按钮，不受 nav 隐藏影响 */
    reveal = document.createElement('button');
    reveal.type = 'button';
    reveal.id = 'navReveal';
    reveal.className = 'nav-reveal';
    reveal.hidden = true;
    reveal.title = '展开侧栏（Ctrl+B）';
    reveal.setAttribute('aria-label', '展开侧栏');
    reveal.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#ic-next"/></svg><span>菜单</span>';
    reveal.addEventListener('click', function (e) { e.stopPropagation(); setNavHidden(false, true); });
    document.body.appendChild(reveal);

    handle.addEventListener('pointerdown', function (e) {
      if (handle.hidden) return;
      e.preventDefault();
      dragging = true;
      startX = e.clientX;
      startW = currentWidth();
      try { handle.setPointerCapture(e.pointerId); } catch (err) { }
      handle.classList.add('dragging');
      document.body.classList.add('nav-resizing');
    });

    handle.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      setWidth(startW + (e.clientX - startX), false);
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      handle.classList.remove('dragging');
      document.body.classList.remove('nav-resizing');
      try { handle.releasePointerCapture(e.pointerId); } catch (err) { }
      try { localStorage.setItem(KEY, String(currentWidth())); } catch (err) { }
      syncResizer();
    }
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);

    handle.addEventListener('dblclick', function () {
      html.style.removeProperty('--nav-w');            // 交回窗口宽度自动档
      try { localStorage.removeItem(KEY); } catch (e) { }
      syncResizer();
      fitTree();
    });

    handle.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? -16 : (e.key === 'ArrowRight' ? 16 : 0);
      if (d) { e.preventDefault(); setWidth(currentWidth() + d, true); }
      else if (e.key === 'Home') {
        e.preventDefault();
        html.style.removeProperty('--nav-w');
        try { localStorage.removeItem(KEY); } catch (err) { }
        syncResizer(); fitTree();
      }
    });

    // 窗口尺寸变化：自动档由 CSS 媒体查询处理；紧凑态与拖拽柄每帧跟上，不再等 100ms
    var resizeRaf = 0;
    window.addEventListener('resize', function () {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = 0;
        syncResizer();
        fitTree();
      });
    }, { passive: true });

    // Ctrl/Cmd + B 收起/展开侧栏
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B') && isTeacher()) {
        e.preventDefault();
        toggleNav();
      }
    });

    // 端切换（gate → teacher / classroom）会改 body.className 与 nav.style.display，补一次同步
    document.addEventListener('click', function () { setTimeout(syncResizer, 0); });
    window.addEventListener('hashchange', function () { setTimeout(syncResizer, 50); });

    window.SG = window.SG || {};
    window.SG.syncResizer = syncResizer;
    window.SG.fitTree = fitTree;
    window.SG.toggleNav = toggleNav;
    window.SG.setNavHidden = setNavHidden;
    window.SG.isNavHidden = isHidden;
    syncResizer();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();