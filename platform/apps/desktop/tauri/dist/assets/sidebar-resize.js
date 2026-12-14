/* =========================================================
   sidebar-resize.js · 侧栏宽度拖拽 + 窗口自适应
   - 纯原生 Pointer Events，零依赖；浏览器单机版与 Tauri 桌面端共用
   - 宽度写进 --nav-w（inline on <html>），覆盖 CSS 的 --nav-w-auto 自动档
   - 只在教师端、侧栏可见、宽度 > 720px 时激活手柄
   - resize / 拖拽后复用 App.fitTree() 重算花朵尺寸（100ms debounce）
   ========================================================= */
(function () {
  'use strict';

  var MIN = 160, MAX = 360, DEF = 220, KEY = 'sg_nav_w';
  var html = document.documentElement;
  var nav = null, handle = null, dragging = false, startX = 0, startW = 0, resizeTimer = 0;

  function clamp(w) { return Math.max(MIN, Math.min(MAX, Math.round(w))); }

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

  /** 写宽度；save=true 时落 localStorage（拖拽结束 / 键盘 / 双击） */
  function setWidth(w, save) {
    w = clamp(w);
    html.style.setProperty('--nav-w', w + 'px');
    if (save) { try { localStorage.setItem(KEY, String(w)); } catch (e) { } }
    fitTree();
  }

  /** 手柄可见性：教师端 + 侧栏未隐藏 + 非窄屏 */
  function syncResizer() {
    if (!handle) return;
    nav = nav || document.getElementById('nav');
    if (!nav) { handle.hidden = true; return; }
    var visible = /(^|\s)role-teacher(\s|$)/.test(document.body.className || '') &&
      getComputedStyle(nav).display !== 'none' && window.innerWidth > 720;
    handle.hidden = !visible;
  }

  function build() {
    if (handle) return;
    nav = document.getElementById('nav');
    if (!nav) return;

    handle = document.createElement('div');
    handle.id = 'navResizer';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', '调整侧栏宽度，左右方向键微调，双击复位');
    handle.tabIndex = 0;
    handle.title = '拖动调整侧栏宽度 · 双击复位 220px';
    document.body.appendChild(handle);

    // 恢复用户上次拖拽的宽度（自动档不被污染：未拖拽时不写 --nav-w）
    try {
      var saved = parseInt(localStorage.getItem(KEY), 10);
      if (saved >= MIN && saved <= MAX) html.style.setProperty('--nav-w', saved + 'px');
    } catch (e) { }

    handle.addEventListener('pointerdown', function (e) {
      if (handle.hidden) return;
      e.preventDefault();
      dragging = true;
      startX = e.clientX;
      startW = currentWidth();
      try { handle.setPointerCapture(e.pointerId); } catch (err) { }
      handle.classList.add('dragging');
    });

    handle.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      // 跟随指针，不抖动；每次都读 startW 保证往返一致
      setWidth(startW + (e.clientX - startX), false);
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      handle.classList.remove('dragging');
      try { handle.releasePointerCapture(e.pointerId); } catch (err) { }
      try { localStorage.setItem(KEY, String(currentWidth())); } catch (err) { }
    }
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);

    handle.addEventListener('dblclick', function () {
      html.style.removeProperty('--nav-w');            // 交回窗口宽度自动档
      try { localStorage.removeItem(KEY); } catch (e) { }
      fitTree();
    });

    handle.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? -16 : (e.key === 'ArrowRight' ? 16 : 0);
      if (d) { e.preventDefault(); setWidth(currentWidth() + d, true); }
      else if (e.key === 'Home') { e.preventDefault(); html.style.removeProperty('--nav-w');
        try { localStorage.removeItem(KEY); } catch (err) { } fitTree(); }
    });

    // 窗口尺寸变化：自动档由 CSS 媒体查询处理；这里只做花朵重算（100ms debounce）
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { syncResizer(); fitTree(); }, 100);
    });

    // 端切换（gate → teacher / classroom）会改 body.className 与 nav.style.display，补一次同步
    document.addEventListener('click', function () { setTimeout(syncResizer, 0); });
    window.addEventListener('hashchange', function () { setTimeout(syncResizer, 50); });

    window.SG = window.SG || {};
    window.SG.syncResizer = syncResizer;
    window.SG.fitTree = fitTree;
    syncResizer();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
