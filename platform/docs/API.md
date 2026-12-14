# API · 幼儿积分系统对外契约（架构师唯一签发）

> 签发人：高见远（架构师）｜版本：v1（`/api/v1`）｜状态：执行契约 ｜ 版本锚定：OpenAPI 3.0.3
> **契约归属**：本文端点、字段、错误码、分页、幂等、限流、审计约定由架构师唯一签发。后端可在本文末追加「实现注记」小节，但**不得改契约字段**；要改必须先回到架构师改契约并同步 `openapi.yaml`，否则前后端各说一套。
> 依据：冻结 SPEC §4 / §4A、DECISIONS、INVARIANTS，以及现有 `platform/server/functions/*` 路由实读（下表逐条对齐代码）。机器可读契约见同目录 `openapi.yaml`（前后端唯一依据：前端据此生成 TS 类型 + Mock，后端据此实现）。

## 0. 通用约定

- 传输：HTTPS；JSON（`Content-Type: application/json`）；时间统一 **ISO 8601 UTC 字符串**（INVARIANTS #11）。
- 统一响应包：`{ code, data, message, detail? }`。成功 `code=0`、`message=''`；失败 `code` 为错误码字符串、`data=null`。前端**只按 code 分支**，不解析 message（message 仅排查用，不含敏感信息）。实现见 `_lib/errors.ts` 的 `ok()` / `fail()`。
- 版本：所有端点带 `/api/v1` 前缀（URL 路径版本，不用 Header）；后续不兼容变更新增 `/api/v2`，v1 至少兼容 6 个月。
- 命名：资源复数、蛇形? 不——路径用 kebab（如 `/ledger/entries/on-behalf`），JSON 字段用 camelCase（对齐现有代码 `orgId/classId/childId`）。
- 客户端入口 `client` 取 `miniapp-parent|miniapp-teacher|miniapp-admin|web-class|web-admin|web-teacher|web-parent|desktop`（仅日志/策略展示，不做权限判定）。

## 1. 鉴权维度（Authentication & Authorization）

| 项 | 契约 |
|---|---|
| 令牌类型 | `identity`（统一账号）与 `pin:readonly`（孩子口令）两类 scope，`Authorization: Bearer <jwt>` |
| 签发/校验 | 服务端 `_lib/context.ts` HS256（HS256 骨架够用，密钥来自 `JWT_SECRET` 环境变量，**缺失即启动失败**，不生成默认值） |
| TTL | identity access token 15min（`IDENTITY_TTL_SECONDS=900`）；pin 令牌 2h 短 TTL（`PIN_TTL_SECONDS=7200`）；refresh httpOnly（发布阶段接入） |
| 身份来源（唯一权威） | **八端（含单机 app 的云登录）一律以 server 签发的 JWT claims 为唯一身份权威**：`role/orgId/scope/classIdScope/childIdScope/tokenVersion` 只从令牌取，绝不读 body/query 的 `userId/orgId/childId`。单机 app **不再采信 SDK 会话元数据**（`app_metadata`/`user_metadata`）判角色；SDK 会话仅用于云数据库 RLS 读写，不作为任何权限来源。**入口参数只是意图，不是权限来源**：body/query 的 `orgId/client/childId` 等一律不参与授权，仅表达操作意图或定位目标。 |
| 令牌 claims | JWT 载荷含 `sub`（userId / `pin:<childId>`）、`orgId`、`role`、`scope`、`classIdScope`、`childIdScope`、`tokenVersion`、`iat/exp/jti`，identity 另含 `membershipRef`；八端授权只认这些字段，见 `openapi.yaml#/components/schemas/TokenClaims` |
| 角色四级 | `parent(0)/teacher(1)/principal(2)/sysAdmin(3)`（D8 合并班主任）；`sysAdmin` RBAC 保留、八端 UI 不呈现（D7） |
| 角色→操作 | 服务端 `_lib/authz.ts` 的 `ACTION_ROLES` 是唯一判定源；前端隐藏按钮只是体验 |
| 升权 | Δ≥1 服务端重验 + 重签 + `tokenVersion` 自增使旧令牌立即失效；pin 令牌调切换 → 403 `PIN_TOKEN_CANNOT_SWITCH` |
| 公开端点 | `POST /api/v1/auth/login`、`POST /api/v1/auth/send-login-code`、`POST /api/v1/auth/pin` 无需令牌；其余全部经 `createHandler` 解析令牌 |
| 绑定端点鉴权 | `GET /api/v1/me/binding-status`、`POST /api/v1/auth/send-binding-code`、`POST /api/v1/auth/bind/phone`、`POST /api/v1/auth/bind/email` 需 `identity` 令牌；`pin:readonly` 一律 403 `PIN_TOKEN_CANNOT_SWITCH`（与升权切换同语义） |

## 2. 归属维度（Tenancy / IDOR）

