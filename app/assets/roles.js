/* =========================================================
   roles.js · 三端入口与权限
   教师端：口令登录后才可见任何数据
   教室端：免授权码直接进大屏；首次选班级，之后可在顶栏切换（设备授权函数保留给设置页）
   家长端：口令只对应一个孩子，全程只读，不出现第二个孩子的任何信息
   身份来源：platform 自建 JWT（server /api/v1/auth/login 下发）由 Cloud.roleOfSession 读取；
   本文件的门禁分支与本地 PIN / 口令逻辑不参与身份判定，保持原样
   ========================================================= */
(function () {
  var S = Store, U = UI, A = App, esc = UI.esc, $ = UI.$, $$ = UI.$$;
  var av = A.avatar, fullBound = false;

  /* hash 路由优先（#/classroom、#/parent、#/teacher）：静态预览服务会把 ?mode= 当成路径导致 404，
     hash 不会发给服务端。旧的 ?mode= 写法仍兼容。
     无参启动 = 班级大屏（主操作界面）；教师后台必须显式 #/teacher 或 mode=teacher 才进。 */
  function detectRole() {
    var h = location.hash || '', q = location.search || '';
    if (/#\/?(classroom|教室)/.test(h) || /mode=classroom/.test(q)) return 'classroom';
    if (/#\/?(parent|家长)/.test(h) || /mode=parent/.test(q)) return 'parent';
    if (/#\/?(teacher|教师)/.test(h) || /mode=teacher/.test(q)) return 'teacher';
    return 'classroom';
  }

  function boot() {
    /* 红花树已删：历史 #/tree 不再有承载页，静默改为本端默认路由（教师工作台 / 大屏幼儿视图）。 */
    if (/^#\/?tree(?:[/?#]|$)/.test(location.hash || '')) {
      try { history.replaceState(null, '', location.pathname + location.search); }
      catch (e) { location.hash = ''; }
    }
    S.load();
    storageGuard();
    U.injectPetals();
    if (U.injectCustom) U.injectCustom();
    start(detectRole());
  }

  /** 三端在同一页面内切换：不重载页面，避免禁用存储的环境丢失数据 */
  function start(role) {
    $$('.ctabs,.cdevtag,#toTeacher,.petals-wrap,#aboutCorner,.sg-decor').forEach(function (e) { e.remove(); });
    UI.close && UI.close();
    hideNav(true);
    document.body.classList.remove('about-open', 'cpick-open');
    var v = $('#view'); if (v) v.innerHTML = '';
    A.role = role;
    document.body.className = 'role-' + role;
    if (A.clearChrome) A.clearChrome();
    /* 三端共用 A.route：切端时落到本端默认页，避免教师端首页与大屏串页。
       教师端支持 #/teacher/<页面> 刷新后停留原页；教室端默认「幼儿视图」零文字脸墙；
       红花树已两端全删，历史 #/tree 在 boot 里被清掉，家长端由 parentHome 独立管理。 */
    if (role === 'teacher') {
      var tm = (location.hash || '').match(/^#\/?teacher\/([a-z0-9_]+)/i);
      A.route = (tm && A.pages && A.pages[tm[1]]) ? tm[1] : 'overview';
    }
    else if (role === 'classroom') {
      var cm = (location.hash || '').match(/^#\/?classroom\/(kidShow)/i);
      A.route = cm ? 'kidShow' : 'kidwall';
    }
    if (role === 'classroom') classroom();
    else if (role === 'parent') parent();
    else teacher();
    if (window.Theme) Theme.apply();
    if (window.Ambient) Ambient.mount();
  }
  function goHash(h) {
    if (location.hash === h) start(detectRole());
    else location.hash = h;
  }

  /** 存储自愈：快满时先丢照片，保证记账数据永远能存下 */
  function storageGuard() {
    try {
      if (!S.LS.recheck()) { storageBanner(); return; }  // 复检仍不可用 → 真被禁
      var u = S.usage();
      if (u.pct > 92) {
        var n = S.clearMedia('photo');
        if (n) setTimeout(function () { U.toast('存储空间紧张，已自动清理 ' + n + ' 张签到照片', 'warn'); }, 900);
      } else if (S.pruneAttPhoto()) { /* 常规清理过期照片 */ }
    } catch (e) { }
  }
  /** 存储被浏览器禁用时的一次性横幅（第三方 iframe 预览常见） */
  function storageBanner() {
    if (document.getElementById('__lsbanner')) return;
    var b = document.createElement('div');
    b.id = '__lsbanner';
    b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:999;background:#7A4A32;color:#FFF6EE;' +
      'font-size:12.5px;line-height:1.7;padding:8px 16px;text-align:center';
    b.innerHTML = '当前浏览器禁止本页面保存数据（常见于预览面板 / 隐私模式）。' +
      '系统仍可正常体验，但<b>刷新后数据不会保留</b>。正式使用请双击 index.html 用 Edge 或 Chrome 打开。' +
      '<span style="cursor:pointer;margin-left:12px;text-decoration:underline" onclick="this.parentNode.remove()">知道了</span>';
    document.body.appendChild(b);
  }

  function hideNav(hide) {
    var n = $('#nav'); if (n) n.style.display = hide ? 'none' : '';
  }

  /* ---------------- 云端登录入口（SDK 不可用时自动回到本机口令） ---------------- */
  function cloudGate(role) {
    hideNav(true);
    if (!window.CloudUI || !window.Cloud || !Cloud.canUseCloud()) {
      if (role === 'parent') parentGate(); else loginScreen();
      return;
    }
    CloudUI.showLogin({
      role: role,
      onSuccess: function () {
        /* 云端只负责身份；本机数据不迁移，绑定范围由后端下发后再填充 */
        if (role === 'parent') {
          var local = S.parentKid();
          Cloud.setBoundChildren(local ? [local.id] : []);
        }
        start(role);
      },
      onLocal: function () { start(role); }
    });
  }

  /* ================= 教师端 ================= */
  function teacher() {
    /* 云端权限标志来自 platform JWT claims（Cloud.roleOfSession 优先读，回退会话元数据），非入口传参；本地 PIN 分支与此无关 */
    if (!S.teacherLoggedIn() && !(window.Cloud && Cloud.hasRoleSession('teacher'))) {
      loginScreen();
      return;
    }
    hideNav(false);
    A.go(A.route || 'overview');
    footLinks();
  }

  function loginScreen(notify) {
    hideNav(true);
    var m = S.db.meta || {};
    var logo = (window.Theme && Theme.logoSrc) ? Theme.logoSrc() : 'assets/bloom.svg';
    var view = S.pinNeedInit && S.pinNeedInit() ? 'setup' : 'login';
    var forgotMode = 'qa';
    var msg = notify || '';

    function shell(inner, cls) {
      return '<div class="gate gate-identity gate-auth ' + (cls || '') + '">' +
        '<div class="ga-deco ga-d1"></div><div class="ga-deco ga-d2"></div><div class="ga-deco ga-d3"></div>' +
        '<div class="gate-logo"><img src="' + esc(logo) + '" class="gate-bloom" alt="班级标志"></div>' +
        '<div class="ga-school">' + esc(m.school || '拾光') + '</div>' +
        '<div class="ga-class">' + esc(m.className || '班级工作台') +
        (m.motto ? ' · ' + esc(m.motto) : '') + '</div>' +
        inner + '</div>';
    }
    function backLinks(extra) {
      return '<div class="gate-links mt16">' +
        (extra || '') +
        '<a href="#/classroom"><svg class="ic"><use href="#ic-screen"/></svg>进入教室大屏</a></div>';
    }

    function renderSetup() {
      $('#view').innerHTML = shell(
        '<div class="ga-title">第一次使用，请设置管理密码</div>' +
        '<div class="field mt16"><label>新管理密码（4–12 位数字）</label>' +
        '<input class="inp ga-inp" id="setPin" type="password" inputmode="numeric" maxlength="12" placeholder="请输入新密码" autocomplete="new-password"></div>' +
        '<div class="field mt8"><label>再输一次</label>' +
        '<input class="inp ga-inp" id="setPin2" type="password" inputmode="numeric" maxlength="12" placeholder="请再次输入" autocomplete="new-password"></div>' +
        '<div class="ga-qa-box"><div class="ga-qa-title"><svg class="ic"><use href="#ic-shield"/></svg>密保问题（选填，忘记密码时用）</div>' +
        '<div class="fgrid"><div class="field"><label>问题</label><select class="sel" id="setQ">' +
        '<option>我最喜欢的小动物是什么？</option><option>我最喜欢的颜色是什么？</option>' +
        '<option>我的老家在哪个城市？</option><option>我小学的名字是什么？</option></select></div>' +
        '<div class="field"><label>答案</label><input class="inp" id="setA" placeholder="留空就不设置密保" autocomplete="off"></div></div></div>' +
        '<button class="btn primary big mt16 ga-main" id="setupGo"><svg class="ic"><use href="#ic-save"/></svg>保存密码并进入后台</button>' +
        '<div id="err" class="ga-err"></div>' +
        '<div class="gate-note">忘记密码可用密保问题或应急密码 <b>112233</b> 找回。</div>',
        'gate-setup');
      var p1 = $('#setPin'), p2 = $('#setPin2'), a = $('#setA');
      function submit() {
        var x = p1.value.trim(), y = p2.value.trim();
        if (!/^\d{4,12}$/.test(x)) { $('#err').textContent = '密码请使用 4–12 位数字'; p1.focus(); return; }
        if (x !== y) { $('#err').textContent = '两次输入的密码不一样，请再检查一下'; p2.value = ''; p2.focus(); return; }
        var ans = a.value.trim();
        var r = S.initPin(x, ans ? $('#setQ').value : '', ans);
        if (!r.ok) { $('#err').textContent = r.msg; return; }
        S.loginTeacher(x);
        try { history.replaceState(null, '', location.pathname + location.search + '#/teacher'); } catch (e) { }
        start('teacher');
      }
      $('#setupGo').onclick = submit;
      p2.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
      a.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
      setTimeout(function () { try { p1.focus(); } catch (e) { } }, 80);
    }

    function renderLogin() {
      $('#view').innerHTML = shell(
        '<div class="ga-title">后台管理验证</div>' +
        (msg ? '<div class="ga-msg">' + esc(msg) + '</div>' : '') +
        '<div class="field mt16"><label>管理密码</label>' +
        '<div class="ga-pin-wrap"><input class="inp ga-inp ga-pin" id="pin" type="password" inputmode="numeric" maxlength="12" placeholder="请输入管理密码" autocomplete="off">' +
        '<button type="button" class="ga-eye" id="pinEye" aria-label="显示密码">显示</button></div></div>' +
        '<button class="btn primary big mt16 ga-main" id="go"><svg class="ic"><use href="#ic-login"/></svg>进入管理后台</button>' +
        '<div id="err" class="ga-err"></div>' +
        '<div class="ga-row-links"><button type="button" class="ga-textbtn" id="forgotBtn">忘记密码？</button>' +
        '<button type="button" class="ga-textbtn" id="setupAgain">重新设置密码</button></div>' +
        backLinks() +
        '<div class="gate-note">忘记密码可用密保问题或应急密码 <b>112233</b> 找回。</div>',
        'gate-login');
      var go = $('#go'), pin = $('#pin'), eye = $('#pinEye');
      function tryLogin() {
        var val = pin.value.trim();
        if (S.loginTeacher(val)) {
          try { history.replaceState(null, '', location.pathname + location.search + '#/teacher'); } catch (e) { }
          if (val === S.EMERGENCY_PIN && window.UI && UI.toast) UI.toast('已使用内置应急密码登录，请尽快到「设置 → 安全与设备」修改密码', 'warn');
          start('teacher');
        } else { $('#err').textContent = '密码不对，请重新输入'; pin.value = ''; pin.focus(); }
      }
      go.onclick = tryLogin;
      pin.onkeydown = function (e) { if (e.key === 'Enter') tryLogin(); };
      eye.onclick = function () {
        var show = pin.type === 'password';
        pin.type = show ? 'text' : 'password';
        eye.textContent = show ? '隐藏' : '显示';
        eye.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      };
      $('#forgotBtn').onclick = function () { view = 'forgot'; forgotMode = (S.getSecurity && S.getSecurity().hasAnswer) ? 'qa' : 'emg'; renderForgot(); };
      $('#setupAgain').onclick = function () { view = 'setup'; renderSetup(); };
      setTimeout(function () { try { pin.focus(); } catch (e) { } }, 80);
    }

    function renderForgot() {
      var sec = S.getSecurity ? S.getSecurity() : { hasAnswer: false };
      if (!sec.hasAnswer) forgotMode = 'emg';
      var tabs = sec.hasAnswer ?
        '<div class="ga-tabs"><button type="button" class="' + (forgotMode === 'qa' ? 'on' : '') + '" data-fm="qa">密保问题找回</button>' +
        '<button type="button" class="' + (forgotMode === 'emg' ? 'on' : '') + '" data-fm="emg">应急密码 112233</button></div>' : '';
      var body = '';
      if (forgotMode === 'qa') {
        body = '<div class="ga-qline"><span class="small muted">我的密保问题</span><b>' + esc(sec.question || '') + '</b></div>' +
          '<div class="field mt12"><label>密保答案</label><input class="inp" id="fgA" placeholder="请输入当时的答案" autocomplete="off"></div>' +
          '<div class="field mt8"><label>新密码（4–12 位数字）</label><input class="inp ga-inp" id="fgP" type="password" inputmode="numeric" maxlength="12" placeholder="请输入新密码" autocomplete="new-password"></div>' +
          '<div class="field mt8"><label>再输一次新密码</label><input class="inp ga-inp" id="fgP2" type="password" inputmode="numeric" maxlength="12" placeholder="请再次输入" autocomplete="new-password"></div>' +
          '<button class="btn primary big mt16 ga-main" id="fgGo"><svg class="ic"><use href="#ic-shield"/></svg>验证密保并重置密码</button>';
      } else {
        body = '<div class="ga-emg-tip"><svg class="ic"><use href="#ic-info"/></svg>输入内置应急密码 <b>112233</b>，验证后设置新密码。数据不会丢失。</div>' +
          '<div class="field mt12"><label>内置应急密码</label><input class="inp ga-inp" id="fgE" type="password" inputmode="numeric" maxlength="12" placeholder="请输入 112233" autocomplete="off"></div>' +
          '<div class="field mt8"><label>新密码（4–12 位数字）</label><input class="inp ga-inp" id="fgP" type="password" inputmode="numeric" maxlength="12" placeholder="请输入新密码" autocomplete="new-password"></div>' +
          '<div class="field mt8"><label>再输一次新密码</label><input class="inp ga-inp" id="fgP2" type="password" inputmode="numeric" maxlength="12" placeholder="请再次输入" autocomplete="new-password"></div>' +
          '<button class="btn primary big mt16 ga-main" id="fgGo"><svg class="ic"><use href="#ic-shield"/></svg>验证并重置密码</button>';
      }
      $('#view').innerHTML = shell(
        '<div class="ga-title">找回管理密码</div>' +
        '<div class="ga-sub">验证通过后可以设置一个新密码，孩子数据和班级记录都会保留。</div>' +
        tabs + body +
        '<div id="err" class="ga-err"></div>' +
        '<div class="ga-row-links"><button type="button" class="ga-textbtn" id="backLogin">返回登录</button></div>',
        'gate-forgot');
      $$('.ga-tabs [data-fm]').forEach(function (b) {
        b.onclick = function () { forgotMode = b.dataset.fm; renderForgot(); };
      });
      $('#backLogin').onclick = function () { view = 'login'; renderLogin(); };
      var go = $('#fgGo');
      function submit() {
        var p = $('#fgP').value.trim(), p2 = $('#fgP2').value.trim();
        if (!/^\d{4,12}$/.test(p)) { $('#err').textContent = '新密码请使用 4–12 位数字'; $('#fgP').focus(); return; }
        if (p !== p2) { $('#err').textContent = '两次输入的新密码不一样'; $('#fgP2').value = ''; $('#fgP2').focus(); return; }
        if (forgotMode === 'qa') {
          if (!S.checkSecurityAnswer($('#fgA').value)) { $('#err').textContent = '密保答案不对，再想想看'; $('#fgA').focus(); return; }
        } else {
          if ($('#fgE').value.trim() !== S.EMERGENCY_PIN) { $('#err').textContent = '应急密码不对'; $('#fgE').focus(); return; }
        }
        var r = S.resetPinByRecovery(p);
        if (!r.ok) { $('#err').textContent = r.msg; return; }
        if (window.UI && UI.toast) UI.toast('密码已重置，请用新密码登录', 'ok');
        renderLogin();
      }
      go.onclick = submit;
      var last = $('#fgP2'); if (last) last.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
    }

    if (view === 'setup') renderSetup(); else renderLogin();
  }

  function footLinks() {
    var n = $('.nav-foot');
    if (!n) return;
    if ($('.foot-links', n)) return;
    var d = document.createElement('div');
    d.className = 'foot-links';
    d.style.cssText = 'margin-top:8px;display:flex;flex-direction:column;gap:4px';
    d.innerHTML =
      '<a href="#/classroom" style="font-size:11.5px"><svg class="ic"><use href="#ic-screen"/></svg> 教室大屏</a>' +
      '<a href="#" id="themeLinkT" style="font-size:11.5px"><svg class="ic"><use href="#ic-sticker"/></svg> 主题与外观</a>' +
      '<a href="#" id="logoutT" style="font-size:11.5px;color:var(--ink3)"><svg class="ic"><use href="#ic-logout"/></svg> 退出登录</a>';
    n.appendChild(d);
    var lo = $('#logoutT', d);
    var tl = $('#themeLinkT', d);
    if (tl) tl.onclick = function (e) { e.preventDefault(); A.state.stab = 'theme'; A.go('setting'); };
    if (lo) lo.onclick = function (e) {
      e.preventDefault();
      if (window.Cloud) { Cloud.signOut(); Cloud.clearRoleSessions(); Cloud.resetLocalChoice(); }
      S.logoutTeacher(); start('teacher');
    };
  }

  /* ================= 教室端（免授权码） ================= */
  var CLASS_KEY = 'sg_classroom_class';
  var LEVELS = ['tuo', 'small', 'mid', 'big'];
  var LEVEL_FALLBACK = { tuo: '托班', small: '小班', mid: '中班', big: '大班' };

  function levelLabel(k) {
    var g = (S.db.config.grades || {})[k];
    return g && g.label ? g.label : (LEVEL_FALLBACK[k] || k || '');
  }
  function classInfo() {
    try {
      var raw = S.LS.get(CLASS_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      return (o && o.name && o.level) ? o : null;
    } catch (e) { return null; }
  }
  function classLabel(c) {
    return c ? c.name + ' · ' + levelLabel(c.level) : (S.db.meta.className || '教室大屏');
  }
  function openAbout() {
    document.body.classList.add('about-open');
    A.go('about');
  }
  function aboutCorner() {
    if ($('#aboutCorner')) return;
    var b = document.createElement('button');
    b.id = 'aboutCorner'; b.className = 'about-corner'; b.type = 'button';
    b.setAttribute('aria-label', '关于拾光');
    b.innerHTML = '<svg class="ic"><use href="#ic-info"/></svg>关于';
    b.onclick = openAbout;
    document.body.appendChild(b);
  }

  /** 首次进入 / 手动切换共用的选班页；单机版只影响显示与年级口径，不做数据隔离 */
  function classPick(done) {
    var cur = classInfo() || { name: S.db.meta.className || '', level: S.db.config.classLevel || 'big' };
    document.body.classList.add('cpick-open');
    $('#view').innerHTML =
      '<div class="gate cpick">' +
      '<div class="gate-logo"><svg class="ic"><use href="#ic-screen"/></svg></div>' +
      '<h1>选择班级</h1>' +
      '<div class="small muted">教室大屏只需选一次，之后可在右上角「切换班级」修改。' +
      '单机版只有一份班级数据，这里只改变显示与年级口径，不会隔离或改动积分数据。</div>' +
      '<div class="field mt16"><label for="cpName">班级名称</label>' +
      '<input class="inp" id="cpName" value="' + esc(cur.name) + '" placeholder="例：太阳花班" autocomplete="off"></div>' +
      '<div class="field mt16"><label for="cpLevel">年级</label><select class="sel" id="cpLevel">' +
      LEVELS.map(function (k) {
        return '<option value="' + k + '"' + (cur.level === k ? ' selected' : '') + '>' + levelLabel(k) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="cpick-actions">' +
      '<button type="button" class="btn primary" id="cpOk">进入大屏</button>' +
      (cur.chosenAt
        ? '<button type="button" class="btn ghost" id="cpCancel">取消</button>'
        : '<a class="btn ghost" href="#/">返回教师端</a>') +
      '</div><div id="cpErr" class="small cp-err" role="status" aria-live="polite"></div>' +
      '</div>';
    function confirmPick() {
      var name = $('#cpName').value.trim();
      var level = $('#cpLevel').value;
      if (!name) { $('#cpErr').textContent = '请填班级名称'; $('#cpName').focus(); return; }
      try { S.LS.set(CLASS_KEY, JSON.stringify({ name: name, level: level, chosenAt: S.iso() })); }
      catch (e) { $('#cpErr').textContent = '这台设备不能保存选择，请检查浏览器存储权限'; return; }
      document.body.classList.remove('cpick-open');
      U.toast('已选择 ' + name + ' · ' + levelLabel(level), 'ok');
      setTimeout(function () { done && done(); }, 120);
    }
    $('#cpOk').onclick = confirmPick;
    $('#cpLevel').onkeydown = function (e) { if (e.key === 'Enter') confirmPick(); };
    $('#cpName').onkeydown = function (e) { if (e.key === 'Enter') confirmPick(); };
    var cancel = $('#cpCancel');
    if (cancel) cancel.onclick = function () { document.body.classList.remove('cpick-open'); done && done(); };
    setTimeout(function () { $('#cpName').focus(); }, 60);
  }

  function enterClassroom() {
    var c = classInfo() || { name: S.db.meta.className, level: S.db.config.classLevel };
    buildTabs(classLabel(c));
    A.go(A.route || 'kidwall');
    // 教室端只读幼儿视图：点脸只庆祝播报，给花一律回教师端「积分明细」
    setTimeout(function () { markReadonly(); injectLevelSwitch(); }, 30);
  }

  function bigscreenLevelGate() {
    var cur = S.curLevel();
    $('#view').innerHTML =
      '<div class="gate bs-gate">' +
      '<div class="gate-logo"><svg class="ic"><use href="#ic-screen"/></svg></div>' +
      '<h1>选择班级</h1>' +
      '<div class="small muted">数据大屏不需要验证，先选好本班年级段即可进入。</div>' +
      '<div class="bs-levels">' + LEVELS.map(function (l) {
        return '<button type="button" class="bs-level' + (cur === l[0] ? ' on' : '') + '" data-lv="' + l[0] + '">' +
          '<span class="bs-level-ic"><svg class="ic"><use href="#ic-users"/></svg></span>' + l[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="gate-note">只需首次选择；以后换班可点大屏右上角的「切换班级」。</div>' +
      '</div>';
    $$('.bs-level', $('#view')).forEach(function (b) {
      b.onclick = function () {
        var lv = b.dataset.lv;
        try { localStorage.setItem(BS_LEVEL_KEY, lv); } catch (e) {}
        S.setLevel(lv);
        if (A.log) A.log('大屏', '选择班级 ' + lv);
        classroom();
      };
    });
  }

  /* 大屏顶部注入「切换班级」按钮：手动换班入口 */
  function injectLevelSwitch() {
    var top = $('.kw-top'); if (!top || $('.bs-switch', top)) return;
    var label = S.curLevel ? (LEVELS.filter(function (l) { return l[0] === S.curLevel(); })[0] || ['', '班级'])[1] : '班级';
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'bs-switch';
    btn.innerHTML = '<svg class="ic"><use href="#ic-users"/></svg>' + esc(label);
    btn.onclick = function () {
      var lv = null; try { lv = localStorage.getItem(BS_LEVEL_KEY); } catch (e) {}
      // 复用首次选择页，但标注为「切换班级」
      bigscreenLevelGate();
      var h = $('#view h1'); if (h) h.textContent = '切换班级';
    };
    top.appendChild(btn);
  }
  function classroom() {
    hideNav(true);
    if (!classInfo()) { classPick(enterClassroom); return; }
    enterClassroom();
  }

  function markReadonly() {
    var b = $('#btnBatch'); if (b) b.remove();
    var r = $('#btnRoster'); if (r) r.remove();
  }

  function deviceGate() {
    $('#view').innerHTML =
      '<div class="gate">' +
      '<div class="gate-logo"><svg class="ic"><use href="#ic-screen"/></svg></div>' +
      '<h1>拾光</h1>' +
      '<div class="small muted">这台设备还没有被授权为教室设备</div>' +
      '<div class="field mt16"><label>6 位授权码</label>' +
      '<input class="inp" id="dc" inputmode="numeric" placeholder="向主班老师要" autocomplete="off" ' +
      'style="font-size:22px;letter-spacing:.3em;text-align:center;min-height:52px"></div>' +
      '<div class="field mt8"><label>给这台设备起个名</label>' +
      '<input class="inp" id="dn" placeholder="例：门口签到屏 / 活动室墙面屏"></div>' +
      '<button class="btn primary big mt16" id="bind" style="width:100%">授权这台设备</button>' +
      '<div id="derr" class="small mt8" style="color:var(--red-d);min-height:20px"></div>' +
      '<div class="gate-note">' +
      '授权码在教师端「设置 → 安全与设备」里可以看到，分两种：<br>' +
      '<b>当日码</b>：当天有效，绑定后这台设备可用 180 天；<b>长期码</b>：随时可用。<br>' +
      '换设备、设备丢了，在教师端解除绑定即可。' +
      '</div>' +
      '<div class="gate-links mt16"><a href="#/">返回教师端</a></div>' +
      '</div>';
    $('#bind').onclick = function () {
      var d = S.bindDevice($('#dc').value.trim(), $('#dn').value.trim() || '教室设备');
      if (!d) {
        $('#derr').textContent = !S.LS.ok()
          ? '当前环境不能保存数据，授权无法生效 —— 请双击 index.html 用 Edge / Chrome 打开'
          : '授权码不对或已过期';
        return;
      }
      U.toast('已授权：' + d.name, 'ok');
      setTimeout(function () { start('classroom'); }, 600);
    };
  }

  function buildTabs(label) {
    if ($('.ctabs')) return;
    var dev = S.deviceBound();   // 设备授权记录仍保留给设置页，但教室端不再拿它当门禁
    var tabs = [['kidwall', '总览', 'users'], ['show', '今日展示', 'sun'], ['attend', '点名', 'checklist'],
    ['duty', '值日', 'broom'],
    ['pick', '抽签', 'wheel'], ['group', '分组', 'group'], ['gift', '礼物屋', 'gift'],
    ['praise', '表扬', 'flower'], ['cd', '倒计时', 'timer']];
    var bar = document.createElement('div');
    bar.className = 'ctabs';
    bar.innerHTML = tabs.map(function (t) {
      var illus = window.GlyphIllusHTML ? window.GlyphIllusHTML('ic-' + t[2], 'ic ct-illus') : null;
      return '<button data-r="' + t[0] + '">' + (illus || '<svg class="ic"><use href="#ic-' + t[2] + '"/></svg>') + t[1] + '</button>';
    }).join('') +
      /* 收起把手：底栏右端的竖条，箭头朝下 + 竖排「收起」 */
      '<button type="button" class="ctabs-fold" id="ctabsFold" aria-label="收起底部导航" title="收起底部导航">' +
      '<span class="cf-arrow"></span><span class="cf-tx">收起</span></button>';
    document.body.appendChild(bar);
    /* 收起后的重开入口：必须一直留在底部，否则底栏就「没了」 */
    if (!$('#ctabsReopen')) {
      var reopen = document.createElement('button');
      reopen.type = 'button';
      reopen.id = 'ctabsReopen';
      reopen.className = 'ctabs-reopen';
      reopen.setAttribute('aria-label', '展开底部导航');
      reopen.title = '展开底部导航';
      reopen.innerHTML = '<span class="cr-arrow"></span><span class="cr-tx">展开导航</span>';
      document.body.appendChild(reopen);
    }
    var decor = document.createElement('div');
    decor.className = 'sg-decor';
    decor.setAttribute('aria-hidden', 'true');
    decor.innerHTML =
      '<img class="d-sun" src="assets/decor/sun.png" alt="">' +
      '<img class="d-cloud d-c1" src="assets/decor/cloud.png" alt="">' +
      '<img class="d-cloud d-c2" src="assets/decor/cloud.png" alt="">' +
      '<img class="d-rainbow" src="assets/decor/rainbow.png" alt="">' +
      '<img class="d-balloons" src="assets/decor/balloons.png" alt="">' +
      '<img class="d-bear" src="assets/decor/bear.png" alt="">' +
      '<img class="d-bunny" src="assets/decor/bunny.png" alt="">' +
      '<img class="d-grass" src="assets/decor/grass.png" alt="">' +
      '<span class="d-hill d-h1"></span><span class="d-hill d-h2"></span>';
    document.body.appendChild(decor);
    var tag = document.createElement('div');
    tag.className = 'cdevtag';
    var miniLogo = (S.db.meta && S.db.meta.logo) ? '<img class="cdev-mini-logo" src="' + esc(S.db.meta.logo) + '" alt="">' : '';
    tag.innerHTML = '<svg class="ic"><use href="#ic-device"/></svg> ' +
      '<span class="cdev-label">' + miniLogo + '<span class="cdev-label-txt">' + esc(label) + '</span></span>' +
      /* 换班是低频设置，已经挪到后台「班级信息」里；大屏顶栏只留现场要用的按钮 */
      '<button type="button" class="cdev-act" id="aboutOpen" aria-label="关于拾光">' +
      '<svg class="ic"><use href="#ic-info"/></svg><span class="cdev-btn-label">关于</span></button>' +
      '<button type="button" class="cdev-act cdev-full" id="fullToggle" aria-label="切换全屏">' +
      '<svg class="ic"><use href="#ic-screen"/></svg><span id="fullLabel">全屏</span></button>' +
      (dev && dev.id ? ' <a href="#" id="unbind">解除设备</a>' : '');
    document.body.appendChild(tag);
    /* 后台入口独立放到右上角，不再和教室大屏的顶栏按钮挤在一排 */
    if (!$('#toTeacher')) {
      var fab = document.createElement('button');
      fab.type = 'button'; fab.id = 'toTeacher'; fab.className = 'cdev-admin-fab';
      fab.setAttribute('aria-label', '进入后台（需口令）');
      fab.title = '后台';
      fab.innerHTML = '<svg class="ic"><use href="#ic-cog"/></svg><span>后台</span>';
      document.body.appendChild(fab);
    }
    $$('.ctabs button', bar).forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.r === 'cd') { A.go('countdown'); $$('.ctabs button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); return; }
        // 抽签/分组/礼物屋/表扬在教室大屏走幼儿向版本；教师端仍是原页面
        var KID_ROUTES = { pick: 'kidPick', group: 'kidGroup', gift: 'kidGift', praise: 'kidPraise', show: 'kidShow' };
        var kidR = KID_ROUTES[b.dataset.r];
        A.go(A.role === 'classroom' && kidR && A.pages[kidR] ? kidR : b.dataset.r);
        $$('.ctabs button').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        setTimeout(markReadonly, 20);
      };
    });
    /* 换班入口：大屏顶栏不再放按钮，改由后台「班级信息」里的 #clsSwitch 触发，
       两边共用同一套选班流程与刷新逻辑。 */
    var sw = $('#clsSwitch');
    if (sw) sw.onclick = function () {
      classPick(function () {
        var lbl = $('.cdev-label', document.querySelector('.cdevtag') || document.body);
        if (lbl) lbl.textContent = classLabel(classInfo());
        A.go('kidwall');
        setTimeout(markReadonly, 20);
      });
    };

    /* 底栏折叠：收起 / 展开都记住，下次打开还是上次的样子 */
    var TABS_KEY = 'sg_ctabs_collapsed';
    var foldTimer = 0;
    function setTabsCollapsed(off, persist) {
      var wasOff = document.body.classList.contains('tabs-collapsed');
      document.body.classList.toggle('tabs-collapsed', !!off);
      var fold = $('#ctabsFold');
      if (fold) {
        fold.setAttribute('aria-expanded', off ? 'false' : 'true');
        fold.setAttribute('aria-label', off ? '展开底部导航' : '收起底部导航');
        fold.title = off ? '展开底部导航' : '收起底部导航';
      }
      var ro = $('#ctabsReopen');
      if (ro) ro.setAttribute('aria-expanded', off ? 'false' : 'true');
      if (persist !== false) { try { localStorage.setItem(TABS_KEY, off ? '1' : '0'); } catch (e) { } }
      /* 展开时播一次「按钮依次弹起」，只在状态真的变化时播 */
      var b2 = $('.ctabs');
      if (b2) {
        clearTimeout(foldTimer);
        if (!off && wasOff) {
          b2.classList.add('just-open');
          foldTimer = setTimeout(function () { b2.classList.remove('just-open'); }, 700);
        } else {
          b2.classList.remove('just-open');
        }
      }
      if (window.ClassroomMode && ClassroomMode.syncReserve) ClassroomMode.syncReserve();
      else window.dispatchEvent(new Event('resize'));
      if (!off) armIdle();
    }
    var foldBtn = $('#ctabsFold', bar);
    if (foldBtn) foldBtn.onclick = function (e) { e.stopPropagation(); setTabsCollapsed(true); };
    var reopenBtn = $('#ctabsReopen');
    if (reopenBtn) reopenBtn.onclick = function () { setTabsCollapsed(false); };
    var savedCollapsed = false;
    try { savedCollapsed = localStorage.getItem(TABS_KEY) === '1'; } catch (e) { }
    setTabsCollapsed(savedCollapsed, false);

    /* 自动收起：连续 90 秒没有任何点按/按键，就把底栏让给内容；
       任何一次操作都会把它叫回来。开关在「设置 › 美化」里，默认开。 */
    var idleT = 0;
    function autoHideOn() {
      try { return localStorage.getItem('sg_ctabs_autohide') !== '0'; } catch (e) { return true; }
    }
    function armIdle() {
      clearTimeout(idleT);
      if (!autoHideOn() || document.body.classList.contains('tabs-collapsed')) return;
      idleT = setTimeout(function () {
        if (document.body.classList.contains('tabs-collapsed')) return;
        if (document.querySelector('.kid-layer.open, .mask.open, .modal-open')) return;
        setTabsCollapsed(true);
      }, 90000);
    }
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
      document.addEventListener(ev, function () {
        if (!document.body.classList.contains('tabs-collapsed')) armIdle();
      }, { passive: true });
    });
    armIdle();
    var ab = $('#aboutOpen', tag);
    if (ab) ab.onclick = openAbout;
    var tt = $('#toTeacher');
    if (tt) tt.onclick = function () { location.hash = '#/teacher'; };

    /* 大屏全屏切换：只挂在教室端顶栏；失败给友好提示，不阻断教学操作。
       desktop-shell.js 的 fullscreenchange 隐藏自绘标题栏与本按钮互不干扰。 */
    var fsb = $('#fullToggle', tag);
    function syncFullLabel() {
      var b = $('#fullToggle'), l = $('#fullLabel');
      if (!b || !l) return;
      var on = !!document.fullscreenElement;
      // 桌面壳全屏时标题栏隐藏，同步 html.sg-fs 让页面顶部安全区归零，避免留下 48px 空白与顶栏错位
      document.documentElement.classList.toggle('sg-fs', on);
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', on ? '退出全屏' : '全屏');
      b.title = on ? '退出全屏' : '全屏';
      l.textContent = on ? '退出全屏' : '全屏';
    }
    if (fsb) {
      fsb.onclick = function () {
        try {
          var p = document.fullscreenElement
            ? (document.exitFullscreen && document.exitFullscreen())
            : (document.documentElement.requestFullscreen && document.documentElement.requestFullscreen());
          if (p && typeof p.catch === 'function') {
            p.catch(function () { U.toast('浏览器不允许全屏，可试试 F11', 'bad'); });
          } else if (!p) {
            U.toast('浏览器不支持全屏，可试试 F11', 'bad');
          }
        } catch (e) { U.toast('浏览器不允许全屏，可试试 F11', 'bad'); }
      };
      if (!fullBound) {
        fullBound = true;                 // 复用一个监听，避免反复切端累积
        document.addEventListener('fullscreenchange', syncFullLabel);
      }
      syncFullLabel();
    }

    var u = $('#unbind', tag);
    if (u) u.onclick = function (e) {
      e.preventDefault();
      U.form({
        title: '解除设备授权', icon: 'device',
        fields: [{ k: 'pin', label: '教师口令', type: 'password', req: true,
                   help: '只清除这台设备的授权记录；教室端免验证，仍可直接进入' }],
        onSubmit: function (o) {
          if (o.pin.trim() !== S.db.auth.teacherPin) { U.toast('口令不对', 'bad'); return false; }
          if (dev && dev.id) S.unbindDevice(dev.id);
          S.LS.del('sg_device');
          U.toast('已解除这台设备的授权', 'ok');
          start('classroom');
        }
      });
    };
    markReadonly();
    if (window.ClassroomMode) window.ClassroomMode.attach();
    if (window.Theme) Theme.apply();
  }

  /** 教室端倒计时：选时长后全屏投影 */
  function countdownBoard() {
    var PRESETS = [[1, '洗手'], [2, '排队'], [3, '收玩具'], [5, '整理书包'], [10, '户外活动'], [15, '午睡安抚'], [30, '自由活动']];
    U.modal({
      title: '全屏倒计时', icon: 'timer', className: 'cdlg', body:
        '<div class="small muted cdlg-tip">选一个场景，或直接输入分钟数。' +
        '开始后占据整块白板，最后 10 秒闪动并响铃。</div>' +
        '<div class="cdlg-scenes">' +
        PRESETS.map(function (t, i) {
          return '<button class="cdlg-card cdlg-s' + (i + 1) + '" data-cd="' + t[0] + '" data-lb="' + t[1] + '">' +
            '<span class="cdlg-card-nm">' + t[1] + '</span>' +
            '<span class="cdlg-card-min">' + t[0] + ' 分钟</span></button>';
        }).join('') + '</div>' +
        '<div class="field mt16"><label>或自定义分钟</label>' +
        '<input class="inp" id="cdMin" type="number" min="1" max="120" placeholder="例：7"></div>' +
        '<button type="button" class="btn primary mt12 cdlg-start" id="cdStart">开始自定义倒计时</button>',
      onMount: function (box) {
        $$('[data-cd]', box).forEach(function (b) {
          b.onclick = function () {
            U.close();
            A.fullCountdown(+b.dataset.cd * 60, b.dataset.lb);
          };
        });
        var btn = $('#cdStart', box);
        if (btn) btn.onclick = function () {
          var m = +($('#cdMin', box) || {}).value;
          if (!m || m <= 0) { U.toast('填一个分钟数'); return; }
          U.close(); A.fullCountdown(m * 60, '时间到');
        };
      }
    });
  }

  /* ================= 家长端 ================= */
  function parent() {
    hideNav(true);
    aboutCorner();   // 角落只读入口：无孩子数据时也能进关于页
    /* 云端家长标志同样来自 platform JWT claims（回退会话元数据），口令/本地孩子分支保持原样 */
    if (window.Cloud && Cloud.hasRoleSession('parent')) {
      var cloudKid = Cloud.boundChild() || S.parentKid();
      if (!cloudKid) { cloudNoChild(); return; }
      parentHome(cloudKid);
      return;
    }
    var c = S.parentKid();
    if (!c) {
      if (window.Cloud && Cloud.canUseCloud()) cloudGate('parent');
      else parentGate();
      return;
    }
    parentHome(c);
  }

  /** 云端账号已登录但还没有绑定孩子：只提示，不展示任何孩子信息 */
  function cloudNoChild() {
    $('#view').innerHTML =
      '<div class="gate">' +
      '<div class="gate-logo" style="color:var(--blue)"><svg class="ic"><use href="#ic-parent"/></svg></div>' +
      '<h1>拾光 · 成长足迹</h1>' +
      '<div class="small muted">这个账号还没有绑定孩子</div>' +
      '<div class="small muted mt16">请联系老师完成绑定，绑定后这里只显示您自己的孩子。</div>' +
      '<div class="gate-links mt16">' +
      '<button class="cloud-link" id="cloudExit" type="button"><svg class="ic"><use href="#ic-logout"/></svg>退出云端账号</button>' +
      '<a href="#/"><svg class="ic"><use href="#ic-login"/></svg>教师端</a>' +
      '</div></div>';
    var ex = $('#cloudExit');
    if (ex) ex.onclick = function () {
      if (window.Cloud) { Cloud.signOut(); Cloud.clearRoleSessions(); }
      start('parent');
    };
  }

  function parentGate() {
    $('#view').innerHTML =
      '<div class="gate">' +
      '<div class="gate-logo" style="color:var(--blue)"><svg class="ic"><use href="#ic-parent"/></svg></div>' +
      '<h1>拾光 · 成长足迹</h1>' +
      '<div class="small muted">输入老师给的那串数字，只看您自己的孩子</div>' +
      '<div class="field mt16"><label>孩子的专属口令</label>' +
      '<input class="inp" id="pc" inputmode="numeric" placeholder="6 位数字" autocomplete="off" ' +
      'style="font-size:22px;letter-spacing:.3em;text-align:center;min-height:52px"></div>' +
      '<button class="btn primary big mt16" id="pin" style="width:100%">' +
      '<svg class="ic"><use href="#ic-eye"/></svg>查看</button>' +
      '<div id="perr" class="small mt8" style="color:var(--red-d);min-height:20px"></div>' +
      '<div class="gate-note">' +
      '口令是孩子专属的，一人一个、随时可换。<br>' +
      '这一端<b>不会显示班级里任何别的孩子</b>，也没有排名、没有对比。' +
      '口令只存在您这台设备的当前页面里，关掉就退出。' +
      '</div>' +
      '<div class="gate-links mt16"><a href="#/">教师端登录</a></div>' +
      '</div>';
    function go() {
      var c = S.loginParent($('#pc').value.trim());
      if (!c) {
        $('#perr').textContent = !S.LS.ok()
          ? '当前环境不能保存数据，口令可能对不上 —— 请双击 index.html 用 Edge / Chrome 打开'
          : '口令不对，找老师要一串新的';
        return;
      }
      parentHome(c);
    }
    $('#pin').onclick = go;
    $('#pc').onkeydown = function (e) { if (e.key === 'Enter') go(); };

    /* 本地口令入口保留，同时提示可以用手机号验证码登录 */
    if (window.Cloud && window.Cloud.canUseCloud()) {
      var cb = document.createElement('button');
      cb.className = 'cloud-link mt16';
      cb.type = 'button';
      cb.setAttribute('style', 'width:100%;min-height:44px;border:0;background:transparent;color:var(--ink2);font-size:12.5px;text-decoration:underline');
      cb.innerHTML = '<svg class="ic"><use href="#ic-cloud"/></svg>改用手机号验证码登录';
      cb.onclick = function () { cloudGate('parent'); };
      $('#view .gate').appendChild(cb);
    }
  }

  function parentHome(c) {
    var g = S.curGrade(), p = S.progressToNext(c.id), bal = S.balance(c.id);
    var ls = S.ledgerOf(c.id).slice().sort(function (a, b) { return (b.at || '') < (a.at || '') ? -1 : 1; });
    var stat = S.tagStat(c.id);
    var arr = Object.keys(stat).map(function (k) { return { k: k, n: stat[k] }; })
      .sort(function (a, b) { return b.n - a.n; });
    var maxS = arr.length ? arr[0].n : 1;
    var duties = S.db.dutyLog.filter(function (d) { return d.childId === c.id && d.status === 'done'; });
    var reds = S.db.redeems.filter(function (r) { return r.childId === c.id && !r.void; })
      .sort(function (a, b) { return (b.at || '') < (a.at || '') ? -1 : 1; });
    var att = S.attOne(c.id, S.today());
    var streak = S.consecutiveOk(c.id, S.today());
    var dy = Care.dailyOf(c.id, S.today());
    var ob = Care.observationsOf(c.id).slice(0, 5);

    var R = 46, C = 2 * Math.PI * R;
    $('#view').innerHTML =
      '<div class="phome">' +
      '<div class="ph-top">' +
      '<div class="ph-av">' + av(c, 'lg') + '</div>' +
      '<div style="flex:1;min-width:0">' +
      '<div style="font-size:20px;font-weight:600">' + esc(c.name) + '</div>' +
      '<div class="small muted">' + esc(S.db.meta.className || '') + ' · ' + g.label + ' · ' +
      (att ? (att.status === 'leave' ? '今天请假' : '今天 ' + (att.at || '') + ' 到园') : '今天还没签到') + '</div>' +
      '</div>' +
      '<div class="prog-ring" style="width:104px;height:104px">' +
      '<svg width="104" height="104" viewBox="0 0 104 104" style="transform:rotate(-90deg)">' +
      '<circle cx="52" cy="52" r="' + R + '" fill="none" stroke="#EFE8DD" stroke-width="9"/>' +
      '<circle cx="52" cy="52" r="' + R + '" fill="none" stroke="' + c.color + '" stroke-width="9" stroke-linecap="round" ' +
      'stroke-dasharray="' + (C * p.pct / 100) + ' ' + C + '"/></svg>' +
      '<div class="txt"><b>' + bal + '</b><small>朵小红花</small></div></div>' +
      '</div>' +

      '<div class="ph-cards">' +
      '<div class="ph-c"><div class="n">' + p.big + '</div><div class="l">朵大红花</div></div>' +
      '<div class="ph-c"><div class="n">' + (p.need - p.have) + '</div><div class="l">朵再得一朵大的</div></div>' +
      '<div class="ph-c"><div class="n">' + streak + '</div><div class="l">天连续到园</div></div>' +
      '</div>' +

      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-heart"/></svg></span><h3>老师最近夸了什么</h3></div>' +
      '<div class="p-b">' + (arr.length ? '<div class="dist">' + arr.slice(0, 6).map(function (t) {
        return '<div class="d"><span style="width:76px">' + esc(S.tagName(t.k)) + '</span>' +
          '<span class="bar"><i style="width:' + Math.round(t.n / maxS * 100) + '%;background:' + S.tagColor(t.k) + '"></i></span>' +
          '<span style="width:28px;text-align:right">' + t.n + '</span></div>';
      }).join('') + '</div>' : '<div class="small muted">还没有记录</div>') +
      '</div></div>' +

      '<div class="panel mt16"><div class="p-h"><span class="ic"><svg><use href="#ic-clock"/></svg></span><h3>最近的红花</h3>' +
      '<div class="right"><span class="small muted">' + ls.length + ' 条</span></div></div>' +
      '<div class="p-b"><div class="tl">' + (ls.length ? ls.slice(0, 12).map(function (l) {
        return '<div class="it"><span class="tm">' + U.relTime(l.at) + '</span>' +
          '<span class="bd"><div class="rs">' + esc(l.reason || '表现好') + '</div></span>' +
          '<span class="dl" style="color:' + (l.delta < 0 ? 'var(--red-d)' : 'var(--ok)') + '">' +
          (l.delta > 0 ? '+' : '') + l.delta + '</span></div>';
      }).join('') : '<div class="small muted">还没有记录</div>') + '</div></div></div>' +

      '<div class="grid2 mt16">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-broom"/></svg></span><h3>为班级做过</h3></div>' +
      '<div class="p-b small">' + (duties.length ? duties.slice(-6).reverse().map(function (d) {
        var dd = S.duty(d.dutyId);
        return '<div class="row" style="padding:4px 0"><span>' + esc(dd ? dd.name : '') + '</span>' +
          '<span class="spacer"></span><span class="muted">' + U.cnDate(d.date) + '</span></div>';
      }).join('') : '<div class="muted">还没有值日记录</div>') + '</div></div>' +

      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-gift"/></svg></span><h3>换过什么</h3></div>' +
      '<div class="p-b small">' + (reds.length ? reds.slice(0, 6).map(function (r) {
        var gg = S.gift(r.giftId);
        return '<div class="row" style="padding:4px 0"><span>' + esc(gg ? gg.name : '') + '</span>' +
          '<span class="spacer"></span><span class="muted">' + U.cnDate((r.at || '').slice(0, 10)) + '</span></div>';
      }).join('') : '<div class="muted">还没有兑换</div>') + '</div></div>' +
      '</div>' +

      '<div class="grid2 mt16">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-sun"/></svg></span><h3>今天在园</h3></div>' +
      '<div class="p-b">' + (function () {
        var st = Care.dailyStatusOf(c.id, S.today());
        var mealTxt = st && st.meal === 'yes' ? '吃好了' : st && st.meal === 'no' ? '没吃完' : '';
        var napTxt = st && st.nap === 'yes' ? '午睡了' : st && st.nap === 'no' ? '没午睡' : '';
        var hasNew = !!(mealTxt || napTxt || (st && st.note));
        var out = '';
        if (hasNew) {
          out += '<div class="rs" style="padding:4px 0;font-size:13px">' +
            (mealTxt ? '<b>吃饭</b> ' + mealTxt + '　' : '') +
            (napTxt ? '<b>午睡</b> ' + napTxt : '') + '</div>';
          if (st && st.note) out += '<div class="small muted" style="padding:2px 0 8px">' + esc(st.note) + '</div>';
        }
        if (dy.length) out += '<div class="tl">' + dy.map(function (r) {
          var m = { meal: '进餐', nap: '午睡', activity: '活动', water: '喝水', toilet: '如厕' };
          return '<div class="it"><span class="tm">' + esc((r.at || '').slice(11, 16)) + '</span>' +
            '<span class="bd"><div class="rs"><b>' + esc(m[r.category] || r.category) + '</b> ' + esc(r.value) + '</div>' +
            (r.note ? '<div class="small muted">' + esc(r.note) + '</div>' : '') + '</span></div>';
        }).join('') + '</div>';
        return out || '<div class="small muted">今天老师还没有记录</div>';
      })() + '</div></div>' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-pencil"/></svg></span><h3>老师看到了什么</h3></div>' +
      '<div class="p-b">' + (ob.length ? ob.map(function (r) {
        return '<div style="padding:8px 0;border-bottom:1px solid var(--line2)">' +
          '<div class="small muted">' + U.cnDate(r.date) + '</div>' +
          '<div style="font-size:13px;line-height:1.7">' + esc(r.text) + '</div></div>';
      }).join('') : '<div class="small muted">还没有观察记录</div>') + '</div></div></div>' +

      '<div class="panel mt16"><div class="p-b small muted" style="line-height:1.8">' +
      '<b>关于隐私</b>：这一端只加载您自己孩子的记录。班级其他孩子的姓名、红花数、照片都不会出现在这个页面上，' +
      '也不会因为输入口令而被看到。页面里没有排名，也没有和别人的比较——只有「他今天做了什么」。<br>' +
      '看完请点右上角退出，尤其是在公用设备上。' +
      '</div></div>' +

      '<div class="row mt16" style="justify-content:center">' +
      '<button class="btn ghost" id="pOut"><svg class="ic"><use href="#ic-logout"/></svg>退出</button></div>' +
      '</div>';

    $('#pOut').onclick = function () {
      if (window.Cloud) { Cloud.signOut(); Cloud.clearRoleSessions(); }
      S.logoutParent();
      start('parent');
    };
  }

  /* ---------------- 启动 ---------------- */
  window.addEventListener('hashchange', function () {
    var r = detectRole();
    if (r === A.role) return;
    start(r);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.Roles = { boot: boot, start: start, goHash: goHash, detectRole: detectRole, classPick: classPick };
})();
