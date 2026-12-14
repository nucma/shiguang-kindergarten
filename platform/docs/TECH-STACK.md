# TECH-STACK · 红花积分技术栈现状与规划（单一真相源）

> 架构师签发｜2026-12-11｜版本 0.1.0（与全仓一致）
> **本文是当前有效口径**。此前分散在 `ARCH.md`（v1.0）、ADR-001~006、`WORKBUDDY-IMPL-SPEC.md`、根 `SPEC.md` 的结论，凡与本文冲突者**以本文为准**；`ARCH.md` 只保留历史选型评分，顶部已加 banner 指向本文。ADR 一律不可改（ADR-002 已被 ADR-006 取代，原文留痕）。
> 事实来源：逐包读取 `package.json`/`Cargo.toml`、源码目录核对、只读云端 MCP 实测、spike 探针。无法实证的一律标「需实测/待确认」，不编造。

---

## 0. 一句话定位 + 八端口径

**一套 Vue 3 前端代码 + 零依赖 Node HTTP 后端 + WorkBuddy Cloud 托管 PostgreSQL；八端共用 `@hhf/core` 纯函数内核，园所（orgId）为唯一租户边界。**

八端 = 小程序 3 + 网页 4 + 桌面 1：

| 组 | 端 | 目录 | 现状（目录/清单已核实） |
|---|---|---|---|
| 小程序 3 | 家长 / 教师 / 管理 | `apps/miniapp/`（Taro 分包，一个 package.json 承载三端） | 目录与 `@tarojs/* ^4.0.0` 已落；分包页面齐备 |
| 网页 4 | 教师端 | `apps/web-teacher/` | Vite+Vue3 骨架已落，红花树列表 |
| | 班级端 | `apps/web-class/` | 目录 + package.json 已落（README 旧说「未落目录」，已过时） |
| | 管理端 | `apps/web-admin/` | 同上 |
| | 家长端 | `apps/web-parent/` | 同上 |
| 桌面 1 | Tauri 壳 | `apps/desktop/tauri/` | 配置 + Rust 壳源码已落；本机 rustc/cargo 未装，未编译 |

> 与 `platform/README.md` 端清单表冲突处：README 写 web-class/admin/parent/miniapp「本轮未落目录」是**过时信息**；实际六个端目录均存在且有 `package.json`。README 本轮不改（不在交付范围），以本表为准。

---

## 1. 技术栈总表（版本写死，取自各 package.json 实际值）

