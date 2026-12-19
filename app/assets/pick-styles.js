/* =========================================================
   pick-styles.js · 抽签的几种玩法（教室大屏）
   抽出谁只有一个答案：调用方先在名单里定好 target，这里只负责
   把「怎么抽出来」演给孩子看。所有方式最后都回调 done()。

   为什么不在 CSS 里做纯动画：抓娃娃有「下降-夹住-上升-挪到出口」
   四个阶段，跑马灯要按孩子的真实数量决定盒子数，纯 CSS 写不出来，
   所以统一用 DOM + transition 串时间线。
   ========================================================= */
(function () {
  'use strict';

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function face(c) {
    var link = window.S && S.img ? S.img(c.photo) : '';
    if (link) return '<img src="' + esc(link) + '" alt="">';
    return '<span class="ps-face-ch">' + esc(String(c.name || '?').slice(0, 1)) + '</span>';
  }
  function reduceMotion() {
    try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function later(fn, ms) { return setTimeout(fn, reduceMotion() ? Math.min(ms, 120) : ms); }

  /* 五种玩法：lamp 由 kidPick 的网格自己做，这里补另外四种 + 一个抽签筒 */
  var LIST = [
    { k: 'lamp', n: '跑马灯', ic: 'wheel', d: '灯沿着小脸一圈圈跑，停在哪位就是哪位' },
    { k: 'slot', n: '老虎机', ic: 'timer', d: '三列头像哗啦啦滚动，一格一格停下来' },
    { k: 'claw', n: '抓娃娃', ic: 'gift', d: '小爪子伸进娃娃池，夹住一个提上来' },
    { k: 'box', n: '开盲盒', ic: 'gift', d: '一墙小盒子，灯扫过去停在哪只就开哪只' },
    { k: 'card', n: '翻卡片', ic: 'book', d: '一叠卡片洗一洗，翻开的那张写着名字' },
    { k: 'drum', n: '抽签筒', ic: 'pencil', d: '摇一摇签筒，一支木签自己弹出来' }
  ];

  function clear(host) { host.innerHTML = ''; host.classList.add('ps-stage'); }

  /* ---------- 1. 老虎机：三列竖排头像滚动后定格 ---------- */
  function runSlot(host, kids, target, done) {
    clear(host);
    var col = function (dur, stop) {
      var list = kids.slice();
      var html = '';
      for (var r = 0; r < 3; r++) {
        for (var i = 0; i < list.length; i++) {
          html += '<span class="ps-slot-cell" data-r="' + r + '">' + face(list[i]) + '</span>';
        }
      }
      return html;
    };
    host.innerHTML = '<div class="ps-slot" id="psSlot">' +
      [0, 1, 2].map(function (i) { return '<div class="ps-slot-reel" data-reel="' + i + '">' + col() + '</div>'; }).join('') +
      '<div class="ps-slot-line" aria-hidden="true"></div></div>';
    var reels = host.querySelectorAll('.ps-slot-reel');
    var cellH = 1;
    var firstCell = $('.ps-slot-cell', host);
    if (firstCell) cellH = firstCell.getBoundingClientRect().height || 76;
    var kidsN = kids.length || 1;
    Array.prototype.forEach.call(reels, function (reel, i) {
      var offset = (2 * kidsN + kids.indexOf(target)) * cellH;   // 滚两圈后停在 target 那一行
      setTimeout(function () {
        reel.style.transitionDuration = (1.1 + i * 0.45) + 's';
        reel.style.transform = 'translateY(' + (-offset) + 'px)';
      }, 30);
    });
    later(function () {
      host.classList.add('ps-hit');
      later(done, 520);
    }, 1100 + 2 * 450 + 240);
  }

  /* ---------- 2. 抓娃娃：爪子下降—夹住—提出—落到出口 ---------- */
  function runClaw(host, kids, target, done) {
    clear(host);
    var pool = kids.slice(0, 14);
    if (pool.indexOf(target) < 0) pool.push(target);
    host.innerHTML = '<div class="ps-claw">' +
      '<div class="ps-claw-rail"><span class="ps-claw-arm" id="psArm">' +
      '<i class="ps-claw-rope"></i><i class="ps-claw-grip"></i></span></div>' +
      '<div class="ps-claw-pit">' + pool.map(function (c) {
        return '<span class="ps-claw-doll' + (c.id === target.id ? ' is-target' : '') + '" data-cid="' + esc(c.id) + '">' + face(c) + '</span>';
      }).join('') + '</div>' +
      '<div class="ps-claw-drop" id="psDrop"></div></div>';
    var arm = $('#psArm', host), doll = host.querySelector('.ps-claw-doll.is-target');
    var stage = host.querySelector('.ps-claw');
    if (!arm || !doll || !stage) { done(); return; }
    var dx = doll.offsetLeft + doll.offsetWidth / 2 - stage.clientWidth / 2;
    later(function () { arm.style.transform = 'translateX(' + dx + 'px)'; }, 60);          // 横移到目标上方
    later(function () { arm.classList.add('is-down'); }, 780);                              // 下降
    later(function () { arm.classList.add('is-closed'); doll.classList.add('is-grab'); }, 1520);  // 夹住
    later(function () {
      arm.classList.remove('is-down'); arm.classList.add('is-carried');
      doll.style.transform = 'translate(' + dx + 'px,' + (-190) + 'px) scale(.9)';
    }, 1820);                                                                             // 提起
    later(function () {
      arm.style.transform = 'translateX(0)';
      doll.style.transform = 'translate(0,' + (-190) + 'px) scale(.9)';
    }, 2450);                                                                             // 挪回出口
    later(function () {
      arm.classList.add('is-open');
      doll.style.transform = 'translate(0, 0) scale(1)';
      host.classList.add('ps-hit');
    }, 3050);                                                                             // 松爪
    later(done, 3560);
  }

  /* ---------- 3. 开盲盒：灯扫过一墙盒子，停在哪只开哪只 ---------- */
  function runBox(host, kids, target, done) {
    clear(host);
    host.innerHTML = '<div class="ps-boxes">' + kids.map(function (c) {
      return '<div class="ps-box' + (c.id === target.id ? ' is-target' : '') + '" data-cid="' + esc(c.id) + '">' +
        '<span class="ps-box-lid"></span><span class="ps-box-in">' + face(c) + '<b>' + esc(c.name) + '</b></span></div>';
    }).join('') + '</div>';
    var boxes = [].slice.call(host.querySelectorAll('.ps-box'));
    if (!boxes.length) { done(); return; }
    var t = 0, hop = reduceMotion() ? 20 : 90, laps = 2;
    var order = [];
    for (var i = 0; i < boxes.length * laps; i++) order.push(boxes[i % boxes.length]);
    order.push(boxes[boxes.indexOf(boxes.filter(function (b) { return b.classList.contains('is-target'); })[0])] || boxes[0]);
    var idx = 0;
    (function scan() {
      boxes.forEach(function (b) { b.classList.remove('is-lit'); });
      var b = order[idx];
      if (b) b.classList.add('is-lit');
      idx++;
      if (idx < order.length) {
        hop = reduceMotion() ? 20 : 70 + Math.pow(idx / order.length, 2) * 150;
        t = setTimeout(scan, hop);
      } else {
        if (b) { b.classList.add('is-open'); host.classList.add('ps-hit'); }
        later(done, 900);
      }
    })();
  }

  /* ---------- 4. 翻卡片：洗一洗，翻开写着名字的那张 ---------- */
  function runCard(host, kids, target, done) {
    clear(host);
    var deck = [target].concat(kids.filter(function (c) { return c.id !== target.id; })).slice(0, 5);
    host.innerHTML = '<div class="ps-cards">' + deck.map(function (c, i) {
      return '<div class="ps-card" data-i="' + i + '" style="--i:' + (i - (deck.length - 1) / 2) + '">' +
        '<span class="ps-card-back"></span>' +
        '<span class="ps-card-front">' + face(c) + '<b>' + esc(c.name) + '</b></span></div>';
    }).join('') + '</div>';
    var wrap = host.querySelector('.ps-cards');
    later(function () { wrap.classList.add('is-shuffle'); }, 60);
    later(function () { wrap.classList.remove('is-shuffle'); wrap.classList.add('is-fanned'); }, 900);
    later(function () {
      var first = host.querySelector('.ps-card[data-i="0"]');
      if (first) first.classList.add('is-open');
      host.classList.add('ps-hit');
    }, 1250);
    later(done, 2120);
  }

  /* ---------- 5. 抽签筒：摇一摇，一支木签弹出来 ---------- */
  function runDrum(host, kids, target, done) {
    clear(host);
    var sticks = kids.slice(0, 10);
    if (sticks.indexOf(target) < 0) sticks.push(target);
    host.innerHTML = '<div class="ps-drum">' +
      '<div class="ps-drum-body">' + sticks.map(function (c, i) {
        return '<i class="ps-stick" style="--i:' + i + '"></i>';
      }).join('') + '</div>' +
      '<div class="ps-stick-out" id="psStickOut"><span class="ps-face-s">' + face(target) + '</span>' +
      '<b>' + esc(target.name) + '</b></div></div>';
    var drum = host.querySelector('.ps-drum');
    later(function () { drum.classList.add('is-shaking'); }, 60);
    later(function () {
      drum.classList.remove('is-shaking');
      var out = $('#psStickOut', host);
      if (out) out.classList.add('is-out');
      host.classList.add('ps-hit');
    }, 1500);
    later(done, 2350);
  }

  var RUN = { slot: runSlot, claw: runClaw, box: runBox, card: runCard, drum: runDrum };

  window.PickStyles = {
    list: LIST,
    has: function (k) { return !!RUN[k]; },
    /** host: 舞台容器；kids: 候选孩子；target: 已定好的结果；done: 动画结束回调 */
    run: function (k, host, kids, target, done) {
      var fn = RUN[k];
      if (!fn || !kids.length) { done(); return; }
      try { fn(host, kids, target, done); } catch (e) { done(); }
    }
  };
})();
