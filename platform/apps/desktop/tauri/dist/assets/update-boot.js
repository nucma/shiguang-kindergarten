/* =========================================================
   update-boot.js · 开机自检更新（仅桌面端）
   流程：启动 6 秒后（让公告、引导先落位）→ 拉 releases 取最高版本 →
         比本地版本新就自动下载安装包 → 下完弹一张提示，点「立即安装」拉起安装程序。
   设计取舍：
   - 只下载、不静默安装。安装要过 UAC，静默装会被系统拦，也不礼貌；
   - 同一个版本只提示一次（localStorage sg_upd_boot_last），点「稍后」也记住；
   - 任一环节失败都静默，不影响开机进大屏；手动入口仍在「关于 → 检测更新」。
   ========================================================= */
(function () {
  'use strict';

  var LAST_KEY = 'sg_upd_boot_last';
  var BOOT_DELAY = 3500;        /* 与公告/引导错开，避免三张卡同屏（公告提速后同步提前） */
  var POLL_MS = 900, POLL_MAX = 10 * 60 * 1000;
  var SRC = [
    { name: 'Gitee', list: 'https://gitee.com/api/v5/repos/nucma/shiguang-kindergarten/releases?per_page=12&page=1' },
    { name: 'GitHub', list: 'https://api.github.com/repos/nucma/shiguang-kindergarten/releases?per_page=12&page=1' }
  ];

  function isTauri() {
    return !!(window.__TAURI_INTERNALS__ && typeof window.__TAURI_INTERNALS__.invoke === 'function');
  }
  function inv(cmd, args) { return window.__TAURI_INTERNALS__.invoke(cmd, args || {}); }
  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { }
    return null;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function parts(t) {
    return String(t || '').replace(/^v/i, '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
  }
  function isNewer(a, b) {
    var x = parts(a), y = parts(b);
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var p = x[i] || 0, q = y[i] || 0;
      if (p !== q) return p > q;
    }
    return false;
  }
  /* 安装包候选：安装器（setup/install）优先，其次 .exe，.msi 最后；同类体积大的优先。
       返回整份候选列表（按优先级排好），下载时主源失败自动换下一个源重试。 */
  function pickAssets(assets) {
    var list = (assets || []).filter(function (a) {
      var n = String((a && (a.name || a.filename)) || '');
      return /\.(exe|msi)$/i.test(n);
    });
    function score(a) {
      var n = String(a.name || a.filename || '').toLowerCase();
      if (/(setup|install|安装)/.test(n) && /\.exe$/.test(n)) return 0;
      if (/\.exe$/.test(n)) return 1;
      return 2;
    }
    list.sort(function (a, b) {
      var d = score(a) - score(b);
      if (d) return d;
      return (Number(b.size) || 0) - (Number(a.size) || 0);
    });
    var seen = {}, out = [];
    list.forEach(function (a) {
      var n = String(a.name || a.filename || '');
      var url = a.browser_download_url || a.download_url || a.html_url || '';
      if (!n || !url) return;
      if (seen[n]) return;
      seen[n] = 1;
      out.push({ name: n, url: url, size: Number(a.size) || 0 });
    });
    return out;
  }
  function fetchJson(url, ms) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 4500);
    return fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function (e) { clearTimeout(t); throw e; });
  }

  /* 两个源并行拉（各 4.5 秒超时），谁给到更高版本用谁；同版本把两边的安装包合并成候选队列 */
  function bestRelease() {
    var jobs = SRC.map(function (src) {
      return fetchJson(src.list, 4500).then(function (data) {
        var arr = Array.isArray(data) ? data : [];
        var best = null;
        arr.forEach(function (d) {
          if (!d || !d.tag_name || d.draft) return;
          if (!best || isNewer(d.tag_name, best.tag_name)) best = d;
        });
        return best ? { src: src.name, best: best } : null;
      }, function () { return null; });
    });
    return Promise.all(jobs).then(function (list) {
      list = list.filter(Boolean);
      if (!list.length) return null;
      var top = list[0];
      list.forEach(function (x) { if (isNewer(x.best.tag_name, top.best.tag_name)) top = x; });
      var tag = top.best.tag_name;
      var assets = [];
      list.forEach(function (x) {
        if (String(x.best.tag_name).replace(/^v/i, '') !== String(tag).replace(/^v/i, '')) return;
        pickAssets(x.best.assets).forEach(function (a) {
          a.src = x.src;
          assets.push(a);
        });
      });
      /* 发布说明取最长的一条（两个源里通常有一个是精简的） */
      var body = '';
      list.forEach(function (x) {
        if (String(x.best.tag_name).replace(/^v/i, '') === String(tag).replace(/^v/i, '')) {
          var b = String(x.best.body || '');
          if (b.length > body.length) body = b;
        }
      });
      return { tag: tag, body: body, src: top.src, assets: assets, asset: assets[0] || null };
    });
  }
  function logLines(body) {
    var raw = String(body || '').replace(/\r/g, '').trim();
    if (!raw) return [];
    return raw.split('\n').map(function (l) {
      var t = l.trim();
      var h = /^#{1,6}\s+/.test(t);
      t = t.replace(/^#{1,6}\s*/, '')
        .replace(/^[-*+]\s+/, '· ')
        .replace(/^>\s*/, '')
        .replace(/\*\*/g, '')
        .replace(/`/g, '');
      return { t: t, h: h };
    }).filter(function (x) {
      if (!x.t) return false;
      if (/^[-=_]{3,}$/.test(x.t)) return false;
      /* 标题本身就是版本号时不用再写一遍，弹窗标题已经有了 */
      if (x.h && /\bv?\d+\.\d+/.test(x.t)) return false;
      return true;
    });
  }

  var polling = false;
  /* 下载：按候选列表依次尝试（主源失败自动换另一个仓库的同一安装包），每次尝试结束前不清状态不弹窗 */
  function startDownload(rel) {
    if (polling) return;
    polling = true;
    var cand = (rel.assets && rel.assets.length) ? rel.assets.slice() : (rel.asset ? [rel.asset] : []);
    var i = 0;
    function finish(ok, path) {
      polling = false;
      if (ok) showReady(rel, String(path || ''));
    }
    function attempt() {
      if (i >= cand.length) { finish(false); return; }
      var a = cand[i++];
      inv('download_update', { url: a.url, filename: a.name }).then(function (ok) {
        if (ok === false) { attempt(); return; }
        var until = Date.now() + POLL_MAX;
        var started = Date.now();
        var timer = setInterval(function () {
          inv('download_status').then(function (s) {
            s = s || {};
            if (s.state === 'done') {
              clearInterval(timer);
              finish(true, s.path);
            } else if (s.state === 'error') {
              /* 刚发起的下载可能读到上一次留下的 error，给 1.2 秒宽限 */
              if (Date.now() - started < 1200) return;
              clearInterval(timer);
              attempt();                       /* 换下一个源重试；全失败则静默收工 */
            } else if (Date.now() > until) {
              clearInterval(timer);
              finish(false);
            }
          }, function () { /* 单次轮询失败不判死 */ });
        }, POLL_MS);
      }, function () { attempt(); });
    }
    attempt();
  }
  function closeModal(el) {
    if (!el || !el.parentNode) return;
    el.parentNode.removeChild(el);
  }

  function showReady(rel, path) {
    if (document.getElementById('updBootModal')) return;
    var el = document.createElement('div');
    el.className = 'sg-modal';
    el.id = 'updBootModal';
    el.innerHTML =
      '<div class="sg-modal-mask" data-close="1"></div>' +
      '<div class="sg-sheet" role="dialog" aria-modal="true" aria-labelledby="updBootTitle">' +
        '<div class="sg-sheet-h"><span class="sg-sheet-ic"><svg class="ic"><use href="#ic-refresh"/></svg></span>' +
          '<h2 id="updBootTitle">新版本 ' + esc(rel.tag) + '</h2>' +
          '<button type="button" class="sg-x" data-close="1" aria-label="关闭"><svg class="ic"><use href="#ic-close"/></svg></button></div>' +
          '<div class="sg-sheet-b">' +
            '<div class="upd-rel-b" style="max-height:320px;overflow-y:auto;padding-right:6px">' +
              (function () {
                var ls2 = logLines(rel.body);
                if (!ls2.length) return '<span class="muted">这一版没写发布说明。</span>';
                return ls2.map(function (x) { return x.h ? '<b>' + esc(x.t) + '</b>' : esc(x.t); }).join('<br>');
              })() +
            '</div>' +
          '</div>' +
        '<div class="sg-sheet-f">' +
          '<button type="button" class="btn" data-close="1" id="updBootLater">稍后</button>' +
          '<button type="button" class="btn primary" id="updBootGo">立即安装</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(el);

    var later = el.querySelector('#updBootLater');
    if (later) later.onclick = function () { ls(LAST_KEY, rel.tag); closeModal(el); };

    var go = el.querySelector('#updBootGo');
    if (go) go.onclick = function () {
      ls(LAST_KEY, rel.tag);
      inv('install_update', { path: path }).then(function (ok) {
        closeModal(el);
        if (window.UI && UI.toast) {
          UI.toast(ok === false ? '安装程序没能启动，请到更新目录手动运行' : '安装程序已启动，请在系统弹窗点「是」',
            ok === false ? 'bad' : 'ok');
        }
      }, function () {
        if (window.UI && UI.toast) UI.toast('安装程序没能启动，请到更新目录手动运行', 'bad');
      });
    };

    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') && !e.target.closest('#updBootGo')) closeModal(el);
    });
  }

  function run() {
    /* 同一页面只跑一份：脚本被重复引入或缺省时的二次注入都不会重复下载 */
    if (window.__sgUpdBootRan) return;
    window.__sgUpdBootRan = true;
    if (!isTauri()) return;
    var cur = window.APP_VERSION || '';
    if (!cur) return;
    bestRelease().then(function (rel) {
      if (!rel || !rel.asset) return;
      if (!isNewer(rel.tag, cur)) return;
      if (ls(LAST_KEY) === rel.tag) return;
      /* 正在弹公告/引导时先等一轮，别把提示压在人眼前 */
      var wait = 0;
      var t = setInterval(function () {
        wait += 1500;
        var busyModal = document.querySelector('.sg-modal:not(#updBootModal):not([hidden])');
        var touring = document.body.classList.contains('sg-tour-open');
        if ((!busyModal && !touring) || wait > 30000) {
          clearInterval(t);
          startDownload(rel);
        }
      }, 1500);
    }).catch(function () { });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(run, BOOT_DELAY); });
  } else {
    setTimeout(run, BOOT_DELAY);
  }
})();
