/**
 * memory-db.ts · 测试用内存 DbAdapter（实现 repo.ts 接口）
 * 仅用于越权/幂等单测；支持 where 的 $in/$gte/$lte、orderBy、limit、doc(id)。
 */
import type { Collection, DbAdapter, WhereClause, QueryOptions } from '../../server/functions/_lib/repo.ts';
export interface Stored { _id: string; [k: string]: unknown }

function match(row: Stored, where: WhereClause): boolean {
  for (const [k, cond] of Object.entries(where)) {
    const v = (row as Record<string, unknown>)[k];
    if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
      const c = cond as Record<string, unknown>;
      if ('$in' in c && Array.isArray(c.$in) && !(c.$in as unknown[]).includes(v)) return false;
      if ('$gte' in c && !(v != null && String(v) >= String(c.$gte))) return false;
      if ('$lte' in c && !(v != null && String(v) <= String(c.$lte))) return false;
    } else if (Array.isArray(cond)) {
      if (!cond.includes(v)) return false;
    } else if (v !== cond) {
      return false;
    }
  }
  return true;
}

export function createMemoryDb(seed: Record<string, Stored[]> = {}): DbAdapter {
  const store: Record<string, Stored[]> = {};
  for (const [k, v] of Object.entries(seed)) store[k] = v.map(x => ({ ...x }));

  let self: DbAdapter;
  const makeCollection = (name: string): Collection => {
    store[name] = store[name] ?? [];
    let clauses: WhereClause[] = [];
    let order: QueryOptions['orderBy'] = [];
    let lim = Infinity, skip = 0;

    const api: Collection = {
      where(c) { clauses = [...clauses, c]; return api; },
      orderBy(f, d) { order = [...(order ?? []), { field: f, direction: d }]; return api; },
      limit(n) { lim = n; return api; },
      skip(n) { skip = n; return api; },
      async get() {
        let rows = store[name].filter(r => clauses.every(c => match(r, c)));
        for (const o of (order ?? []).slice().reverse()) {
          rows = rows.slice().sort((a, b) => {
            const av = String((a as Record<string, unknown>)[o.field] ?? '');
            const bv = String((b as Record<string, unknown>)[o.field] ?? '');
            const cmp = av < bv ? -1 : av > bv ? 1 : 0;
            return o.direction === 'desc' ? -cmp : cmp;
          });
        }
        return { data: rows.slice(skip, skip + lim).map(r => ({ ...r })) as never };
      },
      async count() {
        return { total: store[name].filter(r => clauses.every(c => match(r, c))).length };
      },
      async add(data) {
        const id = String(data._id ?? data.id ?? `auto_${Math.random().toString(36).slice(2)}`);
        store[name].push({ ...data, _id: id });
        return { id };
      },
      async update(data) {
        let updated = 0;
        for (const r of store[name]) {
          if (clauses.every(c => match(r, c))) { Object.assign(r, data); updated++; }
        }
        return { updated };
      },
      doc(id) {
        return {
          async get() {
            const r = store[name].find(x => x._id === id || x.id === id);
            return { data: r ? ({ ...r } as never) : null };
          },
          async update(data) {
            const r = store[name].find(x => x._id === id || x.id === id);
            if (r) { Object.assign(r, data); return { updated: 1 }; }
            return { updated: 0 };
          },
        };
      },
    };
    return api;
  };

  self = {
    collection: makeCollection,
    runTransaction: <T>(fn: (tx: DbAdapter) => Promise<T>) => fn(self),
    serverDate: () => new Date().toISOString(),
  };
  return self;
}
