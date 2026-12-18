/* =========================================================
   classroom-mode.js · 教室端双模式
   展示模式：给小朋友看的大屏，教师操作收进二级面板
   互动模式：小朋友自己点，大图标 + 语音提示；点幼儿视图的脸只庆祝播报，不改账本
   不依赖外部库；Web Speech 不可用时静默降级
   ========================================================= */
(function () {
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  var KEY = 'sg_classroom_mode';
  var mode = 'show';
  var attached = false;

  var LABELS = {
    kidwall: '总览', attend: '签到', duty: '值日', water: '喝水',
    pick: '抽签', group: '分组', gift: '礼物屋', praise: '表扬', cd: '倒计时'
  };

  function readMode() {
    try {
      var v = sessionStorage.getItem(KEY);
      if (v === 'show' || v === 'kids') mode = v;
    } catch (e) { /* 存储禁用时保持默认 */ }
  }

  function remember() {
    try { sessionStorage.setItem(KEY, mode); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 中文语音播报（唯一出口）----------
     B 活泼雀跃童趣声：rate 1.02 / pitch 1.30 / 段间 160ms。
     只认中文 voice，挑不到就静音（绝不让孩子听英文声念中文乱码），
     aria-live 文字兜底由调用方负责。多段串行 + token 防叠音。 */
  var voiceCache = null;
  var voiceTimer = null;
  var voiceSeq = 0;
  try {
    if ('speechSynthesis' in window && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener('voiceschanged', function () { voiceCache = null; });
    }
  } catch (e) { /* 事件不可用则退化为首次取值 */ }

  function pickVoice() {
    if (voiceCache) return voiceCache;
    if (!('speechSynthesis' in window)) return null;
    var vs;
    try { vs = window.speechSynthesis.getVoices() || []; } catch (e) { return null; }
    var best = null, bestScore = -Infinity;
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], lang = String(v.lang || '').toLowerCase();
      if (lang.indexOf('zh') !== 0 && lang.indexOf('zh-cn') < 0 && lang.indexOf('zh_cn') < 0) continue;
      var nm = String(v.name || '');
      var score = 0;
      if (/xiaoxiao|huihui|yaoyao|tingting|meijia|晓晓|慧慧|瑶瑶|婷婷/i.test(nm)) score += 10;
      if (/yunxi|kangkang|云希|康康/i.test(nm)) score -= 10;
      if (v.localService) score += 3;
      if (score > bestScore) { bestScore = score; best = v; }
    }
    voiceCache = best;   // 可能为 null；voiceschanged 会让它重算
    return best;
  }

  function speak(text) {
    if (!text) return;
    try {
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
      var voice = pickVoice();
      if (!voice) return;   // 无中文声：静音，交给 aria-live
      var syn = window.speechSynthesis;
      syn.cancel();
      if (voiceTimer) { clearTimeout(voiceTimer); voiceTimer = null; }
      var token = ++voiceSeq;
      var parts = String(text).split(/[｜|]/).filter(function (p) { return p && p.trim(); });
      if (!parts.length) return;
      var i = 0;
      function next() {
        if (token !== voiceSeq) return;   // 被新播报取代，旧回调作废
        if (i >= parts.length) return;
        var u = new SpeechSynthesisUtterance(parts[i]);
        u.lang = 'zh-CN'; u.rate = 1.02; u.pitch = 1.30; u.volume = 1.0; u.voice = voice;
        u.onend = function () {
          if (token !== voiceSeq) return;
          i++;
          if (i < parts.length) voiceTimer = setTimeout(next, 160);
        };
        u.onerror = function () {
          if (token !== voiceSeq) return;
          try { syn.cancel(); } catch (e2) { }
          if (voiceTimer) { clearTimeout(voiceTimer); voiceTimer = null; }
        };
        try { syn.speak(u); } catch (e3) { /* 兜底：不阻断 */ }
      }
      next();
    } catch (e) { /* 语音不可用时不影响操作 */ }
  }

  function syncSwitch() {
    $$('.mode-switch button[data-mode]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.mode === mode);
      b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false');
    });
  }

  function apply(next, announce) {
    mode = next === 'kids' ? 'kids' : 'show';
    document.body.classList.toggle('show-mode', mode === 'show');
    document.body.classList.toggle('kids-mode', mode === 'kids');
    syncSwitch();
    remember();
    closeKidLayer();
    if (mode === 'show') closePanel();
    if (announce) speak(mode === 'kids' ? '我们来一起点一点吧！' : '大屏准备好啦！');
  }

  function openPanel() {
    var bar = $('.ctabs');
    if (bar) bar.classList.add('open');
    var t = $('#panelToggle');
    if (t) t.classList.add('on');
  }

  /* ---------- 互动模式：小朋友自己签到 / 选值日 ---------- */
  var kidLayer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ensureKidLayer() {
    if (kidLayer) return kidLayer;
    kidLayer = document.createElement('div');
    kidLayer.className = 'kid-layer';
    document.body.appendChild(kidLayer);
    return kidLayer;
  }

  function closeKidLayer() {
    if (!kidLayer) return;
    kidLayer.classList.remove('open');
    kidLayer.innerHTML = '';
    var cur = (window.App && window.App.route) || 'kidwall';
    $$('.ctabs button').forEach(function (x) { x.classList.toggle('on', x.dataset.r === cur); });
  }

  function kidHead(title, sub) {
    return '<div class="khd">' +
      '<button type="button" class="kback" id="kBack"><svg class="ic"><use href="#ic-close"/></svg>返回</button>' +
      '<div class="ktitle">' + esc(title) + '</div>' +
      (sub ? '<div class="ksub">' + esc(sub) + '</div>' : '') +
      '</div>';
  }

  /** 桌面壳 CSP 会剥离 HTML style 属性：底色用 data-bg 存，渲染后用 CSSOM 补设 */
  function applyBg(rootEl) {
    $$('.kav[data-bg]', rootEl).forEach(function (el) {
      el.style.background = el.getAttribute('data-bg');
    });
  }
  function kidAvatar(c) {
    var ST = window.Store || {};
    var img = ST.img && ST.img(c.photo);
    return '<span class="kav" data-bg="' + esc(c.color || '#C97C7E') + '">' +
      (img ? '<img src="' + img + '" alt="">' : esc((c.name || '').slice(-1))) + '</span>';
  }

  function bindBack(cb) {
    var b = $('#kBack', kidLayer);
    if (b) b.onclick = cb;
  }

  /** 签到：列出全班头像，点自己的头像即「到园」 */
  function kidAttend() {
    var S = window.Store;
    var layer = ensureKidLayer();
    var kids = S.activeChildren();
    var date = S.today();
    var recs = {};
    S.attOf(date).forEach(function (a) { recs[a.childId] = a; });
    layer.innerHTML = kidHead('我到园啦', '点一下你自己的头像') +
      '<div class="kgrid">' + kids.map(function (c) {
        var st = recs[c.id] && recs[c.id].status;
        return '<button type="button" class="kcell' + (st === 'ok' ? ' done' : '') + '" data-cid="' + c.id + '">' +
          kidAvatar(c) + '<span class="knm">' + esc(c.name) + '</span>' +
          (st === 'ok' ? '<span class="ktag"><svg class="ic"><use href="#ic-check"/></svg>已签到</span>'
            : st === 'leave' ? '<span class="ktag muted">今天请假</span>' : '<span class="ktag">点我签到</span>') +
          '</button>';
      }).join('') + '</div>';
    layer.classList.add('open');
    applyBg(layer);
    bindBack(function () { closeKidLayer(); });
    $$('.kcell', layer).forEach(function (cell) {
      cell.onclick = function () {
        var c = S.child(cell.dataset.cid);
        if (!c) return;
        var old = S.attOne(c.id, date);
        if (old && old.status === 'ok') { speak(c.name + '，你已经签到啦，真棒！'); return; }
        if (old && old.status === 'leave') { speak(c.name + '，今天在家休息，我们等你回来'); return; }
        S.setAtt(c.id, date, {
          status: 'ok', at: S.nowTime(), method: 'manual',
          temp: '', throat: 'ok', hand: 'ok'
        });
        S.logOp('互动签到（教室端）· ' + c.name + '（' + date + '）');
        speak(c.name + '，你来啦！｜小名字贴上墙，今天一起玩吧。');
        kidAttend();
      };
    });
  }

  /** 值日：三步——我是谁 → 做什么 → 哪天 */
  function kidDuty() {
    var S = window.Store;
    var layer = ensureKidLayer();
    var kids = S.activeChildren();
    var duties = S.db.duties.slice()
      .sort(function (a, b) { return (a.order || 0) - (b.order || 0); })
      .filter(function (d) { return S.levelOpen(d); });
    var DAYS = [
      ['一', '周一'], ['二', '周二'], ['三', '周三'], ['四', '周四'], ['五', '周五']
    ];
    var chosen = { childId: null, dutyId: null };

    function stepWho() {
      layer.innerHTML = kidHead('今天谁值日', '第一步 · 点你的头像') +
        '<div class="kgrid">' + kids.map(function (c) {
          return '<button type="button" class="kcell" data-cid="' + c.id + '">' +
            kidAvatar(c) + '<span class="knm">' + esc(c.name) + '</span></button>';
        }).join('') + '</div>';
      applyBg(layer);
      bindBack(function () { closeKidLayer(); });
      $$('.kcell', layer).forEach(function (cell) {
        cell.onclick = function () {
          chosen.childId = cell.dataset.cid;
          speak('好呀，' + S.child(chosen.childId).name + '，选一项值日吧');
          stepWhat();
        };
      });
    }

    function stepWhat() {
      layer.innerHTML = kidHead('做什么值日', '第二步 · 选一项工作') +
        '<div class="kgrid kgrid-duty">' + duties.map(function (d) {
          return '<button type="button" class="kcell" data-did="' + d.id + '">' +
            '<span class="kic"><svg class="ic"><use href="#ic-' + (d.icon || 'broom') + '"/></svg></span>' +
            '<span class="knm">' + esc(d.name) + '</span>' +
            '<span class="kdesc">' + esc(d.desc || '') + '</span></button>';
        }).join('') + '</div>';
      applyBg(layer);
      bindBack(stepWho);
      $$('.kcell', layer).forEach(function (cell) {
        cell.onclick = function () {
          chosen.dutyId = cell.dataset.did;
          speak('选好啦，再选星期几');
          stepWhen();
        };
      });
    }

    function stepWhen() {
      var wk = S.weekKey(S.today());
      var dates = DAYS.map(function (d, i) {
        return S.today(S.dateAdd(i, new Date(wk + 'T00:00:00')));
      });
      var d = S.duty(chosen.dutyId);
      layer.innerHTML = kidHead('哪一天值日', '第三步 · 选一个日子') +
        '<div class="kgrid kgrid-day">' + DAYS.map(function (day, i) {
          var cur = S.dutyLogOf(dates[i]).filter(function (x) { return x.dutyId === chosen.dutyId; })[0];
          var curChild = cur ? S.child(cur.childId) : null;
          return '<button type="button" class="kcell' + (cur ? ' busy' : '') + '" data-date="' + dates[i] + '"' +
            (cur ? ' disabled' : '') + '>' +
            '<span class="kday">' + day[1] + '</span>' +
            '<span class="knm">' + (cur ? esc(curChild ? curChild.name : '已有人') + ' 值日' : '空着') + '</span>' +
            '</button>';
        }).join('') + '</div>';
      applyBg(layer);
      bindBack(stepWhat);
      $$('.kcell:not(.busy)', layer).forEach(function (cell) {
        cell.onclick = function () {
          var c = S.child(chosen.childId);
          var idx = $$('.kcell', layer).indexOf(cell);
          S.setDuty(chosen.childId, chosen.dutyId, cell.dataset.date);
          speak(c.name + '，' + DAYS[idx][1] + '值日排好啦｜你是整理小能手，我们等你哦。');
          closeKidLayer();
        };
      });
    }

    stepWho();
    layer.classList.add('open');
  }

  /** 喝水：点自己的头像 +1 杯；喝满 8 杯自动给 1 朵小红花（与教师端 water 页同一规则 / 同一份数据） */
  function kidWater() {
    var S = window.Store;
    var layer = ensureKidLayer();
    var kids = S.activeChildren();
    var date = S.today();
    var MAX = 8, REASON = '今天喝够了 8 杯水';
    function todayFlower(id) {
      return S.ledgerOf(id).filter(function (l) {
        return !l.void && !l.voided && l.reason === REASON && (l.at || '').slice(0, 10) === date;
      })[0] || null;
    }
    function paint() {
      var water = (S.db.ui && S.db.ui.water && S.db.ui.water[date]) || {};
      layer.innerHTML = kidHead('喝水打卡', '点一下你的头像，记一杯水 · 喝满 ' + MAX + ' 杯得一朵小红花') +
        '<div class="kgrid">' + kids.map(function (c) {
          var n = water[c.id] || 0, full = n >= MAX, got = !!todayFlower(c.id);
          return '<button type="button" class="kcell' + (full ? ' done' : '') + '" data-cid="' + c.id + '">' +
            kidAvatar(c) + '<span class="knm">' + esc(c.name) + '</span>' +
            '<span class="ktag">' + (n > 0 ? '已喝 ' + n + ' / ' + MAX + ' 杯' : '还没喝') + (got ? ' · 有小花' : '') + '</span>' +
            '</button>';
        }).join('') + '</div>';
      applyBg(layer);
      bindBack(function () { closeKidLayer(); });
      $$('.kcell', layer).forEach(function (cell) {
        cell.onclick = function () {
          var c = S.child(cell.dataset.cid);
          if (!c) return;
          var ui = S.db.ui || (S.db.ui = {});
          ui.water = ui.water || {}; ui.water[date] = ui.water[date] || {};
          var n = ui.water[date][c.id] || 0;
          if (n >= MAX) { speak(c.name + '，你今天已经喝够' + MAX + '杯水啦！'); return; }
          n += 1;
          ui.water[date][c.id] = n;
          if (n === MAX && !todayFlower(c.id)) {
            speak(c.name + '，喝满' + MAX + '杯水啦｜送你一朵小红花，真棒！');
            window.App.give(c.id, 1, REASON, [], function () { S.save(); if (window.App.route === 'kidwall') paint(); else closeKidLayer(); });
          } else {
            S.save();
            paint();
            speak(c.name + '，喝了一杯水，第' + n + '杯啦｜多喝水，身体棒。');
          }
        };
      });
    }
    paint();
    layer.classList.add('open');
  }

  /** 教室端底部图标：签到 / 值日 / 喝水一律走儿童面板（展示与互动模式一致），其余交给页面路由 */
  function handleKidTab(b) {
    var r = b.dataset.r;
    if (r === 'attend') { kidAttend(); speak('我们来签到啦'); }
    else if (r === 'duty') { kidDuty(); speak('来选值日吧'); }
    else if (r === 'water') { kidWater(); speak('我们来喝水打卡吧'); }
    else return false;
    $$('.ctabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
    return true;
  }


  /* ---------- 大屏长按解锁编辑（600ms）----------
     短按 (<600ms) 完全交给 App.pages.kidwall 的庆祝播报，零写入；
     长按走一圈红色环形进度，走完才解锁编辑卡；互动模式另需老师二次确认。 */
  var LONG_PRESS_MS = 600;
  var lpTimer = null, lpCard = null, lpCid = null, lpX = 0, lpY = 0, lpFired = false, lpFiredAt = 0,
      lpSuppressCard = null, lpBound = false;

  function lpClear() {
    if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
    if (lpCard) lpCard.classList.remove('is-holding');
    lpCard = null; lpCid = null;
  }
  function lpTarget(e) {
    if (!document.body.classList.contains('role-classroom')) return null;
    if (window.App && window.App.route !== 'kidwall') return null;
    if (kidLayer && kidLayer.classList.contains('open')) return null;
    if (e.target && e.target.closest && e.target.closest('.mask')) return null;
    return e.target && e.target.closest ? e.target.closest('.kw-card') : null;
  }
  function lpStart(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    lpFired = false;
    var card = lpTarget(e);
    if (!card) return;
    lpClear();
    lpCard = card; lpCid = card.dataset.cid;
    lpX = e.clientX || 0; lpY = e.clientY || 0;
    card.classList.add('is-holding');
    lpTimer = setTimeout(function () {
      lpTimer = null;
      lpFired = true; lpFiredAt = Date.now(); lpSuppressCard = card;
      card.classList.remove('is-holding');
      openKidEdit(lpCid);
    }, LONG_PRESS_MS);
  }
  function bindLongPress() {
    if (lpBound) return;
    lpBound = true;
    document.addEventListener('pointerdown', function (e) { lpStart(e); }, true);
    document.addEventListener('pointermove', function (e) {
      if (lpTimer && (Math.abs((e.clientX || 0) - lpX) > 10 || Math.abs((e.clientY || 0) - lpY) > 10)) lpClear();
    }, true);
    document.addEventListener('pointerup', function () { lpClear(); }, true);
    document.addEventListener('pointercancel', function () { lpClear(); }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ' || e.repeat) return;
      var card = lpTarget(e);
      if (!card) return;
      // 键盘不原生发 click：先挡住页面的即时庆祝，松手时再按短按/长按分流
      e.stopPropagation();
      lpStart({ target: e.target, clientX: 0, clientY: 0 });
    }, true);
    document.addEventListener('keyup', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = lpTarget(e), short = !!lpTimer;
      lpClear();
      if (short && card) card.click();   // 短按：走既有 kwCelebrate，行为不变
    }, true);
    // 长按结束的那次 click 不能顺带触发庆祝（零副作用承诺）；只拦同一张卡、1.2 秒内
    document.addEventListener('click', function (e) {
      if (!lpFired) return;
      var card = e.target && e.target.closest ? e.target.closest('.kw-card') : null;
      var stale = Date.now() - lpFiredAt > 1200;
      if (stale || card !== lpSuppressCard) { lpFired = false; return; }
      lpFired = false; lpSuppressCard = null;
      e.preventDefault(); e.stopPropagation();
    }, true);
  }

  function openKidEdit(cid) {
    var S = window.Store, A = window.App;
    var c = S && S.child(cid);
    if (!c) return;
    function refreshWall() {
      closeKidLayer();
      if (A) A.go('kidwall');
      speak('新照片真好看！');
    }
    function inlineFail(msg, retry) {
      var layer = ensureKidLayer();
      var tip = $('.ke-msg', layer);
      if (!tip) {
        tip = document.createElement('div');
        tip.className = 'ke-msg';
        var body = $('.ke-body', layer) || layer;
        body.appendChild(tip);
      }
      tip.textContent = msg + ' ';
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'ke-retry'; btn.textContent = '重试';
      btn.onclick = retry;
      tip.appendChild(btn);
    }
    function showEdit() {
      var layer = ensureKidLayer();
      layer.innerHTML = kidHead('给 ' + c.name + ' 换一换', '大按钮，点一下就行') +
        '<div class="ke-body">' +
        '<span class="kav ke-av" id="keAv" aria-hidden="true"></span>' +
        '<button type="button" class="ke-btn ke-main" id="kePhoto">' +
        '<svg class="ic"><use href="#ic-camera"/></svg>拍照 / 上传头像</button>' +
        '<button type="button" class="ke-btn" id="keColor">' +
        '<svg class="ic"><use href="#ic-edit"/></svg>换颜色牌</button>' +
        '<button type="button" class="ke-btn" id="keLock">' +
        '<svg class="ic"><use href="#ic-lock"/></svg>姓名请老师改</button>' +
        '</div>';
      layer.classList.add('open');
      var avHost = $('#keAv', layer);
      if (avHost) {
        if (c.color) avHost.style.background = c.color;
        var src = S.img(c.photo);
        if (src) { var im = document.createElement('img'); im.src = src; im.alt = ''; avHost.appendChild(im); }
        else avHost.textContent = (c.name || '').slice(-1);
      }
      applyBg(layer);
      bindBack(function () { closeKidLayer(); });
      $('#kePhoto', layer).onclick = function () {
        if (!A || typeof A.openAvatarEditor !== 'function') { inlineFail('照片改不了，原头像还在', showEdit); return; }
        try { A.openAvatarEditor(cid, refreshWall); }
        catch (e) { inlineFail('照片改不了，原头像还在', showEdit); }
      };
      $('#keColor', layer).onclick = function () {
        var colors = S.COLORS || [];
        if (!colors.length) return;
        var idx = colors.indexOf(c.color);
        c.color = colors[(idx + 1 + colors.length) % colors.length];
        var r = S.save();
        if (r && r.ok === false) { inlineFail('颜色没存上，原来的还在', showEdit); return; }
        refreshWall(); speak('换颜色啦，真好看！');
      };
      $('#keLock', layer).onclick = function () {
        inlineFail('姓名由老师在孩子名册里修改', showEdit);
        speak('名字请老师来改哦');
      };
    }
    if (mode === 'kids') {
      var layer = ensureKidLayer();
      layer.innerHTML = kidHead('请老师确认', '孩子长按了 ' + c.name + ' 的头像') +
        '<div class="ke-body">' +
        '<button type="button" class="ke-btn ke-main" id="keYes">老师已到位</button>' +
        '<button type="button" class="ke-btn" id="keNo">取消</button>' +
        '</div>';
      layer.classList.add('open');
      applyBg(layer);
      bindBack(function () { closeKidLayer(); });
      $('#keYes', layer).onclick = function () { speak('老师来啦！'); showEdit(); };
      $('#keNo', layer).onclick = function () { closeKidLayer(); };
    } else showEdit();
  }

  function closePanel() {
    var bar = $('.ctabs');
    if (bar) bar.classList.remove('open');
    var t = $('#panelToggle');
    if (t) t.classList.remove('on');
  }

  /** 在教室端建好底部栏与设备标签后调用一次 */
  function attach() {
    if (attached) return;
    attached = true;
    readMode();
    apply(mode, false);

    var tag = $('.cdevtag');
    if (!tag) return;

    var sw = document.createElement('div');
    sw.className = 'mode-switch';
    sw.innerHTML =
      '<button type="button" data-mode="show" title="给小朋友看"><svg class="ic"><use href="#ic-screen"/></svg>展示</button>' +
      '<button type="button" data-mode="kids" title="小朋友自己点"><svg class="ic"><use href="#ic-users"/></svg>互动</button>' +
      '<button type="button" id="panelToggle" title="教师操作面板"><svg class="ic"><use href="#ic-cog"/></svg>操作</button>';
    tag.appendChild(sw);

    $$('.mode-switch button[data-mode]', sw).forEach(function (b) {
      b.onclick = function () { apply(b.dataset.mode, true); };
    });
    var pt = $('#panelToggle', sw);
    if (pt) pt.onclick = function () {
      if ($('.ctabs') && $('.ctabs').classList.contains('open')) closePanel();
      else openPanel();
    };

    // 签到/值日/喝水在任何模式下都走儿童面板并拦截教师页面；互动模式其余图标补语音报功能名（capture 早于页面逻辑）
    var bar = $('.ctabs');
    if (bar) {
      bar.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('button[data-r]') : null;
        if (!b) return;
        if (handleKidTab(b)) { e.stopPropagation(); e.preventDefault(); return; }
        if (mode !== 'kids') return;
        speak(LABELS[b.dataset.r] || '');
      }, true);
    }

    /* 旧的「点花只读播报」拦截已随红花树删除：大屏上不再有给花入口，
       幼儿视图点脸的庆祝播报由 App.pages.kidwall 统一处理。 */
    bindLongPress();
  }

  window.ClassroomMode = {
    attach: attach,
    apply: apply,
    speak: speak,
    get mode() { return mode; }
  };
})();
