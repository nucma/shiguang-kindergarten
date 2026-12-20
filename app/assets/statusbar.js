/* =========================================================
   statusbar.js · 常驻状态栏（v2.0.7）
   前后台都有同一条：班级 · 当前时间 · 今日红花 · 公告 · 换台。
   右上角那枚按钮是同一个位置、同一个东西：
     教室大屏里写「后台」，点它进后台；
     后台里写「教室大屏」，点它回大屏。
   以前这是两套独立按钮（大屏一个 FAB、后台一个 tab），换台要记两处。

   实现上每次 sync 都整块重写 innerHTML：局部更新一旦某次因为数据还没就绪
   提前 return，屏幕上就会留一条「只有班名和时间」的空壳，而且很难自愈。
   整块重写的代价可以忽略，但状态栏永远和当前数据一致。
   ========================================================= */
(function () {
  'use strict';

  var HOST_ID = 'sgStatus';
  var clockTimer = 0;

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function role() {
    var cls = document.body.className || '';
    if (/(^|\s)role-classroom(\s|$)/.test(cls)) return 'classroom';
    if (/(^|\s)role-teacher(\s|$)/.test(cls)) return 'teacher';
    if (/(^|\s)role-parent(\s|$)/.test(cls)) return 'parent';
    return '';
  }

  function className() {
    var S = window.Store;
    try {
      var meta = S && S.db && S.db.meta ? S.db.meta : {};
      var g = S && S.curGrade ? S.curGrade() : null;
      return (meta.className || '本班') + (g && g.label ? ' · ' + g.label : '');
    } catch (e) { return '本班'; }
  }

  /** 今日全班小红花：给家长和老师一个「今天班里怎么样」的数 */
  function todayFlowers() {
    var S = window.Store;
    if (!S || !S.activeChildren || !S.todayCount) return null;
    try {
      var list = S.activeChildren() || [];
      var n = 0;
      for (var i = 0; i < list.length; i++) n += (S.todayCount(list[i].id) || 0);
      return n;
    } catch (e) { return null; }
  }

  function hhmm() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  function host() {
    var el = document.getElementById(HOST_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = HOST_ID;
      el.className = 'sg-status';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
      /* 事件委托：整块重写 innerHTML 后按钮依然可点，不用每次重新绑定 */
      el.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== el && !(t.dataset && (t.dataset.act || t.id))) t = t.parentNode;
        if (!t || t === el) return;
        var act = t.dataset ? t.dataset.act : '';
        if (act === 'ann' || t.id === 'sgsAnn') {
          var G = window.Guide;
          if (G && G.loadAnnounce) G.loadAnnounce(true).then(function (d) { G.openAnnounce(d); });
          return;
        }
        if (act === 'switch' || t.id === 'sgsSwitch') {
          if (role() === 'classroom') { location.hash = '#/teacher'; return; }
          if (location.hash && location.hash !== '#/') location.hash = '#/';
          if (window.Roles && Roles.start) { try { Roles.start('classroom'); return; } catch (err) { } }
          location.reload();
        }
      });
    }
    return el;
  }

  function sync() {
    if (!document.body) return;
    var el = host();
    var r = role();
    if (!r || r === 'parent') { el.hidden = true; return; }
    el.hidden = false;
    el.dataset.role = r;

    var n = todayFlowers();
    var toTeacher = r === 'classroom';
    /* 红点状态自己存一份：innerHTML 每次重写，靠读 DOM 会丢；guide 那边推进来就用它的值 */
    var unread = !!window.__sgAnnUnread;
    try {
      if (window.Guide && typeof Guide.unread === 'function') unread = window.__sgAnnUnread = !!Guide.unread();
    } catch (e) { }

    el.innerHTML =
      '<span class="sgs-class">' + esc(className()) + '</span>' +
      '<span class="sgs-sep" aria-hidden="true"></span>' +
      '<span class="sgs-time">' + hhmm() + '</span>' +
      '<span class="sgs-sep" aria-hidden="true"></span>' +
      '<span class="sgs-flow" title="今天全班收到的小红花" aria-label="今天全班 ' + (n == null ? 0 : n) + ' 朵小红花">' +
        '<svg class="ic"><use href="#ic-flower"/></svg><b>' + (n == null ? '—' : n) + '</b><span>朵</span></span>' +
      '<button type="button" class="sgs-btn" data-act="ann" aria-label="查看公告" title="公告">' +
        '<svg class="ic"><use href="#ic-info"/></svg>' +
        '<i class="sgs-dot"' + (unread ? '' : ' hidden') + '></i></button>' +
      '<button type="button" class="sgs-btn sgs-switch" data-act="switch" aria-label="' +
        (toTeacher ? '进入后台（需口令）' : '回到教室大屏') + '" title="' +
        (toTeacher ? '进入后台' : '回到教室大屏') + '">' +
        '<svg class="ic"><use href="#ic-' + (toTeacher ? 'cog' : 'screen') + '"/></svg><span>' +
        (toTeacher ? '后台' : '教室大屏') + '</span></button>';

    /* 大屏原来那枚独立的后台 FAB 收进状态栏，避免右上角两个「后台」 */
    var fab = document.getElementById('toTeacher');
    if (fab) fab.hidden = true;
    /* guide.js 挂到 cdevtag / nav-foot 的那一枚同步隐藏，入口统一到状态栏 */
    var ann = document.getElementById('annBtn');
    if (ann) ann.hidden = true;

    if (!clockTimer) clockTimer = setInterval(function () {
      var t = document.querySelector('#' + HOST_ID + ' .sgs-time');
      if (t) t.textContent = hhmm();
    }, 20000);
  }

  /** 公告红点：任何一处读了公告，这里立刻灭 */
  function dot(on) {
    window.__sgAnnUnread = !!on;
    var d = document.querySelector('#' + HOST_ID + ' .sgs-dot');
    if (d) d.hidden = !on;
  }
  window.SGStatus = { sync: sync, dot: dot };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(sync, 300); });
  else setTimeout(sync, 300);
  setTimeout(sync, 1200);
  setTimeout(sync, 3000);

  if (window.MutationObserver) {
    var mo = new MutationObserver(function () { sync(); });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  setInterval(sync, 15000);
})();