| 项 | 契约 |
|---|---|
| 租户维度 | 园所 = `orgId`；每张业务表必带，查询由 `_lib/repo.ts` 无条件注入（INVARIANTS #3） |
| 数据范围 | teacher → `classId ∈ classIdScope`；parent/pin → `childId ∈ childIdScope`；principal → 本 org 全量；sysAdmin → 默认零儿童明细 |
| 越界语义 | 跨园/跨孩子等**资源不可见**一律 404（`FORBIDDEN_CROSS_ORG`/`CHILD_OUT_OF_SCOPE`/`NOT_FOUND`）；跨班属角色域越权 403（`FORBIDDEN_CROSS_CLASS`）；不泄露资源存在性 |
| 家长 scope | 每次请求服务端 `resolveParentScope` 重算，前端传的 `childId/classId/version` 只作定位、绝不授权（SPEC §4A.3） |
| 文件 | 对象 key = `orgId/classId/childId/<随机id>`；私有读 + 签名 URL，下载校验归属 |
| 必测越权 | A 园 token 读 B 园 → 404；口令令牌读他人孩子 → 404；principal 走普通加分 → 403；teacher 代加指向别班 → 403 |

## 3. 分页维度（Pagination）

- 列表端点统一 `?page=&limit=&sort=&order=`，`page` 从 1 起，**默认 `limit=20`、上限 `100`**；`ledger`/`redeems` 默认按 `at` 倒序。
- 响应：`{ code:0, data:{ items:[...], total, page, limit, hasMore } }`。
- 筛选：支持端点自身的 `status`/日期/`childId` 等（见各端点表）；筛选值一律服务端校验，不拼接进查询字符串。
- 超限：`limit>100` → `INVALID_ARGUMENT` 400，不静默截断。

## 4. 幂等维度（Idempotency）

| 项 | 契约 |
|---|---|
| 适用写 | 加分、代加、兑换、导入、离线重放必须带幂等键；查询、撤销明确「不可重试」 |
| 键来源 | 客户端生成 UUID，放 `Idempotency-Key` 头或 body `idempotencyKey`；导入以原 ledger `id` 作幂等键 |
| 作用域 | `(orgId, key)` 唯一，`idempotencyKeys` 集合唯一索引兜底（对应 PostgreSQL 的 `23505` unique_violation 语义：并发占键冲突视为「已处理」，回放既有结果，**不产生第二笔流水**） |
| 实现语义 | `_lib/idempotency.ts`：`claim()` 先查后占 → `first=true` 继续业务，`first=false` 回放既有 result；唯一索引冲突（23505）重读回放；`complete()` 回填结果；`release()` 失败释放允许修正重试 |
| 冲突码 | 占键最终失败 → `IDEMPOTENCY_CONFLICT` 409；**绝不**用「查不到就当首次」静默放行 |
| 离线重放 | outbox 按幂等键去重，服务端重算归属与成本，不信客户端传值（SPEC §4.3） |

## 5. 事务与错误维度（Errors & Transactions）

**错误码表**（与 `_lib/errors.ts` `CODE_STATUS` 逐条一致，前端按 code 分支）：

| code | HTTP | 语义 |
|---|---|---|
| `UNAUTHORIZED` / `TOKEN_EXPIRED` / `TOKEN_INVALID` / `TOKEN_REVOKED` | 401 | 未登录/令牌失效，不静默续期 |
| `WB_TOKEN_REQUIRED` / `WB_TOKEN_INVALID` | 401 | 身份桥双头：受保护端点缺 `X-WorkBuddy-Token` / 该头格式非法（带 Bearer 前缀、含换行、长度越界）。fail-closed，不降级 anon；真伪由数据面网关裁决，server 只做格式校验 |
| `PIN_TOKEN_CANNOT_SWITCH` | 403 | 口令令牌调身份切换 |
| `FORBIDDEN_ROLE` / `FORBIDDEN_CROSS_ORG` / `FORBIDDEN_CROSS_CLASS` / `FORBIDDEN_ON_BEHALF` | 403 | 角色或域越权；`FORBIDDEN_ROLE` 兼用于 login 显式指定跨园 `orgId`（不属于本人 active memberships），不泄露存在性 |
| `FORBIDDEN_VISIBILITY_KEY` | 403 | 班级层写锁定项、写红线/未知键、teacher 写 locks；**写前先记 `auditLogs(VISIBILITY_KEY_DENIED)`** |
| `VERIFY_REQUIRED` / `VERIFY_FAILED` / `VERIFY_LOCKED` | 403 | 升权需重验/验证失败/锁定（60s）；绑定语境下 `VERIFY_FAILED`=单次验证码错、`VERIFY_LOCKED`=同验证码累计 5 次失败即锁（两码不同语义，绝不合并） |
| `NOT_FOUND` / `CHILD_OUT_OF_SCOPE` / `MODULE_NOT_VISIBLE` | 404 | 资源不可见；`MODULE_NOT_VISIBLE` 专用于家长读被关模块，**不泄露存在性** |
| `INVALID_ARGUMENT` | 400 | 参数非法（含 `locks` 混入模块键——模块本轮不可锁，属非法入参而非锁定语义） |
| `IDEMPOTENCY_CONFLICT` / `INSUFFICIENT_BALANCE` / `GIFT_STOCK_LOW` / `GIFT_WEEKLY_LIMIT` / `GIFT_NOT_OPEN` / `ALREADY_VOIDED` / `LEDGER_MISMATCH` / `CONTACT_ALREADY_BOUND` | 409 | 冲突/余额不足/库存/周名额/未开放/已撤销/账本不符/联系方式已绑定其他账号 |
| `RATE_LIMITED` | 429 | 发码限流专用，不泄露发送状态：绑定码同 `userId+channel+target`、登录码同 `phoneHash+scene=login` 在 60s 冷却内重复发码即触发；两场景分键、互不串扰 |
| `INTERNAL` | 500 | 未知异常统一归一化，不暴露堆栈 |
| `DEPENDENCY_UNAVAILABLE` | 503 | 依赖不可用（家长读降级全关 + 告警） |
| `DB_TIMEOUT` | 504 | DB 超时（家长读降级全关 + 告警） |

