/* =========================================================
   desktop-shell.js · 桌面端应用外壳（仅 Tauri 环境激活）
   在网页内容之上提供一条原生感标题栏：品牌 + 三端切换 + 窗口按钮。
   浏览器单机版（file:// / http）不注入任何内容，完全不影响原页面。
   ========================================================= */
(function () {
  'use strict';

  function isTauri() {
    return !!(window.__TAURI_INTERNALS__ || window.__TAURI__);
  }
  function invoke(cmd, args) {
    try {
      return window.__TAURI_INTERNALS__.invoke('plugin:window|' + cmd, args || {});
    } catch (e) { return Promise.reject(e); }
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 桌面端是教师/教室场景，不提供家长端入口（浏览器单机版仍完整保留三端）
     教室端右上角已有独立「后台」按钮，顶部不再重复放大屏后台入口；
     教师端顶部只保留「教室大屏」入口，便于一键进入教室大屏。 */
  var ROLES = [
    { key: 'classroom', label: '教室大屏', icon: 'ic-screen' }
  ];

  var shell, tabBar;

  function build() {
    if (!isTauri() || $('#sg-shell')) return;
    document.documentElement.classList.add('sg-desktop');

    shell = document.createElement('header');
    shell.id = 'sg-shell';
    /* deep：整条标题栏空白处都可拖动。
       注意 "false" 只加在按钮本身——若加在 .sg-tabs 容器(flex:1)上会阻断整条中间区域拖动。
       Tauri 默认已把 button 视为 clickable 不触发拖动，无需给容器加 false。 */
    shell.setAttribute('data-tauri-drag-region', 'deep');
    shell.innerHTML =
      '<div class="sg-brand">' +
        '<span class="sg-logo"><svg class="ic"><use href="#ic-flowerBig"/></svg></span>' +
        '<span class="sg-bname">拾光<small>班级成长记录</small></span>' +
      '</div>' +
      '<nav class="sg-tabs" id="sg-tabs" aria-label="切换端">' +
        ROLES.map(function (r) {
          return '<button type="button" class="sg-tab" data-role="' + r.key + '">' +
            '<svg class="ic"><use href="#' + r.icon + '"/></svg>' + r.label + '</button>';
        }).join('') +
      '</nav>' +
      '<div class="sg-win">' +
        '<button type="button" class="sg-wb" data-win="min" title="最小化" aria-label="最小化">' +
          '<svg viewBox="0 0 16 16"><path d="M3 8h10"/></svg></button>' +
        '<button type="button" class="sg-wb" data-win="max" title="最大化" aria-label="最大化">' +
          '<svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9" rx="1"/></svg></button>' +
        '<button type="button" class="sg-wb close" data-win="close" title="关闭" aria-label="关闭">' +
          '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>' +
      '</div>';
    document.body.insertBefore(shell, document.body.firstChild);
    tabBar = $('#sg-tabs', shell);

    // 窗口按钮
    Array.prototype.forEach.call(shell.querySelectorAll('.sg-wb'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var w = b.getAttribute('data-win');
        if (w === 'min') invoke('minimize');
        else if (w === 'max') {
          invoke('internal_toggle_maximize').then(function () { setTimeout(syncMaxIcon, 60); });
        } else if (w === 'close') invoke('close');
      });
    });

    // 两端切换：复用 roles.js 的路由，避免重复权限逻辑
    Array.prototype.forEach.call(tabBar.querySelectorAll('.sg-tab'), function (b) {
      b.addEventListener('click', function () {
        var role = b.getAttribute('data-role');
        var hash = role === 'classroom' ? '#/classroom' : '#/';
        if (location.hash === hash || (role === 'teacher' && !location.hash)) {
          window.Roles && window.Roles.start(role);
        } else {
          location.hash = hash;
        }
      });
    });

    window.addEventListener('hashchange', function () { guardRoute(); syncActive(); });
    guardRoute();
    syncActive();
    syncMaxIcon();
  }

  /* 桌面端无家长端：拦回教师端（防残留链接 / 手动改 hash 误入） */
  function guardRoute() {
    if (!isTauri() || !window.Roles || !window.Roles.detectRole) return;
    if (window.Roles.detectRole() === 'parent') window.Roles.goHash('#/');
  }

  function syncActive() {
    if (!tabBar || !window.Roles) return;
    var cur = window.Roles.detectRole();
    /* 教室端顶部不再显示任何切换页签：返回后台走页面右上角的「后台」按钮 */
    if (shell) shell.classList.toggle('is-classroom', cur === 'classroom');
    Array.prototype.forEach.call(tabBar.querySelectorAll('.sg-tab'), function (b) {
      var on = b.getAttribute('data-role') === cur;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  function syncMaxIcon() {
    var b = shell && $('[data-win="max"]', shell);
    if (!b) return;
    invoke('is_maximized').then(function (v) {
      b.innerHTML = v
        ? '<svg viewBox="0 0 16 16"><rect x="2.5" y="4.5" width="8" height="8" rx="1"/><path d="M5.5 4.5v-2h8v8h-2"/></svg>'
        : '<svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9" rx="1"/></svg>';
      b.title = v ? '还原' : '最大化';
    }).catch(function () { });
  }

  // 全屏进入/退出时，隐藏或恢复外壳栏；同时同步 html.sg-fs，避免残留 48px 顶部占位
  document.addEventListener('fullscreenchange', function () {
    var on = !!document.fullscreenElement;
    document.documentElement.classList.toggle('sg-fs', on);
    if (!shell) return;
    shell.style.display = on ? 'none' : '';
  });

  window.DesktopShell = { build: build, sync: syncActive };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
