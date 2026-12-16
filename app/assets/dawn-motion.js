/* =========================================================
   dawn-motion.js · 拾光 UI 动效增强层
   手法取自 DawnUI（Heart Burst / Upvote / Gooey Tab / Card Fan），
   配色保持拾光暖红/金；不改任何页面结构与数据逻辑。
   全局事件委托：动态渲染的元素也自动生效。
   ========================================================= */
(function () {
  'use strict';
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SPRING = 'cubic-bezier(.34,1.56,.64,1)'; // DawnUI 弹性曲线
  var anim = function (el, frames, opt) {
    if (REDUCED || !el || !el.animate) return;
    try { el.animate(frames, opt); } catch (e) { }
  };

  /* ---------- 1. 给花：屏幕正中央弹出品牌花朵 logo，绽放 + 光环 + 粒子 ---------- */
  function bloom(target, from) {
    if (REDUCED) return;
    var cx = window.innerWidth / 2, cy = window.innerHeight / 2; // 视觉正中

    // 居中容器（一次性，重复点则复用并重置）
    var stage = document.getElementById('__flower_stage');
    if (!stage) {
      stage = document.createElement('div'); stage.id = '__flower_stage';
      stage.style.cssText = 'position:fixed;inset:0;z-index:9000;pointer-events:none;display:grid;place-items:center';
      document.body.appendChild(stage);
    }
    stage.innerHTML = '';

    // 光环（两圈）
    [0, 1].forEach(function (k) {
      var ring = document.createElement('i');
      ring.style.cssText = 'position:absolute;width:120px;height:120px;border-radius:50%;' +
        'border:2px solid ' + (k ? 'var(--gold)' : 'var(--red-art)') + ';opacity:0';
      stage.appendChild(ring);
      anim(ring, [
        { transform: 'scale(.3)', opacity: .85 },
        { transform: 'scale(1.9)', opacity: 0 }
      ], { duration: 700 + k * 180, delay: k * 90, easing: 'cubic-bezier(.2,.7,.3,1)' });
    });

    // 中央 logo 花：只在花心镂空处垫白点（不是整朵花的白底）
    var flower = document.createElement('div');
    flower.style.cssText = 'position:relative;width:112px;height:112px;display:grid;place-items:center';
    // 与胶囊旁标识同款：直接用 ic-bloom 图标，不再用带白心的品牌图
    flower.innerHTML = '<svg class="ic" viewBox="0 0 100 100" aria-hidden="true" ' +
      'style="width:112px;height:112px;filter:drop-shadow(0 8px 18px rgba(201,124,126,.35))">' +
      '<use href="#ic-bloom"/></svg>';
    stage.appendChild(flower);
    // 花在舞台内的实际中心可能因行高略偏，先量出来再做坐标补偿
    flower.style.transform = 'none';
    var baseRect = flower.getBoundingClientRect();
    var bx = baseRect.left + baseRect.width / 2, by = baseRect.top + baseRect.height / 2;
    var sx = cx - bx, sy = cy - by;   // 花一律从屏幕正中心出现，再平滑飞向目标
    anim(flower, [
      { transform: 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) scale(.2) rotate(-30deg)', opacity: 0 },
      { transform: 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) scale(1.08) rotate(4deg)', opacity: 1, offset: .55 },
      { transform: 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) scale(1) rotate(0)', opacity: 1, offset: .78 },
      { transform: 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) scale(1.06)', opacity: 1 }
    ], { duration: 520, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'forwards' });
    if (target && target.getBoundingClientRect) {
      // 喝水卡：大花绽放后平滑飞到胶囊旁的小花标识，再让标识弹一下
      // 目标这时还带着“飞行中”的 scale(.2)，先清掉内联缩放再量真实位置
      var oldInline = target.style.transform;
      target.style.transform = 'none';
      var r = target.getBoundingClientRect();
      target.style.transform = oldInline;
      var tx = r.left + r.width / 2 - bx, ty = r.top + r.height / 2 - by;
      // 连续缩放到与胶囊标识同样的视觉尺寸（112px -> 16px），不做中途消失再出现
      anim(flower, [
        { transform: 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) scale(1.06)', opacity: 1 },
        { transform: 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(.143)', opacity: 1 }
      ], { duration: 720, delay: 480, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      // 到达后 120ms 交叉过渡：大花淡出、标识淡入，看起来是同一朵花落地
      var pending = target.classList.contains('wc-flower-flying');
      if (pending) {
        // 标识别前处于 scale(.2)，量到的中心会偏；落地时按真实中心做最后 120ms 校正
        setTimeout(function () {
          target.classList.remove('wc-flower-flying');
          var rr = target.getBoundingClientRect();
          var ntx = rr.left + rr.width / 2 - bx, nty = rr.top + rr.height / 2 - by;
          anim(flower, [
            { transform: 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(.143)', opacity: 1 },
            { transform: 'translate(' + ntx.toFixed(1) + 'px,' + nty.toFixed(1) + 'px) scale(.143)', opacity: 0 }
          ], { duration: 120, fill: 'forwards' });
        }, 1200);
      } else {
        anim(flower, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, delay: 1200, fill: 'forwards' });
      }
      anim(target, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: 1200, fill: 'forwards' });
    } else {
      // 其它页面：停留后向上淡出，行为不变
      anim(flower, [
        { transform: 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) scale(1.06)', opacity: 1 },
        { transform: 'translate(' + sx.toFixed(1) + 'px,' + (sy - 46).toFixed(1) + 'px) scale(.9)', opacity: 0 }
      ], { duration: 460, delay: 500, easing: 'ease-in', fill: 'forwards' });
    }

    // 金色粒子（从中心迸发）
    for (var i = 0; i < 12; i++) {
      (function (i) {
        var p = document.createElement('i');
        p.style.cssText = 'position:absolute;width:8px;height:8px;border-radius:50%;' +
          'background:' + (i % 3 ? 'var(--gold)' : 'var(--red-art)') + ';opacity:0';
        stage.appendChild(p);
        var a = i / 12 * Math.PI * 2 - Math.PI / 2, d = 70 + (i % 3) * 16;
        anim(p, [
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          { transform: 'translate(' + Math.cos(a) * d + 'px,' + Math.sin(a) * d + 'px) scale(0)', opacity: 0 }
        ], { duration: 720, delay: 120, easing: 'cubic-bezier(.2,.7,.3,1)' });
      })(i);
    }
    setTimeout(function () { if (stage.children.length) stage.innerHTML = ''; }, target ? 1460 : 1100);
  }
  function clearBloom() {
    var stage = document.getElementById('__flower_stage');
    if (stage) stage.innerHTML = '';
  }

  /* ---------- 2. 数字滚动（Upvote 的 roll 手法） ---------- */
  function rollNumber(el) {
    if (REDUCED || !el) return;
    anim(el, [{ transform: 'translateY(6px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 300, easing: 'ease-out' });
  }

  /* ---------- 3. 换页/卡片入场（Card Fan 的轻量版） ---------- */
  function enterCards(view) {
    if (REDUCED || !view) return;
    var cards = view.querySelectorAll('.kid-card, .kw-card, .panel');
    if (!cards.length) return;
    for (var i = 0; i < Math.min(cards.length, 12); i++) {
      (function (c, i) {
        anim(c, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
          { duration: 320, delay: i * 22, easing: 'cubic-bezier(.2,.8,.2,1)' });
      })(cards[i], i);
    }
  }

  /* ---------- 事件委托：数字跳动 ----------
     给花的居中 logo 动效统一由 app.js 的 give() 调用 DawnMotion.bloom()，
     这里不再拦截按钮点击，避免重复播放。 */
  document.addEventListener('click', function (e) {
    var num = e.target.closest('.score-num, .score-big, .num');
    if (num) rollNumber(num);
  }, true);

  /* ---------- 监听视图切换：卡片入场 ----------
     只在"整页切换"（新增节点里含 .kid-grid/.kw-grid）时播放，
     关注面板展开/收起这类局部 DOM 变化不触发，避免卡片被误播入场动画而偏位。 */
  function watch() {
    var view = document.getElementById('view') || document.getElementById('main');
    if (!view) { setTimeout(watch, 200); return; }
    if (window.MutationObserver) {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var added = muts[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var n = added[j];
            if (n.nodeType !== 1) continue;
            // 整页容器本身，或内部带卡片网格 → 才算换页
            if (n.classList && (n.classList.contains('kid-grid') || n.classList.contains('kw-grid') ||
                n.querySelector && (n.querySelector('.kid-grid') || n.querySelector('.kw-grid')))) {
              enterCards(view);
              return;
            }
          }
        }
      }).observe(view, { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
  else watch();

  window.DawnMotion = { bloom: bloom, clear: clearBloom, burst: bloom, roll: rollNumber, enter: enterCards };
})();
