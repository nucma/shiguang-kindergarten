/**
 * 验证码生命周期单测（内存 DbAdapter + mock 出站适配器，绝不调用腾讯云）
 * 跑法：cd platform && JWT_SECRET=test-only-secret node --experimental-strip-types --test tests/unit/auth/*.spec.ts
 */
import { test, beforeEach, afterEach } from 'node:test';

process.env.JWT_SECRET ??= 'test-only-secret';
const H = await import('../../integration/helpers.ts');
const otp = await import('../../../server/functions/auth/otp-code.ts');
const binding = await import('../../../server/functions/auth/binding.ts');

type Stored = Record<string, unknown>;
const g = globalThis as unknown as Record<string, unknown>;
let smsCode = '', smsTarget = '', emailCode = '', emailTarget = '';

beforeEach(() => {
  smsCode = smsTarget = emailCode = emailTarget = '';
  delete g.__sendSmsCode;
  delete g.__sendEmailCode;
});
afterEach(() => {
  delete g.__sendSmsCode;
  delete g.__sendEmailCode;
});

function captureAdapters(): void {
  g.__sendSmsCode = (t: string, c: string) => { smsTarget = t; smsCode = c; };
  g.__sendEmailCode = (t: string, c: string) => { emailTarget = t; emailCode = c; };
}
function wrongCode(code: string): string {
  // 生成的验证码随机，固定错码有 1e-6 概率撞上真码——按真码动态取反。
  return code === '000000' ? '111111' : '000000';
}
function seed(): Record<string, Stored[]> {
  return { users: [{ _id: 'u_parent', id: 'u_parent', orgId: 'org_A' }], verificationCodes: [], auditLogs: [] };
}
function parentCtx() {
  return H.ctxOf(H.makeToken({ orgId: 'org_A', role: 'parent', sub: 'u_parent', childIdScope: ['child_a'] }));
}
async function expectCodeStatus(fn: () => Promise<unknown>, code: string, status: number): Promise<void> {
  try {
    await fn();
    H.assert.fail(`expected ${code} but call succeeded`);
  } catch (e) {
    H.assert(e instanceof H.AppError, `expected AppError, got ${(e as Error).constructor.name}`);
    H.assert.strictEqual(e.code, code, `expected ${code}, got ${e.code}`);
    H.assert.strictEqual(e.status, status, `expected ${status}, got ${e.status}`);
  }
}
function codes(db: ReturnType<typeof H.createMemoryDb>): Promise<{ data: Stored[] }> {
  return db.collection('verificationCodes').get() as Promise<{ data: Stored[] }>;
}

test('发送成功：返回脱敏 target，验证码与明文 target 不落库、不进审计', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  const sms = await otp.sendCode(db, ctx, 'phone', '13800138000');
  H.assert.deepEqual(sms, { sent: true, channel: 'phone', maskedTarget: '138****8000' });
  H.assert.match(smsCode, /^\d{6}$/);
  H.assert.strictEqual(smsTarget, '13800138000');

  const mail = await otp.sendCode(db, ctx, 'email', ' Parent@Example.COM ');
  H.assert.deepEqual(mail, { sent: true, channel: 'email', maskedTarget: 'p***@example.com' });
  H.assert.strictEqual(emailTarget, 'parent@example.com');

  const rows = (await codes(db)).data;
  H.assert.strictEqual(rows.length, 2);
  H.assert.strictEqual(rows[0].attempts, 0);
  H.assert.ok(rows[0].consumedAt === null);
  const dumped = JSON.stringify(rows) + JSON.stringify((await db.collection('auditLogs').get()).data);
  for (const secret of [smsCode, emailCode, '13800138000', 'Parent@Example.COM', 'parent@example.com']) {
    H.assert.ok(!dumped.includes(secret), `明文/验证码泄漏: ${secret}`);
  }
});

test('60s 内同 userId+channel+target 重发 → RATE_LIMITED 429', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'phone', '13800138000');
  await expectCodeStatus(() => otp.sendCode(db, ctx, 'phone', '13800138000'), H.Code.RATE_LIMITED, 429);
  H.assert.strictEqual((await codes(db)).data.length, 1);
  // §8A.1-3：429 不覆盖/刷新旧码，原验证码仍可成功校验。
  await otp.consumeCode(db, ctx, 'phone', '13800138000', smsCode);
  H.assert.ok(typeof (await codes(db)).data[0].consumedAt === 'string');
});

test('格式非法（手机号/邮箱/通道）→ INVALID_ARGUMENT 400', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await expectCodeStatus(() => otp.sendCode(db, ctx, 'phone', '12345'), H.Code.INVALID_ARGUMENT, 400);
  await expectCodeStatus(() => otp.sendCode(db, ctx, 'email', 'not-an-email'), H.Code.INVALID_ARGUMENT, 400);
  await expectCodeStatus(() => otp.sendCode(db, ctx, 'phone', 'a'.repeat(255)), H.Code.INVALID_ARGUMENT, 400);
  H.assert.strictEqual((await codes(db)).data.length, 0);
});

