/* =========================================================
   pick-styles.js · 教室大屏抽签玩法
   只保留三种：跑马灯（网格本身）/ 老虎机（立体机台 + 单行滚轮）/ 抓娃娃（立体机台 + 小爪子）
   老虎机 / 抓娃娃进入页面即渲染机台预览，开始后在同一台机台上演动画。
   ========================================================= */
(function () {
  var LIST = [
    { k: 'lamp', n: '跑马灯', ic: 'wheel', d: '灯沿着小脸一路跑，停在哪张脸就是谁' },
    { k: 'slot', n: '老虎机', ic: 'gift', d: '三列小脸一起滚，停下对齐就是幸运星' },
    { k: 'claw', n: '抓娃娃', ic: 'heart', d: '小爪子瞄准目标，夹起来再送到出口' }
  ];
  var RUN = { slot: true, claw: true };

  function list() { return LIST.slice(); }
  function has(k) { return !!RUN[k]; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function reduceMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function shuffle(a) {
    var x = a.slice();
    for (var i = x.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }
  function face(c, cls) {
    var av = (window.App && App.avatar) ? App.avatar(c, 'ps-av') : '<span class="av ps-av">' + esc((c.name || '').slice(-1)) + '</span>';
    return '<span class="ps-face ' + (cls || '') + '">' + av + '</span>';
  }
  function placeholderFace() {
    return '<span class="ps-face ps-face-empty"><span class="ps-av">?</span></span>';
  }
  function alive(host) { return !!(host && document.body.contains(host)); }

  /* ---------------- 立体机台外壳：顶灯招牌 + 玻璃视窗 + 操控台 + 底脚 ---------------- */
  function marquee(title, sub) {
    return '<div class="ps-cab-top" aria-hidden="true">' +
      '<div class="ps-cab-marquee"><b>' + title + '</b><small>' + sub + '</small></div>' +
      '<span class="ps-cab-lights"></span>' +
    '</div>';
  }
  function deck() {
    return '<div class="ps-cab-deck" aria-hidden="true">' +
      '<span class="ps-joy"><i></i></span>' +
      '<span class="ps-btns"><i></i><i></i><i></i></span>' +
      '<span class="ps-coin"></span>' +
    '</div>' +
    '<div class="ps-cab-foot" aria-hidden="true"><i></i><i></i></div>';
  }
  function cabinet(kind, inner, running) {
    var slot = kind === 'slot';
    return '<div class="ps-cab ps-cab-' + kind + (running ? ' is-running' : ' is-idle') + '">' +
      marquee(slot ? '幸运老虎机' : '开心抓娃娃', slot ? 'LUCKY SLOT' : 'HAPPY CLAW') +
      '<div class="ps-cab-window">' + inner + '<i class="ps-cab-glare" aria-hidden="true"></i></div>' +
      deck() +
    '</div>';
  }
  function idleStage(kind, cab) {
    return '<div class="ps-preview ps-preview-' + kind + '">' + cab +
      '<span class="ps-idle-tag"><i></i>等待开始</span></div>';
  }
  function reelCell(c) {
    if (!c) return '<div class="ps-reel-cell">' + placeholderFace() + '<span class="ps-reel-nm">小朋友</span></div>';
    return '<div class="ps-reel-cell">' + face(c) + '<span class="ps-reel-nm">' + esc(c.name) + '</span></div>';
  }
  function dollHTML(c) {
    return '<div class="ps-doll" data-cid="' + esc(c.id) + '">' +
      '<span class="ps-plush"><i class="ps-ear l"></i><i class="ps-ear r"></i>' +
        '<span class="ps-plush-body"></span>' + face(c) +
      '</span>' +
      '<span class="ps-doll-nm">' + esc(c.name) + '</span>' +
    '</div>';
  }

  /* ---------------- 进入页面即显示机台预览（无需先点开始） ---------------- */
  function preview(k, kids) {
    if (!RUN[k]) return '';
    if (k === 'slot') {
      var picks = shuffle(kids || []).slice(0, 3);
      var reels = [0, 1, 2].map(function (i) {
        return '<div class="ps-reel"><div class="ps-strip">' + reelCell(picks[i] || null) + '</div></div>';
      }).join('');
      return idleStage('slot', cabinet('slot',
        '<div class="ps-reels">' + reels + '</div><span class="ps-hitline" aria-hidden="true"></span>', false));
    }
    var dolls = shuffle(kids || []).slice(0, 9).map(dollHTML).join('');
    var inner =
      '<div class="ps-claw-track" aria-hidden="true"></div>' +
      '<div class="ps-grab-arm is-idle" aria-hidden="true">' +
        '<span class="ps-claw-trolley"></span>' +
        '<span class="ps-grab-rope"></span>' +
        '<span class="ps-grab-grip"><i></i><i></i><i></i></span>' +
      '</div>' +
      '<div class="ps-pit">' + dolls + '</div>' +
      '<div class="ps-chute" aria-hidden="true"><span class="ps-drop"><svg class="ic"><use href="#ic-gift"/></svg></span></div>';
    return idleStage('claw', cabinet('claw', inner, false));
  }

  /* ---------------- 老虎机：三列小脸分别滚到目标 ---------------- */
  function runSlot(host, kids, winner, cb) {
    host.className = 'kp-stage ps-stage ps-run-slot';
    var reels = [0, 1, 2].map(function () {
      var seq = [];
      for (var r = 0; r < 3; r++) seq = seq.concat(shuffle(kids));
      var tail = shuffle(kids.filter(function (c) { return c.id !== winner.id; })).slice(0, 2);
      tail.push(winner);
      seq = seq.concat(tail);
      return '<div class="ps-reel"><div class="ps-strip">' + seq.map(reelCell).join('') + '</div></div>';
    }).join('');
    host.innerHTML = cabinet('slot',
      '<div class="ps-reels" id="psSlot" role="img" aria-label="老虎机抽签中">' + reels + '</div>' +
      '<span class="ps-hitline" aria-hidden="true"></span>', true);

    var strips = $$('.ps-strip', host);
    var cellH = strips[0] && strips[0].firstElementChild ? strips[0].firstElementChild.getBoundingClientRect().height : 98;
    if (!(cellH > 0)) cellH = 98;
    function settle() {
      strips.forEach(function (s) {
        var n = s.children.length;
        s.style.transition = 'none';
        s.style.transform = 'translateY(-' + ((n - 1) * cellH) + 'px)';
      });
      host.classList.add('ps-hit');
    }
    if (reduceMotion()) {
      settle();
      setTimeout(function () { if (alive(host)) cb(winner); }, 450);
      return;
    }
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        strips.forEach(function (s, i) {
          var n = s.children.length;
          s.style.transitionDuration = (1.25 + i * 0.48) + 's';
          s.style.transitionDelay = (i * 0.06) + 's';
          s.style.transitionTimingFunction = 'cubic-bezier(.12,.72,.16,1)';
          s.style.transform = 'translateY(-' + ((n - 1) * cellH) + 'px)';
        });
        var total = 1250 + 2 * 480 + 400;
        setTimeout(function () { if (alive(host)) host.classList.add('ps-hit'); }, total - 260);
        setTimeout(function () { if (alive(host)) cb(winner); }, total);
      });
    });
  }

  /* ---------------- 抓娃娃：横移 → 下绳 → 夹紧 → 提起 → 移到出口 → 松爪 ---------------- */
  function runClaw(host, kids, winner, cb) {
    host.className = 'kp-stage ps-stage ps-run-claw';
    var dolls = kids.map(dollHTML).join('');
    var inner =
      '<div class="ps-claw-track" aria-hidden="true"></div>' +
      '<div class="ps-grab-arm" id="psClawArm">' +
        '<span class="ps-claw-trolley" aria-hidden="true"></span>' +
        '<span class="ps-grab-rope" aria-hidden="true"></span>' +
        '<span class="ps-grab-grip" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '</div>' +
      '<div class="ps-pit">' + dolls + '</div>' +
      '<div class="ps-chute" aria-hidden="true"><span class="ps-drop" id="psClawDrop"><svg class="ic"><use href="#ic-gift"/></svg></span></div>';
    host.innerHTML = cabinet('claw', inner, true);

    var rootEl = $('#psClawWin', host) || $('.ps-cab-window', host);
    var arm = $('#psClawArm', host), drop = $('#psClawDrop', host);
    if (rootEl) rootEl.id = 'psClawWin';
    var targetEl = null;
    try { targetEl = $('.ps-doll[data-cid="' + (window.CSS && CSS.escape ? CSS.escape(winner.id) : winner.id) + '"]', host); }
    catch (e) { targetEl = $('.ps-doll[data-cid="' + winner.id + '"]', host); }
    if (!rootEl || !arm || !drop || !targetEl) { cb(winner); return; }

    requestAnimationFrame(function () {
      if (!alive(host)) return;
      var cr = rootEl.getBoundingClientRect();
      var tr = targetEl.getBoundingClientRect();
      var dr = drop.getBoundingClientRect();
      var targetCx = tr.left - cr.left + tr.width / 2;
      var targetCy = tr.top - cr.top + tr.height / 2;
      var dx = targetCx - cr.width / 2;
      /* 机台臂从视窗顶部落下：绳长 = 目标中心 - 顶栏/夹爪自身高度 */
      var ropeDown = Math.max(28, targetCy - 34);
      var lift = Math.max(40, targetCy - 56);
      var dropCx = dr.left - cr.left + dr.width / 2;
      var dropCy = dr.top - cr.top + dr.height / 2;
      var armToChute = dropCx - cr.width / 2;
      var moveDropX = dropCx - targetCx;
      var moveDropY = dropCy - targetCy + 8;

      if (reduceMotion()) {
        arm.style.setProperty('--ax', dx + 'px');
        arm.style.setProperty('--rope', ropeDown + 'px');
        arm.classList.add('is-closed');
        targetEl.style.transform = 'translate(' + moveDropX + 'px,' + moveDropY + 'px) scale(.72)';
        targetEl.style.opacity = '0';
        drop.classList.add('is-on');
        setTimeout(function () { if (alive(host)) cb(winner); }, 500);
        return;
      }

      function step(ms, fn) { setTimeout(function () { if (alive(host)) fn(); }, ms); }
      /* 1. 横移到目标正上方 */
      step(60, function () { arm.style.setProperty('--ax', dx + 'px'); });
      /* 2. 放下绳子，夹爪罩住娃娃 */
      step(760, function () { arm.style.setProperty('--rope', ropeDown + 'px'); });
      /* 3. 夹紧 */
      step(1480, function () { arm.classList.add('is-closed'); targetEl.classList.add('is-grab'); });
      /* 4. 收绳提起 + 回到中间 */
      step(2000, function () {
        arm.style.setProperty('--rope', '22px');
        arm.style.setProperty('--ax', '0px');
        targetEl.style.transform = 'translate(' + (-dx) + 'px,-' + lift + 'px) scale(.88)';
      });
      /* 5. 横移到右侧出口，娃娃被爪子提着一起走（保持被提起的高度） */
      step(2720, function () {
        arm.style.setProperty('--ax', armToChute + 'px');
        targetEl.style.transform = 'translate(' + moveDropX + 'px,' + (-lift) + 'px) scale(.88)';
      });
      /* 6. 松爪，娃娃落进出口 */
      step(3440, function () {
        arm.classList.add('is-open');
        targetEl.classList.add('is-dropped');
        targetEl.style.transform = 'translate(' + moveDropX + 'px,' + (moveDropY + 10) + 'px) scale(.62)';
        targetEl.style.opacity = '0';
        drop.classList.add('is-on');
        host.classList.add('ps-hit');
      });
      step(3740, function () { cb(winner); });
    });
  }

  window.PickStyles = {
    list: list,
    has: has,
    preview: preview,
    run: function (k, host, kids, winner, cb) {
      if (!host || !kids || !kids.length || !winner) return;
      if (k === 'slot') runSlot(host, kids, winner, cb);
      else if (k === 'claw') runClaw(host, kids, winner, cb);
    }
  };
})();