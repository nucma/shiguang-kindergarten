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
    if (code === 0) return { t: '晴', ic: 'sun' };
    if (code === 1 || code === 2) return { t: '多云', ic: 'cloud' };
    if (code === 3) return { t: '阴', ic: 'cloud' };
    if (code === 45 || code === 48) return { t: '有雾', ic: 'cloud' };
    if (code >= 51 && code <= 57) return { t: '毛毛雨', ic: 'water' };
    if (code >= 61 && code <= 67) return { t: '下雨', ic: 'water' };
    if (code >= 71 && code <= 77) return { t: '下雪', ic: 'cloud' };
    if (code >= 80 && code <= 82) return { t: '阵雨', ic: 'water' };
    if (code >= 85 && code <= 86) return { t: '阵雪', ic: 'cloud' };
    if (code >= 95) return { t: '雷雨', ic: 'warn' };
    return { t: '天气', ic: 'cloud' };
  }

  function weatherHtml(city, wx, loading, err) {
    if (wx && wx.city === city) {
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
    var wx = cached && cached.city === city ? cached : null;
    var need = !wx || (Date.now() - (wx.at || 0) > CACHE_MS);
    var d = new Date();
    host.innerHTML =
      '<span class="amb-clock">' + timeText(d) + '</span>' +
      '<span class="amb-date">' + dateText(d) + '</span>' +
      '<span class="amb-sep"></span>' +
      '<span class="amb-place"><svg class="ic"><use href="#ic-home"/></svg><b>' + esc(city) + '</b></span>' +
      weatherHtml(city, wx, need && !wx, false);
    if (need && !wxLoading && Date.now() - lastFailAt > 300000) fetchWeather(city);
  }

  function fetchWeather(city) {
    if (!window.fetch) return;
    wxLoading = true;
    var t = setTimeout(function () { wxLoading = false; paint(); }, 8000);
    fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&language=zh&format=json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (g) {
        var hit = g && g.results && g.results[0];
        if (!hit) throw new Error('city not found');
        return fetch('https://api.open-meteo.com/v1/forecast?latitude=' + hit.latitude + '&longitude=' + hit.longitude +
          '&current=temperature_2m,weather_code&timezone=auto', { cache: 'no-store' });
      })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var cur = j && j.current;
        if (!cur || typeof cur.temperature_2m !== 'number') throw new Error('no weather');
        var c = { city: city, temp: cur.temperature_2m, code: cur.weather_code, at: Date.now() };
        writeCache(c); wxLoading = false; clearTimeout(t); paint();
      })
      .catch(function () {
        wxLoading = false; lastFailAt = Date.now(); clearTimeout(t); paint();
      });
  }

  function mount() {
    if (timer) { clearInterval(timer); timer = null; }
    paint();
    timer = setInterval(function () {
      // 时间分钟级刷新；角色或页面重建后自动补挂
      paint();
    }, 20000);
  }
  function refresh() { lastCity = ''; paint(); }

  window.Ambient = { mount: mount, refresh: refresh, paint: paint };
})();