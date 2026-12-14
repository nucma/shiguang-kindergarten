/**
 * @hhf/adapters · 本地离线 outbox + 读缓存
 *
 * 零运行时依赖：只用注入的 KV 存储（localStorage / Taro storage / 内存桩），无 DOM 硬依赖。
 * 对齐 SPEC §4.3 / §8.1：
 *   - 写：离线命令进队列，带幂等键；联网重放按幂等键去重，服务端权威重算；
 *   - 上限 200 条，超量丢弃最旧并提示（回调 notifyOverflow），避免 localStorage 爆掉；
 *   - 读：last-known 余额/看板缓存，显式标「离线数据，非最新」；
 *   - 口令只读家长端不产生写；切孩子必须先清旧 childId 缓存，禁止串味（DESIGN-identity §3.1）。
 *
 * localStorage 只是一份离线暂存，不再是真相源；缓存键必须含 childId 与 visibilityVersion。
 */

export interface KVStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface OutboxCommand {
  /** 幂等键：加分/兑换/导入必带；重放去重唯一依据 */
  idempotencyKey: string;
  /** 云函数/端点名，如 ledger/add、redeem/create */
  target: string;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
}

export interface OutboxStats {
  size: number;
  dropped: number;
  capacity: number;
}

export interface OutboxHandle {
  enqueue(cmd: Pick<OutboxCommand, 'idempotencyKey' | 'target' | 'payload'>, now?: string): boolean;
  /** 按入队顺序取出全部待重放命令（不删除）；重复 idempotencyKey 只保留第一条 */
  pending(): OutboxCommand[];
  /** 重放成功后按幂等键移除；失败保留并累加 attempts */
  ack(idempotencyKey: string): void;
  fail(idempotencyKey: string): void;
  clear(): void;
  stats(): OutboxStats;
  /** 溢出提示订阅；返回取消订阅函数 */
  onOverflow(cb: (dropped: number, oldestKey: string) => void): () => void;
}

export interface ReadCacheHandle {
  /** key 由 childId + visibilityVersion 组成；不同孩子/不同配置指纹天然隔离 */
  set<T>(childId: string, visibilityVersion: string, scope: string, value: T, now?: string): void;
  get<T>(childId: string, visibilityVersion: string, scope: string): T | null;
  /** 切孩子/退出会话时调用；只清这个 childId，避免串味 */
  clearChild(childId: string): void;
  clearAll(): void;
}

export const OUTBOX_CAPACITY = 200;
const OUTBOX_KEY = 'hhf_outbox_v1';
const CACHE_PREFIX = 'hhf_cache_v1:';

function memoryStore(): KVStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function defaultStore(): KVStore {
  try {
    const ls = globalThis.localStorage;
    if (ls && typeof ls.getItem === 'function') return ls as KVStore;
  } catch { /* 存储禁用 */ }
  return memoryStore();
}

/** JSON 读边界做一次校验：损坏/非数组当作空，不信任本地数据为真相源 */
function readCommands(store: KVStore): OutboxCommand[] {
  try {
    const raw = store.getItem(OUTBOX_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is OutboxCommand =>
      !!x && typeof x === 'object' &&
      typeof (x as OutboxCommand).idempotencyKey === 'string' &&
      typeof (x as OutboxCommand).target === 'string' &&
      !!x.payload && typeof x.payload === 'object',
    );
  } catch {
    return [];
  }
}

