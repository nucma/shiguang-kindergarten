/* =========================================================
   cloud.js · 云服务 SDK 适配层（CDN 全局 WorkBuddyCloud）
   职责：单例初始化 / platform server 手机号验证码换取 JWT / SDK 会话门禁 / 账本读写 / 照片上传
   约束：
     - 身份权威 = platform 自建 JWT（jjwt/authClaims）；SDK 会话只用于数据库 RLS，两条凭据互不伪造
     - 不迁移旧 localStorage 数据；云端从零开始
     - 不写匿名登录、mock 会话、手写 /.cloud/ fetch
     - 所有写操作省略 owner_id，由 DEFAULT auth.uid() 填充
     - SDK 不可用或 file:// 时全部方法安全降级，绝不白屏
   ========================================================= */
(function () {
  'use strict';

  /* 来自云服务的 publicConfig：公开值，可随前端下发，三个参数原样传入 */
  var PUBLIC_CONFIG = {
    endpoint: 'https://honghua-points.app.workbuddy.host',
    oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
    publishableKey: 'wbpk_dbJ6e99kko7YfkCfsjjRiv_KyACSGShi5rQZVIkN6bNzyJXRzxZAGQg'
  };

  /** platform server 链路基址：PUBLIC_CONFIG.apiBaseUrl 可覆盖，缺省为已发布域名 */
  var API_BASE = 'https://honghua-points.app.workbuddy.host/api/v1';
  if (typeof PUBLIC_CONFIG.apiBaseUrl === 'string' && PUBLIC_CONFIG.apiBaseUrl) {
    API_BASE = PUBLIC_CONFIG.apiBaseUrl.replace(/\/+$/, '');
  }
  var API_TIMEOUT_MS = 5000;

  var client = null;
  var pendingOtp = null;                 // SDK 验证码挑战（过渡期兼容；server 链路使用 loginPending）
  var loginPending = null;               // server 发码挑战：{phone}
  var loginView = null;                  // 由 cloud-ui.js 注册：function(opts)
  var roleSession = { teacher: false, parent: false };
  var sessionRoleValue = '';             // 会话元数据里服务端下发的真实角色（只读查询用）
  var jjwt = null;                       // platform 自建 JWT：只在内存，身份判定 / server 端点鉴权
  var authClaims = null;                 // JWT payload 解析快照：role/orgId/classIdScope/childIdScope/scope
  /* SDK 会话（WorkBuddy access token）是否就绪：JWT 登录成功后补建；失败只置 false，
     不清 JWT、不弹登录页。仅用于观测/诊断，身份权威仍是 jjwt */
  var sdkSessionReady = false;
  /* 角色白名单：只认这四个；读到任何其它值一律视为未分配，绝不从入口意图推断权限 */
  var ROLE_WHITELIST = { parent: true, teacher: true, principal: true, sysAdmin: true };
  var ROLE_META_KEYS = ['role', 'app_role', 'sg_role'];

  /**
   * 真实角色的唯一读入口，函数名与导出保持不变（调用点见 cloud-ui.js）。
   * 优先 platform JWT claims（唯一权威）；无 claims 时才回退 SDK 会话元数据（兼容过渡期）。
   * 入口 intent 从不参与判定。
   */
  function roleOfSession(session) {
    try {
      if (authClaims && typeof authClaims.role === 'string' && ROLE_WHITELIST[authClaims.role]) {
        return authClaims.role;
      }
      if (!session) return '';
      var u = session.user || {};
      var sources = [u.app_metadata, u.user_metadata, session];
      for (var i = 0; i < sources.length; i++) {
        var meta = sources[i];
        if (!meta || typeof meta !== 'object') continue;
        for (var j = 0; j < ROLE_META_KEYS.length; j++) {
          var v = meta[ROLE_META_KEYS[j]];
          if (typeof v === 'string' && ROLE_WHITELIST[v]) return v;
        }
      }
      return '';
    } catch (e) { return ''; }
  }

  var boundChildren = [];                // 家长可见 childId 列表（仅展示过滤，权限由后端 RLS 决定）
  var localChosen = false;
  try { localChosen = sessionStorage.getItem('sg_cloud_local') === '1'; } catch (e) { /* 存储禁用 */ }

  function isFile() { return location.protocol === 'file:'; }

  /** 幂等初始化；CDN 异步加载完成后由 onload 再次调用即可 */
  function init() {
    if (client) return true;
    if (!window.WorkBuddyCloud || !window.WorkBuddyCloud.createWorkBuddyCloud) return false;
    try {
      client = window.WorkBuddyCloud.createWorkBuddyCloud(PUBLIC_CONFIG);
      return !!client;
    } catch (e) {
      client = null;
      return false;
    }
  }

  function isTauri() { return !!(window.__TAURI_INTERNALS__ || window.__TAURI__); }
  function canUseCloud() { return !!client && !isFile() && !localChosen && !isTauri(); }
  function degradedReason() {
    if (isFile()) return 'file';
    if (!client) return 'sdk';
    if (localChosen) return 'local';
    return '';
  }

  function msgOf(err) {
    if (!err) return '未知错误';
    return err.message || err.msg || String(err);
  }

  /* ---------------- platform server 链路（JWT 为唯一身份权威） ---------------- */

  var B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  /** JWT payload 的 base64url 解码：不依赖 atob / Buffer，浏览器与 vm 均可跑 */
  function b64urlDecode(input) {
    var s = String(input || '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    var bytes = [], buf = 0, bits = 0, i;
    for (i = 0; i < s.length; i++) {
      var idx = B64_ALPHABET.indexOf(s.charAt(i));
      if (idx < 0) throw new Error('bad base64url');
      buf = (buf << 6) | idx;
      bits += 6;
      if (bits >= 8) { bits -= 8; bytes.push((buf >> bits) & 255); }
    }
    if (typeof Uint8Array === 'function' && typeof TextDecoder === 'function') {
      return new TextDecoder().decode(new Uint8Array(bytes));
    }
    var raw = '';
    for (i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i]);
    try { return decodeURIComponent(escape(raw)); } catch (e) { return raw; }
  }

  /** 只把 JWT payload 解析成受控 claims；任何异常/非法角色一律 null（fail-closed） */
  function parseJwtClaims(token) {
    try {
      if (typeof token !== 'string') return null;
      var parts = token.split('.');
      if (parts.length !== 3 || !parts[0] || !parts[1]) return null;
      var json = JSON.parse(b64urlDecode(parts[1]));
      if (!json || typeof json !== 'object' || !ROLE_WHITELIST[json.role]) return null;
      var list = function (v) { return Object.prototype.toString.call(v) === '[object Array]' ? v.slice() : []; };
      return {
        role: json.role,
        orgId: typeof json.orgId === 'string' ? json.orgId : '',
        classIdScope: list(json.classIdScope),
        childIdScope: list(json.childIdScope),
        scope: typeof json.scope === 'string' ? json.scope : ''
      };
    } catch (e) { return null; }
  }

  function apiFail(res, json, err) {
    var e = err || new Error((json && (json.message || json.error)) || '请求失败');
    e.code = (json && json.code) || (res && !res.ok && 'HTTP_' + res.status) || 'NETWORK';
    if (res) e.status = res.status;
    return e;
  }

  /* 身份桥断缝（§1.4 fail-closed）统一提示：只按 code 分支，不解析服务端 message */
  var WB_TOKEN_MESSAGE = '云端身份未就绪，请重新登录云端账号';
  function isWbTokenError(e) {
    return !!(e && (e.code === 'WB_TOKEN_REQUIRED' || e.code === 'WB_TOKEN_INVALID'));
  }
  /** 账本三函数共用的失败出口：WB token 两类 401 只提示统一文案，其余沿用原失败文案 */
  function ledgerFail(prefix, e) {
    if (isWbTokenError(e)) return fail(WB_TOKEN_MESSAGE);
    return fail(prefix + msgOf(e));
  }

  /**
   * server 端点统一请求：5s 超时、统一响应包 code===0 取 data；失败抛带 code 的错误，
   * 调用方一律按 code 分支，不解析 message。
   */
  async function apiFetch(path, body, token) {
    if (typeof fetch !== 'function') throw apiFail(null, null, new Error('当前环境不支持网络请求'));
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, API_TIMEOUT_MS) : null;
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    /* 第二头：WorkBuddy access token 裸值（禁止 Bearer 前缀，§1.2）。
       取不到/为空就不加，交给 server 按 §1.4 fail-closed；token 只进 HTTP 头，
       不进 localStorage / URL / 日志 / 异常 message。 */
    var wbToken = null;
    try {
      if (client && client.auth && typeof client.auth.getAccessToken === 'function') {
        var got = await client.auth.getAccessToken();
        if (typeof got === 'string' && got) wbToken = got;
      }
    } catch (e) { wbToken = null; }
    if (wbToken) headers['X-WorkBuddy-Token'] = wbToken;
    try {
      var res = await fetch(API_BASE + path, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(body || {}),
        signal: ctrl ? ctrl.signal : undefined
      });
      var json = null;
      try { json = await res.json(); } catch (e) { json = null; }
      if (!res || !res.ok || !json || json.code !== 0) throw apiFail(res, json, null);
      return json.data;
    } catch (e) {
      if (e && e.name === 'AbortError') {
        var te = new Error('请求超时，请稍后重试');
        te.code = 'TIMEOUT';
        throw te;
      }
      if (e && e.code) throw e;
      throw apiFail(null, null, new Error(msgOf(e)));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function loginResultError(e) {
    return { ok: false, error: msgOf(e), code: e && e.code ? e.code : 'INTERNAL' };
  }

  /** 发码：只把挑战记在闭包；orgId / 角色都不由前端提供 */
  async function loginSendCode(phone) {
    if (!/^1\d{10}$/.test(phone || '')) {
      return { ok: false, error: '请输入正确的 11 位手机号', code: 'INVALID_ARGUMENT' };
    }
    loginPending = null;
    try {
      await apiFetch('/auth/send-login-code', { phone: String(phone) });
      loginPending = { phone: String(phone) };
      return { ok: true };
    } catch (e) {
      return loginResultError(e);
    }
  }

  /**
   * JWT 落位后补建 SDK 会话（§1.5）：同一手机号 sendOtp → verifyOtp 换取 WorkBuddy token。
   * fail-soft：任何失败只把 sdkSessionReady 置 false —— 不抛错、不清 jjwt/authClaims、
   * 不唤起登录页；受保护端点会由 server 按 §1.4 返回 WB_TOKEN_REQUIRED 并统一提示。
   */
  async function ensureSdkSession(phone, otp) {
    sdkSessionReady = false;
    try {
      if (!client || !/^1\d{10}$/.test(String(phone || ''))) return false;
      var sent = await sendOtp(String(phone));
      if (!sent || !sent.ok) return false;
      var verified = await verifyOtp(otp);
      if (!verified || !verified.ok) { pendingOtp = null; return false; }
      var access = null;
      if (client.auth && typeof client.auth.getAccessToken === 'function') {
        try { access = await client.auth.getAccessToken(); } catch (e) { access = null; }
      }
      if (typeof access === 'string' && access) sdkSessionReady = true;
      return sdkSessionReady;
    } catch (e) {
      sdkSessionReady = false;
      pendingOtp = null;
      return false;
    }
  }

  /**
   * 提交验证码：body 严格只有 channel/phone/otp，orgId 由服务端解析。
   * 成功才落 jjwt/authClaims；JWT 缺失或解析失败一律 fail-closed，不用入口参数兜底。
   */
  async function loginWithCode(phone, otp) {
    if (!loginPending || loginPending.phone !== String(phone || '')) {
      return { ok: false, error: '请先获取这个手机号的验证码', code: 'INVALID_ARGUMENT' };
    }
    if (!/^1\d{10}$/.test(String(phone || '')) || !/^\d{6}$/.test(String(otp || '').trim())) {
      return { ok: false, error: '请输入短信里的 6 位验证码', code: 'INVALID_ARGUMENT' };
    }
    var data;
    try {
      data = await apiFetch('/auth/login', {
        channel: 'phone', phone: String(phone), otp: String(otp).trim()
      });
    } catch (e) {
      return loginResultError(e);
    }
    if (!data || typeof data.token !== 'string' || !data.token) {
      jjwt = null; authClaims = null;
      return { ok: false, error: '登录服务返回异常，请重新获取验证码', code: 'INVALID_ARGUMENT' };
    }
    var claims = parseJwtClaims(data.token);
    if (!claims) {
      jjwt = null; authClaims = null;
      return { ok: false, error: '账号未分配教师/家长角色，请联系管理员', code: 'FORBIDDEN_ROLE' };
    }
    jjwt = data.token;
    authClaims = claims;
    loginPending = null;
    pendingOtp = null;
    /* JWT 已是权威凭据：SDK 会话只做附加补建，内部吞掉所有失败，绝不回滚登录状态 */
    await ensureSdkSession(String(phone), otp);
    return { ok: true, token: jjwt, claims: authClaims };
  }

  function hasLoginCode() { return !!loginPending; }
  function pendingLoginPhone() { return loginPending ? loginPending.phone : ''; }
  function clearLoginCode() { loginPending = null; }

  /** ledger.org_id 是 NOT NULL 且参与 RLS：显式传入优先，其次从会话上下文取 */
  function orgIdOf(session, entry) {
    var u = session && session.user;
    var meta = (u && u.app_metadata) || (u && u.user_metadata) || {};
    return (entry && entry.orgId) || (session && session.org_id) || (session && session.orgId) ||
      (u && (u.org_id || u.orgId)) || meta.org_id || meta.orgId || '';
  }

  function toast(text, kind) {
    if (window.UI && UI.toast) UI.toast(text, kind || 'bad');
  }

  function requestLogin() {
    if (typeof loginView === 'function') loginView();
    else toast('请先登录云端账号', 'bad');
  }

  /** 每次云端读写之前的会话门禁 */
  async function requireSession() {
    if (!client) { requestLogin(); return null; }
    var res;
    try { res = await client.auth.getSession(); }
    catch (e) { toast('云端连接失败：' + msgOf(e), 'bad'); return null; }
    var session = res && res.data && res.data.session;
    if (!res || res.error || !session) { requestLogin(); return null; }
    return session;
  }

  /** 当前内存中的 platform JWT：唯一身份凭据，不落 localStorage，不随 URL 传递 */
  function jwtToken() { return jjwt; }

  /**
   * 账本 server 端点门禁：身份权威 = platform JWT，与 SDK 会话（照片存储）彻底分离。
   * JWT 缺失时尽力唤起登录视图；无登录视图 / file:// 降级下也只返回 null，
   * 由调用方给出 {ok:false,error:'未登录'}，不抛异常、不白屏。
   */
  function requireApiAuth() {
    var token = jwtToken();
    if (token) return token;
    try { requestLogin(); } catch (e) { /* 降级：无登录视图时保持静默，不把异常抛给业务层 */ }
    return null;
  }

  /* ---------------- 手机号验证码登录 ---------------- */

  /** 发送验证码：只在这里调用一次 sendOtp，verify 里绝不重发 */
  async function sendOtp(phone) {
    if (!client) return { ok: false, error: '云服务不可用，请使用本地模式' };
    if (!/^1\d{10}$/.test(phone || '')) return { ok: false, error: '请输入正确的 11 位手机号' };
    var res;
    try { res = await client.auth.sendOtp({ phone: phone }); }
    catch (e) { return { ok: false, error: msgOf(e) }; }
    if (!res || res.error) return { ok: false, error: msgOf(res && res.error) };
    var d = res.data || {};
    pendingOtp = {
      phone: phone,
      verificationId: d.verificationId || d.verification_id,
      isExistingUser: typeof d.isExistingUser === 'boolean' ? d.isExistingUser : !!d.is_existing_user
    };
    if (!pendingOtp.verificationId) {
      pendingOtp = null;
      return { ok: false, error: '验证码服务返回异常，请重新获取' };
    }
    return { ok: true, isExistingUser: pendingOtp.isExistingUser };
  }

  /** 提交验证码：失败时保留挑战，允许原号码重试；成功才清空 */
  async function verifyOtp(token) {
    if (!client) return { ok: false, error: '云服务不可用，请使用本地模式' };
    if (!pendingOtp) return { ok: false, error: '请先获取验证码' };
    if (!/^\d{4,8}$/.test(String(token || '').trim())) return { ok: false, error: '请输入短信里的验证码' };
    var res;
    try {
      res = await client.auth.verifyOtp({
        phone: pendingOtp.phone,
        verificationId: pendingOtp.verificationId,
        isExistingUser: pendingOtp.isExistingUser,
        token: String(token).trim()
      });
    } catch (e) { return { ok: false, error: msgOf(e) }; }
    if (!res || res.error) return { ok: false, error: msgOf(res && res.error) };
    var session = (res.data && res.data.session) || null;
    if (!session) {
      var again = await client.auth.getSession();
      session = again && again.data && again.data.session;
    }
    pendingOtp = null;
    return { ok: true, session: session };
  }

  function hasPendingOtp() { return !!pendingOtp; }
  function pendingPhone() { return pendingOtp ? pendingOtp.phone : ''; }
  function clearPendingOtp() { pendingOtp = null; }

  async function signOut() {
    roleSession.teacher = false;
    roleSession.parent = false;
    sessionRoleValue = '';
    boundChildren = [];
    jjwt = null;
    authClaims = null;
    sdkSessionReady = false;
    clearPendingOtp();
    clearLoginCode();
    if (!client) return { ok: true };
    try {
      var res = await client.auth.signOut();
      if (res && res.error) return { ok: false, error: msgOf(res.error) };
      return { ok: true };
    } catch (e) { return { ok: false, error: msgOf(e) }; }
  }

  /**
   * 只接受 roleOfSession() 规范化后的真实角色；入口意图传参一律拒绝（P0 越权面）。
   * 权限键沿用 teacher/parent 两个：parent→家长端；teacher/principal/sysAdmin→教师端权限。
   * 无角色或未知角色直接忽略，且绝不置任何标志。
   */
  function setRoleSession(role, on) {
    if (typeof role !== 'string' || !ROLE_WHITELIST[role]) return false;
    if (on === false) {
      // 关闭时只清对应键，不动另一身份；sysAdmin/principal 与 teacher 共用教师端标志
      if (role === 'parent') roleSession.parent = false;
      else roleSession.teacher = false;
      if (sessionRoleValue === role) sessionRoleValue = '';
      return true;
    }
    // 打开：一次只激活一个端，清除另一端残留，避免切身份后权限串味
    if (role === 'parent') {
      roleSession.teacher = false;
      roleSession.parent = true;
    } else {
      roleSession.parent = false;
      roleSession.teacher = true;
    }
    sessionRoleValue = role;
    return true;
  }
  function hasRoleSession(role) { return !!roleSession[role]; }
  /** 只读查询当前会话真实角色；无会话/降级时返回 ''，不抛错 */
  function sessionRole() { return sessionRoleValue; }
  function clearRoleSessions() {
    roleSession.teacher = false;
    roleSession.parent = false;
    sessionRoleValue = '';
    jjwt = null;
    authClaims = null;
    sdkSessionReady = false;
    clearLoginCode();
  }

  function chooseLocal() {
    localChosen = true;
    try { sessionStorage.setItem('sg_cloud_local', '1'); } catch (e) { /* 存储禁用 */ }
  }
  function resetLocalChoice() {
    localChosen = false;
    try { sessionStorage.removeItem('sg_cloud_local'); } catch (e) { /* 存储禁用 */ }
  }

  /** 家长绑定范围：由登录后业务数据填入；此处只做展示过滤，不作为安全边界 */
  function setBoundChildren(ids) {
    boundChildren = (ids || []).filter(function (x, i, a) { return !!x && a.indexOf(x) === i; });
  }
  function boundChild() { return boundChildren.length ? boundChildren[0] : null; }
  function visibleChildren(all, role) {
    var list = all || [];
    if (role === 'parent') {
      return list.filter(function (c) { return boundChildren.indexOf(c.id) >= 0; });
    }
    /* 教师 / 园长 / 管理员 / 教室端：本班全部；归属过滤由后端 RLS 完成 */
    return list.slice();
  }

  /* ---------------- 云端账本读写 ---------------- */

  function fail(text) {
    toast(text, 'bad');
    return { ok: false, error: text.replace(/^云端(保存|读取)失败：/, '') };
  }

  /** 读取账本流水：走 platform server JWT 端点，不再依赖 SDK 会话（预留接口，当前业务层用 localStorage） */
  async function readLedger(opt) {
    var token = requireApiAuth();
    if (!token) return { ok: false, error: '未登录' };
    var o = opt || {};
    var body = {};
    if (o.childId) body.childId = o.childId;
    if (o.classId) body.classId = o.classId;
    if (o.since) body.since = o.since;
    var n = Number(o.limit);
    body.limit = (isFinite(n) && n > 0) ? Math.min(Math.floor(n), 100) : 100;
    var data;
    try { data = await apiFetch('/ledger/entries/query', body, token); }
    catch (e) { return ledgerFail('云端读取失败：', e); }
    var rows = (data && Object.prototype.toString.call(data.rows) === '[object Array]') ? data.rows : [];
    return { ok: true, rows: rows };
  }

  /** 本地条目 -> 云端行：owner_id 一律不传，由数据库默认值 auth.uid() 填充 */
  function toLedgerRow(entry, orgId) {
    var row = {
      org_id: orgId,
      delta: Number(entry.delta) || 0,
      reason: entry.reason || '',
      tags: entry.tags || [],
      at: entry.at || new Date().toISOString()
    };
    if (entry.childId) row.child_id = entry.childId;
    if (entry.classId) row.class_id = entry.classId;
    if (entry.batchId) row.batch_id = entry.batchId;
    if (entry.operatorId) row.operator_id = entry.operatorId;
    if (entry.onBehalfOfClassId) row.on_behalf_of_class_id = entry.onBehalfOfClassId;
    if (entry.settleDate) row.settle_date = entry.settleDate;
    if (entry.idempotencyKey) row.idempotency_key = entry.idempotencyKey;
    return row;
  }

  /** 余额不落库：前端按未撤销 delta 汇总（与本地账本口径一致）；camelCase 优先、snake_case 兜底 */
  function balanceFromRows(rows, childId) {
    var list = Object.prototype.toString.call(rows) === '[object Array]' ? rows : [];
    return list.reduce(function (sum, r) {
      if (!r) return sum;
      var cid = (r.childId !== undefined && r.childId !== null) ? r.childId : r.child_id;
      if (childId && cid !== childId) return sum;
      if (r.void) return sum;
      return sum + (Number(r.delta) || 0);
    }, 0);
  }

  /**
   * 写入账本：走 platform server JWT 端点。body 只带 validateAddPointsInput 接受的字段；
   * at / settleDate / operatorId / orgId / ownerId 一律由服务端 ctx 权威填充，前端不传。
   */
  async function writeLedger(entry) {
    var token = requireApiAuth();
    if (!token) return { ok: false, error: '未登录' };
    if (roleSession.parent) return fail('云端保存失败：家长端只读，不能写入账本');
    var src = entry || {};
    /* childId/classId 是服务端 AddPointsInput 必填项：本地先判空，避免 400 被误报成网络失败 */
    var childId = typeof src.childId === 'string' ? src.childId.trim() : '';
    var classId = typeof src.classId === 'string' ? src.classId.trim() : '';
    if (!childId || !classId) return fail('云端保存失败：缺少 childId 或 classId');
    var body = {
      childId: childId, classId: classId,
      delta: Number(src.delta) || 0, reason: src.reason || ''
    };
    if (src.tags) body.tags = src.tags;
    if (src.batchId) body.batchId = src.batchId;
    if (src.idempotencyKey) body.idempotencyKey = src.idempotencyKey;
    var data;
    try { data = await apiFetch('/ledger/entries', body, token); }
    catch (e) { return ledgerFail('云端保存失败：', e); }
    return { ok: true, row: (data && data.entry) || null };
  }

  /**
   * 撤销一行账本：走 platform server JWT 端点。operatorId 仅保留签名兼容旧调用点，
   * 实际由服务端 ctx.userId 权威填充，前端不传。
   */
  async function voidLedger(rowId, operatorId) {
    var token = requireApiAuth();
    if (!token) return { ok: false, error: '未登录' };
    if (roleSession.parent) return fail('云端撤销失败：家长端只读，不能修改账本');
    var body = { ledgerId: rowId, reason: '撤销' };
    var data;
    try { data = await apiFetch('/ledger/entries/void', body, token); }
    catch (e) { return ledgerFail('云端撤销失败：', e); }
    if (data && data.entry) return { ok: true, row: data.entry };
    return { ok: true };
  }

  /* ---------------- 照片存储 ---------------- */

  function newPhotoName(file) {
    var raw = (file && file.name) || '';
    var dot = raw.lastIndexOf('.');
    var ext = dot > 0 ? raw.slice(dot).toLowerCase() : '';
    if (!ext && file && file.type && /\/(\w+)$/.test(file.type)) ext = '.' + RegExp.$1.replace('jpeg', 'jpg');
    var rid = (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : String(Date.now()) + '-' + String(Math.floor(Math.random() * 1e6));
    return 'photos/' + rid + ext;
  }

  /** 班级共享照片：教师上传，同班已登录用户可读；拥有者可覆盖删除 */
  async function uploadSharedPhoto(file, childId) {
    var session = await requireSession();
    if (!session) return { ok: false, error: '未登录' };
    var suffix = newPhotoName(file);
    var path = client.storage.sharedPath(session.user.id, childId ? childId + '/' + suffix : suffix);
    try {
      var res = await client.storage.upload(path, file, {
        contentType: (file && file.type) || 'image/jpeg',
        cacheControl: '3600',
        upsert: false,
        metadata: { purpose: 'attendance', child_id: childId || '' }
      });
      if (!res || res.error) return fail('云端照片上传失败：' + msgOf(res && res.error));
      return { ok: true, path: path };
    } catch (e) { return fail('云端照片上传失败：' + msgOf(e)); }
  }

  /** 个人照片：仅本人可读写 */
  async function uploadPrivatePhoto(file, tag) {
    var session = await requireSession();
    if (!session) return { ok: false, error: '未登录' };
    var suffix = newPhotoName(file);
    var path = client.storage.userPath(session.user.id, (tag || 'private') + '/' + suffix);
    try {
      var res = await client.storage.upload(path, file, {
        contentType: (file && file.type) || 'image/jpeg',
        upsert: false
      });
      if (!res || res.error) return fail('云端照片上传失败：' + msgOf(res && res.error));
      return { ok: true, path: path };
    } catch (e) { return fail('云端照片上传失败：' + msgOf(e)); }
  }

  /** 私有文件不存在公开 URL；按需换取短期签名链接（1-3600 秒） */
  async function signedPhotoUrl(path, ttl) {
    var session = await requireSession();
    if (!session) return { ok: false, error: '未登录' };
    try {
      var res = await client.storage.createSignedUrl(path, ttl || 600);
      if (!res || res.error) return fail('云端照片读取失败：' + msgOf(res && res.error));
      return { ok: true, url: res.data && res.data.url };
    } catch (e) { return fail('云端照片读取失败：' + msgOf(e)); }
  }

  /* ---------------- 导出 ---------------- */

  window.Cloud = {
    init: init,
    available: function () { return !!client; },
    canUseCloud: canUseCloud,
    degradedReason: degradedReason,
    isFileMode: isFile,
    setLoginView: function (fn) { loginView = typeof fn === 'function' ? fn : null; },
    requireSession: requireSession,
    requestLogin: requestLogin,
    apiFetch: apiFetch,
    loginSendCode: loginSendCode,
    loginWithCode: loginWithCode,
    hasLoginCode: hasLoginCode,
    pendingLoginPhone: pendingLoginPhone,
    clearLoginCode: clearLoginCode,
    jwtToken: jwtToken,
    sdkSessionReady: function () { return sdkSessionReady; },
    jwtClaims: function () {
      if (!authClaims) return null;
      return {
        role: authClaims.role, orgId: authClaims.orgId,
        classIdScope: authClaims.classIdScope.slice(),
        childIdScope: authClaims.childIdScope.slice(),
        scope: authClaims.scope
      };
    },
    apiBaseUrl: function () { return API_BASE; },
    sendOtp: sendOtp,
    verifyOtp: verifyOtp,
    hasPendingOtp: hasPendingOtp,
    pendingPhone: pendingPhone,
    clearPendingOtp: clearPendingOtp,
    signOut: signOut,
    roleOfSession: roleOfSession,
    setRoleSession: setRoleSession,
    hasRoleSession: hasRoleSession,
    sessionRole: sessionRole,
    clearRoleSessions: clearRoleSessions,
    chooseLocal: chooseLocal,
    resetLocalChoice: resetLocalChoice,
    isLocalChosen: function () { return localChosen; },
    setBoundChildren: setBoundChildren,
    boundChild: boundChild,
    visibleChildren: visibleChildren,
    readLedger: readLedger,
    balanceFromRows: balanceFromRows,
    writeLedger: writeLedger,
    voidLedger: voidLedger,
    uploadSharedPhoto: uploadSharedPhoto,
    uploadPrivatePhoto: uploadPrivatePhoto,
    signedPhotoUrl: signedPhotoUrl,
    PUBLIC_CONFIG: PUBLIC_CONFIG
  };

  init();
})();
