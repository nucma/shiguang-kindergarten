/**
 * 联系方式绑定单测（内存 DbAdapter + mock 出站适配器，零真实短信/邮件）
 * 验证码经 sendCode 预置并从 mock 捕获，走真实 consumeCode 一次性消费链路。
 * 跑法：cd platform && JWT_SECRET=test-only-secret node --experimental-strip-types --test tests/unit/auth/*.spec.ts
 */
import { test, afterEach } from 'node:test';
import { createHmac } from 'node:crypto';

process.env.JWT_SECRET ??= 'test-only-secret';
const H = await import('../../integration/helpers.ts');
const loginSvc = await import('../../../server/functions/auth/login.ts');
const binding = await import('../../../server/functions/auth/binding.ts');
const otp = await import('../../../server/functions/auth/otp-code.ts');

const g = globalThis as unknown as Record<string, unknown>;
const captured = { sms: '', email: '' };

function hashOf(value: string): string {
  return createHmac('sha256', process.env.JWT_SECRET as string).update(value).digest('hex');
}
function wrongCode(code: string): string {
  return code === '000000' ? '111111' : '000000';
}
function seed(overrides: Record<string, unknown> = {}) {
  return {
    users: [{ _id: 'u_parent', id: 'u_parent', openid: 'openid_1', ...overrides }],
    memberships: [{
      _id: 'm_parent', id: 'm_parent', orgId: 'org_A', userId: 'u_parent',
      role: 'parent', status: 'active', classIds: [], childIds: ['child_a'],
    }],
    auditLogs: [],
    verificationCodes: [],
  };
}
function parentCtx() {
  return H.ctxOf(H.makeToken({
    orgId: 'org_A', role: 'parent', sub: 'u_parent', childIdScope: ['child_a'],
  }));
}
async function expectAppError(fn: () => Promise<unknown>, code: string, status: number): Promise<void> {
  try {
    await fn();
    H.assert.fail(`expected ${code} but call succeeded`);
  } catch (e) {
    H.assert(e instanceof H.AppError, `expected AppError, got ${(e as Error).constructor.name}`);
    H.assert.strictEqual(e.code, code, `expected ${code}, got ${e.code}`);
    H.assert.strictEqual(e.status, status, `expected status ${status}, got ${e.status}`);
  }
}
function clearAdapters(): void {
  delete g.__sendSmsCode;
  delete g.__sendEmailCode;
  delete g.__resolveUser;
  captured.sms = captured.email = '';
}
/** mock 在出站时抓第二个参数（验证码明文只经适配器出域，sendCode 响应不回显）。 */
function mockSenders(): void {
  g.__sendSmsCode = async (_target: string, code: string) => { captured.sms = code; };
  g.__sendEmailCode = async (_target: string, code: string) => { captured.email = code; };
}

// 防止用例间的 mock 残留污染 otp.spec.ts 的"适配器缺失 503"用例。
afterEach(clearAdapters);

test('微信登录未绑定 → needBinding=true + bindingMethods，登录不被拒绝', async () => {
  clearAdapters();
  g.__resolveUser = async () => ({ id: 'u_parent' });
  const db = H.createMemoryDb(seed());
  const res = await loginSvc.login(db, { channel: 'wechat', code: 'wx_code', orgId: 'org_A' });
  H.assert.strictEqual(res.needBinding, true);
  H.assert.deepEqual(res.bindingMethods, ['phone', 'email']);
  H.assert.ok(typeof res.token === 'string' && res.token.length > 0);
});

test('手机号通道登录 → needBinding=false，且不带 bindingMethods', async () => {
  clearAdapters();
  g.__resolveUser = async () => ({ id: 'u_parent' });
  const db = H.createMemoryDb(seed()); // 故意不写 phone_verified_at
  const res = await loginSvc.login(db, {
    channel: 'phone', phone: '13800138000', otp: '123456', orgId: 'org_A',
  });
  H.assert.strictEqual(res.needBinding, false);
  H.assert.ok(!('bindingMethods' in res));
});