| 层/端 | 框架·语言 | 构建/运行 | 关键依赖与版本（实际值） | 版本 |
|---|---|---|---|---|
| 网页四端 `apps/web-{teacher,class,admin,parent}` | Vue 3 + TypeScript | Vite 6 + `vue-tsc` | `vue ^3.5.13`、`vite ^6.0.5`（根包 ^6.3.5）、`@vitejs/plugin-vue ^5.2.1`、`vue-tsc ^2.2.0`、`typescript ~5.7.2`、`@types/node ^22.10.2`；依赖 `@hhf/core`/`@hhf/icons`/`@hhf/ui`（web-teacher 仅 core） | 0.1.0 |
| 小程序三端 `apps/miniapp` | Taro **4** + Vue 3 + TS | `taro build --type weapp / h5` | `@tarojs/cli ^4.0.0`、`@tarojs/taro ^4.0.0`、`@tarojs/components ^4.0.0`、`@tarojs/plugin-framework-vue3 ^4.0.0`、`vue ^3.5.13`、`typescript ~5.7.2`；依赖 `@hhf/core`/`@hhf/adapters` | 0.1.0 |
| 桌面 `apps/desktop/tauri` | Tauri **2** + Rust（edition 2021） | `cargo run` / `tauri build` | `tauri = "2"`、`tauri-build = "2"`；复用系统 WebView2，不打包浏览器；前端 dist 来自网页端 | 0.1.0 |
| `@hhf/core` `packages/core` | 纯 TypeScript | `node --experimental-strip-types` 跑测 | **零运行时依赖**；账本/规则/日期/保教/可见性纯函数，零 DOM、零 Storage、零 I/O、零系统时间 | 0.1.0 |
| `@hhf/adapters` `packages/adapters` | TS 适配层 | 源码直出 | **零运行时依赖**；`cloudbase`（历史云函数 OTP 适配）/ `fetch` / `ipc`（桌面预留）/ `local-outbox`（离线队列+读缓存） | 0.1.0 |
| `@hhf/ui` `packages/ui` | Vue 3 组件 | 源码直出 | `peerDependencies.vue ^3.5.0`；暖白红金、8px 网格、单图标库、禁 emoji | 0.1.0 |
| `@hhf/icons` `packages/icons` | SVG sprite | `generate-sprite.mjs` | 单一 Remix Icon 4.5 sprite，禁混用图标库 | 0.1.0 |
| 后端 `server/` → 部署副本 `.deploy-server/` | Node 22 + TypeScript（strip-types 直跑） | `http.createServer` 监听 `$PORT` | **`start: node --experimental-strip-types http/index.ts`**；目标零外部依赖（见 §4 待落地项）；9 个模块 `main(CloudEvent): CloudResponse` | 0.1.0 |
| 数据层 | WorkBuddy Cloud 托管 PostgreSQL + PostgREST | `/.cloud/database/rest/**` | 11 张表（snake_case）、33 条 RLS、4 个 SECURITY INVOKER helper；写多表走 `wb_*` SECURITY INVOKER RPC；数据面基址 `{endpoint}/.cloud/database/rest`（**无 `/v1`**，源码 chunk:40/5527 + 实测） | — |

**包管理/运行时基线**：`pnpm@9.15.4`（`platform/package.json:packageManager`）、`engines.node >=20`（本机实测 v22.23.4）、`vitest ^2.1.8`（根 devDependency）、`node:test` + `node:assert/strict` 跑 core/门禁测试。

**Taro 版本纠偏**：`ARCH.md §2.2` 写「Taro 3」为历史口径；实际 `apps/miniapp/package.json` 全部 `@tarojs/*: ^4.0.0`。**当前有效口径 = Taro 4**（是否正式确认列为 §4 待拍板项）。

---

## 2. 分层与依赖铁律（进 Phase 3 前必须闭合，对应门禁 C6）

```
apps/*（八端，只读渲染/乐观 UI/身份切换器，前端不判权限）
   │ 只依赖 ui / core / adapters，禁止直连数据库
   ▼
packages/adapters（cloudbase 历史 | fetch | ipc | local-outbox）
packages/core（纯函数、零 I/O、零依赖；余额/大红花/进度永不落库）
   ▲ 服务端 import core 重算裁决（不信前端传值）
   ▼
server/functions/*（8 业务模块 + http 入口，唯一写入口）
   _lib: context/authz/repo/workbuddyAdapter/cloudClient/workbuddyRpc/handler/validate/audit/idempotency
   鉴权→orgId 注入→角色矩阵→幂等→SECURITY INVOKER RPC 原子写
   ▼
WorkBuddy Cloud PostgreSQL（11 表 + RLS + RPC）
```

铁律：
1. 依赖只能自上而下；`core` 不得 import `node:fs`/`node:crypto`/`fetch`/云 SDK/localStorage，不得读系统时间（时间戳由调用方传入）。
2. 服务端业务在 `service.ts`，`index.ts` 只装配；`_lib/repo.ts` + `workbuddyAdapter.ts` 是唯一数据访问出口，无条件注入 `orgId`。
3. 客户端对数据库无写权限，所有写经 server 端点。
4. 端点契约 `API.md`/`openapi.yaml` 与本文由架构师唯一签发；后端可追加「实现注记」但不得改契约字段。

---

## 3. 身份与数据一致性（最关键，部署后第一条验收）

**双头契约**（详见 `WORKBUDDY-IMPL-SPEC.md §1`）：

