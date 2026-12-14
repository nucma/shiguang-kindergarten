/**
 * http/context.ts · 请求级 WorkBuddy token 容器
 * 契约：WORKBUDDY-IMPL-SPEC §1.2 / §4.3
 *
 * 只在 app.ts 用 workbuddyTokenStorage.run(token, () => dispatch(...)) 写入；
 * DB 适配器 fetch 包装器用 getStore() 读取并换成数据面 Authorization: Bearer <token>。
 * 业务 service 读不到这个容器 —— 这是「server 读完不向下游透传」的实现手段。
 */
import { AsyncLocalStorage } from 'node:async_hooks';

export const workbuddyTokenStorage = new AsyncLocalStorage<string | undefined>();
