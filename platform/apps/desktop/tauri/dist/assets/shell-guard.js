/* =========================================================
   shell-guard.js · 去掉 WebView2 的浏览器痕迹（v2.0.9）
   - 右键不再弹「重新加载 / 检查 / 另存为」这类浏览器菜单
     需要保留右键的元素加 data-allow-ctx 即可
   - F5 / Ctrl+R / Ctrl+P / Ctrl+S / Ctrl+F / F12 / Ctrl+滚轮缩放 一律吞掉
   - 图片、链接、文字不再能被拖出去变成另一个窗口
   - 只拦浏览器级别的默认行为，输入框里的 Ctrl+C/V/X/A/Z 全部照常
   ========================================================= */
(function () {
  'use strict';

  var IS_MAC = /mac/i.test(navigator.platform || '');

  /* ---------- 1. 右键菜单 ----------
     只挡 WebView2 自带的浏览器菜单（重新加载 / 检查 / 另存为），
     不 stopPropagation —— 页面自己绑在卡片上的右键行为要继续能收到。 */
  function onCtx(e) {
    var t = e.target;
    if (t && t.closest && t.closest('[data-allow-ctx]')) return;
    e.preventDefault();
  }
  document.addEventListener('contextmenu', onCtx, true);

  /* ---------- 2. 快捷键 ---------- */
  var BLOCK_CTRL = {
    r: 1, p: 1, s: 1, f: 1, u: 1, j: 1,
    '+': 1, '-': 1, '=': 1, '0': 1
  };

  function isEditable(el) {
    if (!el) return false;
    var tag = (el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }

  function onKey(e) {
    var k = (e.key || '').toLowerCase();
    var mod = IS_MAC ? e.metaKey : e.ctrlKey;

    // 开发者工具 / 刷新 / 打印 / 查找 / 源码 / 缩放
    if (e.key === 'F5' || e.key === 'F12' || e.key === 'F7') {
      e.preventDefault(); e.stopPropagation(); return;
    }
    if (mod && e.shiftKey && (k === 'r' || k === 'i' || k === 'j' || k === 'c')) {
      e.preventDefault(); e.stopPropagation(); return;
    }
    if (mod && !e.shiftKey && BLOCK_CTRL[k]) {
      // Ctrl+F 在名册等搜索框里是有用的，交给页面自己处理
      if (k === 'f' && isEditable(document.activeElement)) return;
      e.preventDefault(); e.stopPropagation(); return;
    }
    // 后退 / 前进：WebView2 会真的翻历史，大屏上等于把老师甩出去
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault(); e.stopPropagation(); return;
    }
    // 空格 / 方向键在按钮上滚动页面，容易误触，仍保留给页面自己决定
  }
  document.addEventListener('keydown', onKey, true);

  /* ---------- 3. Ctrl + 滚轮缩放 ---------- */
  document.addEventListener('wheel', function (e) {
    if (e.ctrlKey) { e.preventDefault(); }
  }, { passive: false, capture: true });

  /* ---------- 4. 拖拽：图片 / 链接 / 选中文字不再拖出窗口 ---------- */
  document.addEventListener('dragstart', function (e) {
    var t = e.target;
    if (isEditable(t)) return;
    e.preventDefault();
  }, true);

  /* ---------- 5. 阻止窗口级拖放打开文件 ---------- */
  ['dragover', 'drop'].forEach(function (n) {
    window.addEventListener(n, function (e) {
      if (isEditable(e.target)) return;
      e.preventDefault();
    }, false);
  });

  /* ---------- 6. 缩放锁定：WebView2 允许 Ctrl+滚轮改 zoom，再次兜底 ---------- */
  try {
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', function () {
        var z = window.visualViewport.scale;
        if (z && Math.abs(z - 1) > 0.01) document.documentElement.style.zoom = '';
      });
    }
  } catch (e) { }
})();
