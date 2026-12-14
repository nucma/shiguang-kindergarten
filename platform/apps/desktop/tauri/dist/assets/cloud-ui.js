/* =========================================================
   cloud-ui.js · 手机号验证码登录视图
   约束：无 emoji；复用现有配色变量；间距只用 4/8/12/16/24/32/48
   发送验证码与提交验证码是两个独立的按钮动作，提交时不重发短信
   身份只由 platform JWT claims 判定（Cloud.roleOfSession），入口 intent 仅决定视觉与文案
   ========================================================= */
(function () {
  'use strict';

  var $ = function (id, root) {
    if (!root) return document.getElementById(id);
    return root.getElementById ? root.getElementById(id) : root.querySelector('#' + id);
  };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  function injectStyle() {
    if ($('__cloud_ui_style')) return;
    var st = document.createElement('style');
    st.id = '__cloud_ui_style';
    st.textContent =
      '.cloud-gate .cloud-row{display:flex;gap:8px;align-items:stretch}' +
      '.cloud-gate .cloud-row .inp{flex:1;min-width:0}' +
      '.cloud-gate .cloud-row .btn{flex:none;white-space:nowrap;min-height:44px}' +
      '.cloud-gate .cloud-err{min-height:20px;color:var(--red-d);font-size:12px;line-height:1.6}' +
      '.cloud-gate .cloud-tip{color:var(--ink2);font-size:12px;line-height:1.7}' +
      '.cloud-gate .cloud-link{display:flex;align-items:center;justify-content:center;gap:8px;' +
      'width:100%;min-height:44px;border:0;background:transparent;color:var(--ink2);' +
      'font-size:12.5px;text-decoration:underline}' +
      '.cloud-gate .cloud-link:hover{color:var(--red-d)}' +
      '.cloud-gate .cloud-badge{display:flex;align-items:center;gap:8px;justify-content:center;' +
      'padding:8px 12px;margin-top:16px;border-radius:var(--r-sm);background:var(--paper2);' +
      'color:var(--ink2);font-size:12px}' +
      /* 教师端暖红 / 家长端暖金：图标、标题、主按钮、顶部色带四处差异 */
      '.cloud-gate .cloud-strip{height:4px;width:48px;border-radius:2px;margin:0 auto 16px;background:var(--red-d)}' +
      '.cloud-gate.is-parent .cloud-strip{background:var(--gold)}' +
      '.cloud-gate.is-parent .gate-logo{color:var(--gold)}' +
      '.cloud-gate.is-parent .btn.primary{background:var(--gold);border-color:var(--gold)}' +
      '.cloud-gate.is-parent .btn.primary:hover{background:#C8952F}' +
      '.cloud-gate.is-parent .inp:focus{border-color:var(--gold)}';
    document.head.appendChild(st);
  }

  var PHONE_RE = /^1\d{10}$/;
  var COUNTDOWN_SEC = 60;
  var currentOpts = null;
  var timer = null;

  function stopTimer() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function setError(text) {
    var el = $('cloudErr');
    if (el) el.textContent = text || '';
  }
  function setPhoneError(text) {
    var el = $('cloudPhoneErr');
    if (el) el.textContent = text || '';
  }

  /** 与 miniapp 绑定页同口径：按服务端 code 分支，不解析 message */
  function loginError(res, fallback) {
    var code = res && res.code;
    if (code === 'RATE_LIMITED') return '发送太频繁，请 1 分钟后再试';
    if (code === 'VERIFY_FAILED') return '验证码不对，请重新输入';
    if (code === 'VERIFY_LOCKED') return '尝试次数过多，请重新获取';
    return (res && res.error) || fallback || '操作失败，请稍后重试';
  }

  function startCountdown(btn) {
    stopTimer();
    var left = COUNTDOWN_SEC;
    btn.disabled = true;
    btn.textContent = left + ' 秒后重发';
    timer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        stopTimer();
        btn.disabled = false;
        btn.textContent = '获取验证码';
        return;
      }
      btn.textContent = left + ' 秒后重发';
    }, 1000);
  }

  /**
   * 进入登录视图；重复调用会重绘，但不会触发任何云端请求。
   * intent（入口意图，兼容旧 opts.role）只决定按钮文案/切换入口，绝不是权限来源：
   * 登录成功后权限一律以 Cloud.roleOfSession() 为准（优先 platform JWT claims，见 go.onclick）。
   */
  function showLogin(opts) {
    if (!window.Cloud) return;
    currentOpts = opts || {};
    injectStyle();
    stopTimer();

    var intent = currentOpts.intent || currentOpts.role || 'teacher';
    var isParent = intent === 'parent';
    var roleLabel = isParent ? '家长端' : '教师端';
    var degraded = Cloud.degradedReason();
    /* 生产态不加解释性小字；仅在降级态告知「为何不能用手机号登录」 */
    var note = degraded === 'file'
      ? '当前是本地文件模式，手机号登录需发布到 HTTPS 域名后才能验证；可继续使用本地口令。'
      : degraded === 'sdk'
        ? '云端组件加载失败，已自动回到本地模式，原有功能不受影响。'
        : '';

    var view = document.getElementById('view');
    var host = view;
    if (!host) {
      host = document.createElement('div');
      host.id = '__cloud_login_host';
      host.style.cssText = 'position:fixed;inset:0;z-index:900;overflow:auto;background:var(--bg)';
      document.body.appendChild(host);
    }

    host.innerHTML =
      '<div class="gate cloud-gate' + (isParent ? ' is-parent' : '') + '">' +
      '<div class="cloud-strip"></div>' +
      '<div class="gate-logo"><svg class="ic"><use href="#ic-' + (isParent ? 'heart' : 'cloud') + '"/></svg></div>' +
      '<h1>' + (isParent ? '拾光 · 成长足迹' : '拾光 · 班级工作台') + '</h1>' +
      '<div class="field mt24">' +
      '<input class="inp" id="cloudPhone" type="tel" inputmode="numeric" maxlength="11" ' +
      'autocomplete="tel" placeholder="手机号" aria-label="手机号" aria-describedby="cloudPhoneErr">' +
      '<div class="cloud-err" id="cloudPhoneErr" aria-live="polite"></div>' +
      '</div>' +
      '<div class="field">' +
      '<div class="cloud-row">' +
      '<input class="inp" id="cloudCode" type="text" inputmode="numeric" maxlength="6" ' +
      'autocomplete="one-time-code" placeholder="验证码" aria-label="短信验证码" aria-describedby="cloudErr">' +
      '<button class="btn" type="button" id="cloudSend">获取验证码</button>' +
      '</div>' +
      '</div>' +
      '<button class="btn primary big mt16" type="button" id="cloudGo" style="width:100%">' +
      '<svg class="ic"><use href="#ic-login"/></svg>登录' + esc(roleLabel) + '</button>' +
      '<div class="cloud-err" id="cloudErr" role="status" aria-live="polite"></div>' +
      (note ? '<div class="cloud-badge"><svg class="ic"><use href="#ic-info"/></svg><span>' + esc(note) + '</span></div>' : '') +
      '<div class="gate-links mt16">' +
      '<button class="cloud-link" type="button" id="cloudLocal">' +
      '<svg class="ic"><use href="#ic-screen"/></svg>使用本机数据（本地模式）</button>' +
      '<a href="#/' + (isParent ? '' : 'parent') + '"><svg class="ic">' +
      '<use href="#ic-' + (isParent ? 'login' : 'parent') + '"/></svg>' +
      (isParent ? '教师端本地登录' : '家长端本地登录') + '</a>' +
      '</div>' +
      '</div>';

    var phone = $('cloudPhone', host), code = $('cloudCode', host);
    var send = $('cloudSend', host), go = $('cloudGo', host), local = $('cloudLocal', host);

    phone.oninput = function () {
      setPhoneError('');
      setError('');
      /* 号码改动后，旧验证码属于旧收件人，提交前必须重新获取（server 与 SDK 两种挑战都清） */
      if (Cloud.hasPendingOtp() && phone.value.trim() !== Cloud.pendingPhone()) {
        Cloud.clearPendingOtp();
      }
      if (Cloud.hasLoginCode && Cloud.hasLoginCode() &&
          phone.value.trim() !== Cloud.pendingLoginPhone()) {
        Cloud.clearLoginCode();
      }
    };
    code.oninput = function () { setError(''); };

    send.onclick = async function () {
      var p = phone.value.trim();
      setPhoneError('');
      setError('');
      if (!PHONE_RE.test(p)) {
        setPhoneError('请输入正确的 11 位手机号');
        phone.focus();
        return;
      }
      send.disabled = true;
      var res = await Cloud.loginSendCode(p);
      if (!res || !res.ok) {
        send.disabled = false;
        setError(loginError(res, '验证码发送失败，请稍后重试'));
        return;
      }
      startCountdown(send);
      code.focus();
    };

    go.onclick = async function () {
      var p = phone.value.trim();
      setPhoneError('');
      setError('');
      if (!PHONE_RE.test(p)) {
        setPhoneError('请输入正确的 11 位手机号');
        phone.focus();
        return;
      }
      /* 首选 platform server 链路；仅过渡期 SDK 挑战残留时走旧路径（roleOfSession 仍以 JWT 为准） */
      var viaServer = !!(Cloud.hasLoginCode && Cloud.hasLoginCode() && Cloud.pendingLoginPhone() === p);
      if (!viaServer && (!Cloud.hasPendingOtp() || Cloud.pendingPhone() !== p)) {
        setError('请先获取这个手机号的验证码');
        return;
      }
      go.disabled = true;
      var res = viaServer
        ? await Cloud.loginWithCode(p, code.value)
        : await Cloud.verifyOtp(code.value);
      go.disabled = false;
      if (!res || !res.ok) {
        setError(loginError(res, '验证失败，请检查验证码'));
        code.focus();
        return;
      }
      stopTimer();
      /* 权限只认 platform JWT claims（无 claims 才回退 SDK 元数据），绝不采信入口意图 intent */
      var realRole = Cloud.roleOfSession ? Cloud.roleOfSession(res.claims || res.session) : '';
      if (!realRole) {
        /* 拒绝进入 = 不留任何凭据；JWT 也不得在错端上下文里残留 */
        Cloud.clearRoleSessions();
        setError('账号未分配教师/家长角色，请联系管理员');
        code.focus();
        return;
      }
      var realIsParent = realRole === 'parent';
      /* principal / sysAdmin 走教师端权限，与 teacher 同侧 */
      if (realIsParent !== isParent) {
        Cloud.clearRoleSessions();
        setError(realIsParent
          ? '该手机号是家长账号，请从家长端入口登录'
          : '该手机号是教师账号，请从教师端入口登录');
        code.focus();
        return;
      }
      Cloud.setRoleSession(realRole, true);
      if (typeof currentOpts.onSuccess === 'function') {
        currentOpts.onSuccess(res.session || { token: res.token, claims: res.claims });
      }
    };

    local.onclick = function () {
      stopTimer();
      Cloud.chooseLocal();
      Cloud.clearRoleSessions();
      Cloud.setLoginView(null);
      if (typeof currentOpts.onLocal === 'function') currentOpts.onLocal();
      else if (window.Roles) Roles.start(intent);
    };

    /* 会话过期时由 Cloud.requireSession() 重新打开当前入口意图的登录视图 */
    Cloud.setLoginView(function () { showLogin(currentOpts || { intent: 'teacher' }); });
    setTimeout(function () { phone.focus(); }, 60);
  }

  window.CloudUI = {
    showLogin: showLogin,
    phoneValid: function (p) { return PHONE_RE.test(String(p || '').trim()); }
  };

  if (window.Cloud) Cloud.setLoginView(function () { showLogin(currentOpts || { intent: 'teacher' }); });
})();
