/**
 * http/index.ts · 进程入口（WORKBUDDY-IMPL-SPEC §4.3）
 * 配置错误在启动时大声失败：PORT 非正整数、云配置缺失都不降级、不换端口。
 * 进程级只初始化一次 cloud client 与 DbAdapter。
 */
import { createServer } from 'node:http';
import { assertCloudConfig } from '../functions/_lib/cloudClient.ts';
import { createApp } from './app.ts';

const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT must be an integer between 1 and 65535');
  process.exit(1);
}

// 启动阶段同步校验云配置；SDK 单例在首次数据面调用时初始化一次（cloudClient 缓存）。
try {
  assertCloudConfig();
} catch (e) {
  console.error('cloud config invalid:', e instanceof Error ? e.message : 'unknown error');
  process.exit(1);
}

const server = createServer(createApp());
server.listen(port, '0.0.0.0', () => {
  console.log(`hhf-server listening on 0.0.0.0:${port}`);
});
