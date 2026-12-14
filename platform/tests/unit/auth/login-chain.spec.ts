/**
 * 登录链路单测：登录发码 scene 隔离 + 生产 resolveUser + 服务端 orgId 解析 + JWT 权威
 * 零真实短信/请求：只走内存 DbAdapter 与 globalThis 注入的 mock 适配器。
 * 跑法：cd platform && JWT_SECRET=test-only-secret node --experimental-strip-types --test tests/unit/auth/*.spec.ts
 */
import { test, beforeEach, afterEach } from 'node:test';
import { createHmac } from 'node:crypto';

process.env.JWT_SECRET ??= 'test-only-secret';
const H = await import('../../integration/helpers.ts');
const otp = await import('../../../server/functions/auth/otp-code.ts');
const loginSvc = await import('../../../server/functions/auth/login.ts');
const binding = await import('../../../server/functions/auth/binding.ts');

const g = globalThis as unknown as Record<string, unknown>;
const PHONE = '13800138000';
let sentCode = '', sentTo = '';

const digest = (v: string) => createHmac('sha256', process.env.JWT_SECRET as string).update(v).digest('hex');
const wrong = (c: string) => (c === '000000' ? '111111' : '000000');
const mockSms = () => {
  g.__sendSmsCode = async (t: string, c: string) => { sentTo = t; sentCode = c; };
};
const ctx = () => H.ctxOf(H.makeToken({
  orgId: 'org_A', role: 'parent', sub: 'u_parent', childIdScope: ['child_a'],
}));
function seed() {
  return {
    users: [{ _id: 'u_parent', id: 'u_parent', phone_hash: digest(PHONE) }],
    memberships: [
      { _id: 'm_parent', orgId: 'org_A', userId: 'u_parent', role: 'parent', status: 'active', classIds: [], childIds: ['child_a'] },
    ],
    parentChild: [{ _id: 'pc_1', orgId: 'org_A', parentUserId: 'u_parent', childId: 'child_a' }],
    verificationCodes: [], auditLogs: [],
  };
}
type DB = ReturnType<typeof H.createMemoryDb>;
const codes = async (db: DB) => (await db.collection('verificationCodes').get()).data as Record<string, unknown>[];
const audits = async (db: DB) => (await db.collection('auditLogs').get()).data as Record<string, unknown>[];

async function expectCode(fn: () => Promise<unknown>, code: string, status: number): Promise<void> {
  try {
    await fn();
    H.assert.fail(`expected ${code} but call succeeded`);
  } catch (e) {
    H.assert(e instanceof H.AppError, `expected AppError, got ${(e as Error).constructor.name}`);
    H.assert.strictEqual(e.code, code);
    H.assert.strictEqual(e.status, status);
  }
}
function claimsOf(token: string): Record<string, unknown> {
  const body = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(Buffer.from(body, 'base64').toString('utf8')) as Record<string, unknown>;
}

beforeEach(() => {
  delete g.__sendSmsCode;
  delete g.__resolveUser;
  sentCode = sentTo = '';
});
afterEach(() => {
  delete g.__sendSmsCode;
  delete g.__resolveUser;
});

test('登录发码：返回脱敏目标，scene=login 落库；码/手机号明文不入库不进审计', async () => {
  mockSms();
  const db = H.createMemoryDb(seed());
  const res = await otp.sendLoginCode(db, PHONE);
  H.assert.deepEqual(res, { sent: true, channel: 'phone', maskedTarget: '138****8000' });
  H.assert.strictEqual(sentTo, PHONE);
  H.assert.match(sentCode, /^\d{6}$/);
  const rows = await codes(db);
  H.assert.strictEqual(rows.length, 1);
  H.assert.strictEqual(rows[0].scene, 'login');
  H.assert.strictEqual(rows[0].userId, '');
  H.assert.strictEqual(rows[0].targetHash, digest(PHONE)); // 摘要按契约落库，明文不落
  const log = (await audits(db))[0];
  H.assert.strictEqual(log.action, 'send_login_code');
  H.assert.strictEqual(log.scene, 'login');
  H.assert.strictEqual(log.maskedTarget, '138****8000');
  const stored = JSON.stringify(rows) + JSON.stringify(res);
  const logged = JSON.stringify(log) + JSON.stringify(res);
  for (const secret of [PHONE, sentCode]) H.assert.ok(!stored.includes(secret), `库/响应泄漏 ${secret}`);
  for (const secret of [PHONE, sentCode, digest(PHONE)]) H.assert.ok(!logged.includes(secret), `审计泄漏 ${secret}`);
});

