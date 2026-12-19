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
    kidwall: '总览', show: '今日展示', attend: '点名', duty: '值日', water: '喝水',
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
     面向 3–6 岁幼儿的「老师讲故事」口吻：
     · 音色：优先晓晓/晓伊等温柔女声或自然语音，避开低沉男声；
     · 音调：整体上扬（pitch 1.34–1.56），比成人说话更亮、更甜；
     · 语速：放慢到 0.82–0.95，句尾留白，让孩子听得清、跟得上；
     · 情绪：cheer（欢呼夸奖）/ invite（邀请提问）/ calm（温柔告知）自动切换；
     · 时机：UI 重绘后延迟 180ms 再开口，先取消上一句，绝不叠音；
       多段之间按句子停 260–340ms，避免一气念完。 */
  /* 语音包：预设音色 + 语速/音调/停顿偏好；实际音色来自系统中文语音，缺某音色时自动回退 */
  var VOICE_PACKS = {
    auto:     { name: '智能挑选', desc: '自动选最温柔明亮的中文女声' },
    xiaoxiao: { name: '晓晓姐姐', desc: '亲和甜美的女声，日常首选' },
    xiaoyi:   { name: '晓伊老师', desc: '清晰温柔的女声，适合活动指令' },
    story:    { name: '故事姐姐', desc: '慢一点、软一点，讲绘本和表扬' },
    lively:   { name: '活力伙伴', desc: '明快活泼，游戏和抽签时更有劲' },
    gentle:   { name: '温柔妈妈', desc: '轻声慢语，安抚和午睡场景' },
    classic:  { name: '标准朗读', desc: '端正清楚，接近播音朗读' }
  };
  var VOICE_STYLES = {
    full:     { name: '详细陪伴', desc: '完整念完每一句，像老师讲故事' },
    standard: { name: '适中', desc: '保留重点句，省去重复和拟声' },
    brief:    { name: '简洁', desc: '只念最关键的一句，干净利落' },
    key:      { name: '仅重点', desc: '只在抽中、时间到、得到小红花等时刻开口' },
    off:      { name: '关闭', desc: '不发出声音，文字提示仍然保留' }
  };
  var PACK_TUNE = {
    auto: { rate: 0, pitch: 0, gap: 0, want: /xiaoxiao|晓晓|xiaoyi|晓伊|xiaohan|晓涵|xiaomo|晓墨|xiaoqiu|晓秋|huihui|慧慧|yaoyao|瑶瑶|tingting|婷婷/i },
    xiaoxiao: { rate: .04, pitch: .03, gap: -10, want: /xiaoxiao|晓晓/i },
    xiaoyi: { rate: -.02, pitch: -.02, gap: 10, want: /xiaoyi|晓伊|xiaohan|晓涵|xiaomo|晓墨/i },
    story: { rate: -.08, pitch: -.08, gap: 60, want: /huihui|慧慧|yaoyao|瑶瑶|tingting|婷婷|xiaoxiao|晓晓/i },
    lively: { rate: .08, pitch: .06, gap: -60, want: /xiaoxiao|晓晓|xiaomo|晓墨|natural|online/i },
    gentle: { rate: -.12, pitch: -.16, gap: 50, want: /xiaoxiao|晓晓|yaoyao|瑶瑶|huihui|慧慧/i },
    classic: { rate: .12, pitch: -.24, gap: -40, want: /xiaoxiao|晓晓|xiaoyi|晓伊|huihui|慧慧|yaoyao|瑶瑶|tingting|婷婷/i }
  };
  var voiceTimer = null;
  var speakTimer = null;
  var voiceSeq = 0;
  try {
    if ('speechSynthesis' in window && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener('voiceschanged', function () { /* 动态读取，无需缓存 */ });
    }
  } catch (e) { /* 事件不可用则忽略 */ }

  function readVoiceCfg() {
    var v = (window.Store && Store.db && Store.db.config && Store.db.config.voice) || {};
    var pack = VOICE_PACKS[v.pack] ? v.pack : 'auto';
    var style = VOICE_STYLES[v.style] ? v.style : 'full';
    return { pack: pack, style: style };
  }
  function zhVoices() {
    if (!('speechSynthesis' in window)) return [];
    var vs = [];
    try { vs = window.speechSynthesis.getVoices() || []; } catch (e) { return []; }
    return vs.filter(function (v) { return String(v.lang || '').toLowerCase().replace('_', '-').indexOf('zh') === 0; });
  }
  function pickVoice(pack) {
    var vs = zhVoices();
    if (!vs.length) return null;
    var tune = PACK_TUNE[pack] || PACK_TUNE.auto;
    var best = null, bestScore = -Infinity;
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], lang = String(v.lang || '').toLowerCase().replace('_', '-');
      var nm = String(v.name || '');
      var score = 0;
      if (lang.indexOf('zh-cn') >= 0 || lang === 'zh') score += 6;
      else score -= 8;                                              // 港台腔排在普通话后面
      if (tune.want.test(nm)) score += 52;                           // 语音包偏好的声音
      if (pack !== 'classic') {
        if (/xiaoxiao|晓晓/i.test(nm)) score += 20;
        if (/xiaoyi|晓伊/i.test(nm)) score += 16;
        if (/xiaohan|晓涵|xiaomo|晓墨|xiaoqiu|晓秋/i.test(nm)) score += 12;
        if (/huihui|yaoyao|tingting|meijia|慧慧|瑶瑶|婷婷/i.test(nm)) score += 10;
        if (/natural|online/i.test(nm)) score += 7;
        if (v.localService) score += 4;
        if (/yunxi|kangkang|yunyang|yunye|云希|康康|云扬|云野|male|男/i.test(nm)) score -= 32;
      } else {
        if (v.localService) score += 8;
        if (/natural|online/i.test(nm)) score += 2;
      }
      if (score > bestScore) { bestScore = score; best = v; }
    }
    return best;
  }

  function speakMood(text) {
    var t = String(text || '');
    if (/[！!]|真棒|哇|太棒|送你|抽到|到啦|来啦|好啦|真能干|好看|喝够|喝满|欢迎/.test(t)) return 'cheer';
    if (/[？?]|吗|呢|谁|选一|点一点|选哪|哪一天/.test(t)) return 'invite';
    return 'calm';
  }
  var SPEAK_PROFILE = {
    cheer:  { rate: 0.95, pitch: 1.54, gap: 300 },
    invite: { rate: 0.86, pitch: 1.42, gap: 320 },
    calm:   { rate: 0.82, pitch: 1.34, gap: 340 }
  };
  var VOICE_KEY_RE = /小红花|大红花|抽到|抽中|时间到|签到|开始|真棒|表扬|礼物|恭喜|欢迎|好啦|做完|喝完|时间到/;
  function shapeText(text, style, important) {
    var parts = String(text || '').split(/[｜|]/).map(function (p) { return p && p.trim(); }).filter(Boolean);
    if (!parts.length) return [];
    function trim(p, max) {
      p = p.replace(/^(小朋友们|小朋友|哇|好呀|大家|我们)[，,！!\s]*/, '').trim();
      if (p.length <= max) return p;
      var cut = p.slice(0, max);
      var pos = Math.max(cut.lastIndexOf('，'), cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'), cut.lastIndexOf('、'));
      if (pos >= 6) cut = cut.slice(0, pos);
      return cut + (/[！!。？?～~]$/.test(cut) ? '' : '！');
    }
    if (style === 'off') return [];
    if (style === 'key') {
      if (!(important || VOICE_KEY_RE.test(text))) return [];
      return [trim(parts[0], 15)];
    }
    if (style === 'brief') return [trim(parts[0], 17)];
    if (style === 'standard') return parts.slice(0, 2).map(function (p) { return trim(p, 28); });
    return parts;
  }

  function speak(text, opts) {
    if (!text) return;
    opts = opts || {};
    var cfg = readVoiceCfg();
    if (opts.pack) cfg = { pack: opts.pack, style: opts.style || cfg.style };
    if (cfg.style === 'off') return;
    var parts = shapeText(text, cfg.style, !!opts.important);
    if (!parts.length) return;
    try {
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
      var voice = pickVoice(cfg.pack);
      if (!voice) return;   // 无中文声：静音，交给 aria-live
      var syn = window.speechSynthesis;
      syn.cancel();
      if (voiceTimer) { clearTimeout(voiceTimer); voiceTimer = null; }
      if (speakTimer) { clearTimeout(speakTimer); speakTimer = null; }
      var token = ++voiceSeq;
      var mood = opts.mood || speakMood(text);
      var base = SPEAK_PROFILE[mood] || SPEAK_PROFILE.calm;
      var tune = PACK_TUNE[cfg.pack] || PACK_TUNE.auto;
      var prof = {
        rate: base.rate + tune.rate,
        pitch: base.pitch + tune.pitch,
        gap: Math.max(160, base.gap + tune.gap)
      };
      var delay = opts.delay == null ? 180 : opts.delay;   // 等界面切换/弹层动画先落稳，再开口
      var i = 0;
      function next() {
        if (token !== voiceSeq) return;   // 被新播报取代，旧回调作废
        if (i >= parts.length) return;
        var seg = parts[i];
        var hot = /[！!]/.test(seg), ask = /[？?]/.test(seg);
        var u = new SpeechSynthesisUtterance(seg);
        u.lang = 'zh-CN';
        u.voice = voice;
        u.rate = Math.max(0.68, Math.min(1.16, prof.rate + (hot ? 0.04 : 0) - (ask ? 0.03 : 0)));
        u.pitch = Math.max(0.95, Math.min(1.74, prof.pitch + (hot ? 0.05 : 0) + (ask ? 0.04 : 0) + (i % 2 ? 0.02 : -0.02)));
        u.volume = 1.0;
        u.onend = function () {
          if (token !== voiceSeq) return;
          i++;
          if (i < parts.length) voiceTimer = setTimeout(next, prof.gap);
        };
        u.onerror = function () {
          if (token !== voiceSeq) return;
          try { syn.cancel(); } catch (e2) { }
          if (voiceTimer) { clearTimeout(voiceTimer); voiceTimer = null; }
        };
        try { syn.speak(u); } catch (e3) { /* 兜底：不阻断 */ }
      }
      speakTimer = setTimeout(function () {
        if (token === voiceSeq) next();
      }, delay);
    } catch (e) { /* 语音不可用时不影响操作 */ }
  }

  function previewVoice(text, pack, style) {
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) { }
    speak(text || '小朋友们好！欢迎来到拾光乐园｜今天也要开开心心哦！', { pack: pack || 'auto', style: style || 'full', delay: 60, important: true });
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
    if (announce) speak(mode === 'kids' ? '小朋友们好！欢迎来到拾光乐园｜动动小手指，我们一起点一点吧！' : '大屏准备好啦！小朋友们快来看呀！');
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
    delete kidLayer.dataset.kstep;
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

  /** 签到：列出全班头像，点自己的头像即「到园」；justId 用来只给刚点到的那张卡放盖章动效 */
  function kidAttend(justId) {
    var S = window.Store;
    var layer = ensureKidLayer();
    var kids = S.activeChildren();
    var date = S.today();
    var recs = {};
    S.attOf(date).forEach(function (a) { recs[a.childId] = a; });
    layer.innerHTML = kidHead('我到园啦', '点一下你自己的小头像，名字就会贴上墙') +
      '<div class="kgrid">' + kids.map(function (c) {
        var st = recs[c.id] && recs[c.id].status;
        var just = justId && String(c.id) === String(justId);
        return '<button type="button" class="kcell' + (st === 'ok' ? ' done' : '') + (just ? ' just' : '') + '" data-cid="' + c.id + '">' +
          kidAvatar(c) + '<span class="knm">' + esc(c.name) + '</span>' +
          (st === 'ok' ? '<span class="ktag"><svg class="ic"><use href="#ic-check"/></svg>已点到</span>'
            : st === 'leave' ? '<span class="ktag muted">今天请假</span>' : '<span class="ktag">点我答到</span>') +
          '</button>';
      }).join('') + '</div>';
    layer.classList.add('open');
    delete layer.dataset.kstep;
    applyBg(layer);
    bindBack(function () { closeKidLayer(); });
    $$('.kcell', layer).forEach(function (cell) {
      cell.onclick = function () {
        var c = S.child(cell.dataset.cid);
        if (!c) return;
        var old = S.attOne(c.id, date);
        if (old && old.status === 'ok') { speak('咦？' + c.name + '，你已经签过到啦！｜真棒，给自己鼓鼓掌！', { mood: 'cheer' }); return; }
        if (old && old.status === 'leave') { speak(c.name + '，今天在家休息呢｜我们等你回来哟！', { mood: 'calm' }); return; }
        S.setAtt(c.id, date, {
          status: 'ok', at: S.nowTime(), method: 'manual',
          temp: '', throat: 'ok', hand: 'ok'
        });
        S.logOp('互动签到（教室端）· ' + c.name + '（' + date + '）');
        kidAttend(c.id);
        speak('叮咚！' + c.name + '，你到啦！｜小名字贴上墙，今天我们一起开心玩！', { mood: 'cheer' });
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
      layer.dataset.kstep = '1';
      layer.innerHTML = kidHead('今天谁值日', '第一关 · 点一点你的小头像') +
        '<div class="kgrid">' + kids.map(function (c) {
          return '<button type="button" class="kcell" data-cid="' + c.id + '">' +
            kidAvatar(c) + '<span class="knm">' + esc(c.name) + '</span></button>';
        }).join('') + '</div>';
      applyBg(layer);
      bindBack(function () { closeKidLayer(); });
      $$('.kcell', layer).forEach(function (cell) {
        cell.onclick = function () {
          chosen.childId = cell.dataset.cid;
          stepWhat();
          speak('好呀，' + S.child(chosen.childId).name + '！｜你想做哪一样值日呢？点一张小卡片选一选。', { mood: 'invite' });
        };
      });
    }

    function stepWhat() {
      layer.dataset.kstep = '2';
      layer.innerHTML = kidHead('做什么值日', '第二关 · 选一样你拿手的小任务') +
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
          stepWhen();
          speak('选好啦！｜那你想在哪一天值日呢？', { mood: 'invite' });
        };
      });
    }

    function stepWhen() {
      var wk = S.weekKey(S.today());
      var dates = DAYS.map(function (d, i) {
        return S.today(S.dateAdd(i, new Date(wk + 'T00:00:00')));
      });
      var d = S.duty(chosen.dutyId);
      layer.dataset.kstep = '3';
      layer.innerHTML = kidHead('哪一天值日', '第三关 · 挑一个你喜欢的日子') +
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
          closeKidLayer();
          speak('太棒啦！' + c.name + '，' + DAYS[idx][1] + '就由你来值日啦！｜你是整理小能手，大家谢谢你！', { mood: 'cheer' });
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
    function paint(justId) {
      var water = (S.db.ui && S.db.ui.water && S.db.ui.water[date]) || {};
      layer.dataset.kstep = 'water';
      layer.innerHTML = kidHead('喝水打卡', '点一下你的小头像，记一杯水 · 喝满 ' + MAX + ' 杯送一朵小红花') +
        '<div class="kgrid">' + kids.map(function (c) {
          var n = water[c.id] || 0, full = n >= MAX, got = !!todayFlower(c.id);
          var just = justId && String(c.id) === String(justId);
          var dots = '';
          for (var k = 0; k < MAX; k++) dots += '<i' + (k < n ? ' class="on"' : '') + '></i>';
          return '<button type="button" class="kcell' + (full ? ' done' : '') + (just ? ' just' : '') + '" data-cid="' + c.id + '">' +
            kidAvatar(c) + '<span class="knm">' + esc(c.name) + '</span>' +
            '<span class="kwater-dots" aria-hidden="true">' + dots + '</span>' +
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
          if (n >= MAX) { speak(c.name + '，你今天已经喝够' + MAX + '杯水啦！｜真是喝水小达人！', { mood: 'cheer' }); return; }
          n += 1;
          ui.water[date][c.id] = n;
          if (n === MAX && !todayFlower(c.id)) {
            S.save();
            paint(c.id);
            speak('哇！' + c.name + '喝满' + MAX + '杯水啦！｜送你一朵小红花，身体棒棒！', { mood: 'cheer' });
            window.App.give(c.id, 1, REASON, [], function () { S.save(); if (window.App.route === 'kidwall') paint(); else closeKidLayer(); });
          } else {
            S.save();
            paint(c.id);
            speak(n === 1
              ? '咕咚咕咚！' + c.name + '喝了一杯水｜第1杯啦，多喝水身体棒！'
              : c.name + '，又喝了一杯水｜这是第' + n + '杯，真棒！', { mood: 'cheer' });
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
    if (r === 'attend') { kidAttend(); speak('小朋友们，我们来点名啦！｜听到名字，就轻轻点一下自己的小头像。', { mood: 'invite' }); }
    else if (r === 'duty') { kidDuty(); speak('今天的值日小帮手是谁呀？｜点一点你的小头像来报名吧！', { mood: 'invite' }); }
    else if (r === 'water') { kidWater(); speak('小朋友们，来喝水打卡啦！｜点一下自己的小头像，记下一杯水。', { mood: 'invite' }); }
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
      speak('哇，新照片真好看！我们一起来看一看吧。', { mood: 'cheer' });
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
        refreshWall(); speak('换了一个新颜色，真好看！', { mood: 'cheer' });
      };
      $('#keLock', layer).onclick = function () {
        inlineFail('姓名由老师在孩子名册里修改', showEdit);
        speak('名字呀，要请老师来帮忙改哦。', { mood: 'calm' });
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
      $('#keYes', layer).onclick = function () { speak('老师来啦！小朋友们坐坐好。', { mood: 'calm' }); showEdit(); };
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
        var TAB_TALK = {
          show: '一起来看看今天的精彩安排吧！｜现在是什么时间呢？',
          pick: '我们来抽签啦！｜看看今天的小幸运是谁呢？',
          group: '我们来分组啦！｜看看你和哪个好朋友在一组。',
          gift: '欢迎来到礼物屋！｜看看你的小红花能换什么小礼物。',
          praise: '哇，今天又有小朋友得到表扬啦！｜我们一起来听听。',
          cd: '我们来玩倒计时吧！｜准备好了吗？'
        };
        var r = b.dataset.r;
        speak(TAB_TALK[r] || (LABELS[r] ? '我们一起来看' + LABELS[r] + '吧！' : ''), { mood: 'invite' });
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
    previewVoice: previewVoice,
    zhVoices: zhVoices,
    packs: VOICE_PACKS,
    styles: VOICE_STYLES,
    get mode() { return mode; }
  };
})();
