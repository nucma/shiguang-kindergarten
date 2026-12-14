/**
 * @hhf/adapters 统一出口。零运行时依赖。
 * 四通道：cloudbase（云函数 + OTP）/ fetch（HTTP）/ ipc（桌面壳预留）/ local-outbox（离线队列 + 读缓存）。
 * 上层只依赖这些接口，不直接碰 SDK / localStorage / Tauri 全局，便于换后端厂商（ADR-002）。
 */
export * from './cloudbase';
export * from './fetch';
export * from './ipc';
export * from './local-outbox';