test('适配器缺失或抛错 → DEPENDENCY_UNAVAILABLE 503，且不留有效记录', async () => {
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await expectCodeStatus(
    () => otp.sendCode(db, ctx, 'phone', '13800138000'), H.Code.DEPENDENCY_UNAVAILABLE, 503,
  );
  H.assert.strictEqual((await codes(db)).data.length, 0);

  g.__sendEmailCode = () => { throw new Error('upstream down'); };
  await expectCodeStatus(
    () => otp.sendCode(db, ctx, 'email', 'parent@example.com'), H.Code.DEPENDENCY_UNAVAILABLE, 503,
  );
  H.assert.strictEqual((await codes(db)).data.length, 0);
});

test('校验成功一次性消费；重复消费 → VERIFY_FAILED', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'phone', '13800138000');
  await otp.consumeCode(db, ctx, 'phone', '13800138000', smsCode);
  const row = (await codes(db)).data[0];
  H.assert.ok(typeof row.consumedAt === 'string');
  await expectCodeStatus(
    () => otp.consumeCode(db, ctx, 'phone', '13800138000', smsCode), H.Code.VERIFY_FAILED, 403,
  );
});

test('第 1–4 次错码 VERIFY_FAILED，第 5 次失败即 VERIFY_LOCKED，锁定后正确码也不可用', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'email', 'parent@example.com');
  for (let i = 1; i <= 4; i++) {
    await expectCodeStatus(
      () => otp.consumeCode(db, ctx, 'email', 'parent@example.com', wrongCode(emailCode)), H.Code.VERIFY_FAILED, 403,
    );
    H.assert.strictEqual((await codes(db)).data[0].attempts, i);
  }
  await expectCodeStatus(
    () => otp.consumeCode(db, ctx, 'email', 'parent@example.com', wrongCode(emailCode)), H.Code.VERIFY_LOCKED, 403,
  );
  H.assert.strictEqual((await codes(db)).data[0].attempts, 5);
  // 已锁定即不可复用：即便给出正确验证码也仍是 VERIFY_LOCKED。
  await expectCodeStatus(
    () => otp.consumeCode(db, ctx, 'email', 'parent@example.com', emailCode), H.Code.VERIFY_LOCKED, 403,
  );
});

test('过期码拒绝：正确验证码过期后 → VERIFY_FAILED', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'phone', '13800138000');
  const row = (await codes(db)).data[0];
  await db.collection('verificationCodes').doc(String(row._id)).update({
    expiresAt: new Date(Date.now() - 1000).toISOString(),
  });
  await expectCodeStatus(
    () => otp.consumeCode(db, ctx, 'phone', '13800138000', smsCode), H.Code.VERIFY_FAILED, 403,
  );
});

test('target 不匹配拒绝：发到 A 的码不能用在 B 上', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'phone', '13800138000');
  await expectCodeStatus(
    () => otp.consumeCode(db, ctx, 'phone', '13900139000', smsCode), H.Code.VERIFY_FAILED, 403,
  );
});

test('pin:readonly 令牌发码与绑定均 → PIN_TOKEN_CANNOT_SWITCH 403', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const pin = H.pinCtx();
  await expectCodeStatus(
    () => otp.sendCode(db, pin, 'phone', '13800138000'), H.Code.PIN_TOKEN_CANNOT_SWITCH, 403,
  );
  await expectCodeStatus(
    () => binding.bindPhone(db, pin, { phone: '13800138000', otp: '123456' }),
    H.Code.PIN_TOKEN_CANNOT_SWITCH, 403,
  );
  await expectCodeStatus(
    () => binding.bindEmail(db, pin, { email: 'parent@example.com', code: '654321' }),
    H.Code.PIN_TOKEN_CANNOT_SWITCH, 403,
  );
  H.assert.strictEqual((await codes(db)).data.length, 0);
});

test('端到端：发码 → consumeCode 驱动的绑定成功，plaintext 不进审计', async () => {
  captureAdapters();
  const db = H.createMemoryDb(seed());
  const ctx = parentCtx();
  await otp.sendCode(db, ctx, 'phone', '13800138000');
  const res = await binding.bindPhone(db, ctx, { phone: '13800138000', otp: smsCode });
  H.assert.deepEqual(res, { needBinding: false, bound: 'phone' });
  const user = (await db.collection('users').doc('u_parent').get()).data as Stored;
  H.assert.ok(typeof user.phone_hash === 'string' && (user.phone_hash as string).length === 64);
  const dumped = JSON.stringify((await db.collection('auditLogs').get()).data);
  H.assert.ok(!dumped.includes('13800138000') && !dumped.includes(smsCode));
});
