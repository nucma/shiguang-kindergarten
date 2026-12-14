/**
 * visibility.spec.ts · 强制过滤与配置写端点（零依赖）。
 * 运行：node --experimental-strip-types tests/security/visibility.spec.ts
 * 覆盖：锁定/红线拒绝+审计、关模块404、脱敏、watch闸门、pin拒绝、双向覆盖、多娃perChild。
 */
import assert from 'assert';
import type { TokenClaims } from '../../server/functions/_lib/context.ts';
import type { DbAdapter } from '../../server/functions/_lib/repo.ts';
import type { Stored } from './memory-db.ts';
process.env.JWT_SECRET ??= 'test-only-secret-do-not-use-in-prod';
const { signToken } = await import('../../server/functions/_lib/context.ts');
const { Code } = await import('../../server/functions/_lib/errors.ts');
const { createMemoryDb } = await import('./memory-db.ts');
const { createMain: visibilityMain } = await import('../../server/functions/visibility/index.ts');
const { createMain: parentMain } = await import('../../server/functions/parent/index.ts');
const { resolveVisibility, visibilityVersion, DEFAULT_LOCKS } = await import('../../server/functions/_lib/visibility.ts');
const { visibilityVersion: coreVersion } = await import('../../packages/core/src/visibility.ts');
const NOW = Math.floor(Date.now() / 1000);
const AT = '2026-12-01T08:00:00Z';
const DATE = '2026-12-01';
const ORG_CONFIG = {
  flower: true, attendance: true, duty: true, daily: true,
  care: false, observation: false,
};
function token(o: Partial<TokenClaims> & { orgId: string; role: TokenClaims['role'] }): string {
  const claims: TokenClaims = {
    sub: o.sub ?? 'u_test', orgId: o.orgId, role: o.role,
    scope: o.scope ?? 'identity', classIdScope: o.classIdScope ?? [],
    childIdScope: o.childIdScope ?? [], tokenVersion: 1,
    client: 'web-parent', iat: NOW, exp: NOW + 600, jti: 'j_vis',
  };
  return signToken(claims);
}
const TEACHER = token({ orgId: 'org_A', role: 'teacher', classIdScope: ['cls_a'], sub: 'u_teacher' });
const PRINCIPAL = token({ orgId: 'org_A', role: 'principal', sub: 'u_principal' });
const PARENT = token({
  orgId: 'org_A', role: 'parent', childIdScope: ['ch_a', 'ch_b'], sub: 'u_parent',
});
const PIN = token({
  orgId: 'org_A', role: 'parent', scope: 'pin:readonly',
  childIdScope: ['ch_a'], sub: 'pin:ch_a',
});
function seed(): Record<string, Stored[]> {
  return {
    classes: [
      { _id: 'cls_a', id: 'cls_a', orgId: 'org_A', classId: 'cls_a' },
      { _id: 'cls_b', id: 'cls_b', orgId: 'org_A', classId: 'cls_b' },
    ],
    children: [
      { _id: 'ch_a', id: 'ch_a', childId: 'ch_a', orgId: 'org_A', classId: 'cls_a', active: true },
      { _id: 'ch_b', id: 'ch_b', childId: 'ch_b', orgId: 'org_A', classId: 'cls_b', active: true },
    ],
    parentChild: [
      { _id: 'pc_a', orgId: 'org_A', parentUserId: 'u_parent', childId: 'ch_a' },
      { _id: 'pc_b', orgId: 'org_A', parentUserId: 'u_parent', childId: 'ch_b' }],
    organizations: [
      {
        _id: 'org_A', orgId: 'org_A', name: '测试园',
        parentVisibilityDefault: {
          version: 1,
          defaults: {
            ...ORG_CONFIG, healthTemp: false, medicineDetail: false,
            absenceReason: false, observationPhoto: false,
          },
          locks: { ...DEFAULT_LOCKS }, updatedBy: 'seed', updatedAt: AT,
        },
      },
    ],
    configs: [
      {
        _id: 'cfg_a', orgId: 'org_A', classId: 'cls_a',
        parentVisibility: { version: 1, values: { care: true }, updatedBy: 'seed', updatedAt: AT },
      },
      {
        _id: 'cfg_b', orgId: 'org_A', classId: 'cls_b',
        parentVisibility: { version: 2, values: { observation: true }, updatedBy: 'seed', updatedAt: AT },
      },
    ],
    attendance: [
      {
        _id: 'att_1', id: 'att_1', orgId: 'org_A', classId: 'cls_a', childId: 'ch_a',
        date: DATE, status: 'present', method: 'teacher', temp: '38.5', throat: '红', note: '咳嗽',
      },
    ],
    care_health: [
      {
        _id: 'hl_1', id: 'hl_1', orgId: 'org_A', classId: 'cls_a', childId: 'ch_a',
        date: DATE, temp: '37.2', symptom: ['咳嗽'], disposition: '观察', note: '家长已知',
      },
    ],
    care_observations: [
      {
        _id: 'ob_1', id: 'ob_1', orgId: 'org_A', classId: 'cls_b', childId: 'ch_b',
        date: DATE, text: '今日表现好', tags: ['积极'], photoKey: 'secret-photo-key',
      },
    ],
    ledger: [
      { _id: 'l_1', id: 'l_1', orgId: 'org_A', classId: 'cls_a', childId: 'ch_a', delta: 2, void: false, at: AT },
    ],
  };
}