> 原草案 `VISIBILITY_LOCKED` / `VISIBILITY_REDLINE` **作废，不实现**（SPEC §4A.4）。

**联系方式绑定错误码（逐条，绑定端点专用语义）**：

| code | HTTP | 触发场景（绑定流程） |
|---|---|---|
| `INVALID_ARGUMENT` | 400 | 手机号非 11 位、邮箱 >254 或格式非法、`channel` 非 `phone|email`、target 为空、验证码非 6 位数字 |
| `VERIFY_FAILED` | 403 | **单次**短信/邮件验证码错误（服务端注入适配器核验，前端不得自报成功）；未达锁定阈值时仍可重试 |
| `VERIFY_LOCKED` | 403 | 同一验证码累计尝试 ≥5 次，第 5 次失败即锁；与 `VERIFY_FAILED` 是**不同 code、不同语义**（一次错 vs 已锁），绝不合并为一个 |
| `PIN_TOKEN_CANNOT_SWITCH` | 403 | `pin:readonly` 令牌访问发送码/绑定查询/绑定端点（与升权切换同语义） |
| `RATE_LIMITED` | 429 | `send-binding-code` 同 `userId+channel+target` 60s 冷却内重复发码；**只限发码端点**，与验证码校验失败计数分开 |
| `CONTACT_ALREADY_BOUND` | 409 | 该手机号/邮箱经 HMAC 哈希查重，已绑定其他账号；不回显明文、不隐式换绑 |
| `DEPENDENCY_UNAVAILABLE` | 503 | 短信/邮件发送或校验适配器未配置/报错（配置缺失或 SDK 异常即大声失败，不静默放行） |

> 这七个 code 已在主表按 HTTP 归类；此表逐条钉死其在绑定流程中的语义。`VERIFY_FAILED`(单次错) 与 `VERIFY_LOCKED`(累计 5 次锁) 并存、前端各自分支，不解析 message。

**事务边界**（哪几句同一事务，见 SPEC §3.3）：

| 操作 | 同一事务 | 事务外 |
|---|---|---|
| 普通加分 | 校验 → 写 ledger → 幂等键落库 | — |
| 代加 | 写 ledger(operatorId/onBehalfOfClassId) → 写 auditLog → 写 notificationOutbox → 幂等键 | 通知投递重试 3 次，失败告警 sysAdmin + `notifyStatus=failed`，**账本不回滚** |
| 兑换 | 断言余额≥cost、库存>0、周名额未满、年级开放 → 写 ledger(-cost) → 写 redeems(挂 ledgerId) → 扣库存 → 幂等键 | — |
| 撤销兑换 | void redeems → void 挂 ledgerId 的 ledger → 还原库存 → 写 auditLog | — |
| 可见性配置写 | 写配置值 → `parentVisibility` 指纹行 → `auditLogs(VISIBILITY_CHANGE)` | watch 推送由指纹变化触发 |

## 6. 限流维度（Rate Limit）

| 端点类 | 规则 |
|---|---|
| 登录 `auth/login`、口令 `auth/pin` | 按 **IP + 账号双维度**限流；口令按 `orgId+parentCode` 维度；验证码单独规则 |
| 发码 `auth/send-login-code` | 按 `phoneHash+scene=login` **60s 冷却**，窗口内重复发码 → 429 `RATE_LIMITED`；明文手机号不进限流 key；与绑定发码（`scene=binding`）分键互不串扰 |
| 升权 `me/switch-identity` | 失败计数 + 限流共用服务端状态，key=`verifyfail:{userId}:{ip}`；连续 5 次失败锁定 60s，记 5 条 `verify_fail` + 1 条 `lock` |
| 发码 `auth/send-binding-code` | 同 `userId+channel+target` **60s 冷却**，窗口内重复发码 → 429 `RATE_LIMITED`；冷却判定与验证码校验失败计数（§8A 生命周期）分用两个状态，互不串扰 |
| 一般写 | 由幂等键去重，不额外限流；超限返回 `VERIFY_LOCKED`/`DEPENDENCY_UNAVAILABLE` 视场景 |

