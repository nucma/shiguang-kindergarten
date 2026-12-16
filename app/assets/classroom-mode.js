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
    kidwall: '大家', attend: '签到', duty: '值日', careBoard: '保育看板',
    pick: '抽人', tools: '工具', cd: '倒计时'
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

  /** 中文语音播报；不支持或失败时静默 */
  function speak(text) {
    if (!text) return;
    try {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 0.9;
      u.pitch = 1.05;
      window.speechSynthesis.speak(u);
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
    if (announce) speak(mode === 'kids' ? '互动模式，点图标开始' : '展示模式');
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
  }

  function kidHead(title, sub) {
    return '<div class="khd">' +
      '<button type="button" class="kback" id="kBack"><svg class="ic"><use href="#ic-close"/></svg>返回</button>' +
      '<div class="ktitle">' + esc(title) + '</div>' +
      (sub ? '<div class="ksub">' + esc(sub) + '</div>' : '') +
      '</div>';
  }

  function kidAvatar(c) {
    var ST = window.Store || {};
    var img = ST.img && ST.img(c.photo);
    return '<span class="kav" style="background:' + (c.color || '#C97C7E') + '">' +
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
    bindBack(function () { closeKidLayer(); });
    $$('.kcell', layer).forEach(function (cell) {
      cell.onclick = function () {
        var c = S.child(cell.dataset.cid);
        if (!c) return;
        var old = S.attOne(c.id, date);
        if (old && old.status === 'ok') { speak(c.name + '，你已经签到啦'); return; }
        if (old && old.status === 'leave') { speak(c.name + '，今天请假了，请老师帮忙'); return; }
        S.setAtt(c.id, date, {
          status: 'ok', at: S.nowTime(), method: 'manual',
          temp: '', throat: 'ok', hand: 'ok'
        });
        S.logOp('互动签到（教室端）· ' + c.name + '（' + date + '）');
        speak(c.name + '，签到成功');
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
      bindBack(function () { closeKidLayer(); });
      $$('.kcell', layer).forEach(function (cell) {
        cell.onclick = function () {
          chosen.childId = cell.dataset.cid;
          speak('好，' + S.child(chosen.childId).name + '，选一项值日');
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
      bindBack(stepWho);
      $$('.kcell', layer).forEach(function (cell) {
        cell.onclick = function () {
          chosen.dutyId = cell.dataset.did;
          speak('选好了，' + S.duty(chosen.dutyId).name + '，再选星期几');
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
      bindBack(stepWhat);
      $$('.kcell:not(.busy)', layer).forEach(function (cell) {
        cell.onclick = function () {
          var c = S.child(chosen.childId);
          var idx = $$('.kcell', layer).indexOf(cell);
          S.setDuty(chosen.childId, chosen.dutyId, cell.dataset.date);
          speak(c.name + '，' + DAYS[idx][1] + '值日，排好啦');
          closeKidLayer();
        };
      });
    }

    stepWho();
    layer.classList.add('open');
  }

  /** 互动模式点底部图标时：签到/值日走儿童面板，其余语音报功能名 */
  function handleKidTab(b) {
    var r = b.dataset.r;
    if (r === 'attend') { kidAttend(); speak('签到'); return true; }
    if (r === 'duty') { kidDuty(); speak('选值日'); return true; }
    return false;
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

    // 互动模式：签到/值日走儿童面板并拦截教师页面；其余语音报功能名（capture 早于页面逻辑）
    var bar = $('.ctabs');
    if (bar) {
      bar.addEventListener('click', function (e) {
        if (mode !== 'kids') return;
        var b = e.target && e.target.closest ? e.target.closest('button[data-r]') : null;
        if (!b) return;
        if (handleKidTab(b)) { e.stopPropagation(); e.preventDefault(); return; }
        speak(LABELS[b.dataset.r] || '');
      }, true);
    }

    /* 旧的「点花只读播报」拦截已随红花树删除：大屏上不再有给花入口，
       幼儿视图点脸的庆祝播报由 App.pages.kidwall 统一处理。 */
  }

  window.ClassroomMode = {
    attach: attach,
    apply: apply,
    speak: speak,
    get mode() { return mode; }
  };
})();
