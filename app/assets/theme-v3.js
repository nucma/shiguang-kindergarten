/* =========================================================
   theme-v3.js · 主题 / 明暗 / 班级个性化 / 生肖动态背景
   配置保存在 Store.db.config.appearance，班级文化保存在 Store.db.meta
   所有样式走 theme-v3.css；数据变更后调用 Theme.save() 即时生效
   ========================================================= */
(function () {
  var S = window.Store;

  var PRESETS = [
    { k: 'sky',    n: '晴空乐园', d: '蓝天、彩虹、奶油云朵', bg: '#FF8B84' },
    { k: 'candy',  n: '糖果工坊', d: '草莓奶糖、焦糖饼干', bg: '#FF7FA8' },
    { k: 'forest', n: '森林小屋', d: '草木、蘑菇、暖黄灯光', bg: '#58B98A' },
    { k: 'ocean',  n: '海底探险', d: '海浪、气泡、珊瑚礁', bg: '#4BA9E8' },
    { k: 'space',  n: '星空梦境', d: '月亮、星星、软软银河', bg: '#7C7CE8' },
    { k: 'paper',  n: '绘本纸艺', d: '手作纸张、朱红印章', bg: '#E46A5B' }
  ];

  var ZODIAC = [
    { k: 'rat',     n: '鼠', color: '#9B8CE8', soft: '#EEEBFF', word: '机灵' },
    { k: 'ox',      n: '牛', color: '#C88C5A', soft: '#FFF0E2', word: '踏实' },
    { k: 'tiger',   n: '虎', color: '#F08A45', soft: '#FFEEDF', word: '勇敢' },
    { k: 'rabbit',  n: '兔', color: '#F28AAE', soft: '#FFECF3', word: '温柔' },
    { k: 'dragon',  n: '龙', color: '#58B5D8', soft: '#E5F6FC', word: '神气' },
    { k: 'snake',   n: '蛇', color: '#62B98E', soft: '#E5F8EE', word: '聪慧' },
    { k: 'horse',   n: '马', color: '#E3A543', soft: '#FFF5DE', word: '奔跑' },
    { k: 'goat',    n: '羊', color: '#8FB8D8', soft: '#EDF6FC', word: '善良' },
    { k: 'monkey',  n: '猴', color: '#E7B04B', soft: '#FFF5E0', word: '活泼' },
    { k: 'rooster', n: '鸡', color: '#EE7465', soft: '#FFECE8', word: '勤快' },
    { k: 'dog',     n: '狗', color: '#B28B67', soft: '#F8EFE6', word: '忠诚' },
    { k: 'pig',     n: '猪', color: '#F19BB7', soft: '#FFEFF5', word: '福气' }
  ];
  var ZMAP = {}; ZODIAC.forEach(function (z) { ZMAP[z.k] = z; });

  var MASCOTS = [
    { k: 'shiguang', n: '光芽小拾', d: '拾光自己的小精灵：太阳、新芽和小红花' },
    { k: 'lucky', n: '幸运动物', d: '跟随下面选择的幸运动物' },
    { k: 'bunny', n: '小兔', d: '蹦蹦跳跳的草地伙伴' },
    { k: 'bear', n: '小熊', d: '抱抱小熊，温暖陪伴' },
    { k: 'sun', n: '太阳', d: '每天笑眯眯的太阳公公' },
    { k: 'cloud', n: '云朵', d: '软绵绵的云朵朋友' },
    { k: 'rainbow', n: '彩虹', d: '雨后的大彩虹' },
    { k: 'flower', n: '小红花', d: '拾光的小红花标志' },
    { k: 'custom', n: '自定义', d: '上传一张班级吉祥物图片' }
  ];

  var SYMBOLS = [
    { k: 'flower', n: '小红花' }, { k: 'star', n: '星星' }, { k: 'heart', n: '爱心' },
    { k: 'crown', n: '皇冠' }, { k: 'leaf', n: '叶子' }, { k: 'sprout', n: '小芽' },
    { k: 'sun', n: '太阳' }, { k: 'moon', n: '月亮' }, { k: 'cloud', n: '云朵' }
  ];

  var COLORS = ['#FF8B84', '#FF7FA8', '#FFA94F', '#FFD15C', '#6BCB77', '#43C6AC',
    '#5AB9F2', '#7C8CF8', '#A78CF0', '#B58A6A', '#EE6B6E', '#5C6B8A'];

  function defaults() {
    return {
      mode: 'light', preset: 'sky', mascot: 'shiguang', mascotCustom: '',
      luckyColor: '#FF8B84', luckyAnimal: 'rabbit', luckySymbol: 'flower',
      luckyWord: '每天进步一点点', zodiacBg: 'lucky'
    };
  }

  function get() {
    var cfg = S && S.db && S.db.config;
    if (!cfg) return defaults();
    if (!cfg.appearance) cfg.appearance = defaults();
    var a = cfg.appearance, d = defaults();
    Object.keys(d).forEach(function (k) { if (a[k] == null || a[k] === '') { if (k === 'mascotCustom') return; a[k] = d[k]; } });
    if (!ZMAP[a.luckyAnimal]) a.luckyAnimal = 'rabbit';
    if (a.mode !== 'light' && a.mode !== 'dark' && a.mode !== 'auto') a.mode = 'light';
    if (!PRESETS.some(function (p) { return p.k === a.preset; })) a.preset = 'sky';
    if (a.zodiacBg !== 'lucky' && !ZMAP[a.zodiacBg]) a.zodiacBg = 'lucky';
    return a;
  }

  function meta() {
    var m = (S && S.db && S.db.meta) || {};
    return m;
  }

  function normalizeHex(hex) {
    var s = String(hex || '').trim();
    if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    return /^#[0-9a-f]{6}$/i.test(s) ? s : '#FF8B84';
  }
  function mix(hex, target, weight) {
    var s = normalizeHex(hex).slice(1);
    var r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
    var t = normalizeHex(target).slice(1);
    var tr = parseInt(t.slice(0, 2), 16), tg = parseInt(t.slice(2, 4), 16), tb = parseInt(t.slice(4, 6), 16);
    function c(a, b2) { return Math.round(a + (b2 - a) * weight).toString(16).padStart(2, '0'); }
    return '#' + c(r, tr) + c(g, tg) + c(b, tb);
  }
  function resolveMode(a) {
    if (a.mode === 'auto') {
      try { return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'; }
      catch (e) { return 'light'; }
    }
    return a.mode === 'dark' ? 'dark' : 'light';
  }

  function zodiacInfo(k) { return ZMAP[k] || ZMAP.rabbit; }
  function zodiacSrc(k) { return 'assets/zodiac/' + zodiacInfo(k).k + '.png'; }

  function mascotSrc(a, force) {
    a = a || get();
    var m = force || a.mascot || 'shiguang';
    if (m === 'shiguang') return 'assets/brand/img/mascot-256.png';
    var key = m === 'lucky' ? a.luckyAnimal : m;
    if (m === 'custom' && a.mascotCustom) return a.mascotCustom;
    if (ZMAP[key]) return zodiacSrc(key);
    if (key === 'flower') return 'assets/bloom.svg';
    if (key === 'bunny' || key === 'bear' || key === 'sun' || key === 'cloud' || key === 'rainbow') {
      return 'assets/decor/' + key + '.png';
    }
    return zodiacSrc(a.luckyAnimal);
  }
  function mascotName(a) {
    a = a || get();
    if (a.mascot === 'shiguang') return '光芽小拾';
    if (a.mascot === 'custom') return '班级吉祥物';
    if (a.mascot === 'lucky') return '幸运动物 · ' + zodiacInfo(a.luckyAnimal).n;
    for (var i = 0; i < MASCOTS.length; i++) if (MASCOTS[i].k === a.mascot) return MASCOTS[i].n;
    return '小兔';
  }
  function logoSrc() {
    var m = meta();
    return (m && m.logo) ? m.logo : 'assets/bloom.svg';
  }
  function symbolIcon(k) { return '#ic-' + (k && SYMBOLS.some(function (s) { return s.k === k; }) ? k : 'flower'); }
  function activeZodiacBg(a) {
    a = a || get();
    return a.zodiacBg === 'lucky' ? a.luckyAnimal : (ZMAP[a.zodiacBg] ? a.zodiacBg : a.luckyAnimal);
  }

  function setVar(name, val) {
    try { document.documentElement.style.setProperty(name, val); } catch (e) { }
  }

  function accentVars(hex) {
    var c = normalizeHex(hex);
    var dark = mix(c, '#2B2340', 0.32);
    var soft = mix(c, '#FFFFFF', 0.86);
    setVar('--sg-accent', c);
    setVar('--sg-accent-ink', dark);
    setVar('--sg-accent-soft', soft);
    setVar('--sg-accent-mid', mix(c, '#FFFFFF', 0.55));
    return { c: c, dark: dark, soft: soft };
  }

  function ensureDecor() {
    var d = document.querySelector('.sg-decor');
    if (!d) return;
    function ensureImg(sel, cls) {
      var el = d.querySelector(sel);
      if (!el) {
        el = document.createElement('img'); el.className = cls; el.alt = ''; d.appendChild(el);
      } else if (el.tagName !== 'IMG') {
        var img = document.createElement('img'); img.className = cls; img.alt = '';
        el.parentNode.replaceChild(img, el); el = img;
      }
      return el;
    }
    var sc = d.querySelector('.zscene');
    if (!sc) {
      sc = document.createElement('div'); sc.className = 'zscene';
      var parts = '';
      for (var i = 0; i < 12; i++) parts += '<i class="zp zp' + (i + 1) + '"></i>';
      parts += '<span class="z-shape zs1"></span><span class="z-shape zs2"></span><span class="z-shape zs3"></span>' +
        '<span class="z-shape zs4"></span><span class="z-shape zs5"></span><span class="z-shape zs6"></span>';
      sc.innerHTML = parts; d.appendChild(sc);
    }
    var ziEl = ensureImg('.z-animal', 'z-animal');
    var miEl = ensureImg('.d-mascot', 'd-mascot');
    var a = get(), zk = activeZodiacBg(a), zi = zodiacInfo(zk);
    ZODIAC.forEach(function (z) { d.classList.remove('z-' + z.k); });
    d.classList.add('z-' + zk);
    d.dataset.zodiac = zk;
    d.dataset.mascot = a.mascot;
    d.style.setProperty('--z-color', zi.color);
    d.style.setProperty('--z-soft', zi.soft);
    ziEl.src = zodiacSrc(zk);
    miEl.src = mascotSrc(a);
    sc.dataset.z = zk;
  }

  /* 磨砂玻璃：0 关 / 1 轻 / 2 中 / 3 重。
     取值存 config.glass，写进 body[data-glass]，由 ui-v22.css 换算成
     --g-a（面板底色不透明度）、--g-blur（模糊半径）、--g-bar（顶栏底栏）。 */
  function glass(n) {
    if (!S || !S.db) return 1;
    var c = S.db.config || (S.db.config = {});
    if (n === undefined) {
      var v = Number(c.glass);
      return isNaN(v) ? 1 : Math.max(0, Math.min(3, v | 0));
    }
    c.glass = Math.max(0, Math.min(3, Number(n) | 0));
    if (S.save) S.save();
    if (document.body) document.body.dataset.glass = c.glass;
    return c.glass;
  }

  /* 字体：整套界面只有一个字族变量，后台切换后立刻生效并持久化 */
  function applyFont() {
    var f = (S && S.db && S.db.config && S.db.config.font) || {};
    var map = {
      yahei: '"Microsoft YaHei UI","Microsoft YaHei",sans-serif',
      source: '"Source Han Sans SC","Noto Sans SC","Microsoft YaHei",sans-serif',
      kai: '"KaiTi","STKaiti","Microsoft YaHei",serif',
      song: '"SimSun","Songti SC","Microsoft YaHei",serif',
      auto: '"Microsoft YaHei UI","Microsoft YaHei","Source Han Sans SC","Noto Sans SC",sans-serif'
    };
    var fam = map[f.family] || map.auto;
    var sc = Number(f.scale || 1);
    if (!isFinite(sc) || sc < 0.85 || sc > 1.25) sc = 1;
    var r = document.documentElement;
    r.style.setProperty('--font-ui', fam);
    r.style.setProperty('--sans', fam);
    r.style.setProperty('--fs-scale', String(sc));
    r.dataset.font = f.family || 'auto';
    r.style.setProperty('font-size', (100 * sc).toFixed(1) + '%');
  }

  function apply() {
    if (!S || !S.db) return;
    var a = get(), mode = resolveMode(a), zi = zodiacInfo(a.luckyAnimal), zk = activeZodiacBg(a);
    var b = document.body;
    if (!b) return;
    b.dataset.themeMode = mode;
    b.dataset.glass = glass();
    b.dataset.preset = a.preset;
    b.dataset.zodiac = zk;
    b.dataset.luckyAnimal = a.luckyAnimal;
    b.dataset.luckySymbol = a.luckySymbol;
    b.classList.toggle('sg-dark', mode === 'dark');
    var lv = (S.curLevel && S.curLevel()) || 'small';
    b.classList.toggle('level-lower', lv === 'tuo' || lv === 'small');
    b.classList.toggle('level-tuo', lv === 'tuo');
    b.classList.toggle('level-small', lv === 'small');
    accentVars(a.luckyColor);
    document.documentElement.dataset.themeMode = mode;
    document.documentElement.dataset.preset = a.preset;
    ensureDecor();
    applyFont();
    var mp = document.querySelector('.cdev-tools') || document.querySelector('.mode-switch');
    if (mp) {
      var btn = mp.querySelector('#themeQuick');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button'; btn.id = 'themeQuick'; btn.className = 'cdev-act';
        btn.innerHTML = '<span class="tq-switch" aria-hidden="true"><svg class="ic tq-ic"><use href="#ic-moon"/></svg><i class="tq-knob"></i></span>';
        btn.onclick = function () {
          var cur = get(); save({ mode: resolveMode(cur) === 'dark' ? 'light' : 'dark' });
          if (window.UI && UI.toast) UI.toast(resolveMode(get()) === 'dark' ? '已切换夜间主题' : '已切换日间主题', 'ok');
        };
        mp.appendChild(btn);
      }
      var tqi = btn.querySelector('.ic use');
      if (tqi) tqi.setAttribute('href', mode === 'dark' ? '#ic-sun' : '#ic-moon');
      btn.setAttribute('role', 'switch');
      btn.setAttribute('aria-checked', mode === 'dark' ? 'true' : 'false');
      btn.classList.toggle('is-dark', mode === 'dark');
      btn.setAttribute('aria-label', mode === 'dark' ? '夜间模式已开启，点击切换到日间' : '夜间模式已关闭，点击切换到夜间');
      btn.title = mode === 'dark' ? '切换到日间主题' : '切换到夜间主题';
    }
    var nt = document.getElementById('navThemeToggle');
    if (nt) {
      nt.innerHTML = '<svg class="ic"><use href="#' + (mode === 'dark' ? 'ic-sun' : 'ic-moon') + '"/></svg>' +
        '<span class="nav-label">' + (mode === 'dark' ? '切换日间主题' : '切换夜间主题') + '</span>';
    }
  }

  function save(patch) {
    if (!S || !S.db) return null;
    var a = get();
    if (patch) Object.keys(patch).forEach(function (k) { a[k] = patch[k]; });
    if (S.save) S.save();
    apply();
    return a;
  }

  function reset() {
    if (!S || !S.db) return;
    S.db.config.appearance = defaults();
    if (S.save) S.save();
    apply();
  }

  function logoSnippet(size) {
    var src = logoSrc(), s = size || 44;
    return '<img class="sg-logo-img" src="' + String(src).replace(/"/g, '&quot;') + '" alt="班级标志" width="' + s + '" height="' + s + '">';
  }

  /* 把图片压到 160px 以内的 dataURL，避免把本地存储吃光 */
  function imageFileToDataURL(file, cb, max) {
    if (!file) return cb(new Error('no file'));
    if (!/^image\//.test(file.type || '')) return cb(new Error('请选择图片文件'));
    var limit = max || 160;
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var sc = Math.min(1, limit / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc));
          var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
          var ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, cw, ch);
          var out = cv.toDataURL('image/png');
          if (out.length > 120000) out = cv.toDataURL('image/jpeg', 0.82);
          cb(null, out);
        } catch (e) { cb(e); }
      };
      img.onerror = function () { cb(new Error('图片读取失败')); };
      img.src = fr.result;
    };
    fr.onerror = function () { cb(new Error('图片读取失败')); };
    fr.readAsDataURL(file);
  }

  try {
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onScheme = function () { var a = get && S && S.db ? get() : null; if (a && a.mode === 'auto') apply(); };
      if (mq.addEventListener) mq.addEventListener('change', onScheme);
      else if (mq.addListener) mq.addListener(onScheme);
    }
  } catch (e) { }

  /* 庆祝礼花：抽签 / 礼物 / 小红花 / 兑换成功时调用，纯 CSS 动画，2.6s 自动清理 */
  function celebrate(opts) {
    opts = opts || {};
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var type = opts.type || 'flower';
    var host = document.createElement('div');
    host.className = 'sg-fx fx-' + type;
    host.setAttribute('aria-hidden', 'true');
    var cx = opts.x == null ? window.innerWidth / 2 : opts.x;
    var cy = opts.y == null ? window.innerHeight * 0.48 : opts.y;
    host.style.setProperty('--fx', Math.round(cx) + 'px');
    host.style.setProperty('--fy', Math.round(cy) + 'px');
    var n = type === 'pick' ? 78 : type === 'gift' ? 56 : 42;
    var ico = type === 'gift' ? 'gift' : (type === 'pick' ? 'star' : 'redflowerBig');
    function mk(tag, cls) { var e = document.createElement(tag); e.className = cls; host.appendChild(e); return e; }
    if (opts.central !== false) {
      mk('span', 'fx-ring r1'); mk('span', 'fx-ring r2'); mk('span', 'fx-ring r3');
      // 光芽小拾跟着礼花一起蹦出来：庆祝是它的主场，每次成功都露一脸
      try {
        var mas = document.createElement('img');
        mas.className = 'fx-mascot';
        mas.src = 'assets/brand/img/mascot-256.png';
        mas.alt = '';
        mas.setAttribute('aria-hidden', 'true');
        host.appendChild(mas);
      } catch (e) { }
    }
    for (var i = 0; i < n; i++) {
      var ang = (Math.PI * 2 * i / n) + (Math.random() * 0.5 - 0.25);
      var dist = 120 + Math.random() * (type === 'pick' ? 360 : 250);
      var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 60;
      var el;
      if (i % 7 === 0) {
        el = mk('span', 'fx-ico');
        el.innerHTML = '<svg class="ic"><use href="#ic-' + ico + '"/></svg>';
        el.style.setProperty('--rot', ((Math.random() * 500 - 250) | 0) + 'deg');
      } else {
        el = mk('i', 'fx-p c' + (i % 7 + 1) + ' s' + (i % 3 + 1));
        el.style.setProperty('--rot', ((Math.random() * 1000 - 500) | 0) + 'deg');
      }
      el.style.setProperty('--dx', dx.toFixed(0) + 'px');
      el.style.setProperty('--dy', dy.toFixed(0) + 'px');
      el.style.setProperty('--delay', (Math.random() * 160).toFixed(0) + 'ms');
      el.style.setProperty('--dur', (1.0 + Math.random() * 0.9).toFixed(2) + 's');
    }
    if (type === 'pick' || type === 'gift') {
      for (var j = 0; j < 26; j++) {
        var r = mk('b', 'fx-rain c' + (j % 7 + 1));
        r.style.setProperty('--rx', (Math.random() * 100).toFixed(1) + '%');
        r.style.setProperty('--rd', (Math.random() * 700).toFixed(0) + 'ms');
        r.style.setProperty('--rr', ((Math.random() * 900 - 450) | 0) + 'deg');
        r.style.setProperty('--rt', (1.9 + Math.random() * 1.3).toFixed(2) + 's');
      }
    }
    document.body.appendChild(host);
    setTimeout(function () { if (host.parentNode) host.parentNode.removeChild(host); }, 3000);
  }

  window.Theme = {
    PRESETS: PRESETS, ZODIAC: ZODIAC, MASCOTS: MASCOTS, SYMBOLS: SYMBOLS, COLORS: COLORS,
    defaults: defaults, get: get, save: save, reset: reset, apply: apply, celebrate: celebrate,
    glass: glass, applyFont: applyFont,
    resolveMode: resolveMode, zodiacInfo: zodiacInfo, zodiacSrc: zodiacSrc,
    mascotSrc: mascotSrc, mascotName: mascotName, logoSrc: logoSrc, logoSnippet: logoSnippet,
    symbolIcon: symbolIcon, activeZodiacBg: activeZodiacBg,
    imageFileToDataURL: imageFileToDataURL, mix: mix, normalizeHex: normalizeHex
  };
})();