## 7. 长任务 / 实时维度（Long-running & Realtime）

| 项 | 契约 |
|---|---|
| 实时 watch | 仅 `ledger/attendance/dutyLog/redeems/care_daily/care_observations` 开放只读 watch（安全规则按 orgId + childId ∈ allowedChildIds 过滤） |
| 敏感集合禁 watch | `care_health/care_medicine/care_absence` 禁 watch；`attendance` 含 `temp/throat/hand`、`care_observations` 含 `photoKey`，对应敏感项关时禁订阅，改走家长云函数按需读 + 脱敏（SPEC §4A.4） |
| watch 闸门 | `GET /api/v1/parent/:module/watch`：模块关 → `MODULE_NOT_VISIBLE` 404（不泄露存在性，措辞同 §5 错误码表与端点清单）；敏感项需脱敏 → `FORBIDDEN_VISIBILITY_KEY` 403（禁订阅，改走云函数按需读+脱敏）；禁止集合直读 |
| 指纹失效 | 家长端 watch `parentVisibility`（只推 `orgId/classId/visibilityVersion`）；指纹不等 → 丢弃缓存敏感内容 → `GET /api/v1/parent/scope` 重取 |
| 降级 | watch 断开降 15s 轮询；敏感读不可用 → 全关 + auditLogs + 告警，**绝不静默提权** |
| 离线重放 | `POST /api/v1/sync/replay` 批量重放，outbox 最多 200 条；恢复网络后以服务端重算为准 |
| 超时预算 | 客户端→云函数 5s > 云函数→DB 2s > 云函数→存储 1s（外层 > 内层） |

## 8. 审计维度（Audit）

| 日志 | 内容 | 留存 |
|---|---|---|
| `auditLogs` | 越权 403、关键写（撤销/兑换/导出/结转/口令/规则）、敏感读、**升权 PIN 验证失败及锁定**、代加、可见性变更与拒绝。**服务端直接写，不依赖前端上报，不含 PIN 明文** | ≥6 个月 |
| `switchLogs` | 仅成功切换行为（含平级/降级），时间/账号/from→to/端/结果 | 90 天 |
| 可见性审计 | 每次变更 `VISIBILITY_CHANGE` 同事务写：operatorId+身份、动作、项名、前值/后值、范围(orgId/classId)、时间、原因；敏感项开启与园所锁定/解锁记高等级 | ≥6 个月，停用不删 |
| 拒绝审计 | 班级强开锁定项/红线/未知键/teacher 写 locks → 先写 `VISIBILITY_KEY_DENIED` 再抛 403 | ≥6 个月 |
| 前端补充遥测 | `POST /api/v1/audit/events`（纯前端 403 提示等）仅补充，**不替代服务端审计、不记 PIN 明文**（SPEC §2.5） | 随 auditLogs |

## 8A. 联系方式绑定（绑定流程八维契约）

> 作用域：微信登录账号在登录后补绑手机号/邮箱。**未绑定不阻断登录**——`needBinding` 只是引导信号，不是登录门禁。绑定仅此一次性正向写入；换绑/解绑属另一需求，不在本契约内。

| 维度 | 绑定契约 |
|---|---|
| 鉴权 | `binding-status` 与两个 `bind/*` 均需 `identity` 令牌；`pin:readonly` → 403 `PIN_TOKEN_CANNOT_SWITCH`。目标用户 id **只从令牌取**，不读 body/query（同 §1/§2）。 |
| 归属 | 绑定行写 `userId`（令牌 sub）+ `orgId`（令牌 claims），联合唯一约束按 org 隔离；A 用户令牌不能查/改 B 用户绑定状态。 |
| 验证码校验 | 短信 `otp` / 邮件 `code` **只走服务端注入适配器校验**（`globalThis.__verifyOtp` / `__verifyCode` 之类可注入点），前端不得自报成功、不得传「已验证」布尔；适配器未配置 → 503 `DEPENDENCY_UNAVAILABLE`，不静默放行（对应 §4 能力缝三角 + §5 错误）。 |
| 数据/隐私 | 手机号、邮箱**先做 HMAC 哈希**（服务端密钥来自环境变量，缺失即启动失败）再按哈希查重；**明文不进日志、不进错误响应**；审计仅记「绑定成功 + 联系方式种类」，不记明文。 |
| 写入语义 | 校验通过后写 `users.phone_verified_at`/`email_verified_at`（ISO 8601 UTC），置 `needBinding=false`、返回 `bound`。**不做隐式换绑**：命中 `CONTACT_ALREADY_BOUND` 409 直接拒绝，不覆盖原绑定。 |
| 幂等/并发 | 绑定为一次性正向写；并发重复提交按 HMAC 唯一索引兜底，第二次命中 `CONTACT_ALREADY_BOUND` 409，不产生第二条绑定。 |
| 限流 | 两个 `bind/*` 端点按 IP + 账号双维度限流，验证码校验失败计数与升权共用服务端状态口径（§6）；连续失败锁定，防验证码爆破。 |
| 兼容 | `needBinding`/`bindingMethods` 为 `LoginResult` 新增可选字段 = 向后兼容；老前端忽略即可。错误码逐条语义见 §5 绑定错误码表；机器可读形状见 `openapi.yaml`。 |

