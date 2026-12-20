/* =========================================================
   ambient.js · 当前时间 / 位置 / 天气
   大屏左上角显示大字时钟与天气；后台侧栏显示紧凑版。
   天气来自 Open-Meteo 免费接口（无需 Key），结果缓存 30 分钟；
   离线或接口不可用时保留时间与城市，不阻断任何功能。
   ========================================================= */
(function () {
  var timer = null, wxLoading = false, lastCity = '', lastFailAt = 0;
  var WX_KEY = 'sg_weather_v1';
  var CACHE_MS = 30 * 60 * 1000;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cityName() {
    var m = (window.Store && Store.db && Store.db.meta) || {};
    return String(m.city || '潍坊').trim() || '潍坊';
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function timeText(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  /* ---------------- 点阵时钟：5×7 字模，圆点拼数字 ----------------
     每个字符一个 5 列 × 7 行的 grid，共 35 个点。
     数值变化时只点亮发生变化的字符，点亮顺序「字符 → 行 → 列」，
     每点 delay 递增 14ms（在 CSS 里用 --ci 字符序 + nth-child 行列出）。 */
  var DOT_FONT = {
    '0': [14, 17, 17, 17, 17, 17, 14],
    '1': [4, 12, 4, 4, 4, 4, 14],
    '2': [14, 17, 1, 2, 4, 8, 31],
    '3': [31, 2, 4, 2, 1, 17, 14],
    '4': [2, 6, 10, 18, 31, 2, 2],
    '5': [31, 16, 30, 1, 1, 17, 14],
    '6': [6, 8, 16, 30, 17, 17, 14],
    '7': [31, 1, 2, 4, 8, 8, 8],
    '8': [14, 17, 17, 14, 17, 17, 14],
    '9': [14, 17, 17, 15, 1, 2, 12],
    ':': [0, 4, 4, 0, 4, 4, 0],
    ' ': [0, 0, 0, 0, 0, 0, 0]
  };
  var lastClockStr = '';

  function clockStr(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }

  /* lit：本字符需要逐点点亮；ci：它在「本次变化」里排第几个（决定字符级延迟）。
     不传 ci 时回落 0，保证单个字符也能正常亮。 */
  function dotCharHTML(ch, lit, ci) {
    var rows = DOT_FONT[ch] || DOT_FONT[' '];
    var cells = '';
    for (var r = 0; r < 7; r++) {
      for (var k = 0; k < 5; k++) {
        var on = (rows[r] >> (4 - k)) & 1;
        cells += on ? '<i class="on' + (lit ? ' lit' : '') + '"></i>' : '<i></i>';
      }
    }
    var style = (lit && ci) ? ' style="--ci:' + ci + '"' : '';
    return '<span class="dc"' + style + '>' + cells + '</span>';
  }

  function clockAria(t) {
    var hh = t.slice(0, 2).replace(/^0/, '') || '0';
    var mm = t.slice(3, 5).replace(/^0/, '') || '0';
    var ss = t.slice(6).replace(/^0/, '') || '0';
    return '当前时间 ' + hh + ' 时 ' + mm + ' 分 ' + ss + ' 秒';
  }

  /* 首帧与重建一律静态直出：点亮的动画只属于「数值变化」，
     否则重建时整排点都要等自己那一段 delay 才显现，会出现只看到前两位数字的怪画面。 */
  function dotClockHTML(d) {
    var t = clockStr(d);
    var out = '';
    for (var c = 0; c < t.length; c++) out += dotCharHTML(t.charAt(c), false);
    lastClockStr = t;
    return '<span class="amb-clock dot-clock" role="img" aria-label="' + esc(clockAria(t)) + '">' + out + '</span>';
  }

  /** 每秒只重建发生变化的字符（最多 2 个），其余复用，避免整块重排 */
  function tickClock() {
    var host = document.getElementById('sgAmbient');
    if (!host) return false;
    var el = host.querySelector('.amb-clock.dot-clock');
    var d = new Date();
    var t = clockStr(d);
    if (!el) return false;
    var spans = el.querySelectorAll('.dc');
    if (spans.length !== t.length) {
      el.outerHTML = dotClockHTML(d);
      return true;
    }
    var seq = 0;
    for (var i = 0; i < t.length; i++) {
      if (t.charAt(i) !== lastClockStr.charAt(i)) {
        spans[i].outerHTML = dotCharHTML(t.charAt(i), true, seq);
        seq++;
      }
    }
    lastClockStr = t;
    el.setAttribute('aria-label', clockAria(t));
    return true;
  }
  function dateText(d) {
    var wk = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + wk;
  }
  function readCache() {
    try {
      var c = JSON.parse(localStorage.getItem(WX_KEY) || 'null');
      if (c && typeof c.temp === 'number') return c;
    } catch (e) { }
    return null;
  }
  function writeCache(c) { try { localStorage.setItem(WX_KEY, JSON.stringify(c)); } catch (e) { } }

  function weatherMeta(code) {
    code = Number(code);
    if (code === 0) return { t: '晴', ic: 'sun', fx: 'clear' };
    if (code === 1) return { t: '晴间多云', ic: 'cloud', fx: 'partly' };
    if (code === 2) return { t: '多云', ic: 'cloud', fx: 'partly' };
    if (code === 3) return { t: '阴', ic: 'cloud', fx: 'cloudy' };
    if (code === 45 || code === 48) return { t: '有雾', ic: 'cloud', fx: 'fog' };
    if (code >= 51 && code <= 57) return { t: '毛毛雨', ic: 'water', fx: 'rain' };
    if (code >= 61 && code <= 67) return { t: '下雨', ic: 'water', fx: 'rain' };
    if (code >= 71 && code <= 77) return { t: '下雪', ic: 'cloud', fx: 'snow' };
    if (code >= 80 && code <= 82) return { t: '阵雨', ic: 'water', fx: 'rain' };
    if (code >= 85 && code <= 86) return { t: '阵雪', ic: 'cloud', fx: 'snow' };
    if (code >= 95) return { t: '雷雨', ic: 'warn', fx: 'storm' };
    return { t: '天气', ic: 'cloud', fx: 'none' };
  }

  /* 背景跟着真实天气走：晴出暖光、阴出云影、雨雪出粒子 */
  function paintWeatherBg(city, wx) {
    var fx = 'none';
    if (wx && wx.city === city) fx = weatherMeta(wx.code).fx;
    if (window.WeatherFX) window.WeatherFX.set(fx);
    else document.body.setAttribute('data-wx', fx);
  }

  function weatherHtml(city, wx, loading, err) {
    if (wx && typeof wx.temp === 'number') {
      var m = weatherMeta(wx.code);
      return '<span class="amb-wx"><svg class="ic"><use href="#ic-' + m.ic + '"/></svg>' +
        '<b>' + m.t + ' ' + Math.round(wx.temp) + '°</b></span>';
    }
    if (loading || wxLoading) return '<span class="amb-wx loading"><svg class="ic"><use href="#ic-cloud"/></svg><b>天气获取中</b></span>';
    return '<span class="amb-wx off"><svg class="ic"><use href="#ic-cloud"/></svg><b>' + (err ? '天气离线' : '——') + '</b></span>';
  }

  function paint() {
    var role = document.body ? document.body.className : '';
    var isClassroom = /\brole-classroom\b/.test(role);
    var host = document.getElementById('sgAmbient');
    if (isClassroom) {
      if (!host) {
        host = document.createElement('div'); host.id = 'sgAmbient'; host.className = 'sg-ambient';
        document.body.appendChild(host);
      }
      host.classList.add('sg-ambient-big');
    } else {
      if (host && host.parentNode === document.body) { host.parentNode.removeChild(host); host = null; }
      var navHost = document.getElementById('navAmbient');
      if (!navHost) {
        var nav = document.getElementById('nav');
        if (nav && nav.querySelector('.brand')) {
          navHost = document.createElement('div'); navHost.id = 'navAmbient'; navHost.className = 'sg-ambient nav-ambient';
          var brand = nav.querySelector('.brand');
          if (brand && brand.nextSibling) nav.insertBefore(navHost, brand.nextSibling);
          else if (brand) nav.appendChild(navHost);
        }
      }
      if (navHost) { host = navHost; host.className = 'sg-ambient nav-ambient'; }
    }
    if (!host) return;
    var city = cityName();
    var cached = readCache();
    if (lastCity !== city) { lastCity = city; wxLoading = false; }
    /* 天气缓存跟着真实坐标走：过期即重取，不再因为改了班级城市而整体丢弃 */
    var wx = cached && (Date.now() - (cached.at || 0) <= CACHE_MS) ? cached : null;
    var need = !wx;
    var shownCity = (cached && cached.city) ? cached.city : city;
    var d = new Date();
    var clockHTML = isClassroom ? dotClockHTML(d) : '<span class="amb-clock">' + timeText(d) + '</span>';
    host.innerHTML =
      clockHTML +
      '<span class="amb-date">' + dateText(d) + '</span>' +
      '<span class="amb-sep"></span>' +
      '<span class="amb-place"><svg class="ic"><use href="#ic-home"/></svg><b>' + esc(shownCity) + '</b></span>' +
      weatherHtml(shownCity, wx, need && !wx, false);
    paintWeatherBg(shownCity, wx);
    if (need && !wxLoading && Date.now() - lastFailAt > 300000) fetchWeather(city);
  }

  /* ---------------- 真实定位 ----------------
     优先级：浏览器/系统定位（GPS/Wi-Fi）→ IP 粗定位 → 后台手填城市。
     坐标拿到后直接按经纬度取天气，不再用「城市名 → 城市中心」的近似点。 */
  var GEO_KEY = 'sg_geo_v1';
  var GEO_MS = 12 * 60 * 60 * 1000;

  function readGeo() {
    try {
      var g = JSON.parse(localStorage.getItem(GEO_KEY) || 'null');
      if (g && typeof g.lat === 'number' && typeof g.lon === 'number' && Date.now() - (g.at || 0) < GEO_MS) return g;
    } catch (e) { }
    return null;
  }
  function writeGeo(g) { try { localStorage.setItem(GEO_KEY, JSON.stringify(g)); } catch (e) { } }

  function geoFromBrowser(force) {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) return resolve(null);
      /* 首次打开不主动要权限：WebView2 会顶出「想了解你的位置」的系统框，老师会以为是广告弹窗。
         默认用 IP 粗定位（城市级足够配天气），只有用户主动点过「定位」按钮才走设备定位。 */
      var allowed = force === true || (function () { try { return localStorage.getItem('sg_geo_allow') === '1'; } catch (e) { return false; } })();
      if (!allowed) return resolve(null);
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 6000);
      navigator.geolocation.getCurrentPosition(function (p) {
        if (done) return; done = true; clearTimeout(t);
        resolve({ lat: p.coords.latitude, lon: p.coords.longitude, src: 'gps' });
      }, function () {
        if (done) return; done = true; clearTimeout(t); resolve(null);
      }, { enableHighAccuracy: false, timeout: 5500, maximumAge: GEO_MS });
    });
  }

  function geoFromIP() {
    var apis = [
      { url: 'https://ipwho.is/?lang=zh-CN', pick: function (j) { return j && j.success !== false && { lat: j.latitude, lon: j.longitude, city: j.city }; } },
      { url: 'https://ipapi.co/json/', pick: function (j) { return j && j.latitude && { lat: j.latitude, lon: j.longitude, city: j.city }; } }
    ];
    return apis.reduce(function (chain, api) {
      return chain.then(function (got) {
        if (got) return got;
        return fetch(api.url, { cache: 'no-store' }).then(function (r) { return r.json(); })
          .then(function (j) { return api.pick(j) || null; }).catch(function () { return null; });
      });
    }, Promise.resolve(null));
  }

  function cityFromCoords(lat, lon) {
    return fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon +
      '&localityLanguage=zh', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        return (j && (j.city || j.locality || j.principalSubdivision)) || '';
      }).catch(function () { return ''; });
  }

  function fetchWeather(fallbackCity) {
    if (!window.fetch) return;
    wxLoading = true;
    var t = setTimeout(function () { wxLoading = false; paint(); }, 12000);
    var geo = readGeo();
    (geo ? Promise.resolve(geo) : geoFromBrowser().then(function (g) { return g || geoFromIP(); }))
      .then(function (g) {
        if (g && typeof g.lat === 'number') {
          var rec = { lat: g.lat, lon: g.lon, at: Date.now() };
          writeGeo(rec);
          return cityFromCoords(g.lat, g.lon).then(function (city) {
            return { lat: g.lat, lon: g.lon, city: city || g.city || fallbackCity };
          });
        }
        /* 拿不到坐标时退回城市名查中心点（保持可用） */
        return fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(fallbackCity) + '&count=1&language=zh&format=json', { cache: 'no-store' })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            var hit = j && j.results && j.results[0];
            if (!hit) throw new Error('city not found');
            return { lat: hit.latitude, lon: hit.longitude, city: fallbackCity };
          });
      })
      .then(function (loc) {
        return fetch('https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
          '&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m&timezone=auto', { cache: 'no-store' })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            var cur = j && j.current;
            if (!cur || typeof cur.temperature_2m !== 'number') throw new Error('no weather');
            writeCache({
              city: loc.city, temp: cur.temperature_2m, code: cur.weather_code, at: Date.now(),
              hum: cur.relative_humidity_2m, wind: cur.wind_speed_10m,
              lat: loc.lat, lon: loc.lon
            });
            wxLoading = false; clearTimeout(t); paint();
          });
      })
      .catch(function () {
        wxLoading = false; lastFailAt = Date.now(); clearTimeout(t); paint();
      });
  }

  function mount() {
    if (timer) { clearInterval(timer); timer = null; }
    lastClockStr = '';
    paint();
    var lastMin = timeText(new Date());
    timer = setInterval(function () {
      // 教室大屏：点阵时钟带秒，每秒只补变化的字符
      if (document.body && /\brole-classroom\b/.test(document.body.className)) {
        if (!tickClock()) paint();
        return;
      }
      // 教师端侧栏只到分钟，分钟变了才重绘
      var now = timeText(new Date());
      if (now !== lastMin) { lastMin = now; paint(); }
    }, 1000);
  }
  function refresh() { lastCity = ''; paint(); }

  /* 设置页「定位」按钮：用户明确要用设备位置时再申请一次权限 */
  function enableDeviceGeo() {
    try { localStorage.setItem('sg_geo_allow', '1'); localStorage.removeItem('sg_geo_v1'); } catch (e) { }
    return geoFromBrowser(true).then(function (g) {
      if (!g) return null;
      writeGeo({ lat: g.lat, lon: g.lon, at: Date.now() });
      refresh();
      return g;
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('#m_geoBtn') : null;
    if (!b) return;
    b.disabled = true;
    enableDeviceGeo().then(function (g) {
      b.disabled = false;
      if (window.UI && UI.toast) UI.toast(g ? '位置已校准，天气跟着这里走' : '没拿到定位，仍按城市名显示天气', g ? 'ok' : 'warn');
    }).catch(function () { b.disabled = false; });
  });

  window.Ambient = { mount: mount, refresh: refresh, paint: paint, enableDeviceGeo: enableDeviceGeo };
})();