| 头 | 值 | 用途 |
|---|---|---|
| `Authorization` | `Bearer <platform 自签 JWT>` | server 应用层 `parseContext()` 身份来源；前端 cloud.js 现状不动 |
| `X-WorkBuddy-Token` | 裸 access token（禁带 Bearer 前缀） | 仅注入数据面 `Authorization: Bearer <wb>`，使 RLS 的 `auth.uid()` 生效；server 读完即弃，不进业务层/日志 |

- 自签 JWT：`HS256` + `JWT_SECRET`（`context.ts`），四级角色 `parent 0 / teacher 1 / principal 2 / sysAdmin 3`；双 scope `identity`（15min）/ `pin:readonly`（2h）；身份只从令牌取，绝不读 body/query 的 userId/orgId/childId。
- 云端 RLS：`owner_id TEXT DEFAULT auth.uid()`，4 个 SECURITY INVOKER helper 全部靠 `auth.uid()` 反查 `memberships/parent_child`。
- **核心风险（ADR-006 风险 1/2，部署后第一条验收）**：自签 JWT 的 `sub` 来自 server `users` 文档 id，云端 `auth.uid()` 是 WorkBuddy 用户 uid；两者**是否同一 id 空间尚未实测**。真登录后必须验证「本人行 >0、他人行 =0」；若返回 0 行且无错误，先查 id 对齐，不得判为「暂无数据」。
- 缺失 `X-WorkBuddy-Token` 一律 401 fail-closed（不降级 anon，避免把断缝伪装成空数据）。
- 第二头生产者（D-M2=A）：server 在 `/auth/login` 内代建 SDK 会话并以 `LoginResult.workbuddyToken` 下发；小程序端不自行调 SDK，单机浏览器形态维持原逻辑（详见 `WORKBUDDY-IMPL-SPEC` §1.5）。

---

## 4. 已拍板决策索引（ADR-001~006 一句话结论 + 状态）

| ADR | 一句话结论 | 状态 |
|---|---|---|
| ADR-001 | pnpm monorepo + `@hhf/core` 纯函数内核，先抽纯函数→换传输→换 UI | 已接受，有效 |
| ADR-002 | 腾讯云 CloudBase（云函数+文档库+云存储） | **已被 ADR-006 取代**（原文不可变，留痕） |
| ADR-003 | 双 scope 认证：identity 统一账号 + pin:readonly 孩子口令，四级角色、升权 Δ≥1 重验 | 已接受，有效 |
| ADR-004 | 桌面壳 Tauri 2，复用系统 WebView2、不打包浏览器；用户已拍板 | 已接受，有效 |
| ADR-005 | 租户边界 = 园所 orgId，数据访问层无条件注入（其「文档库无 RLS、watch 双层」表述已随 ADR-006 失效，租户维度结论仍有效） | 已接受，维度有效，**实现落点更新** |
| ADR-006 | 后端迁 WorkBuddy Cloud 单端口 HTTP；保留全部业务裁决代码；双头身份契约；SECURITY INVOKER RPC 保原子性 | 已接受，有效（当前后端决策） |

**ADR-006 实现载体演进（不改 ADR 原文）**：ADR-006 决策第 2 条写的是「基于 `@tencent-ai/workbuddy-cloud-sdk` 的 DbAdapter」。因部署沙箱 `EALLOWREMOTE` 拒绝 SDK 的远程 tarball，实现载体已收敛为 **零依赖原生 fetch 直连 PostgREST**（契约见 `WORKBUDDY-IMPL-SPEC.md` 与零依赖调研回传）。**决策实质不变**：仍是单端口 HTTP、仍是 `/.cloud/database/rest/**`、仍是 RPC 保原子、仍是双头身份；只把「谁构造 HTTP 请求」从 SDK 换成手写 fetch。

**能力缝落点重定**（`ARCH.md §5` 三项已失效，按 WorkBuddy Cloud 重新落点）：