test('bindingStatus：只看本人状态，任一联系方式已验即 needBinding=false', async () => {
  clearAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  H.assert.deepEqual(await binding.bindingStatus(db, ctx), {
    needBinding: true, phoneBound: false, emailBound: false, methods: ['phone', 'email'],
  });
  await db.collection('users').doc('u_parent').update({ email_verified_at: '2026-12-01T00:00:00.000Z' });
  H.assert.deepEqual(await binding.bindingStatus(db, ctx), {
    needBinding: false, phoneBound: false, emailBound: true, methods: ['phone', 'email'],
  });
});

test('绑定手机号成功：HMAC 摘要落库，明文不进审计与响应', async () => {
  clearAdapters();
  mockSenders();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'phone', '13800138000');
  H.assert.match(captured.sms, /^\d{6}$/);
  const res = await binding.bindPhone(db, ctx, { phone: '13800138000', otp: captured.sms });
  H.assert.deepEqual(res, { needBinding: false, bound: 'phone' });

  const user = (await db.collection('users').doc('u_parent').get()).data as Record<string, unknown>;
  H.assert.strictEqual(user.phone_hash, hashOf('13800138000'));
  H.assert.notStrictEqual(user.phone_hash, '13800138000');
  H.assert.strictEqual(String(user.phone_hash).length, 64);
  H.assert.match(String(user.phone_verified_at), /^\d{4}-\d{2}-\d{2}T/);
  H.assert.strictEqual((await binding.bindingStatus(db, ctx)).needBinding, false);

  const logs = (await db.collection('auditLogs').get()).data as Record<string, unknown>[];
  H.assert.strictEqual(logs.length, 2); // 发码 + 绑定各一条
  H.assert.ok(logs.some(l => l.action === 'bind_phone'));
  H.assert.ok(logs.some(l => l.action === 'send_binding_code'));
  const sendLog = logs.find(l => l.action === 'send_binding_code');
  H.assert.deepEqual(sendLog?.target, { channel: 'phone' }); // 不记 target 明文/验证码
  const dumped = JSON.stringify(logs) + JSON.stringify(res);
  H.assert.ok(!dumped.includes('13800138000'), '明文手机号不得出现在审计或响应');
  H.assert.ok(!dumped.includes(captured.sms), '验证码不得出现在审计或响应');
  H.assert.ok(!dumped.includes(hashOf('13800138000')), '摘要也不得出现在审计或响应');
});

test('绑定邮箱成功：trim + 小写归一化，摘要与审计均不含明文', async () => {
  clearAdapters();
  mockSenders();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'email', 'parent@example.com');
  const code = captured.email;
  const res = await binding.bindEmail(db, ctx, {
    email: ' Parent@Example.COM ', code,
  });
  H.assert.deepEqual(res, { needBinding: false, bound: 'email' });

  const user = (await db.collection('users').doc('u_parent').get()).data as Record<string, unknown>;
  H.assert.strictEqual(user.email, 'parent@example.com');
  H.assert.strictEqual(user.email_hash, hashOf('parent@example.com'));
  H.assert.notStrictEqual(user.email_hash, 'parent@example.com');
  const logs = (await db.collection('auditLogs').get()).data as Record<string, unknown>[];
  H.assert.ok(logs.some(l => l.action === 'bind_email'));
  const sendLog = logs.find(l => l.action === 'send_binding_code');
  H.assert.deepEqual(sendLog?.target, { channel: 'email' });
  const dumped = JSON.stringify(logs) + JSON.stringify(res);
  H.assert.ok(!dumped.includes('parent@example.com'));
  H.assert.ok(!dumped.includes(' Parent@Example.COM '));
  H.assert.ok(!dumped.includes(code));
  H.assert.ok(!dumped.includes(hashOf('parent@example.com')));
});