### 8A.1 验证码生命周期（发码 → 校验 → 消费）

> 发码端 `send-binding-code` 与校验端 `bind/phone`、`bind/email` 的共享状态契约。实现不得放宽、改名或合并语义。

1. **位宽**：验证码 6 位数字（`^\d{6}$`），服务端生成，明文只经发送适配器出站，任何响应都不回显。
2. **TTL**：300 秒，自签发时刻起算；过期即失效，重新发码不延长既有验证码寿命。
3. **发码冷却**：同 `userId+channel+target` 60s 内只允许发一次；窗口内重复发码 → 429 `RATE_LIMITED`，且不覆盖/刷新上一条验证码。冷却状态与校验失败计数分用两个 key，互不串扰。
4. **尝试上限**：同一验证码最多尝试 5 次。第 1–4 次错 → 403 `VERIFY_FAILED`（仍可重试）；第 5 次失败即锁 → 403 `VERIFY_LOCKED`。两者是不同 code、不同语义（单次错 vs 已锁），绝不合并。
5. **一次性消费**：校验通过即写 `consumedAt`；已消费、已锁定、已过期的验证码一律不可复用，重复提交不再放行。
6. **摘要与密钥**：`targetHash`、`codeHash` 用 HMAC(SHA256, `JWT_SECRET`) 计算；`JWT_SECRET` 来自环境变量、缺失即启动失败，不生成默认值。
7. **明文不出域**：验证码明文、手机号/邮箱明文不进日志、不进审计、不进错误响应；成功响应仅回 `maskedTarget` 脱敏值（如 `138****1234` / `a***@example.com`）。
8. **身份来源**：`userId`（令牌 sub）只从令牌取；`SendBindingCodeInput` 不接受 `userId`/`orgId`，body 里出现即忽略，不用于授权。
9. **依赖失败**：发送适配器缺失或 SDK 报错 → 503 `DEPENDENCY_UNAVAILABLE`，不静默放行、不返回伪造的 `sent:true`。
10. **通道实现**：短信走腾讯云 SMS、邮件走腾讯云邮件推送，复用已有 `CLOUDBASE_SECRET_ID`/`CLOUDBASE_SECRET_KEY`（腾讯云 SecretId/Key）；密钥与模板配置不入库，仅由环境变量/密钥管理服务提供（见 `BACKUP.md` B-3/B-4）。
11. **范围外**：换绑/解绑仍不在契约内；命中 `CONTACT_ALREADY_BOUND` 409 直接拒绝，不隐式覆盖原绑定。
12. **场景隔离（login / binding 互不串扰）**：`verificationCodes` 记录新增 `scene:'login'|'binding'` 字段，作为每条记录的必填维度与查询过滤条件。登录码在签发令牌之前、尚无 `userId`，**按 `phoneHash` 锚定**（手机号 HMAC 摘要，不写 `userId`）；绑定码仍按 `userId` 锚定（第 8 条口径不变）。`codeHash` 输入在既有 `userId|channel|targetHash|code` 基础上**强制包含 `scene`**（登录场景 `userId` 段以 `phoneHash` 代替），使同一手机号同一数字串在两个场景摘要不同。**登录验证码不能用于绑定，绑定验证码不能用于登录**：校验端按 `scene` 过滤，跨场景提交一律 `VERIFY_FAILED`，不回显原因。两个场景各自独立维护 **60s 发码冷却、5 次尝试上限（第 5 次 → `VERIFY_LOCKED`）、一次性消费**，状态按 `scene` 分键存储、互不串扰；登录场景的冷却/计数key 用 `phoneHash` 代替 `userId`。第 1–11 条对绑定场景的既有口径一字不改，继续生效。

## 9. 端点清单（逐条对齐 `platform/server/functions/*` 实际路由）

### 9.1 auth 云函数（`functions/auth/index.ts`）