test('登录发码 60s 内重发 → 429 RATE_LIMITED，旧码不刷新且仍可用', async () => {
  mockSms();
  const db = H.createMemoryDb(seed());
  await otp.sendLoginCode(db, PHONE);
  const first = sentCode;
  await expectCode(() => otp.sendLoginCode(db, PHONE), H.Code.RATE_LIMITED, 429);
  H.assert.strictEqual(sentCode, first);
  H.assert.strictEqual((await codes(db)).length, 1);
  await otp.consumeLoginCode(db, PHONE, first); // 429 不动旧码
});

test('登录码错码第 1–4 次 VERIFY_FAILED，第 5 次 VERIFY_LOCKED', async () => {
  mockSms();
  const db = H.createMemoryDb(seed());
  await otp.sendLoginCode(db, PHONE);
  for (let i = 1; i <= 4; i++) {
    await expectCode(() => otp.consumeLoginCode(db, PHONE, wrong(sentCode)), H.Code.VERIFY_FAILED, 403);
    H.assert.strictEqual((await codes(db))[0].attempts, i);
  }
  await expectCode(() => otp.consumeLoginCode(db, PHONE, wrong(sentCode)), H.Code.VERIFY_LOCKED, 403);
  await expectCode(() => otp.consumeLoginCode(db, PHONE, sentCode), H.Code.VERIFY_LOCKED, 403);
});

test('登录码一次性消费，重复提交 → VERIFY_FAILED', async () => {
  mockSms();
  const db = H.createMemoryDb(seed());
  await otp.sendLoginCode(db, PHONE);
  await otp.consumeLoginCode(db, PHONE, sentCode);
  H.assert.ok(typeof (await codes(db))[0].consumedAt === 'string');
  await expectCode(() => otp.consumeLoginCode(db, PHONE, sentCode), H.Code.VERIFY_FAILED, 403);
});

test('scene 隔离：登录验证码不能用于绑定', async () => {
  mockSms();
  const db = H.createMemoryDb(seed());
  await otp.sendLoginCode(db, PHONE);
  await expectCode(
    () => binding.bindPhone(db, ctx(), { phone: PHONE, otp: sentCode }), H.Code.VERIFY_FAILED, 403,
  );
  const user = (await db.collection('users').doc('u_parent').get()).data as Record<string, unknown>;
  H.assert.strictEqual(user.phone_verified_at, undefined);
  H.assert.strictEqual((await codes(db))[0].consumedAt, null);
});

test('scene 隔离：绑定验证码不能用于登录（含 login 生产链路）', async () => {
  mockSms();
  const db = H.createMemoryDb(seed());
  await otp.sendCode(db, ctx(), 'phone', PHONE);
  const bindingCode = sentCode;
  await expectCode(() => otp.consumeLoginCode(db, PHONE, bindingCode), H.Code.VERIFY_FAILED, 403);
  await expectCode(
    () => loginSvc.login(db, { channel: 'phone', phone: PHONE, otp: bindingCode }), H.Code.VERIFY_FAILED, 403,
  );
  H.assert.strictEqual((await codes(db))[0].consumedAt, null);
});

test('orgId 缺省：按 memberships 解析唯一 active org，claims.orgId 取服务端值', async () => {
  mockSms();
  const db = H.createMemoryDb(seed());
  await otp.sendLoginCode(db, PHONE);
  const res = await loginSvc.login(db, { channel: 'phone', phone: PHONE, otp: sentCode, client: 'desktop' });
  const claims = claimsOf(res.token);
  H.assert.strictEqual(claims.orgId, 'org_A');
  H.assert.strictEqual(claims.client, 'desktop');
  H.assert.strictEqual(res.needBinding, false);
  H.assert.ok(!('bindingMethods' in res));
  H.assert.deepEqual(res.identities.map((i: { role: string }) => i.role), ['parent']);
  H.assert.strictEqual(res.policy.retryLimit, 5);
  H.assert.ok(typeof (await codes(db))[0].consumedAt === 'string');
});