function setup() {
  const db: DbAdapter = createMemoryDb(seed());
  return { db, vis: visibilityMain(db), parent: parentMain(db) };
}
const code = (r: { body: { code: string | number } }) => String(r.body.code);
const data = <T>(r: { body: { data: unknown } }) => r.body.data as T;

async function countAudit(db: DbAdapter, action: string): Promise<number> {
  return (await db.collection('auditLogs').where({ orgId: 'org_A', action }).get()).data.length;
}
function hasNumber(v: unknown): boolean {
  if (typeof v === 'number') return true;
  if (Array.isArray(v)) return v.some(hasNumber);
  if (v && typeof v === 'object') return Object.values(v).some(hasNumber);
  return false;
}

async function run(): Promise<void> {
  // ① 班级强开锁定敏感项 → 403 + 审计；教师写 locks → 403 + 审计
  {
    const { db, vis } = setup();
    const res = await vis({
      method: 'POST', path: '/api/v1/visibility', token: TEACHER,
      body: { classId: 'cls_a', config: { healthTemp: true } },
    });
    assert.strictEqual(code(res), Code.FORBIDDEN_VISIBILITY_KEY, '锁定项不可被班级解锁');
    const pinLikeTeacher = await vis({
      method: 'POST', path: '/api/v1/visibility', token: TEACHER,
      body: { classId: 'cls_a', config: { flower: false }, locks: { healthTemp: false } },
    });
    assert.strictEqual(code(pinLikeTeacher), Code.FORBIDDEN_VISIBILITY_KEY, '教师不可写 locks');
    assert((await countAudit(db, 'visibility_key_denied')) >= 2, '两类拒绝都必须留审计');
  }

  // ② 红线写入 → 403 + 审计；模块键进 locks → 400
  {
    const { db, vis } = setup();
    const redline = await vis({
      method: 'POST', path: '/api/v1/visibility', token: PRINCIPAL,
      body: { config: { handovers: true } },
    });
    assert.strictEqual(code(redline), Code.FORBIDDEN_VISIBILITY_KEY, '红线项不可配置');
    assert((await countAudit(db, 'visibility_key_denied')) >= 1, '红线拒绝必须留审计');
    const moduleLock = await vis({
      method: 'POST', path: '/api/v1/visibility', token: PRINCIPAL,
      body: { config: { flower: false }, locks: { flower: true, healthTemp: true } },
    });
    assert.strictEqual(code(moduleLock), Code.INVALID_ARGUMENT, '模块本轮不可锁，应 400');
  }

  // ③ 家长读被关模块 → MODULE_NOT_VISIBLE(404)；开模块 → 200
  {
    const { parent } = setup();
    const closed = await parent({
      method: 'GET', path: '/api/v1/parent/care', token: PARENT, queryString: { childId: 'ch_b' },
    });
    assert.strictEqual(code(closed), Code.MODULE_NOT_VISIBLE, 'cls_b 的 care 关，应 404');
    const opened = await parent({
      method: 'GET', path: '/api/v1/parent/care', token: PARENT, queryString: { childId: 'ch_a' },
    });
    assert.strictEqual(code(opened), '0', 'cls_a 的 care 由班级打开，应 200');
  }

  // ④ 敏感项关：体温脱敏为「已晨检」，不含数值/症状/原始字段
  {
    const { parent } = setup();
    const res = await parent({
      method: 'GET', path: '/api/v1/parent/attendance', token: PARENT, queryString: { childId: 'ch_a' },
    });
    assert.strictEqual(code(res), '0', 'attendance 模块开，应 200');
    const items = data<{ items: Record<string, unknown>[] }>(res).items;
    assert.strictEqual(items.length, 1, '应返回本人孩子一条签到');
    assert.strictEqual(items[0].temp, undefined, '原始体温不得透出');
    assert.strictEqual(items[0].throat, undefined, '咽喉字段不得透出');
    assert.strictEqual(items[0].summary, '已晨检', '按台账返回摘要文案');
    assert.strictEqual(hasNumber(items), false, '脱敏响应不得含数值字段');
    assert(!JSON.stringify(res.body).includes('38.5'), '响应不得含原始体温');

    const care = await parent({
      method: 'GET', path: '/api/v1/parent/care', token: PARENT, queryString: { childId: 'ch_a' },
    });
    assert.strictEqual(care.body.code, 0, 'care 开着但敏感项关，仍应 200');
    const health = data<{ items: Record<string, unknown>[] }>(care).items[0];
    assert.deepStrictEqual(
      { temp: health.temp, symptom: health.symptom, summary: health.summary },
      { temp: undefined, symptom: undefined, summary: '已晨检' },
      'care_health 明细必须脱敏',
    );
  }

  // ⑤ watch 闸门：敏感项关时拒绝订阅，改走云函数读；无敏感字段模块可 watch
  {
    const { db, parent } = setup();
    const watchAtt = await parent({
      method: 'GET', path: '/api/v1/parent/attendance/watch', token: PARENT, queryString: { childId: 'ch_a' },
    });
    assert.strictEqual(code(watchAtt), Code.FORBIDDEN_VISIBILITY_KEY, 'healthTemp 关时 attendance 禁 watch');
    assert((await countAudit(db, 'visibility_key_denied')) >= 1, 'watch 拒绝必须留审计');
    const watchObs = await parent({
      method: 'GET', path: '/api/v1/parent/observation/watch', token: PARENT, queryString: { childId: 'ch_b' },
    });
    assert.strictEqual(code(watchObs), Code.FORBIDDEN_VISIBILITY_KEY, 'observationPhoto 关时禁 watch');
    const watchFlower = await parent({
      method: 'GET', path: '/api/v1/parent/flower/watch', token: PARENT, queryString: { childId: 'ch_a' },
    });
    assert.strictEqual(code(watchFlower), '0', '无敏感字段模块允许 watch');
  }

  // ⑥ pin 令牌写配置 → 403 + 审计
  {
    const { db, vis } = setup();
    const res = await vis({
      method: 'POST', path: '/api/v1/visibility', token: PIN,
      body: { classId: 'cls_a', config: { flower: false } },
    });
    assert.strictEqual(code(res), Code.FORBIDDEN_ROLE, '口令令牌不可写配置');
    assert((await countAudit(db, 'visibility_key_denied')) >= 1, '口令拒绝必须留审计');
  }

  // ⑦ 继承 + 双向覆盖 + 审计前后值 + 指纹稳定
  {
    const { db, vis } = setup();
    const before = await vis({ method: 'GET', path: '/api/v1/visibility', token: TEACHER, queryString: { classId: 'cls_a' } });
    const v0 = data<{
      config: Record<string, boolean>; fingerprint: string; orgVersion: number; classVersion: number;
    }>(before);
    assert.strictEqual(v0.config.flower, true, '班级未覆盖时继承园所默认');
    assert.strictEqual(v0.config.care, true, 'cls_a 已覆盖开启 care');
    assert.strictEqual(v0.config.healthTemp, false, '锁定敏感项恒取园所值');
    assert.strictEqual(v0.config.otherChildren, false, '红线恒 false');
    const again = await vis({ method: 'GET', path: '/api/v1/visibility', token: TEACHER, queryString: { classId: 'cls_a' } });
    assert.strictEqual(data<{ fingerprint: string }>(again).fingerprint, v0.fingerprint, '指纹必须稳定');

    // 班级开启园所默认关闭的模块：双向覆盖（SPEC T3/T8），不得被窄-only 拒绝。
    const widen = await vis({
      method: 'POST', path: '/api/v1/visibility', token: TEACHER,
      body: { classId: 'cls_a', config: { observation: true } },
    });
    assert.strictEqual(code(widen), '0', '班级可开启园所关闭的未锁定模块');
    const after = await vis({ method: 'GET', path: '/api/v1/visibility', token: TEACHER, queryString: { classId: 'cls_a' } });
    const v1 = data<{ config: Record<string, boolean>; fingerprint: string; version: number }>(after);
    assert.strictEqual(v1.config.observation, true, '双向覆盖应生效');
    assert.notStrictEqual(v1.fingerprint, v0.fingerprint, '版本递增后指纹必须变化');
    assert.strictEqual(v1.version, 2, '版本号应递增');
    const logs = (await db.collection('auditLogs').where({ orgId: 'org_A', action: 'visibility_change' }).get()).data;
    assert.strictEqual(logs.length, 1, '成功写必须留审计');
    const target = logs[0].target as { before: Record<string, boolean>; after: Record<string, boolean> };
    assert.strictEqual(target.before.observation, undefined, '审计须含变更前值');
    assert.strictEqual(target.after.observation, true, '审计须含变更后值');
    const notices = (await db.collection('parentVisibility').where({ orgId: 'org_A', classId: 'cls_a' }).get()).data;
    assert.strictEqual(notices.length, 1, '指纹通知行须与配置写同事务落地');
    assert.strictEqual(notices[0].visibilityVersion, data<{ fingerprint: string }>(widen).fingerprint, '通知行指纹一致');
    assert.strictEqual(notices[0].config, undefined, '通知行不得含配置明文');
    assert.strictEqual(notices[0].locked, undefined, '通知行不得含锁定集');

    const narrowed = await vis({
      method: 'POST', path: '/api/v1/visibility', token: TEACHER,
      body: { classId: 'cls_a', config: { flower: false } },
    });
    assert.strictEqual(code(narrowed), '0', '班级也可关闭已开模块');
    assert.strictEqual(visibilityVersion(3, 2), '3.2', '园所.班级版本指纹');
    assert.strictEqual(visibilityVersion(3, 2), coreVersion(3, 2), '服务端与 core 指纹算法一致');

    const byParentOff = resolveVisibility({ care: false, healthTemp: true }, null, { ...DEFAULT_LOCKS, healthTemp: false });
    assert.strictEqual(byParentOff.healthTemp, false, '父模块关时敏感项必须 false');
    const locked = resolveVisibility({ care: true, healthTemp: false }, { healthTemp: true }, DEFAULT_LOCKS);
    assert.strictEqual(locked.healthTemp, false, '锁定项取园所值，班级不可解锁');
  }

  // ⑧ 多娃 perChild：不同班一个开一个关；全局取交集；summary 跳过关模块
  {
    const { parent } = setup();
    const scope = await parent({ method: 'GET', path: '/api/v1/parent/scope', token: PARENT });
    assert.strictEqual(code(scope), '0', 'scope 端点必须可用');
    const s = data<{
      allowedChildIds: string[]; allowedKeys: string[];
      perChild: Record<string, { classId: string; allowedKeys: string[]; visibilityVersion: string }>;
    }>(scope);
    assert.deepStrictEqual(s.allowedChildIds, ['ch_a', 'ch_b'], '绑定集与令牌 scope 交集');
    assert(s.perChild.ch_a.allowedKeys.includes('care'), 'cls_a 的 care 开');
    assert(!s.perChild.ch_b.allowedKeys.includes('care'), 'cls_b 的 care 关');
    assert.notStrictEqual(s.perChild.ch_a.visibilityVersion, s.perChild.ch_b.visibilityVersion, '逐班指纹必须不同');
    assert(!s.allowedKeys.includes('care'), '全局交集不得含 care');
    const summary = await parent({
      method: 'GET', path: '/api/v1/parent/summary', token: PARENT, queryString: { childId: 'ch_b' },
    });
    assert.strictEqual(code(summary), '0', 'summary 关模块跳过不报错');
    assert.strictEqual(data<{ data: Record<string, unknown> }>(summary).data.care, undefined, 'cls_b 不得看到 care 数据');
    const cross = await parent({
      method: 'GET', path: '/api/v1/parent/attendance', token: PIN, queryString: { childId: 'ch_b' },
    });
    assert.strictEqual(code(cross), Code.CHILD_OUT_OF_SCOPE, 'pin 不得读他人孩子');
  }

  console.log('visibility.spec: 8/8 passed');
}

run().catch((e) => { console.error(e); process.exit(1); });