export function createOutbox(store: KVStore = defaultStore(), capacity = OUTBOX_CAPACITY): OutboxHandle {
  let commands = readCommands(store);
  let droppedTotal = 0;
  const listeners = new Set<(dropped: number, oldestKey: string) => void>();

  function persist(): void {
    try { store.setItem(OUTBOX_KEY, JSON.stringify(commands)); } catch { /* 配额满/禁用：内存仍可用 */ }
  }

  return {
    enqueue(cmd, now) {
      // 同幂等键已在队列 → 直接视为成功入队，不重复排队（E15）
      if (commands.some((c) => c.idempotencyKey === cmd.idempotencyKey)) return true;
      commands.push({
        idempotencyKey: cmd.idempotencyKey,
        target: cmd.target,
        payload: cmd.payload,
        createdAt: now ?? new Date().toISOString(),
        attempts: 0,
      });
      let overflow = 0;
      let oldestKey = '';
      while (commands.length > capacity) {
        const oldest = commands.shift()!;
        oldestKey = oldest.idempotencyKey;
        overflow += 1;
        droppedTotal += 1;
      }
      persist();
      if (overflow > 0) listeners.forEach((cb) => cb(overflow, oldestKey));
      return true;
    },
    pending() {
      return commands.slice();
    },
    ack(idempotencyKey) {
      commands = commands.filter((c) => c.idempotencyKey !== idempotencyKey);
      persist();
    },
    fail(idempotencyKey) {
      const item = commands.find((c) => c.idempotencyKey === idempotencyKey);
      if (item) { item.attempts += 1; persist(); }
    },
    clear() {
      commands = [];
      persist();
    },
    stats() {
      return { size: commands.length, dropped: droppedTotal, capacity };
    },
    onOverflow(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}

/** 读缓存：键含 childId + visibilityVersion + scope，配置指纹变化即自然失效 */
export function createReadCache(store: KVStore = defaultStore()): ReadCacheHandle {
  function keyOf(childId: string, visibilityVersion: string, scope: string): string {
    return `${CACHE_PREFIX}${childId}|${visibilityVersion}|${scope}`;
  }
  function set<T>(childId: string, visibilityVersion: string, scope: string, value: T, now?: string): void {
    try {
      store.setItem(keyOf(childId, visibilityVersion, scope), JSON.stringify({
        at: now ?? new Date().toISOString(),
        childId,
        visibilityVersion,
        value,
      }));
    } catch { /* 配额满：缓存失败不影响功能 */ }
  }
  function get<T>(childId: string, visibilityVersion: string, scope: string): T | null {
    try {
      const raw = store.getItem(keyOf(childId, visibilityVersion, scope));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { childId?: string; value?: T };
      // 边界校验：缓存里的 childId 与请求 childId 不一致 → 视为未命中，杜绝串味
      if (!parsed || parsed.childId !== childId) return null;
      return (parsed.value ?? null) as T | null;
    } catch {
      return null;
    }
  }
  function clearChild(childId: string): void {
    // KV 无枚举能力时用已知 scope 列表清理；调用方传入 scope 由 clearAll 兜底。
    // 这里通过读取全量键（若存储支持）清理，否则由上层在切孩子时调用 clearAll。
    try {
      const anyStore = store as KVStore & { length?: number; key?: (i: number) => string | null };
      if (typeof anyStore.key === 'function' && typeof anyStore.length === 'number') {
        const doomed: string[] = [];
        for (let i = 0; i < anyStore.length; i += 1) {
          const k = anyStore.key(i);
          if (k && k.startsWith(CACHE_PREFIX) && k.includes(`${childId}|`)) doomed.push(k);
        }
        doomed.forEach((k) => store.removeItem(k));
        return;
      }
    } catch { /* 降级 */ }
    clearAll();
  }
  function clearAll(): void {
    try {
      const anyStore = store as KVStore & { length?: number; key?: (i: number) => string | null };
      if (typeof anyStore.key === 'function' && typeof anyStore.length === 'number') {
        const doomed: string[] = [];
        for (let i = 0; i < anyStore.length; i += 1) {
          const k = anyStore.key(i);
          if (k && k.startsWith(CACHE_PREFIX)) doomed.push(k);
        }
        doomed.forEach((k) => store.removeItem(k));
      }
    } catch { /* 降级 */ }
  }
  return { set, get, clearChild, clearAll };
}
