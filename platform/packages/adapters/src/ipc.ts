/**
 * @hhf/adapters · 桌面壳 IPC 适配器（Tauri 2，预留通道）
 *
 * 零运行时依赖：不 import @tauri-apps/api；invoke 由桌面壳注入，避免打包期耦合。
 * 桌面壳复用网页端组件（Tauri 2 系统 WebView2，不自带 Chromium），因此 IPC 只承载
 * 「本地原生能力」（本地备份文件读写 / 窗口控制 / 本地配置读取）；业务读写仍走
 * cloudbase / fetch 适配器，断网不产生第二份真相源（DECISIONS §3 硬约束）。
 *
 * 约束：所有调用带超时；通道白名单；不可用环境安全降级返回 ok:false。
 */

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string };

export type Invoke = <T>(channel: string, args?: Record<string, unknown>) => Promise<T>;

/** 允许的原生通道；业务 API 不在此列，防止绕过服务端权威重算 */
export const IPC_CHANNELS = {
  readLocalBackup: 'backup:read',
  writeLocalBackup: 'backup:write',
  pickSavePath: 'dialog:save',
  getAppMeta: 'app:meta',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface IpcAdapter {
  readonly available: boolean;
  invoke<T>(channel: IpcChannel, args?: Record<string, unknown>, timeoutMs?: number): Promise<IpcResult<T>>;
}

interface TauriGlobal {
  __TAURI__?: {
    core?: { invoke?: Invoke };
    invoke?: Invoke;
  };
}

function detectInvoke(): Invoke | null {
  const t = (globalThis as unknown as TauriGlobal).__TAURI__;
  const fn = t?.core?.invoke ?? t?.invoke;
  return typeof fn === 'function' ? fn : null;
}

/** createIpcAdapter(invoke?) —— 不传时自动探测 Tauri 全局，探测不到就降级 */
export function createIpcAdapter(invoke?: Invoke): IpcAdapter {
  const fn = invoke ?? detectInvoke();
  const allowed = new Set<string>(Object.values(IPC_CHANNELS));

  async function invokeSafe<T>(channel: IpcChannel, args?: Record<string, unknown>, timeoutMs = 5000): Promise<IpcResult<T>> {
    if (!fn) return { ok: false, error: '桌面桥接不可用（当前不在 Tauri 桌面壳内）' };
    if (!allowed.has(channel)) return { ok: false, error: `未授权的 IPC 通道：${channel}` };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('IPC 调用超时')), timeoutMs);
    });
    try {
      const data = await Promise.race([fn<T>(channel, args), timeout]);
      return { ok: true, data };
    } catch (e) {
      const err = e as { message?: string };
      return { ok: false, error: err?.message || 'IPC 调用失败' };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return { available: !!fn, invoke: invokeSafe };
}