test('orgId 跨园被拒 FORBIDDEN_ROLE；多 org 未指定 → INVALID_ARGUMENT', async () => {
  mockSms();
  const db = H.createMemoryDb(seed());
  await otp.sendLoginCode(db, PHONE);
  await expectCode(
    () => loginSvc.login(db, { channel: 'phone', phone: PHONE, otp: sentCode, orgId: 'org_B' }),
    H.Code.FORBIDDEN_ROLE, 403,
  );

  const multi = seed();
  multi.memberships.push({
    _id: 'm_b', orgId: 'org_B', userId: 'u_parent', role: 'teacher', status: 'active', classIds: ['cls_b'],
  });
  const db2 = H.createMemoryDb(multi);
  await otp.sendLoginCode(db2, PHONE);
  await expectCode(
    () => loginSvc.login(db2, { channel: 'phone', phone: PHONE, otp: sentCode }), H.Code.INVALID_ARGUMENT, 400,
  );
  await otp.sendLoginCode(db2, PHONE);
  const res = await loginSvc.login(db2, { channel: 'phone', phone: PHONE, otp: sentCode, orgId: 'org_B' });
  H.assert.strictEqual(claimsOf(res.token).orgId, 'org_B');
});

test('微信通道未注入 __resolveUser → DEPENDENCY_UNAVAILABLE 503（fail-closed）', async () => {
  const db = H.createMemoryDb(seed());
  await expectCode(
    () => loginSvc.login(db, { channel: 'wechat', code: 'wx_code', orgId: 'org_A' }),
    H.Code.DEPENDENCY_UNAVAILABLE, 503,
  );
});

test('JWT claims 权威：primary 取最高身份、归属正确，响应与令牌无明文/已验证布尔', async () => {
  mockSms();
  const multi = seed();
  multi.memberships.push({
    _id: 'm_teacher', orgId: 'org_A', userId: 'u_parent', role: 'teacher', status: 'active', classIds: ['cls_a'],
  });
  const db = H.createMemoryDb(multi);
  await otp.sendLoginCode(db, PHONE);
  const res = await loginSvc.login(db, { channel: 'phone', phone: PHONE, otp: sentCode });
  const claims = claimsOf(res.token);
  H.assert.strictEqual(claims.sub, 'u_parent');
  H.assert.strictEqual(claims.orgId, 'org_A');
  H.assert.strictEqual(claims.role, 'teacher');
  H.assert.strictEqual(claims.scope, 'identity');
  H.assert.deepEqual(claims.classIdScope, ['cls_a']);
  H.assert.deepEqual(claims.childIdScope, ['child_a']);
  H.assert.strictEqual(claims.tokenVersion, 1);
  H.assert.strictEqual(claims.membershipRef, 'm_teacher');
  H.assert.ok(typeof claims.iat === 'number' && typeof claims.exp === 'number' && typeof claims.jti === 'string');
  const dumped = JSON.stringify(claims) + JSON.stringify(res);
  H.assert.ok(!dumped.includes(PHONE) && !dumped.includes(sentCode), '令牌/响应不得带手机号或验证码');
  H.assert.ok(!('roleVerified' in res) && !('verified' in claims), '不得下发已验证角色布尔');
});

test('码正确但手机号无用户 → UNAUTHORIZED；发码适配器缺失 → 503 且不留码', async () => {
  mockSms();
  const anonymous = seed();
  anonymous.users = [{ _id: 'u_other', id: 'u_other' }];
  const db = H.createMemoryDb(anonymous);
  await otp.sendLoginCode(db, PHONE);
  await expectCode(
    () => loginSvc.login(db, { channel: 'phone', phone: PHONE, otp: sentCode }), H.Code.UNAUTHORIZED, 401,
  );

  delete g.__sendSmsCode;
  const db2 = H.createMemoryDb(seed());
  await expectCode(() => otp.sendLoginCode(db2, PHONE), H.Code.DEPENDENCY_UNAVAILABLE, 503);
  H.assert.strictEqual((await codes(db2)).length, 0);
});