| Method | Path | 权限 | 说明 / 代码证据 |
|---|---|---|---|
| POST | `/api/v1/auth/login` | 公开 | 微信/手机号登录，签 identity token；`LoginInput`。返回 `{token, identities, policy, needBinding, bindingMethods?, workbuddyToken?}`。**未绑定不阻断登录**：`needBinding=true` 仅引导补绑、token 照常签发；微信通道按 users 的 `phone_verified_at`/`email_verified_at` 判定，`needBinding=true` 时增 `bindingMethods:['phone','email']`。细则见 §9.1.1 |
| POST | `/api/v1/auth/send-login-code` | 公开（无需令牌） | 手机号登录验证码发送；body `{phone:string(11位)}`；成功 `{sent:true, channel:'phone', maskedTarget}`；`SendLoginCodeInput`/`SendCodeResult`。400 `INVALID_ARGUMENT`、429 `RATE_LIMITED`、503 `DEPENDENCY_UNAVAILABLE`（沿用，不新增码）。登录码生命周期与场景隔离见 §8A.1-12 |
| POST | `/api/v1/auth/pin` | 公开 | 孩子口令解析，签 `pin:readonly`（锁单 childId）；`PinLoginInput` |
| GET | `/api/v1/me/binding-status` | identity（pin → 403 `PIN_TOKEN_CANNOT_SWITCH`） | 返回 `{needBinding, phoneBound, emailBound, methods:['phone','email']}`；无请求体 |
| POST | `/api/v1/auth/send-binding-code` | identity（pin → 403 `PIN_TOKEN_CANNOT_SWITCH`） | 发送绑定验证码；body `{channel:'phone'|'email', target:string}`；成功 `{sent:true, channel, maskedTarget}`；60s 冷却 → 429 `RATE_LIMITED`；适配器缺失/报错 → 503 `DEPENDENCY_UNAVAILABLE`；`SendBindingCodeInput`/`SendCodeResult`；生命周期见 §8A.1 |
| POST | `/api/v1/auth/bind/phone` | identity | 绑定手机号；body `{phone:string(11位), otp:string(6位)}`；成功 `{needBinding:false, bound:'phone'}`；`BindPhoneInput` |
| POST | `/api/v1/auth/bind/email` | identity | 绑定邮箱；body `{email:string(≤254), code:string(6位)}`；成功 `{needBinding:false, bound:'email'}`；`BindEmailInput` |
| POST | `/api/v1/me/switch-identity` | identity（pin 403） | 升权重验、重签、旧令牌失效；`SwitchIdentityInput` |
| POST | `/api/v1/me/switch-child` | parent | 多娃切换，免重验、写 auditLog；`SwitchChildInput` |
| GET | `/api/v1/me/identities` | identity | 返回有权限身份清单 `IdentityItem[]`；pin 只返回家长只读项 |
| GET | `/api/v1/me/identity-policy` | identity | 返回 `IdentityPolicy`（levels/escalateRule=delta>=1/retryLimit=5/lockSeconds=60） |

### 9.1.1 login 契约细则（八端身份权威的唯一签发入口）

**请求体**（`LoginInput`，`orgId` 可选）：

| channel | 必填字段 | 验证码来源 |
|---|---|---|
| `wechat` | `code` | 微信 code 换 openid，走适配器 |
| `phone` | `phone`（11 位）、`otp`（6 位登录码） | `POST /api/v1/auth/send-login-code` 签发，见 §8A.1-12 |

- `orgId` **可选**：不传时服务端按 `memberships` 解析该用户**唯一** active `orgId`；存在多个 active org 时前端必须显式指定（未指定 → 400 `INVALID_ARGUMENT`，沿用、不新增码）；显式指定的 orgId 不属于该用户 active memberships（跨园）→ 403 `FORBIDDEN_ROLE`，不泄露该 org 存在性。
- **入口 `orgId` 只是意图，不是权限来源**：解析结果以 memberships 为准，body 的 `orgId/client` 不直接进令牌；最终 `orgId/role/scope/classIdScope/childIdScope/tokenVersion` 全部由 server 依据 memberships + parentChild 重算后写入 JWT claims。

**成功响应** `{token, identities, policy, needBinding, bindingMethods?, workbuddyToken?}`：

- `token`：server 签发的 identity JWT，claims 含 `role/orgId/scope/classIdScope/childIdScope/tokenVersion`（另含 `sub/iat/exp/jti`，identity 含 `membershipRef`），字段定义见 openapi.yaml 的 `TokenClaims`。八端（含单机 app 云登录）**只以该令牌 claims 为身份权威**。
- `identities`：`IdentityItem[]`；`policy`：`IdentityPolicy`；`needBinding`/`bindingMethods` 语义见 §8A。
- `workbuddyToken?`：双头契约第二头（D-M2=A）。server 代建 WorkBuddy SDK 会话后下发的**裸 access token（禁 Bearer 前缀）**；客户端**只保存在内存**，每次请求放入 `X-WorkBuddy-Token`，不写 storage、不进日志、不进其他响应字段或审计。会话未建起来时该字段缺省、不阻断 JWT 登录；受保护端点缺头 → 401 `WB_TOKEN_REQUIRED`（fail-closed，见 §9.10）。机器可读定义见 `openapi.yaml#/components/schemas/LoginResult`。
- **未绑定不阻断登录**（沿用 §8A）：`needBinding` 只是引导信号，不是登录门禁，token 照常签发。

