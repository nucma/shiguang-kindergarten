/**
 * 家长端读缓存单例：键含 childId + visibilityVersion + scope（见 @hhf/adapters）。
 * 切孩子先清旧缓存、退出家长会话清全部；不同配置指纹天然隔离；从不作为授权依据。
 */
import { createReadCache } from '@hhf/adapters';

export const parentCache = createReadCache();
