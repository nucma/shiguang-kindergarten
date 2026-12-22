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

  /* 桌面端是教师/教室场景，不提供家长端入口（浏览器单机版仍完整保留三端）。
     顶部不再放「教室大屏」页签：后台右上角状态栏（#sgStatus 的 sgs-switch）已经是
     唯一的换台入口，同一个动作在标题栏 / 侧栏底部 / 状态栏各放一枚就是重复入口。
     #sg-tabs 保留为空容器，只负责 flex:1 占位，让窗口按钮始终贴在标题栏最右端。 */
  var ROLES = [];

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
        '<span class="sg-logo"><img class="bk-logo" src="assets/brand/img/logo-128.png" alt="拾光"></span>' +
        '<span class="sg-bname">拾光</span>' +
      '</div>' +
      '<nav class="sg-menu" aria-label="应用菜单">' +
        '<div class="sg-mi-wrap">' +
          '<button type="button" class="sg-mi" data-mi="help" aria-haspopup="menu" aria-expanded="false" title="帮助">帮助' +
            '<svg class="sg-caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.4L6 8l3.5-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
          '<div class="sg-sub" role="menu" data-menu="help" hidden>' +
            '<button type="button" class="sg-sub-item" role="menuitem" data-act="help"><svg class="ic"><use href="#ic-book"/></svg><span>使用帮助</span></button>' +
            '<button type="button" class="sg-sub-item" role="menuitem" data-act="tour"><svg class="ic"><use href="#ic-play"/></svg><span>新手引导</span></button>' +
            '<button type="button" class="sg-sub-item" role="menuitem" data-act="ann"><svg class="ic"><use href="#ic-flag"/></svg><span>查看公告</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="sg-mi-wrap">' +
          '<button type="button" class="sg-mi" data-mi="about" aria-haspopup="menu" aria-expanded="false" title="关于">关于' +
            '<svg class="sg-caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.4L6 8l3.5-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
          '<div class="sg-sub" role="menu" data-menu="about" hidden>' +
            '<button type="button" class="sg-sub-item" role="menuitem" data-act="about"><svg class="ic"><use href="#ic-info"/></svg><span>关于拾光</span></button>' +
            '<button type="button" class="sg-sub-item" role="menuitem" data-act="update"><svg class="ic"><use href="#ic-refresh"/></svg><span>检查更新</span></button>' +
            '<button type="button" class="sg-sub-item" role="menuitem" data-act="log"><svg class="ic"><use href="#ic-clock"/></svg><span>更新日志</span></button>' +
          '</div>' +
        '</div>' +
      '</nav>' +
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

    /* 页面导航（返回 / 前进 / 主页）的悬浮胶囊已按需求删除：
       不再在右下角挂「‹ 主页 ›」浮窗，页面导航只用快捷键 Alt+← / Alt+→ / Alt+Home。 */
    var oldFloat = document.getElementById('sgFloat');
    if (oldFloat && oldFloat.parentNode) oldFloat.parentNode.removeChild(oldFloat);

    /* 窗框区域拖动：data-tauri-drag-region 的命中要求 e.target 恰好带属性，
       状态栏、设备胶囊是后挂的独立浮层，会把整条标题栏的空白吃掉。
       改成文档级兜底：落在窗框区域、又不是可点元素，就显式发起窗口拖动。 */
    var FRAME = '#sg-shell, .sg-status, .cdevtag';
    var NO_DRAG = 'button, a, input, select, textarea, label, [role="button"], [contenteditable="true"], [data-no-drag]';
    document.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || !e.target || !e.target.closest) return;
      if (e.target.closest(NO_DRAG)) return;
      if (!e.target.closest(FRAME)) return;
      try { e.preventDefault(); } catch (err) { }
      invoke('start_dragging').catch(function () { });
    });
    /* 双击标题栏空白 = 最大化 / 还原 */
    document.addEventListener('dblclick', function (e) {
      if (!e.target || !e.target.closest) return;
      if (e.target.closest(NO_DRAG)) return;
      if (!e.target.closest('#sg-shell')) return;
      invoke('internal_toggle_maximize').then(function () { setTimeout(syncMaxIcon, 60); }).catch(function () { });
    });

    // 窗口按钮
    Array.prototype.forEach.call(shell.querySelectorAll('.sg-wb'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var w = b.getAttribute('data-win');
        if (w === 'min') invoke('minimize');
        else if (w === 'max') {
          invoke('internal_toggle_maximize').then(function () { setTimeout(syncMaxIcon, 60); }).catch(function () { });
        } else if (w === 'close') invoke('close');
      });
    });

    // 左上角应用菜单：帮助 / 关于（标题栏不再放编辑、窗口两项）
    function menuAct(k) {
      if (k === 'help') {
        try { if (window.UI && UI.close) UI.close(); } catch (e) { }
        if (window.App && App.role === 'teacher' && App.pages && App.pages.help) { App.go('help'); return; }
        var hh = '#/teacher/help';
        if (location.hash === hh && window.Roles) { try { window.Roles.start('teacher'); } catch (e) { } }
        else { try { location.hash = hh; } catch (e) { } }
        return;
      }
      if (k === 'about') {
        var kb = document.getElementById('krAbout');
        if (kb) { kb.click(); return; }
        if (window.App && App.go) { try { App.go('about'); } catch (e) { } }
      }
    }
    function closeMenus() {
      Array.prototype.forEach.call(shell.querySelectorAll('.sg-mi-wrap'), function (w) {
        var sub = w.querySelector('.sg-sub'), b = w.querySelector('.sg-mi');
        if (sub) sub.hidden = true;
        if (b) b.setAttribute('aria-expanded', 'false');
        w.classList.remove('is-open');
      });
    }
    function openAboutThen(sel) {
      menuAct('about');
      var tries = 0;
      (function pick() {
        var el = document.querySelector(sel);
        if (el) { try { el.click(); } catch (err) { } return; }
        if (tries++ < 15) setTimeout(pick, 90);
      })();
    }
    function subAct(act) {
      closeMenus();
      if (act === 'help') { menuAct('help'); return; }
      if (act === 'about') { menuAct('about'); return; }
      if (act === 'tour') {
        try {
          if (window.Guide && Guide.startTour) {
            if (window.App && App.role && App.role !== 'teacher') {
              menuAct('help');
              setTimeout(function () { try { Guide.startTour(null, true); } catch (err) { } }, 260);
            } else {
              Guide.startTour(null, true);
            }
            return;
          }
        } catch (err) { }
        menuAct('help');
        return;
      }
      if (act === 'ann') {
        try {
          if (window.Guide && Guide.openAnnounceFast) { Guide.openAnnounceFast(); return; }
        } catch (err) { }
        menuAct('help');
        return;
      }
      if (act === 'update') { openAboutThen('#updCheck'); return; }
      if (act === 'log') { openAboutThen('#updLogBtn'); return; }
    }
    Array.prototype.forEach.call(shell.querySelectorAll('.sg-mi'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var wrap = b.parentNode, sub = wrap.querySelector('.sg-sub');
        var wasOpen = sub && !sub.hidden;
        closeMenus();
        if (!wasOpen) {
          sub.hidden = false;
          b.setAttribute('aria-expanded', 'true');
          wrap.classList.add('is-open');
        }
      });
    });
    Array.prototype.forEach.call(shell.querySelectorAll('.sg-sub-item'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        subAct(b.getAttribute('data-act'));
      });
    });
    document.addEventListener('pointerdown', function (e) {
      if (!e.target || !e.target.closest || !e.target.closest('.sg-mi-wrap')) closeMenus();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenus();
    });
    document.addEventListener('keydown', function (e) {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var k = (e.key || '').toLowerCase();
      if (k === 'h') { e.preventDefault(); menuAct('help'); }
      else if (k === 'a') { e.preventDefault(); menuAct('about'); }
    });

    // 页面导航：走 App 的页面历史，不再各自 iframe 式地跳转
    Array.prototype.forEach.call(document.querySelectorAll('#sgFloat [data-nav]'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var k = b.getAttribute('data-nav');
        if (!window.App) return;
        if (k === 'back') App.back && App.back();
        else if (k === 'forward') App.forward && App.forward();
        else if (k === 'home') App.home && App.home();
      });
    });
    document.addEventListener('keydown', function (e) {
      if (!e.altKey || !window.App) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); App.back && App.back(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); App.forward && App.forward(); }
      else if (e.key === 'Home') { e.preventDefault(); App.home && App.home(); }
    });
    syncNav();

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

    /* 开机自启 / 快捷方式带 --classroom 启动：直接进教室大屏；
       设置里勾了「启动后全屏」也在这里补一次（Rust 侧已按参数全屏，双保险）。 */
    rawInvoke('boot_classroom').then(function (on) {
      if (on && window.Roles && window.Roles.start) {
        try { window.Roles.start('classroom'); } catch (e) { }
      }
    }).catch(function () { });
    if (localStorage.getItem('sg_boot_fs') === '1') rawInvoke('set_fullscreen', { on: true }).catch(function () { });
  }

  /* 全屏切换：优先借现有 fullToggle（会同步 html.sg-fs / 侧栏悬浮样式），没有就直接调 Rust 命令 */
  function toggleFullscreen() {
    var ft = document.getElementById('fullToggle');
    if (ft) { ft.click(); return; }
    var on = !document.documentElement.classList.contains('sg-fs');
    rawInvoke('set_fullscreen', { on: on }).then(function () {
      document.documentElement.classList.toggle('sg-fs', on);
    }).catch(function () { });
  }

  /* 自定义 Rust 命令不带 plugin: 前缀，单独一个出口 */
  function rawInvoke(cmd, args) {
    try { return window.__TAURI_INTERNALS__.invoke(cmd, args || {}); }
    catch (e) { return Promise.reject(e); }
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

  /* 前进/后退/主页的可用态：栈底禁用返回，栈顶禁用前进 */
  function syncNav() {
    if (!window.App || !App.hist) return;
    var h = App.hist;
    var host = document.getElementById('sgFloat') || shell;
    if (!host) return;
    var back = $('[data-nav="back"]', host), fwd = $('[data-nav="forward"]', host);
    if (back) { back.disabled = h.idx <= 0; back.setAttribute('aria-disabled', h.idx <= 0 ? 'true' : 'false'); }
    if (fwd) { fwd.disabled = h.idx >= h.stack.length - 1; fwd.setAttribute('aria-disabled', h.idx >= h.stack.length - 1 ? 'true' : 'false'); }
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

  window.DesktopShell = { build: build, sync: syncActive, syncNav: syncNav };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();})();