| 能力 | 原落点（失效） | 当前有效落点 | 风险/降级 |
|---|---|---|---|
| `StorageAdapter` | CloudBase 云存储私有读+签名 URL | WorkBuddy Cloud 对象存储（服务端未接）；实际照片三函数仅定义+导出、**零业务调用点**（主理人已裁决暂不收口） | **本轮不实现**：无业务消费者，能力缝不落地；若后续接入，需新建 server 上传/签名端点，不走 SDK 会话 |
| `RealtimePort` | 云数据库 watch + 安全规则过滤 | PostgREST 无 watch 订阅；`parent/*/watch` 保留为**闸门端点**（敏感模块拒绝订阅、改 server 按需读+脱敏） | **降级**：非敏感模块用 15s 轮询；watch 真推送本轮不实现，不编造 SDK 能力 |
| `AuthPort` | 云函数 auth | ①平台自签 JWT（server `auth` 模块，已落）；②WorkBuddy 用户 token 仅用于 RLS 身份，由 server 代建下发、客户端透传（单机浏览器形态前端自取） | 两套身份必须按 §3 对齐；server 不做 WorkBuddy 登录（OTP 为自实现） |

---

## 5. 拍板项（2026-12-11 用户「全按推荐确认」，5 项全部采纳推荐）

| # | 事项 | 决议（已确认） | 落地状态 |
|---|---|---|---|
| 1 | Taro 3 → 4 正式确认 | **确认 Taro 4**，本文按 4 收敛，后续文档不再写 3；无需改代码 | 已确认（文档口径已收敛） |
| 2 | 能力缝降级方案 | **接受降级**：Storage 本轮不实现、Realtime 降 15s 轮询；后续业务真接入时单独立项 | 已确认 |
| 3 | 零依赖取消 SDK 重试 | **接受不重试**：写操作/凭证本禁自动重试；上线后若观测到瞬断再加幂等 GET 重试 | 已确认 |
| 4 | RPO ≤5min / RTO ≤1h 书面确认 | **确认草案数值**；据此补齐六类备份资产与一次真实恢复演练 | 已确认（备份资产与演练待执行） |
| 5 | 服务端 `package.json` 依赖清理 | **本次零依赖改造一并清空两处依赖并修正 description**，避免 EALLOWREMOTE 复现 | 待零依赖改造提交落地 |

> 用户原话「全按推荐确认」（2026-12-11）。第 5 项属工程落地必做，由零依赖改造一并完成。

---

## 6. 工具链与门禁（本地可验，不构建不发布）

- **工具链**：pnpm 9.15.4、Node 22（实测 v22.23.4）、`node:test` + `node:assert/strict`、`vitest ^2.1.8`；core 测试走 `node --experimental-strip-types`，无需装依赖或构建。
- **本地门禁 7 项**（`platform/scripts/gates-local.mjs --root <项目根>`，零依赖、只读源码、退出码 0=全绿）：
  - C1 结构完整性（SPEC §5 清单）
  - C2 TS/JS 语法检查
  - C3 SVG 图标库单一性（锁定 Remix）
  - C4 禁 emoji 功能图标 / 紫粉渐变
  - C5 8px 网格抽查（spacing）
  - C6 core 零 I/O（纯函数）
  - C7 OpenAPI 契约结构
- **发布纪律（用户长期规则）**：构建、发版、推送需用户明确要求后才执行，不代做。本轮只写文档与源码，**未安装依赖、未编译、未构建、未真机、未发布**。
- **端到端验收顺序**：部署后先跑身份桥（真 token → own 行>0 / 他人行=0、去头 401、并发幂等一次 200 一次 409），再做端到端业务流；详见 `WORKBUDDY-IMPL-SPEC.md §4.5`。

---

## 7. 本文与既有文档的关系

- `ARCH.md`：保留历史选型评分矩阵与约束编号（C1~C17），**当前技术栈口径以本文为准**（顶部 banner 已指向）。
- `WORKBUDDY-IMPL-SPEC.md`：后端实现的逐字契约（身份双头/schema 映射/RPC 签名/HTTP 路由），本文只做摘要。
- `API.md` / `openapi.yaml`：对外端点契约，架构师唯一签发。
- `DECISIONS.md` / 根 `SPEC.md`：产品决策与需求真相源；本文不改其结论。
