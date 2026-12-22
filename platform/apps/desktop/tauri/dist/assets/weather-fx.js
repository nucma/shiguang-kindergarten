/* =========================================================
   weather-fx.js · 把真实天气画进背景
   晴 / 多云 / 阴 / 雾 / 雨 / 雪 / 雷雨 各有一套轻量粒子，
   只画在内容底下的背景层，不拦截任何点击。
   省电策略：30fps 上限 + 页面隐藏即停 + prefers-reduced-motion 只留色调。
   ========================================================= */
(function () {
  'use strict';

  var cv = null, ctx = null, tint = null, raf = 0, frame = 0;
  var W = 0, H = 0, dpr = 1, kind = 'none', parts = [], t0 = 0;
  var reduce = false;
  try { reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }

  function px(n) { return n * dpr; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function ensure() {
    if (cv && cv.parentNode) return true;
    if (!document.body) return false;
    cv = document.createElement('canvas');
    cv.id = 'wxFx';
    cv.setAttribute('aria-hidden', 'true');
    tint = document.createElement('div');
    tint.id = 'wxTint';
    tint.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(cv, document.body.firstChild);
    document.body.insertBefore(tint, cv);
    ctx = cv.getContext('2d');
    return true;
  }

  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth || document.documentElement.clientWidth || 1280;
    H = window.innerHeight || document.documentElement.clientHeight || 720;
    if (!cv) return;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------- 各天气的粒子模型 ---------- */
  function seed(k) {
    parts = [];
    if (k === 'rain' || k === 'storm') {
      var n = k === 'storm' ? 150 : 110;
      for (var i = 0; i < n; i++) {
        parts.push({ x: rnd(-80, W + 80), y: rnd(-H, H), v: rnd(7, 13), l: rnd(9, 20), w: rnd(1, 1.8), a: rnd(.1, .22) });
      }
    } else if (k === 'snow') {
      for (var j = 0; j < 140; j++) {
        parts.push({ x: rnd(0, W), y: rnd(-H, H), v: rnd(.5, 1.5), r: rnd(1.6, 4.2), ph: rnd(0, 6.3), sw: rnd(.4, 1.2), a: rnd(.34, .62) });
      }
    } else if (k === 'fog') {
      for (var f = 0; f < 7; f++) {
        parts.push({ x: rnd(-W * .2, W), y: rnd(H * .1, H * .9), r: rnd(H * .22, H * .42), v: rnd(.08, .26), a: rnd(.05, .1) });
      }
    } else if (k === 'cloudy' || k === 'partly') {
      var m = k === 'cloudy' ? 9 : 5;
      for (var c = 0; c < m; c++) {
        parts.push({ x: rnd(-200, W), y: rnd(H * .05, H * .62), r: rnd(90, 200), v: rnd(.06, .2), a: rnd(.16, .34) });
      }
    } else if (k === 'clear') {
      for (var s = 0; s < 22; s++) {
        parts.push({ x: rnd(0, W), y: rnd(0, H), r: rnd(1.2, 3), vy: rnd(-.22, -.05), vx: rnd(-.12, .12), ph: rnd(0, 6.3), a: rnd(.16, .42) });
      }
    }
  }

  function drawRain(dt, storm) {
    ctx.lineCap = 'round';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x -= p.v * dt * .42;
      p.y += p.v * dt * 1.35;
      if (p.y > H + 30 || p.x < -90) { p.x = rnd(-40, W + 60); p.y = rnd(-140, -10); }
      ctx.strokeStyle = (storm ? 'rgba(92,112,158,' : 'rgba(92,138,190,') + p.a + ')';
      ctx.lineWidth = p.w;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.v * .42, p.y - p.l);
      ctx.stroke();
    }
  }

  function drawSnow(dt, t) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.y += p.v * dt * 1.5;
      p.x += Math.sin(t * .0011 + p.ph) * p.sw * dt * .5;
      if (p.y > H + 12) { p.y = -12; p.x = rnd(0, W); }
      /* 浅色背景上纯白看不见：白心 + 淡蓝描边，让雪片浮起来 */
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,255,255,' + p.a + ')';
      ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
      ctx.lineWidth = .9;
      ctx.strokeStyle = 'rgba(126,166,214,' + (p.a * .62) + ')';
      ctx.stroke();
    }
  }

  function drawFog(dt) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += p.v * dt * 1.6;
      if (p.x - p.r > W + 120) p.x = -p.r - rnd(60, 260);
      var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, 'rgba(226,232,240,' + (p.a * 1.5) + ')');
      g.addColorStop(1, 'rgba(226,232,240,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
    }
  }

  function drawClouds(dt) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += p.v * dt * 1.2;
      if (p.x - p.r > W + 260) p.x = -p.r - rnd(80, 420);
      var g = ctx.createRadialGradient(p.x, p.y, p.r * .18, p.x, p.y, p.r);
      g.addColorStop(0, 'rgba(246,249,253,' + (p.a * 1.35) + ')');
      g.addColorStop(.62, 'rgba(232,238,247,' + (p.a * .78) + ')');
      g.addColorStop(1, 'rgba(232,238,247,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
    }
  }

  function drawClear(dt, t) {
    /* 一层暖光斑 + 缓缓上浮的小光点 */
    var cx = W * .82, cy = H * .12;
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * .72);
    g.addColorStop(0, 'rgba(255,206,120,.3)');
    g.addColorStop(.55, 'rgba(255,224,168,.12)');
    g.addColorStop(1, 'rgba(255,236,196,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.y += p.vy * dt * 1.6;
      p.x += p.vx * dt * 1.6 + Math.sin(t * .0008 + p.ph) * dt * .12;
      if (p.y < -12) { p.y = H + 10; p.x = rnd(0, W); }
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,196,104,' + (p.a * 1.5) + ')';
      ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
    }
  }

  var last = 0;
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    /* 拖动窗口边框时先不重绘：等缩放停止后按新尺寸补画，避免旧画布拖慢跟随 */
    if (document.documentElement.classList.contains('sg-window-resizing')) { last = ts; return; }
    if (!last) last = ts;
    var dt = Math.min(3, (ts - last) / 16.67);
    last = ts;
    frame++;
    if (frame % 2) return;               // 30fps 足够，省电
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    var t = ts - t0;
    if (kind === 'rain') drawRain(dt, false);
    else if (kind === 'storm') drawRain(dt, true);
    else if (kind === 'snow') drawSnow(dt, t);
    else if (kind === 'fog') drawFog(dt);
    else if (kind === 'cloudy' || kind === 'partly') drawClouds(dt);
    else if (kind === 'clear') drawClear(dt, t);
  }

  function start() {
    if (raf || reduce) return;
    t0 = 0;
    raf = requestAnimationFrame(function (ts) { t0 = ts; last = 0; loop(ts); });
  }
  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (ctx) ctx.clearRect(0, 0, W, H);
  }

  function paintStill(k) {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    if (k === 'clear') drawClear(0, 0);
    else if (k === 'cloudy' || k === 'partly') drawClouds(0);
    else if (k === 'fog') drawFog(0);
    else if (k === 'snow') drawSnow(0, 0);
    else if (k === 'rain' || k === 'storm') drawRain(0, k === 'storm');
  }

  /** 对外：set('rain'|'snow'|'fog'|'cloudy'|'partly'|'clear'|'storm'|'none') */
  function set(k) {
    k = k || 'none';
    if (k === kind) return;
    kind = k;
    if (!ensure()) return;
    document.body.setAttribute('data-wx', k);
    size();
    seed(k);
    if (k === 'none') { stop(); if (cv) cv.style.display = 'none'; if (tint) tint.style.display = 'none'; return; }
    if (cv) cv.style.display = '';
    if (tint) tint.style.display = '';
    start();
    if (reduce) {
      /* 降低动态：只保留一层静态氛围，不跑粒子 */
      paintStill(k);
    }
  }

  function refreshSize() {
    if (!cv) return;
    size();
    seed(kind);
    if (reduce) paintStill(kind);
  }
  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(refreshSize, 120);
  });
  window.addEventListener('sg-resize-idle', function () {
    clearTimeout(rt);
    refreshSize();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else if (kind !== 'none') start();
  });

  window.WeatherFX = { set: set, get kind() { return kind; } };
})();
