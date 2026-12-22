/* =========================================================
   resize-smooth.js · 窗口缩放跟手
   拖动窗口边框时在 <html> 上加 .sg-window-resizing：
   - 暂停会按新视口尺寸做布局过渡的组件（今日展示水位/进度条/时间轴圆点等）
   - 临时撤掉花朵与背景装饰的大图层滤镜/动画，避免每帧重算上百个合成层
   - 暂停天气粒子重绘，缩放结束再按新尺寸补画
   停止缩放 160ms 后移除标记并派发 sg-resize-idle，恢复正常外观与动效。
   ========================================================= */
(function () {
  'use strict';
  var root = document.documentElement;
  var idleTimer = 0;
  var active = false;

  function begin() {
    if (!active) {
      active = true;
      root.classList.add('sg-window-resizing');
      try { window.dispatchEvent(new CustomEvent('sg-resize-start')); } catch (e) { }
    }
    clearTimeout(idleTimer);
    idleTimer = setTimeout(end, 160);
  }

  function end() {
    if (!active) return;
    active = false;
    clearTimeout(idleTimer);
    idleTimer = 0;
    root.classList.remove('sg-window-resizing');
    try { window.dispatchEvent(new CustomEvent('sg-resize-idle')); } catch (e) { }
  }

  window.addEventListener('resize', begin, { passive: true });
  window.addEventListener('blur', end, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) end(); });

  window.SGResizeSmooth = { begin: begin, end: end };
})();