/* =========================================================
   guide.js · 使用帮助 / 公告弹窗 / 聚焦引导
   ---------------------------------------------------------
   三件事共用一套「同时只弹一个」的排队器：
     公告（云端）→ 关闭后才有机会弹引导 → 引导 → 结束。
   只要有一个在屏幕上，另一个就排队等着，不会叠在一起。

   公告的来源：后台「公告与引导」里填一个 JSON 地址（任何静态托管都行，
   比如 Gitee/GitHub 的 raw、对象存储、自己的服务器）。格式：
     { "version": 2026-12-20-1,
       "items": [ { "id":"a1", "title":"…", "body":"…", "date":"2026-12-20", "tag":"更新" } ] }
   拉不到就用本地内置的一条兜底，绝不因为网络问题挡住老师干活。
   ========================================================= */
(function () {
  'use strict';
  var S = window.Store, U = window.UI, A = window.App;
  var esc = U.esc, $ = U.$, $$ = U.$$;
  var ANN_KEY = 'sg_ann_cache', ANN_READ = 'sg_ann_read', TOUR_KEY = 'sg_tour_done';
  /* 公告每天只在首次打开时自动弹一次；「本周不再提示」写到 SKIP 里 */
  var ANN_DAY = 'sg_ann_day', ANN_SKIP = 'sg_ann_skip';
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function annSkipped() {
    var until = parseInt(ls(ANN_SKIP) || 0, 10) || 0;
    return until > Date.now();
  }
  function annFirstToday() {
    return ls(ANN_DAY) !== todayKey();
  }
  function markAnnDay() { ls(ANN_DAY, todayKey()); }
  function skipThisWeek() { ls(ANN_SKIP, String(Date.now() + 7 * 86400000)); }
  /* 公告地址必须是「允许跨域」的静态地址：
     - raw.githubusercontent.com 实测 200 且自带 CORS:*，内容即时，做首选；
     - Gitee 的 raw 国内最快，但通常不回 Access-Control-Allow-Origin，浏览器里会被拦，只做并行陪跑；
     - jsDelivr 有十几小时 CDN 缓存，改了公告不一定马上变，所以只在上面都拿不到时兜底。 */
  var ANN_CLOUD = [
    'https://raw.githubusercontent.com/nucma/shiguang-kindergarten/main/announce.json',
    'https://gitee.com/nucma/shiguang-kindergarten/raw/main/announce.json',
    'https://cdn.jsdelivr.net/gh/nucma/shiguang-kindergarten@main/announce.json'
  ];
  var ANN_STALE_OK = ['https://cdn.jsdelivr.net/gh/nucma/shiguang-kindergarten@main/announce.json'];
  var CFG_DEFAULT = { announceUrl: '', announceUrls: ANN_CLOUD, autoAnnounce: true, autoTour: true };

  /** 公告地址：设置页填过就用它（可用 | 分隔多个），没填就用仓库里的约定地址 */
  function annUrls() {
    var g = cfg();
    var own = (g.announceUrl || '').trim();
    if (own) return own.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    return (g.announceUrls && g.announceUrls.length ? g.announceUrls : ANN_CLOUD).slice();
  }

  function cfg() {
    if (!S || !S.db) return CFG_DEFAULT;
    S.db.config = S.db.config || {};
    var g = S.db.config.guide || {};
    if (g.announceUrl == null) g.announceUrl = CFG_DEFAULT.announceUrl;
    if (!Array.isArray(g.announceUrls) || !g.announceUrls.length) g.announceUrls = ANN_CLOUD.slice();
    /* 老版本把默认源存进了数据里（只有 raw + jsDelivr 两项），不迁移的话新加的即时源永远用不上；
       只有在用户没自定义主地址时才覆盖。 */
    if (!g.announceUrl) {
      var arr = g.announceUrls;
      var hasFast = arr.some(function (u) { return u.indexOf('gitee.com') >= 0; });
      if (!hasFast) g.announceUrls = ANN_CLOUD.slice();
    }
    if (g.autoAnnounce == null) g.autoAnnounce = CFG_DEFAULT.autoAnnounce;
    if (g.autoTour == null) g.autoTour = CFG_DEFAULT.autoTour;
    S.db.config.guide = g;
    return g;
  }
  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { }
    return null;
  }

  /* ---------------- 排队器：一次只弹一个 ---------------- */
  var queue = [], busy = false;
  function enqueue(fn) { queue.push(fn); pump(); }
  function pump() {
    if (busy || !queue.length) return;
    busy = true;
    var fn = queue.shift();
    fn(function () { busy = false; setTimeout(pump, 280); });
  }
  function clearQueue() { queue.length = 0; }
  function isBusy() { return busy; }

  /* ---------------- 公告 ---------------- */
  var BUILTIN = {
    version: 'builtin-1',
    items: [{
      id: 'welcome',
      title: '欢迎使用拾光',
      body: '左侧选功能、中间看内容、右边加红花。第一次用建议跟着引导走一遍，只要 1 分钟。',
      date: '2026-12-20',
      tag: '新手'
    }]
  };

  function readCache() {
    try { return JSON.parse(ls(ANN_KEY) || 'null'); } catch (e) { return null; }
  }
  function saveCache(d) { try { ls(ANN_KEY, JSON.stringify(d)); } catch (e) { } }

  /** 拉取云端公告：成功就更新缓存；失败沿用缓存或内置
   *  多个来源依次尝试（Gitee 优先、GitHub 兜底），4 秒超时，离线时秒回落缓存。 */
  function fetchAnnJson(url) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 2500);
    return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + '_t=' + Date.now(), { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function (e) { clearTimeout(t); throw e; });
  }

  function loadAnnounce(force) {
    var list = annUrls();
    var cached = readCache();
    if (!list.length) { if (!cached) { cached = BUILTIN; saveCache(cached); } return Promise.resolve(cached); }
    if (cached && !force && Date.now() - (cached._at || 0) < 60 * 1000) return Promise.resolve(cached);
    function fetchOne(url) {
      return fetchAnnJson(url).then(function (d) {
        if (!d || !Array.isArray(d.items)) throw new Error('bad json');
        var out = { version: d.version || String(Date.now()), items: d.items };
        out._at = Date.now();
        saveCache(out);
        return out;
      });
    }
    function race(urls) {
      var tries = urls.map(fetchOne);
      if (Promise.any) return Promise.any(tries);
      return new Promise(function (res, rej) {
        var left = tries.length;
        if (!left) return rej(new Error('empty'));
        tries.forEach(function (p) { p.then(res, function () { if (--left === 0) rej(new Error('all failed')); }); });
      });
    }
    /* 先只用「即时源」并行抢答：哪台机器到哪条线路快就用哪条，谁先回来用谁的；
       全挂才退到有 CDN 缓存的镜像（内容可能旧十几小时），最后才用本地缓存。 */
    var fast = list.filter(function (u) { return ANN_STALE_OK.indexOf(u) < 0; });
    var slow = list.filter(function (u) { return ANN_STALE_OK.indexOf(u) >= 0; });
    var first = fast.length ? race(fast) : Promise.reject(new Error('no fast source'));
    return first.catch(function () {
      return slow.length ? race(slow) : Promise.reject(new Error('no fallback'));
    }).catch(function () { return cached || BUILTIN; });
  }

  function unread(data) {
    if (!data || !data.items || !data.items.length) return [];
    var read = ls(ANN_READ) || '';
    var ids = read.split(',');
    return data.items.filter(function (it) { return it && it.id && ids.indexOf(it.id) < 0; });
  }
  function markRead(data) {
    if (!data || !data.items) return;
    var read = (ls(ANN_READ) || '').split(',').filter(Boolean);
    data.items.forEach(function (it) { if (it && it.id && read.indexOf(it.id) < 0) read.push(it.id); });
    ls(ANN_READ, read.slice(-80).join(','));
  }

  var annEl = null;
  function buildAnnounce() {
    if (annEl) return annEl;
    annEl = document.createElement('div');
    annEl.className = 'sg-modal sg-ann';
    annEl.hidden = true;
    annEl.innerHTML = '<div class="sg-modal-mask" data-close="1"></div>' +
      '<div class="sg-sheet" role="dialog" aria-modal="true" aria-labelledby="annTitle">' +
      '<div class="sg-sheet-h"><span class="sg-sheet-ic"><svg class="ic"><use href="#ic-info"/></svg></span>' +
      '<h2 id="annTitle">公告</h2><button type="button" class="sg-x" data-close="1" aria-label="关闭"><svg class="ic"><use href="#ic-close"/></svg></button></div>' +
      '<div class="sg-sheet-b" id="annBody"></div>' +
      '<div class="sg-sheet-f"><span class="small muted" id="annMeta"></span>' +
      '<button type="button" class="btn sm ghost" id="annWeek">本周不再提示</button>' +
      '<button type="button" class="btn primary" data-close="1" id="annOk">知道了</button></div></div>';
    document.body.appendChild(annEl);
    var wkBtn = annEl.querySelector('#annWeek');
    if (wkBtn) wkBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      skipThisWeek();
      closeAnnounce();
      if (window.UI && UI.toast) UI.toast('本周不再自动弹公告', 'ok');
    });
    annEl.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeAnnounce();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && annEl && !annEl.hidden) closeAnnounce();
    });
    return annEl;
  }

  function renderAnnounce(data) {
    var body = $('#annBody', annEl);
    var items = (data && data.items) || [];
    body.innerHTML = items.length
      ? items.map(function (it) {
        return '<article class="ann-item">' +
          '<div class="ann-item-h"><b>' + esc(it.title || '公告') + '</b>' +
          (it.tag ? '<span class="chip">' + esc(it.tag) + '</span>' : '') +
          (it.date ? '<span class="ann-date">' + esc(it.date) + '</span>' : '') + '</div>' +
          '<p>' + esc(it.body || '').replace(/\n/g, '<br>') + '</p></article>';
      }).join('')
      : '<div class="ann-empty">暂时没有新公告</div>';
    $('#annMeta', annEl).textContent = data && data.version ? '版本 ' + data.version : '';
  }

  var annOutside = null;
  function bindAnnOutside() {
    if (annOutside) return;
    /* 弹层不再铺满屏幕（见 ui-v21.css 的说明），所以「点外面关掉」改由文档级监听负责 */
    annOutside = function (e) {
      var sheet = annEl && annEl.querySelector('.sg-sheet');
      if (sheet && e.target && sheet.contains(e.target)) return;
      /* 没有全屏遮罩了，这一下点击由公告自己吃掉，避免顺带点到下面的卡片 */
      e.preventDefault(); e.stopPropagation();
      var swallow = function (ev) { ev.preventDefault(); ev.stopPropagation(); document.removeEventListener('click', swallow, true); };
      document.addEventListener('click', swallow, true);
      closeAnnounce();
    };
    setTimeout(function () { document.addEventListener('pointerdown', annOutside, true); }, 0);
  }
  function unbindAnnOutside() {
    if (!annOutside) return;
    document.removeEventListener('pointerdown', annOutside, true);
    annOutside = null;
  }

  function openAnnounce(data, done) {
    buildAnnounce();
    if (data) renderAnnounce(data);
    annEl.hidden = false;
    document.body.classList.add('sg-modal-open');
    markAnnDay();                 /* 打开即算今天看过，一天只自动弹这一次 */
    if (data) markRead(data);
    refreshAnnDot();                 /* 打开即已读：小红点必须当场灭掉 */
    annEl._done = done || null;
    var btn = $('#annOk', annEl);
    if (btn) btn.focus();
    bindAnnOutside();
  }
  function closeAnnounce() {
    if (!annEl || annEl.hidden) return;
    annEl.hidden = true;
    document.body.classList.remove('sg-modal-open');
    unbindAnnOutside();
    var d = annEl._done; annEl._done = null;
    refreshAnnDot();
    if (d) d();
  }

  /* 秒开公告：有缓存先把缓存摊开，云端结果到了再就地换内容；没缓存直接拉，拉不到用内置 */
  function openAnnounceFast() {
    var cached = readCache();
    if (cached) {
      openAnnounce(cached);
      loadAnnounce(true).then(function (d) {
        if (!d || !annEl || annEl.hidden) return;
        var changed = JSON.stringify(d.items) !== JSON.stringify(cached.items);
        if (changed) { renderAnnounce(d); markRead(d); }
        refreshAnnDot();
      });
      return;
    }
    loadAnnounce(true).then(function (d) { openAnnounce(d || BUILTIN); });
  }

  /* ---------------- 公告按钮 ---------------- */  function mountAnnButton() {
    /* 后台侧栏已有「公告」条目（与使用帮助/关于同级），不再往页脚塞第二个入口；
       教室大屏没有侧栏、那条被隐藏时才回落到设备胶囊。 */
    var _na = document.querySelector('#navAnn');
    if (_na) {
      var _nr = _na.getBoundingClientRect();
      if (_nr.width > 2 && _nr.height > 2) {
        var _dup = document.querySelector('#annBtn');
        if (_dup && _dup.parentNode) _dup.parentNode.removeChild(_dup);
        refreshAnnDot();
        return;
      }
    }
    /* 教室大屏没有侧栏，.nav-foot 是 0×0 的空壳；先看现有按钮挂的容器还露出没有，
       露着就不动，藏起来了就摘下来挂到真正可见的那一条顶栏上。 */
    var cur = $('#annBtn');
    if (cur) {
      var cp = cur.parentElement, cr = cp ? cp.getBoundingClientRect() : null;
      if (cr && cr.width > 2 && cr.height > 2) return;
      if (cur.parentNode) cur.parentNode.removeChild(cur);
    }
    var hosts = [document.querySelector('.nav-foot'), document.querySelector('.cdevtag')];
    var host = null;
    for (var i = 0; i < hosts.length; i++) {
      var h = hosts[i];
      if (!h) continue;
      var r = h.getBoundingClientRect();
      if (r.width > 2 && r.height > 2) { host = h; break; }
    }
    if (!host) host = hosts[0] || hosts[1];
    if (!host) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'annBtn'; b.className = 'ann-btn';
    b.innerHTML = '<svg class="ic"><use href="#ic-flag"/></svg><span>公告</span>';
    b.title = '查看公告';
    b.onclick = function () { openAnnounceFast(); };
    host.appendChild(b);
    refreshAnnDot();
  }
  function refreshAnnDot() {
    var d = readCache();
    var has = unread(d).length > 0;
    var b = $('#annBtn');
    if (b) b.classList.toggle('has-new', has);
    var _nb = document.querySelector('#navAnn');
    if (_nb) { _nb.classList.toggle('has-new', has); _nb.setAttribute('data-new', has ? '1' : '0'); }
    if (window.SGStatus && SGStatus.dot) SGStatus.dot(has);
  }

  /* ---------------- 聚焦引导 ---------------- */
  function role() {
    return /role-classroom/.test(document.body.className) ? 'classroom' : 'teacher';
  }
  var STEPS = {
    teacher: [
      { sel: '#nav', title: '这里是后台', body: '后台只做维护和配置：名册、补录、值日排班、系统设置。表扬、点名、抽签、分组、礼物这些玩法都在教室大屏上。', place: 'right' },
      { sel: '.page-chrome', title: '这一条是当前页', body: '标题、筛选都在这一行；右边那个搜索框只过滤这一页，输入名字就能定位。', place: 'bottom' },
      { sel: '#sgStatus', title: '右上角随时换台', body: '这一条前后台都在：显示班级和时间，按「教室大屏」就回到孩子看的界面。', place: 'bottom' },
      { sel: '[data-r="kids"]', title: '孩子名册', body: '改名、换头像、调分组、导名单都在这儿；头像可以上传也可以直接拍。', place: 'right' },
      { sel: '[data-r="duty"]', title: '值日排班', body: '本周轮值表里直接是头像，点某天就能换人；每项不限人数，也能一键随机分配。', place: 'right' },
      { sel: '[data-r="showcase"]', title: '大屏展示什么', body: '在这里决定大屏放哪些目标与一日流程；布好之后孩子那边自动同步。', place: 'right' },
      { sel: '[data-r="setting"]', title: '班级名片 / 主题 / 字体', body: '班名、主题与外观、界面字体、开机自启都在这一页；导入 Word 周计划会变成大屏的一日活动流程。', place: 'right' },
      { sel: '[data-r="help"]', title: '使用帮助', body: '忘了哪一步怎么点，回这一页看；也能从这儿再播一遍引导。', place: 'right' },
      { sel: '#annBtn', title: '公告在这儿', body: '有新通知会亮一个小红点，点开就是同一条弹窗，看完红点就消失。', place: 'top' }
    ],
    classroom: [
      { sel: '#kidRail .kr-head', title: '侧栏顶上是谁', body: '点这里在「完整侧栏」和「只留图标」之间切换；右边的小三角能把整条侧栏收起。', place: 'right' },
      { sel: '#kidRail .kr-search', title: '搜索小朋友', body: '输入名字，这一页的卡片就只剩匹配的孩子；点放大镜直接跳到输入框。', place: 'right' },
      { sel: '#kidRail .kr-nav', title: '这一列是玩法', body: '总览、今日展示、值日、抽签、分组、礼物屋、倒计时……点一下直接切过去。', place: 'right' },
      { sel: '.kw-card, .kid-card', title: '点一下送花，右键能改', body: '点卡片送一朵小红花；左上角小章点到园/请假，右下角红花看今日表扬；右键卡片可编辑或删除，按住拖动可换位置。', place: 'top' },
      { sel: '#kidRail .kr-foot', title: '侧栏最下面是系统按钮', body: '全屏、夜间、公告、设置、关于；班级维护和后台入口都在设置里。', place: 'right' },
      { sel: '#kidRail .kr-amb', title: '时间天气在侧栏顶上', body: '时间、日期、位置和天气都在这儿，上课抬头就能看。', place: 'right' }
    ]
  };
  var tour = null, tIdx = 0, tSteps = [], tDone = null, tRole = null;

  function buildTour() {
    if (tour) return tour;
    tour = document.createElement('div');
    tour.className = 'sg-tour';
    tour.hidden = true;
    tour.innerHTML = '<div class="tour-ring" id="tourRing"></div>' +
      '<div class="tour-tip" id="tourTip" role="dialog" aria-live="polite">' +
      '<div class="tour-step" id="tourStepNum"></div>' +
      '<h3 id="tourTitle"></h3><p id="tourBody"></p>' +
      '<div class="tour-f"><button type="button" class="btn ghost sm" id="tourSkip">跳过引导</button>' +
      '<span class="tour-gap"></span>' +
      '<button type="button" class="btn sm" id="tourPrev">上一步</button>' +
      '<button type="button" class="btn primary sm" id="tourNext">下一步</button></div></div>';
    document.body.appendChild(tour);
    $('#tourSkip', tour).onclick = function () { endTour(true); };
    $('#tourPrev', tour).onclick = function () { goStep(tIdx - 1); };
    $('#tourNext', tour).onclick = function () { goStep(tIdx + 1); };
    document.addEventListener('keydown', function (e) {
      if (!tour || tour.hidden) return;
      if (e.key === 'Escape') endTour(true);
      else if (e.key === 'ArrowRight') goStep(tIdx + 1);
      else if (e.key === 'ArrowLeft') goStep(tIdx - 1);
    });
    window.addEventListener('resize', function () { if (tour && !tour.hidden) placeStep(tSteps[tIdx]); });
    return tour;
  }

  function visible(el) {
    if (!el) return false;
    var b = el.getBoundingClientRect();
    if (b.width < 8 || b.height < 8) return false;
    var cs = getComputedStyle(el);
    // 入场动画期间 opacity 还在爬升，阈值放低一点，别把「刚显示出来的卡片」判成不存在
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.02;
  }

  function buildSteps() {
    tRole = role();
    tSteps = (STEPS[tRole] || STEPS.teacher).filter(function (s) { return visible($(s.sel)); });
  }

  function startTour(done, force) {
    if (ls(TOUR_KEY) === '1' && !force) { if (done) done(); return; }
    buildTour();
    tDone = done || null;
    tIdx = 0;
    tour.hidden = false;
    document.body.classList.add('sg-tour-open');
    /* 底栏被自动收起时它是 display:none，步骤过滤会把「底部这一排」整条丢掉。
       先把底栏叫回来，等过渡结束再算步骤。 */
    var woke = false;
    if (document.body.classList.contains('tabs-collapsed')) {
      var rb = document.getElementById('ctabsReopen');
      if (rb) { rb.click(); woke = true; }
    }
    function begin() {
      buildSteps();
      if (!tSteps.length) { endTour(true); return; }
      showStep(0);
    }
    if (woke) setTimeout(begin, 420); else begin();
  }

  /* 目标可能被「自动收起」的底栏藏到屏幕外（translate 出屏，尺寸还在）。
     这种时候 scrollIntoView 对 fixed 元素无效，得先把底栏叫回来。 */
  function wakeTarget(el) {
    if (!el) return false;
    var b = el.getBoundingClientRect();
    var off = b.bottom < 8 || b.top > window.innerHeight - 8 || b.right < 8 || b.left > window.innerWidth - 8;
    if (!off) return false;
    try {
      var inTabs = el.id === 'ctabsReopen' || (el.closest && (el.closest('.ctabs') || el.classList.contains('ctabs')));
      if (inTabs && document.body.classList.contains('tabs-collapsed')) {
        var rb = document.getElementById('ctabsReopen');
        if (rb) { rb.click(); return true; }
      }
    } catch (e) { }
    return false;
  }

  function showStep(i) {
    // 教师端 ⇄ 教室大屏换端后，旧步骤全指不到东西了，重建一份再走
    if (tour && !tour.hidden && tRole && role() !== tRole) { buildSteps(); i = 0; if (!tSteps.length) { endTour(true); return; } }
    tIdx = Math.max(0, Math.min(tSteps.length - 1, i));
    var s = tSteps[tIdx];
    var el = $(s.sel);
    $('#tourStepNum', tour).textContent = (tIdx + 1) + ' / ' + tSteps.length;
    $('#tourTitle', tour).textContent = s.title;
    $('#tourBody', tour).textContent = s.body;
    $('#tourPrev', tour).disabled = tIdx === 0;
    $('#tourNext', tour).textContent = tIdx === tSteps.length - 1 ? '开始使用' : '下一步';
    var woke = wakeTarget(el);
    if (el && el.scrollIntoView && !woke) { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { } }
    // 叫回底栏有 280ms 过渡，等它落位再量坐标，否则光圈画在半路上
    setTimeout(function () { placeStep(s); }, woke ? 420 : 140);
  }
  function goStep(i) {
    if (i < 0) return;
    if (i >= tSteps.length) { endTour(false); return; }
    showStep(i);
  }
  function placeStep(s) {
    if (!s) return;
    var el = $(s.sel);
    if (!el) return;
    var b = el.getBoundingClientRect();
    var pad = 6;
    var ring = $('#tourRing', tour), tip = $('#tourTip', tour);
    var tw = Math.min(320, window.innerWidth - 32);
    tip.style.width = tw + 'px';
    var th = tip.offsetHeight || 168;
    /* 目标量不到（换端了、或在别的页面上）：不画光圈，气泡居中，别缩到角落去 */
    if (b.width < 8 || b.height < 8) {
      ring.style.width = '0px'; ring.style.height = '0px';
      ring.style.left = '-999px'; ring.style.top = '-999px';
      tip.style.left = Math.round((window.innerWidth - tw) / 2) + 'px';
      tip.style.top = Math.round((window.innerHeight - th) / 2) + 'px';
      return;
    }
    ring.style.left = (b.left - pad) + 'px';
    ring.style.top = (b.top - pad) + 'px';
    ring.style.width = (b.width + pad * 2) + 'px';
    ring.style.height = (b.height + pad * 2) + 'px';
    var x = b.left, y = b.bottom + 12;
    if (s.place === 'top') { y = b.top - th - 12; }
    else if (s.place === 'right') { x = b.right + 12; y = b.top; }
    else if (s.place === 'left') { x = b.left - tw - 12; y = b.top; }
    /* 想放上面但上面装不下（目标贴着屏幕顶），就翻到下面去，别把气泡压到目标身上 */
    if (s.place === 'top' && b.top - th - 12 < 12) y = b.bottom + 12;
    else if (s.place === 'bottom' && b.bottom + 12 + th > window.innerHeight - 12) y = b.top - th - 12;
    /* 目标在视口外（例如被收起的底栏）时，别让这行字夹到反方向的角落：
       目标在下方就贴底、在上方就贴顶，至少方向是对的。 */
    if (b.top > window.innerHeight) y = window.innerHeight - th - 16;
    else if (b.bottom < 0) y = 16;
    x = Math.max(12, Math.min(x, window.innerWidth - tw - 12));
    y = Math.max(12, Math.min(y, window.innerHeight - th - 12));
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }
  function endTour(skipped) {
    if (!tour || tour.hidden) return;
    tour.hidden = true;
    document.body.classList.remove('sg-tour-open');
    ls(TOUR_KEY, '1');
    var d = tDone; tDone = null;
    if (d) d();
    if (!skipped) A.log && A.log('引导完成', tSteps.length + ' 步');
  }

  /* ---------------- 使用帮助页 ---------------- */
  var HELP_MAP = [
    {
      sec: '刚装好，先做这几步', items: [
        ['把孩子名单录进来', 'kids', '逐个添加，或者把名单整段粘贴进来（一行一个名字）。后面的点名、送花、值日都从这份名单取人。'],
        ['填园所和班级信息', 'setting', '在设置里填园所、班级和所在城市。城市用来查天气，班级名会显示在大屏和侧栏上。'],
        ['布置大屏展示', 'showcase', '把一日生活流程、班级目标、离园清单按班里的习惯调好，教室大屏会照着显示。']
      ]
    },
    {
      sec: '后台管什么', items: [
        ['核对和修改孩子名册', 'kids', '改名、换头像、调分组或转班都在这里。班里来了新同学或有人转走，先来这页改名单。'],
        ['安排值日', 'duty', '按周排值日。可以点选、拖动，也能随机分配，每项要几个人由你定。'],
        ['看班级数据', 'data', '这里能查小红花和兑换记录，也能把整班数据导出备份。换电脑前记得先导一份。']
      ]
    },
    {
      sec: '教室里的大屏', items: [
        ['总览页里直接操作', '', '点小朋友的卡片就能送花、点名或记表扬；今天收到的花和表扬会同步出现在今日展示里。'],
        ['抽签和分组', '', '抽签有跑马灯、老虎机、抓娃娃三种，抽到谁就念一句「抽到某某啦」。分组可以按人数或组数随机分，分组结果还能拖动调整。'],
        ['礼物屋和计时器', '', '礼物屋用小红花兑换，礼物图片和库存可以在后台改。计时器上课、午睡、活动都能用，时间到了会提醒。'],
        ['值日表和侧栏', '', '值日按周排成表格，点格子就能安排小朋友。侧栏可以拖动调宽，拖窄后自动变成只留图标和圆形时钟。']
      ]
    },
    {
      sec: '数据与设置', items: [
        ['周计划导入', 'setting', '如果班里有现成的周计划表，可以在设置里导入；今日展示会自动按当天安排排流程。'],
        ['公告', 'setting', '公告地址和自动弹出开关都在设置里。云端公告文件改完后，软件会定时检查并更新。'],
        ['备份和换电脑', 'data', '在班级数据里导出整份备份，到新电脑再导入。换电脑前先把备份文件收好。']
      ]
    }
  ];
  var FAQ = [
    ['数据存在哪里？会上传吗？', '都在这台电脑上。名单、小红花、礼物兑换、值日和设置都写在本机数据里，不会上传到网上。要换电脑，先在「班级数据」里导出备份。'],
    ['周计划解析不准怎么办？', '解析按表格里每行从左到右有内容的格子来对应周一到周五。如果表格有合并单元格或空白列，可能会错位；导入后到「大屏展示」里核对、改一下就行。'],
    ['公告多久更新一次？', '软件每分钟检查一次公告地址。管理员把云端文件改好后，下一分钟就会更新；有新的未读公告会弹出来。'],
    ['说话声音能关吗？', '能。默认是关着的；需要时在设置里挑一个音色。抽签只念一句「抽到某某啦」，加花只报简短结果。'],
    ['不小心跳过了引导怎么办？', '点页面上方的「重新播放引导」就行，随时能再看一遍。']
  ];

  function helpPage(root) {
    var ver = A.VERSION || '';
    root.innerHTML = '<div class="help-wrap">' +
      '<section class="help-hero">' +
      '<div class="help-hero-main"><h1>使用帮助</h1>' +
      '<p>这里按平时用软件的先后顺序整理了一遍。哪一步忘了，点对应的卡片直接过去。</p>' +
      '<div class="help-hero-acts">' +
      '<button type="button" class="btn primary" id="helpTour"><svg class="ic"><use href="#ic-play"/></svg>重新播放引导</button>' +
      '<button type="button" class="btn" id="helpAnn"><svg class="ic"><use href="#ic-info"/></svg>查看公告</button>' +
      '</div></div>' +
      '<div class="help-hero-side"><span class="chip">' + esc(ver) + '</span>' +
      '<div class="small muted">一日一花，慢慢长大</div></div></section>' +

      HELP_MAP.map(function (g) {
        return '<section class="panel help-sec"><div class="p-h"><span class="ic"><svg><use href="#ic-book"/></svg></span>' +
          '<h3>' + esc(g.sec) + '</h3></div><div class="p-b"><div class="help-grid">' +
          g.items.map(function (it) {
            if (!it[1]) {
              return '<div class="help-item is-text"><b>' + esc(it[0]) + '</b><span>' + esc(it[2]) + '</span></div>';
            }
            return '<button type="button" class="help-item" data-go="' + it[1] + '">' +
              '<b>' + esc(it[0]) + '</b><span>' + esc(it[2]) + '</span></button>';
          }).join('') + '</div></div></section>';
      }).join('') +

      '<section class="panel help-sec"><div class="p-h"><span class="ic"><svg><use href="#ic-warn"/></svg></span>' +
      '<h3>常见问题</h3></div><div class="p-b"><div class="help-faq">' +
      FAQ.map(function (f, i) {
        return '<details' + (i === 0 ? ' open' : '') + '><summary>' + esc(f[0]) + '</summary><p>' + esc(f[1]) + '</p></details>';
      }).join('') + '</div></div></section></div>';

    $$('[data-go]', root).forEach(function (b) {
      b.onclick = function () { A.go(b.dataset.go); };
    });
    var ht = $('#helpTour', root);
    if (ht) ht.onclick = function () { startTour(null, true); };
    var ha = $('#helpAnn', root);
    if (ha) ha.onclick = function () { loadAnnounce(true).then(function (d) { openAnnounce(d); }); };
  }

  /* ---------------- 启动编排 ----------------
     云端公告要拉、引导要弹，两件事都抢首屏。这里定死规则：
     1）公告先、引导后，靠 enqueue 串行，绝不叠在一起；
     2）最多等 1.5 秒网络，等不到就用本地缓存/内置公告先弹，别让老师对着空屏发呆；
     3）同一次运行只自动弹一次公告，避免「1.5 秒后云端结果到了再弹一遍」。 */
  var autoShownThisRun = false;

  function bootAnnounceThenTour() {
    var g = cfg();
    if (!g.autoAnnounce && !g.autoTour) return;
    var fallback = readCache() || BUILTIN;
    var fired = false;
    function go(data) {
      if (fired) return; fired = true;
      var fresh = g.autoAnnounce ? unread(data) : [];
      var tourPending = g.autoTour && ls(TOUR_KEY) !== '1';
      if (fresh.length && annFirstToday() && !annSkipped()) {
        autoShownThisRun = true;
        enqueue(function (next) { openAnnounce(data, next); });
      }
      if (tourPending) {
        enqueue(function (next) { startTour(next, false); });
      }
    }
    var t = setTimeout(function () { go(fallback); }, 350);
    loadAnnounce(false).then(function (d) {
      clearTimeout(t);
      /* 兜底已经用缓存弹出来了：云端结果这时才到，如果内容变了就地把这张公告换掉，
         既不让老师干等，也不会"改了公告看不见"。 */
      if (fired) {
        if (annEl && !annEl.hidden && d && d.items) { renderAnnounce(d); markRead(d); }
        return;
      }
      go(d);
    }).catch(function () { clearTimeout(t); go(fallback); });
  }

  function init() {
    mountAnnButton();
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { if (!$('#annBtn')) mountAnnButton(); });
      mo.observe(document.body, { childList: true, subtree: true });
      // 教师端与教室大屏来回切时，引导步骤要跟着换一套，否则光圈指着一个已经藏起来的容器。
      // 换端后 DOM 要重绘一遍，等 600ms 再量尺寸，别在新页面还没画出来时就用旧过滤结果。
      var roleT = 0;
      new MutationObserver(function () {
        mountAnnButton();
        if (!tour || tour.hidden || !tRole || role() === tRole) return;
        clearTimeout(roleT);
        roleT = setTimeout(function () {
          if (!tour || tour.hidden || role() === tRole) return;
          buildSteps();
          if (tSteps.length) showStep(0); else endTour(true);
        }, 600);
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    loadAnnounce(false).then(function () { mountAnnButton(); refreshAnnDot(); });
    setTimeout(function () {
      mountAnnButton();
      if (!document.body.classList.contains('sg-tour-open') && !isBusy()) bootAnnounceThenTour();
    }, 450);
    setInterval(function () {
      loadAnnounce(true).then(function (d) {
        mountAnnButton();
        refreshAnnDot();
        if (cfg().autoAnnounce && !autoShownThisRun && unread(d).length && annFirstToday() && !annSkipped() && !isBusy() && !document.body.classList.contains('sg-modal-open')) {
          autoShownThisRun = true;
          enqueue(function (next) { openAnnounce(d, next); });
        }
      });
    }, 60 * 1000);
  }

  A.pages.help = helpPage;

  window.Guide = {
    cfg: cfg, init: init, loadAnnounce: loadAnnounce, openAnnounce: openAnnounce, openAnnounceFast: openAnnounceFast, closeAnnounce: closeAnnounce,
    startTour: startTour, endTour: endTour, clearQueue: clearQueue, isBusy: isBusy,
    resetTour: function () { ls(TOUR_KEY, ''); },
    STEPS: STEPS, HELP_MAP: HELP_MAP
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 300); });
  else setTimeout(init, 300);
})();