test('重复绑定他人手机号/邮箱 → CONTACT_ALREADY_BOUND 409，本人文档不变', async () => {
  clearAdapters();
  mockSenders();
  const data = seed();
  data.users.push({
    _id: 'u_other', id: 'u_other',
    phone_hash: hashOf('13800138000'), email_hash: hashOf('taken@example.com'),
  });
  const db = H.createMemoryDb(data);
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'phone', '13800138000');
  const phoneCode = captured.sms;
  await otp.sendCode(db, ctx, 'email', 'taken@example.com');
  const emailCode = captured.email;
  await expectAppError(
    () => binding.bindPhone(db, ctx, { phone: '13800138000', otp: phoneCode }),
    H.Code.CONTACT_ALREADY_BOUND, 409,
  );
  await expectAppError(
    () => binding.bindEmail(db, ctx, { email: 'taken@example.com', code: emailCode }),
    H.Code.CONTACT_ALREADY_BOUND, 409,
  );
  const own = (await db.collection('users').doc('u_parent').get()).data as Record<string, unknown>;
  H.assert.strictEqual(own.phone_verified_at, undefined);
  H.assert.strictEqual(own.email_verified_at, undefined);
});

test('验证码服务不可用（发码阶段适配器缺失/抛错）→ DEPENDENCY_UNAVAILABLE 503', async () => {
  clearAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await expectAppError(
    () => otp.sendCode(db, ctx, 'phone', '13800138000'), H.Code.DEPENDENCY_UNAVAILABLE, 503,
  );
  g.__sendEmailCode = () => { throw new Error('upstream down'); };
  await expectAppError(
    () => otp.sendCode(db, ctx, 'email', 'parent@example.com'), H.Code.DEPENDENCY_UNAVAILABLE, 503,
  );
  const own = (await db.collection('users').doc('u_parent').get()).data as Record<string, unknown>;
  H.assert.strictEqual(own.phone_hash, undefined);
  H.assert.strictEqual(own.email_hash, undefined);
  H.assert.strictEqual((await db.collection('auditLogs').get()).data.length, 0);
});

test('验证码错误 → VERIFY_FAILED 403，不写 users 与绑定审计', async () => {
  clearAdapters();
  mockSenders();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'phone', '13800138000');
  const phoneBad = wrongCode(captured.sms);
  await otp.sendCode(db, ctx, 'email', 'parent@example.com');
  const emailBad = wrongCode(captured.email);
  await expectAppError(
    () => binding.bindPhone(db, ctx, { phone: '13800138000', otp: phoneBad }),
    H.Code.VERIFY_FAILED, 403,
  );
  await expectAppError(
    () => binding.bindEmail(db, ctx, { email: 'parent@example.com', code: emailBad }),
    H.Code.VERIFY_FAILED, 403,
  );
  const own = (await db.collection('users').doc('u_parent').get()).data as Record<string, unknown>;
  H.assert.strictEqual(own.phone_hash, undefined);
  H.assert.strictEqual(own.email_hash, undefined);
  const logs = (await db.collection('auditLogs').get()).data as Record<string, unknown>[];
  H.assert.ok(!logs.some(l => l.action === 'bind_phone' || l.action === 'bind_email'));
});

test('pin:readonly 令牌调用三个绑定端点 → PIN_TOKEN_CANNOT_SWITCH 403', async () => {
  clearAdapters();
  const db = H.createMemoryDb(seed());
  const pin = H.pinCtx();
  await expectAppError(() => binding.bindingStatus(db, pin), H.Code.PIN_TOKEN_CANNOT_SWITCH, 403);
  await expectAppError(
    () => binding.bindPhone(db, pin, { phone: '13800138000', otp: '123456' }),
    H.Code.PIN_TOKEN_CANNOT_SWITCH, 403,
  );
  await expectAppError(
    () => binding.bindEmail(db, pin, { email: 'parent@example.com', code: '654321' }),
    H.Code.PIN_TOKEN_CANNOT_SWITCH, 403,
  );
});

test('非法入参 → INVALID_ARGUMENT 400', async () => {
  clearAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await expectAppError(
    () => binding.bindPhone(db, ctx, { phone: '12345', otp: '123456' }),
    H.Code.INVALID_ARGUMENT, 400,
  );
  await expectAppError(
    () => binding.bindEmail(db, ctx, { email: 'not-an-email', code: '654321' }),
    H.Code.INVALID_ARGUMENT, 400,
  );
});
