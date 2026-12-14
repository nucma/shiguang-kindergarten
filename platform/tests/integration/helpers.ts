/**
 * 集成测试公共装配（零第三方依赖，node --experimental-strip-types --test）。
 * 注意：context.ts 在模块加载期读取 JWT_SECRET，必须在任何动态 import 之前注入测试密钥。
 */
import assert from 'node:assert/strict';
import { signToken, parseContext } from '../../server/functions/_lib/context.ts';
import { AppError, Code } from '../../server/functions/_lib/errors.ts';
import { createMemoryDb } from '../security/memory-db.ts';
import type { Context, TokenClaims } from '../../server/functions/_lib/context.ts';
import type { DbAdapter } from '../../server/functions/_lib/repo.ts';
import type { Stored } from '../security/memory-db.ts';

export { assert, AppError, Code, createMemoryDb, signToken, parseContext };

const NOW = Math.floor(Date.now() / 1000);

export function makeToken(o: Partial<TokenClaims> & { orgId: string; role: TokenClaims['role'] }): string {
  const claims: TokenClaims = {
    sub: o.sub ?? 'u_teacher', orgId: o.orgId, role: o.role,
    scope: o.scope ?? 'identity', classIdScope: o.classIdScope ?? [],
    childIdScope: o.childIdScope ?? [], tokenVersion: 1,
    client: 'web-teacher', iat: NOW, exp: NOW + 600, jti: `j_${Math.random().toString(36).slice(2)}`,
  };
  return signToken(claims);
}

export function ctxOf(token: string): Context {
  return parseContext({ token });
}

export async function expectCode(fn: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await fn();
    assert.fail(`expected ${code} but call succeeded`);
  } catch (e) {
    assert(e instanceof AppError, `expected AppError, got ${(e as Error).constructor.name}`);
    assert.strictEqual(e.code, code, `expected ${code}, got ${e.code}`);
  }
}

/** 测试种子：org_A/cls_a/child_a 为合法域；org_B/cls_b/child_b 用于越权对照。 */
export function seedBase(): Record<string, Stored[]> {
  return {
    children: [
      { _id: 'child_a', id: 'child_a', orgId: 'org_A', classId: 'cls_a', active: true },
      { _id: 'child_b', id: 'child_b', orgId: 'org_B', classId: 'cls_b', active: true },
      { _id: 'child_c', id: 'child_c', orgId: 'org_A', classId: 'cls_a', active: true },
    ],
    classes: [
      { _id: 'cls_a', id: 'cls_a', orgId: 'org_A', name: 'A班', headTeacherId: 'u_head' },
      { _id: 'cls_b', id: 'cls_b', orgId: 'org_B', name: 'B班' },
    ],
    configs: [
      { _id: 'cfg_a', id: 'cfg_a', orgId: 'org_A', classId: 'cls_a', classLevel: 'big', grades: {} },
    ],
    gifts: [
      { _id: 'g_sticker', id: 'g_sticker', orgId: 'org_A', name: '贴纸', type: 'item',
        costBig: 1, stock: 2, weeklyLimit: 0, grades: [], fulfill: 'now' },
    ],
    ledger: [
      { _id: 'l_seed', id: 'l_seed', orgId: 'org_A', classId: 'cls_a', childId: 'child_a',
        delta: 12, reason: '初始', tags: [], operatorId: 'u_teacher', void: false,
        at: '2026-12-01T00:00:00.000Z' },
      { _id: 'l_foreign', id: 'l_foreign', orgId: 'org_B', classId: 'cls_b', childId: 'child_b',
        delta: 7, reason: '外园', tags: [], operatorId: 'u_b', void: false,
        at: '2026-12-01T00:00:00.000Z' },
    ],
  };
}

export function teacherCtx(): Context {
  return ctxOf(makeToken({ orgId: 'org_A', role: 'teacher', sub: 'u_teacher', classIdScope: ['cls_a'] }));
}

export function pinCtx(): Context {
  return ctxOf(makeToken({
    orgId: 'org_A', role: 'parent', scope: 'pin:readonly', sub: 'pin:child_a', childIdScope: ['child_a'],
  }));
}