### 9.2 ledger 云函数（`functions/ledger/index.ts`）

| Method | Path | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/v1/ledger/entries` | teacher 本班 | 普通加分；principal 走此端点 → 403；body `AddPointsInput`（delta 整数、可负） |
| POST | `/api/v1/ledger/entries/on-behalf` | 仅 principal | 代加，必带 `onBehalfOfClassId`；写 operatorId/auditLog/notificationOutbox；`OnBehalfInput` |
| POST | `/api/v1/ledger/entries/void` | teacher 本班 / principal 本园 | 软撤留痕（`void=true`，不物理删除）；body `{ledgerId, reason}` |
| GET | `/api/v1/ledger/balance` | parent/teacher/principal | 投影查询，余额永不落库；`?childId=&mergeRatio=`，返回 `{childId,small,big,progress}` |
| POST | `/api/v1/ledger/entries/query` | parent/teacher/principal（JWT） | 流水查询：body `{childId?,classId?,since?,limit?}`，返回 `{rows:LedgerEntry[]}`（at 倒序、含 void 行）；归属由 scoped 注入，本地汇总余额、余额永不落库。契约细则见 openapi.yaml |

### 9.3 redeem 云函数（`functions/redeem/index.ts`）

| Method | Path | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/v1/redeem` | teacher 本班 | 兑换：事务内 ledger 扣款 + redeems + 库存；body `{childId,giftId,idempotencyKey?}`，忽略客户端 cost |
| POST | `/api/v1/redeem/void` | teacher / principal | 撤销兑换：按 ledgerId 精确对冲 + 还原库存 + 审计；body `{redeemId}` |

### 9.4 care 云函数（`functions/care/index.ts`，动态集合段）

集合段 `:collection ∈ {health,medicine,absence,daily,observations,handovers,danger}` → 映射 `care_*` 七集合（不进 ledger、不计分）。`handovers/danger` 家长端不可见（`CARE_READ_SAFETY`）。

| Method | Path | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/v1/care/:collection` | parent/teacher/principal | 列表，带归属 + 分页；敏感集合走审计 |
| POST | `/api/v1/care/:collection` | teacher 本班 | 新增 |
| GET | `/api/v1/care/:collection/:id` | parent/teacher/principal | 详情，敏感读脱敏 + 审计 |
| PATCH | `/api/v1/care/:collection/:id` | teacher 本班 | 更新 |
| DELETE | `/api/v1/care/:collection/:id` | teacher 本班 | 删除（保教记录可删，账本流水不可物理删） |

### 9.5 visibility 云函数（`functions/visibility/index.ts`）

| Method | Path | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/v1/visibility?classId=` | teacher 本班 / principal 任意班 | 读生效配置；`classId` 省略=读园所默认（教师只读）；返回 `VisibilityView` |
| POST | `/api/v1/visibility` | teacher 本班 / principal 任意班或园所 | body `{classId?,config,locks?,reason?}`；`classId` 省略=写园所默认；`locks` 仅园所层 principal 可写 |

### 9.6 parent 云函数（`functions/parent/index.ts`，家长读统一入口）

| Method | Path | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/v1/parent/scope?childId=` | parent / pin | 每次重算 `ParentScope`，前端只消费不缓存为授权依据 |
| GET | `/api/v1/parent/summary?childId=` | parent / pin | 聚合当前可见模块；关模块跳过（**唯一 404 例外**是各 module 端点，summary 跳过不报错） |
| GET | `/api/v1/parent/:module?childId=` | parent / pin | `module ∈ MODULE_KEYS`；关模块 → `MODULE_NOT_VISIBLE` 404 |
| GET | `/api/v1/parent/:module/watch?childId=` | parent / pin | watch 闸门：模块关 → `MODULE_NOT_VISIBLE` 404；敏感项需脱敏 → `FORBIDDEN_VISIBILITY_KEY` 403，禁订阅、走云函数按需读 + 脱敏 |

MODULE_KEYS = `flower|attendance|duty|daily|care|observation`；SENSITIVE_KEYS = `healthTemp|medicineDetail|absenceReason|observationPhoto`。敏感项关 → 200 + 字段级脱敏（保留「已晨检/已服药/缺勤」摘要，移除体温/药名/病因/照片键）。

### 9.7 sync 云函数（`functions/sync/index.ts`）

| Method | Path | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/v1/sync/replay` | 登录用户 | 离线 outbox 重放，幂等去重，服务端重算；body `{commands:[]}` |
| GET | `/api/v1/sync/status` | 登录用户 | 返回 `{maxOutbox, strategies}` |

### 9.8 import 云函数（`functions/import/index.ts`）

