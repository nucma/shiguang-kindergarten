/* =========================================================
   ui-search.js · 通用页面搜索
   规则：不用每页各写一套。页面渲染完自动判断「这一页有没有值得搜的一堆条目」，
   有就在标题栏右侧插一个搜索框，输入即过滤表格行 / 卡片网格 / 时间线条目。
   过滤只动 display，不改数据，清空即恢复。
   ========================================================= */
(function () {
  'use strict';

  var ROW_SEL = 'table.tbl > tbody > tr';
  var BLOCK_SEL = [
    '.kids-grid > *', '.kid-card', '.duty-cards > *', '.gift-grid > *',
    '.score-list > *', '.tl > .it', '.list > *', '.fam-list > *', '.att-grid > *'
  ].join(',');

  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

  function targets(root) {
    var rows = Array.prototype.slice.call(root.querySelectorAll(ROW_SEL));
    if (rows.length >= 6) return rows;
    var blocks = Array.prototype.slice.call(root.querySelectorAll(BLOCK_SEL));
    if (blocks.length >= 8) return blocks;
    return [];
  }

  function mount() {
    var view = document.querySelector('#view');
    if (!view) return;
    var chrome = view.querySelector('.page-chrome');
    if (!chrome || chrome.querySelector('.pg-search')) return;
    if (document.body.classList.contains('role-classroom')) return;
    var items = targets(view);
    if (!items.length) return;
    var host = chrome.querySelector('.phead .right') || chrome.querySelector('.phead') || chrome;
    var box = document.createElement('div');
    box.className = 'pg-search';
    box.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#ic-search"/></svg>' +
      '<input class="inp" type="search" placeholder="搜名字或关键词" aria-label="在本页搜索">' +
      '<button type="button" class="pg-search-x" aria-label="清空搜索" hidden>' +
      '<svg class="ic"><use href="#ic-close"/></svg></button>';
    host.insertBefore(box, host.firstChild);
    var inp = box.querySelector('input');
    var clr = box.querySelector('.pg-search-x');
    function apply() {
      var q = norm(inp.value);
      clr.hidden = !q;
      items.forEach(function (el) {
        var hit = !q || norm(el.textContent).indexOf(q) >= 0;
        el.style.display = hit ? '' : 'none';
      });
      box.classList.toggle('on', !!q);
    }
    inp.addEventListener('input', apply);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { inp.value = ''; apply(); inp.blur(); }
    });
    clr.addEventListener('click', function () { inp.value = ''; apply(); inp.focus(); });
  }

  var lastRoute = '';
  function tick() {
    if (!window.App || !App.route) return;
    if (App.route === lastRoute) return;
    lastRoute = App.route;
    setTimeout(mount, 60);
  }
  document.addEventListener('DOMContentLoaded', function () { setTimeout(tick, 400); });
  window.addEventListener('hashchange', function () { setTimeout(tick, 200); });
  /* App.go 不触发 hashchange 时会漏，这里低频轮询兜底（开销可忽略） */
  setInterval(tick, 700);
  window.SGSearch = { mount: mount, tick: tick };
})();