| Method | Path | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/v1/import` | principal / teacher（导入期） | 单机备份导入，按原 ledger `id` 幂等去重；body `{backup,classId}` |
| POST | `/api/v1/import/validate` | 登录用户 | 校验备份结构，返回 `{valid,children,ledger,media}` |

### 9.9 兼容维度（Compatibility）

- 新增可选字段 = 向后兼容；删字段/改类型 = 不兼容，走 `/api/v2` 并保留 v1 ≥6 个月。
- 前端不解析 message、不硬编码错误文案来源（按 code 映射），后端改 message 不破坏前端。
- 家长可见性字段增删：10 项为基线、可增不可减（DECISIONS §2.1）；新增键需同步 spec §4A 白名单、`_lib/visibility.ts`、本文、`openapi.yaml`。

## 实现注记（后端可追加，不得改契约字段）

> 本节由后端维护；任何与本文件契约字段的冲突，以契约为准并回报架构师。

### 9.2.1 `POST /api/v1/ledger/entries/query`（JWT 登录态流水查询）

> 机器可读形状见 `openapi.yaml` 同名 path。此处只记失败语义与运行约束。

- 请求体全部可选：`{ childId?, classId?, since?, limit? }`。`since` 为 ISO 8601 字符串，接受 `YYYY-MM-DD` 或带 `Z`/`±hh:mm` 时区的日期时间（如 `2026-12-02T00:00:00Z`），透传前由调用方保证格式；服务端校验后规范为 UTC 毫秒串。其余格式（含中文日期、纯时间戳）一律 400 `INVALID_ARGUMENT`，不静默忽略。`limit` 为正整数，默认 20、上限 100（超限钳制，不报错）。
- 归属字段 `orgId`/`ownerId`/`role` 出现在 body 一律 400 `INVALID_ARGUMENT`；`childId`/`classId` 非字符串或超 128、非法 `since`、非正整数 `limit` 同码。
- 成功：`{ code:0, data:{ rows:[...] }, message:'' }`。`rows` 为 camelCase 的 `LedgerEntry` 数组（`id, orgId, classId, childId, delta, reason, tags, batchId, operatorId, void, voidAt, voidBy, at, settleDate, idempotencyKey`；代加条目另含 `onBehalfOfClassId/notifyStatus`），按 `at` 倒序，**包含 void 行**，余额由客户端本地汇总、永不落库。
- 失败：401 `UNAUTHORIZED`/`TOKEN_EXPIRED`/`TOKEN_INVALID`；403 `FORBIDDEN_ROLE`（无 `LEDGER_READ`）、`FORBIDDEN_CROSS_CLASS`（teacher 传越界 `classId`）；404 `CHILD_OUT_OF_SCOPE`（parent/pin 传越界 `childId`）。越界显式拒绝，不以空数组掩盖。
- 归属由 `repo.scoped` 注入（orgId 恒注入；teacher 再注入 classIdScope，parent/pin 再注入 childIdScope），body 只表达查询意图。
- 与 §3 通用分页包不同：本端点按已对齐契约返回单页 `{rows}`（无 `total`/`page`），供单机 app 本地汇总，故不涉及服务端余额缓存失效。

### 9.10 WorkBuddy Cloud 单端口 HTTP 部署注记（ADR-006 / WORKBUDDY-IMPL-SPEC）

- 传输形态：单进程 `http.createServer` 监听 `$PORT`，HTTP 请求装配成现有 `CloudEvent` 后调各模块 `main()`；响应状态码直接采用 `CloudResponse.statusCode`，不二次改写。每次请求生成 `X-Request-Id` 并回写。请求体仅认 JSON 对象，空体按 `{}`，非对象 400 `INVALID_ARGUMENT`，超过 1MB 返回 413（code 仍为 `INVALID_ARGUMENT`）。
- 双头契约：`Authorization: Bearer <自签 JWT>` 语义完全不变，仍由各模块 `parseContext` 消费；新增 `X-WorkBuddy-Token` 必须是**裸 token**（禁止 Bearer 前缀），仅在数据面 fetch 包装器里换成 `Authorization: Bearer <token>`。该头在 HTTP 层校验格式后从 `event.headers` 删除，不进业务 service、不进日志、不进响应体。格式合法但数据面返回 401 → 沿用 `UNAUTHORIZED`，不重试、不换 anon 重发。
- 公开端点（无需 `X-WorkBuddy-Token`，数据面按 anon）：`auth/login`、`auth/send-login-code`、`auth/pin`、`import/validate`、`sync/status`、`/healthz`。其余端点缺失该头即 401 `WB_TOKEN_REQUIRED`，格式非法即 401 `WB_TOKEN_INVALID`。
- 数据面：camelCase 文档字段机械映射为 snake_case 表列；`care_*` 七集合合并进 `care_reports`，用 `report_type` 判别、业务字段放 `data(jsonb)`；云端 bigint 主键在插入时剔除、回读后转字符串交还业务层。
- 原子性：多表写走 `wb_*` SECURITY INVOKER RPC（SQL 草稿 `server/db/migrations/004_workbuddy_rpc.sql`，迁移前端点按不可用处理）；`runTransaction` 在数据面无等价物，禁止把「非原子 + 标注风险」当作交付。
