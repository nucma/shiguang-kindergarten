# WORKBUDDY-IMPL-SPEC · A 方案精确实现契约

> 架构师签发｜2026-12-11｜依据 ADR-006（取代 ADR-002）
> 这是前后端并行的唯一契约。前后端按本文件逐字实现；有冲突先改本文件再改代码。
> 约定：本文「云端」= WorkBuddy Cloud 托管 PostgreSQL + PostgREST 数据面；「server」= `platform/server/functions/**` 现有 TS 业务层。
> 事实来源：实测 spike（临时目录，已清理）+ 只读 MCP `db_list_tables/db_list_rls/db_exec_sql(mode=read)` + 源码逐行核对。

---

## §1 身份桥双头契约（最关键，逐字实现）

### 1.1 两套身份，两个头，互不混用

server 同时持有两个 token，职责严格分离：

| 头名（大小写按此写） | 携带内容 | 谁产生 | 谁消费 | 缺失去向 |
|---|---|---|---|---|
| `Authorization` | `Bearer <platform 自签 JWT>`（与现状完全相同，cloud.js:157 不动） | server `/api/v1/auth/login`、`/auth/pin` | server 应用层 `parseContext()`（context.ts:119）→ `Context` | 现有行为不变：受保护端点返回 `401 UNAUTHORIZED`；公开端点（login/send-login-code/pin）不需要 |
| `X-WorkBuddy-Token` | **裸 access token，禁止带 `Bearer ` 前缀** | 小程序：server 代建后随 `LoginResult.workbuddyToken` 下发（§1.5）；单机浏览器：前端 `getAccessToken()` | 仅 server 的 DB 适配器 fetch 包装器，换成数据面 `Authorization: Bearer <token>` | 见 1.4，**不静默降级 anon** |

铁律：
- `X-WorkBuddy-Token` 的值不得出现在任何日志、审计记录、`event.body`、响应体、下游业务 service 的入参里。
- server 绝不能用自签 JWT 去填数据面的 `Authorization`；网关验签不认，实测哨兵 token 得 401。
- 前端 `apiFetch(path, body, token)` 的第三个参数（自签 JWT）语义不变；新增的 WorkBuddy token 走请求体内自动获取，不新增第三个之外的参数。

### 1.2 确切头值格式与 server 侧校验

```
X-WorkBuddy-Token: eyJ...（getAccessToken() 原样返回的字符串，无前缀、无引号、无换行）
```

server 在 HTTP 入口做**格式校验（不做真伪校验，真伪由数据面网关裁决）**：

1. 存在且为非空字符串；长度 8–4096 字符；不匹配 `[\r\n]`（防 header 注入）。
2. 若以 `Bearer `（大小写不敏感）开头 → 判为格式错误，按 1.4 处理。理由：双头契约要求裸 token，带前缀会导致数据面出现 `Bearer Bearer ...`。
3. 不校验签名、不解析内容、不比对自签 JWT 的 `sub`——server 无 WorkBuddy 签名密钥，解析即越权。
4. 校验通过后写入请求级 `AsyncLocalStorage`（§4.3），DB 适配器从该上下文读取；业务 service 看不到该值。

### 1.3 数据面注入（实测可行的唯一写法）

spike 已验证：SDK 的 `createCloudFetch` 逻辑是「若请求已有 `Authorization` 则不覆盖」，因此用自定义 fetch 包装器注入，比写 SDK 内部 storage key 更干净：

```ts
// 概念签名（实现细节由后端定，行为必须等同）
createWorkBuddyCloud({
  endpoint: 'https://honghua-points.app.workbuddy.host',
  publishableKey: 'wbpk_dbJ6e99kko7YfkCfsjjRiv_KyACSGShi5rQZVIkN6bNzyJXRzxZAGQg',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  storage: createMemoryStorage(),                  // Node 无 localStorage，必须显式传
  fetch: (input, init) => {
    const h = new Headers(init?.headers);
    const wb = workbuddyTokenStorage.getStore();   // §4.3 AsyncLocalStorage
    if (wb) h.set('Authorization', `Bearer ${wb}`);
    return realFetch(input, { ...init, headers: h });
  },
})
```

实测出站头（两探针一致）：
`authorization: Bearer <token>` + `x-wb-webapp-access-key: wbpk_...`，**无 Origin/Referer**，网关接受。

### 1.4 缺失/失效行为（定死，前后端不得自行放宽）

| 场景 | server 行为 | HTTP | 响应 `code` |
|---|---|---|---|
| 受保护端点，无自签 JWT | 现有 `parseContext` 拒绝 | 401 | `UNAUTHORIZED`（沿用） |
| 受保护端点，有自签 JWT，无 `X-WorkBuddy-Token` | **fail-closed**，不降级 anon | 401 | `WB_TOKEN_REQUIRED`（新增） |
| `X-WorkBuddy-Token` 格式非法（1.2 三条） | fail-closed | 401 | `WB_TOKEN_INVALID`（新增） |
| token 合法但数据面返回 401（过期/伪造） | 透传失败，**不重试**、不换 anon 重发 | 401 | `UNAUTHORIZED`（沿用；不暴露网关细节） |
| 公开端点（`auth/login`、`auth/send-login-code`、`auth/pin`、`import/validate`、`sync/status`） | 允许无 `X-WorkBuddy-Token`，数据面按 anon | 按业务 | 按业务 |

为什么不放宽到 anon：spike 实测 anon 查询返回 `status 200 / rows 0 / error null`。静默降级会把「身份桥断了」伪装成「没有数据」，家长端/教师端看到空列表而不报错，是最难排查的失败模式。fail-closed 让断缝在第一行验收就暴露。

`WB_TOKEN_REQUIRED`/`WB_TOKEN_INVALID` 两个错误码由架构师在此签发，后端须同步进 `errors.ts` 的 `Code` 与 `CODE_STATUS`（均为 401），并同步 `API.md` 错误码表与 `openapi.yaml`。

### 1.5 第二头生产者：server 代建会话并随登录响应下发（D-M2=A 裁决）

> 本节原写「前端必须补 `sendOtp/verifyOtp` 建 SDK 会话」，按用户裁决 D-M2=A 更新为：**小程序全经 server 的 `/api/v1`，不直连 WorkBuddy SDK；第二头由 server 代建会话后随登录响应下发。** 原方案适用于单机 `app/assets/cloud.js` 的浏览器形态，该文件不改、继续按原逻辑运行。
>
> **优先级声明**：本节取代 §1.1 表格中「`X-WorkBuddy-Token` 谁产生 = 前端 `client.auth.getAccessToken()`」一行；该行描述的是单机浏览器形态，小程序形态一律以本节为准（第二头由 server 下发，客户端只透传）。

现状（PROJECT_STATE 2026-12-10 已记录）：`cloud.js` 的 JWT 登录**不产生 SDK 会话**，`client.auth.getAccessToken()` 返回 undefined（spike 复现）。在 server 形态下由 server 补齐这一环：

1. JWT 登录成功（微信 `code` 通道或手机号 OTP 通道）→ server 以该用户的手机号在 server 进程内调 `sendOtp({phone})` → `verifyOtp({...})` → `getAccessToken()`，建立 WorkBuddy 会话。手机号来源：微信通道由 `POST /api/v1/auth/wechat-phone` 解密 `getPhoneNumber` 凭证得到（D-M1=B，端点契约草稿见 `MINIAPP-IMPLEMENTATION-SPEC.md §2.7`，待正式签发进 `API.md`/`openapi.yaml`）；手机号通道由登录请求本身提供。
2. 取到的裸 access token 作为 `LoginResult.workbuddyToken` 随登录响应下发（新增可选字段，向后兼容；机器可读定义见 `openapi.yaml#/components/schemas/LoginResult`）。SDK 会话建不起来时该字段缺省，**不阻塞 JWT 登录本身**。
3. 客户端把 `workbuddyToken` **只保存在内存**，每次请求由统一的 `apiFetch` 加 `X-WorkBuddy-Token` 裸 token；`Authorization: Bearer <自签 JWT>` 语义不变。**小程序端不再自行调 `sendOtp/verifyOtp/getAccessToken()`**。
4. 受保护端点缺该头仍按 1.4 得 401 `WB_TOKEN_REQUIRED`（fail-closed，不降级 anon）；客户端按 401 统一提示「云端身份未就绪，请重新登录云端账号」，不得清空 JWT 后无限拉登录页。
5. 安全不变量：裸 token 只在内存与 HTTPS 请求头中出现；不进 storage、不进日志、不进 `event.body`、不进响应体其他字段、不进审计记录。server 收到后只在数据面 fetch 包装器（§1.3）里换成 `Authorization: Bearer <token>`，业务 service 看不到该值，格式校验规则（§1.2）逐字不动。

**需实测**：server 下发的 token 对应的 WorkBuddy uid 是否与 `memberships.owner_id` / `parent_child.parent_user_id` 同一 id 空间。这是 RLS 命中的前提；部署后第一条端到端必须验证（own 行 >0，他人行 =0）。无 AppID/主体/备案域名阶段（D-M4）可先用手机号通道在 H5 形态验证前半段，边界见 `MINIAPP-IMPLEMENTATION-SPEC.md §14`。

---

## §2 schema 映射表（最大工作量项，逐集合定死）

### 2.0 云端真实存在的 11 张表（只读 MCP 实测，禁止臆造其他表名）

| 表名 | 真实列（snake_case，`id` 均为 `bigint GENERATED ALWAYS AS IDENTITY`） |
|---|---|
| `organizations` | id, owner_id, org_id, name, plan, config(jsonb), identity_config(jsonb), created_at, deleted_at |
| `profiles` | id, owner_id, org_id(nullable), openid, phone, display_name, created_at, deleted_at |
| `memberships` | id, owner_id, org_id, user_id, role, class_ids(text[]), status='active', created_at, deleted_at |
| `parent_child` | id, owner_id, org_id, parent_user_id, child_id, relation, created_at, deleted_at |
| `classes` | id, owner_id, org_id, class_id, name, grade, head_teacher_id, teacher_ids(text[]), term, created_at, deleted_at |
| `children` | id, owner_id, org_id, class_id, **child_id**, name, gender, color, active, joined_at, note, parent_code, created_at, deleted_at |
| `ledger` | id, owner_id, org_id, class_id, child_id, delta, reason, tags(text[]), batch_id, operator_id, on_behalf_of_class_id, notified_at, void, void_at, void_by, at, settle_date(date), idempotency_key |
| `redeems` | id, owner_id, org_id, class_id, child_id, gift_id, cost_small, cost_big, ledger_id, instant, status, void, void_at, at |
| `gifts` | id, owner_id, org_id, kind='gift', name, config(jsonb), grades(text[]), active, created_at, deleted_at |
| `configs` | id, owner_id, org_id, class_id(nullable), class_level(jsonb), grades(jsonb), attendance(jsonb), duty(jsonb), safety(jsonb), term(jsonb), storage(jsonb), created_at, updated_at |
| `care_reports` | id, owner_id, org_id, class_id, child_id(nullable), **report_type**, date, data(jsonb), at, created_at, deleted_at |

每表 `owner_id text NOT NULL DEFAULT auth.uid()`；RLS 33 条、4 个 SECURITY INVOKER helper（`is_org_member` / `can_manage_org` / `can_manage_class` / `can_read_child`）全部用 `auth.uid()`。

### 2.1 有对应表的集合（server 集合名 → 云端表）与字段映射

| server 集合（repo.ts） | 云端表 | 关键字段映射（server camelCase → 云端 snake_case） | 备注 |
|---|---|---|---|
| `organizations` | `organizations` | orgId→org_id, identityConfig→identity_config, classLevel（若在此）→config/class_level | 表内无 class_level；园所默认配置以 `configs.class_level` 为准（class_id 为 null 的行） |
| `memberships` | `memberships` | userId→user_id, orgId→org_id, classIds→class_ids, role/status 同名 | RLS `memberships_select` 仅 `owner_id = auth.uid()`；login.ts 查 `where({userId})` 会查不到他人，须改查本 uid 的 membership（见 2.4） |
| `parentChild` | `parent_child` | parentUserId→parent_user_id, childId→child_id, orgId→org_id | 表名蛇形；RLS `parent_user_id = auth.uid()` |
| `classes` | `classes` | classId→class_id, classLevel→（无列，见 configs）, teacherIds→teacher_ids, headTeacherId→head_teacher_id | — |
| `children` | `children` | childId→**child_id（真实列存在）**, parentCode→parent_code, joinedAt→joined_at | 云端同时有 `id`(bigint) 与 `child_id`(text)；server 的 `childId` 业务 id 对应 **`child_id` 列**，不是 `id` |
| `ledger` | `ledger` | orgId→org_id, classId→class_id, childId→child_id, batchId→batch_id, operatorId→operator_id, onBehalfOfClassId→on_behalf_of_class_id, voidAt→void_at, voidBy→void_by, settleDate→settle_date, idempotencyKey→idempotency_key, **voidReason → 云端无列** | `delta:integer`、`void:boolean`、`tags:text[]` 类型可直接对应；幂等键列已存在（有利面） |
| `redeems` | `redeems` | orgId/classId/childId/giftId/ledgerId/costSmall/costBig/voidAt → snake_case；**voidBy/voidReason/idempotencyKey 云端无列** | 见 2.4 待决 |
| `gifts` | `gifts` | orgId→org_id, name, active, grades(text[]), createdAt→created_at；`kind` 默认 'gift'；**无 stock/type/costSmall/fulfill/weeklyLimit/instantRedeem 列** | 疑在 `config(jsonb)` 内，字段名**需实测/需确认**，不得臆造。server `Gift.stock/costSmall/type/fulfill/weeklyLimit` 落点待定 |
| `configs` | `configs` | orgId/classId→org_id/class_id；`classLevel/grades/attendance/duty/safety/term/storage` 均为 jsonb，与 server 同名配置段一一对应；updated_at 存在 | 字段口径最接近，优先打通 |
| `organizations`（server 同名） | `organizations` | `identityConfig`→identity_config(jsonb)；`config`→config(jsonb) | — |
| `users`（server 用，非 BUSINESS_COLLECTIONS） | `profiles`（**近似但不等价**） | `phone_hash/email_hash/phone_verified_at/email_verified_at` → 云端 profiles **没有这些列**；`phone`→phone，`openid`→openid，`displayName`→display_name | **阻塞登录**：`login.ts:36`/`binding.ts:71` 按 phone_hash 反查用户，云端无此列。需 ADD COLUMN + 唯一索引，或改按 phone 精确查（须先脱敏/验签，不得明文比对哈希口径） |
| `parentChild` | `parent_child` | parentUserId→parent_user_id, childId→child_id | 注意 RLS 用 `parent_user_id = auth.uid()`，故该列必须存 WorkBuddy uid |

### 2.2 care 七集合合并进 `care_reports` 的判别列设计（定死）

`care_reports` 真实列：id, owner_id, org_id, class_id, child_id(nullable), **report_type(text NOT NULL)**, **date(date NOT NULL)**, **data(jsonb NOT NULL default '{}')**, at, created_at, deleted_at。

判别列 = `report_type`，取值逐字使用 server `CareKey`（`care/types.ts`）：

| server 集合 | `report_type` 值 | child_id | 业务字段落点 |
|---|---|---|---|
| `care_health` | `health` | 必填 | 原文档字段全部塞进 `data` jsonb（camelCase 保留，读取时原样展开） |
| `care_medicine` | `medicine` | 必填 | 同上 |
| `care_absence` | `absence` | 必填 | 同上 |
| `care_daily` | `daily` | 必填 | 同上 |
| `care_observations` | `observations` | 必填 | 同上（photoKey 亦在 data 内） |
| `care_handovers` | `handovers` | **空的**（班级级，types.ts:CHILD_BOUND 不含 handovers） | 同上 |
| `care_danger` | `danger` | 必填 | 同上 |

- `date` 取 server 文档的 `date` 字段（缺则用 `at` 的 UTC 日期），`at` 用 server 的 `at`。
- `data` jsonb 是**原文档除归属字段外的完整透传**，字段名保持 server camelCase；不做逐字段拆分，避免臆造云端列。
- RLS 注意（实测策略 `care_reports_select`）：`can_manage_class(org_id,class_id) OR (report_type <> ALL('{health,medicine,absence}') AND parent_child 命中)`。即家长直接读被排除的三类是**云端已有边界**；与 server `SENSITIVE_READ` 不完全一致，以「取交集、更严者胜」实现，server 侧 `assertCan(CARE_READ_SENSITIVE)` 与审计照旧。
- 适配器为 care 集合查询时强制追加 `.eq('report_type', <上表值>)`；写入时强制注入 `report_type/date/data/org_id/class_id/child_id`，`owner_id` 省略由 DEFAULT 填。

### 2.3 通用字段与 id 规则（所有表适用）

- server `orgId/classId/childId/userId/parentUserId` → `org_id/class_id/child_id/user_id/parent_user_id`；其余 camelCase→snake_case 一律按此规则机械转换。
- server 文档的 `_id`/`id` 是业务字符串 id；云端 `id` 是 `bigint GENERATED ALWAYS AS IDENTITY`：**插入时必须剔除 server 传入的 id**，插入后回读 `id` 并转成字符串交还业务层。业务 id 若需稳定外键（如 `ledger_id`、`gift_id`、`class_id`、`child_id`），继续使用对应 text 列，不用 bigint id。
- 「软删」统一映射 `deletedAt`→`deleted_at`（`gifts/classes/children/memberships/parent_child/care_reports/organizations/profiles` 有此列；`ledger/redeems/configs` 无，禁止对其写 deleted_at，用 `void/void_at` 或 UPDATE）。
- 时间统一 UTC ISO 8601 字符串写入 `timestamptz/date`。
- `owner_id` 在任何写入中都不由 server 传值，交给 `DEFAULT auth.uid()`；server 仍用 `stampOrg()` 注入 `orgId`（→org_id）。

### 2.4 云端无对应表的 server 集合（10 个，逐项定死处理）

这些集合来自 `repo.ts:BUSINESS_COLLECTIONS` 与 service 实际调用，云端 11 张表中**不存在**，禁止映射到任意现有表充数：

| server 集合 | 实际引用（grep 证据） | 处理方案 |
|---|---|---|
| `verificationCodes` | otp-code.ts 6 处 | **新建表** `verification_codes(org_id,owner_id,phone_hash,channel,scene,target_hash,code_hash,attempts,consumed_at,expires_at,created_at)`；无此表则登录/绑定发码端点不可用 |
| `users` | login.ts 6、binding.ts 6 | 用 `profiles` + 补列（见 §2.1 表末行）；无补列则手机号登录、绑定不可用 |
| `idempotencyKeys` | idempotency.ts 7 处 | **新建表** `idempotency_keys(org_id,key,action,result_ref,created_at,expires_at)`，`UNIQUE(org_id,key)`；无此表则所有写端点幂等失效 |
| `notificationOutbox` | ledger/service.ts、notify.ts 5 处 | **新建表** `notification_outbox(org_id,job_id,class_id,child_id,ledger_id,status,attempts,next_at,created_at)`；无此表则代加通知不可用 |
| `auditLogs` | audit.ts 4 处 + 各 service | **新建表** `audit_logs(org_id,actor_id,action,result,target(jsonb),created_at)`；server-only（RLS 开启但不 GRANT 给 anon/authenticated，仅 SECURITY DEFINER/RPC 或 MCP 可达） |
| `switchLogs` | switch service 1 处 | 并入 `audit_logs`，`action='identity_switch'`，**不单建表**（无独立消费者，避免能力缝孤儿） |
| `parentVisibility` | visibility service 1 处 | **新建表** `parent_visibility(org_id,class_id,config(jsonb),locks(jsonb),version,updated_at)`；无此表则家长可见性端点不可用（不可映射 configs：configs 无 locks/version 列） |
| `tags` | 仅 `BUSINESS_COLLECTIONS` 声明，service 零调用 | **不建表**，从 BUSINESS_COLLECTIONS 移除或标注本轮不实现 |
| `devices` | 仅声明，零调用 | 同上 |
| `attendance` / `dutyLog` | 仅声明，零调用（保教记录走 care_reports） | 同上（`duties` 亦零调用） |

约束：以上「新建表」只允许通过 MCP `db_exec_sql(mode=migrate)` 由架构师/运维在部署阶段执行；**本契约文档阶段一律不写库**。每张新表按 security-baseline：开启 RLS、GRANT 到 authenticated/anon 并按最小权限、owner_id 列 `DEFAULT auth.uid()`。

### 2.5 映射完成前的端点可用性（如实评估）

| 状态 | 端点 | 原因 |
|---|---|---|
| **可用**（需先完成 §1 身份桥 + 通用字段映射） | `GET /api/v1/ledger/balance`、`POST /ledger/entries/query`、`GET /care/:key[/:id]`（读）、`GET /visibility`、`GET /parent/*`、`GET /me/identities`、`GET /me/identity-policy`、`GET /sync/status` | 只读写已存在的 9 张表/profiles，且字段映射可机械完成 |
| **必须等新表** | `POST /auth/send-login-code`、`/auth/login`、`/auth/pin`、`/auth/send-binding-code`、`/auth/bind/*`、`/me/binding-status` | 依赖 `verificationCodes` + `users/profiles` 补列 |
| **必须等新表 + RPC** | `POST /ledger/entries`、`/ledger/entries/on-behalf`、`/ledger/entries/void`、`/redeem`、`/redeem/void`、`/sync/replay`、`/import` | 依赖 `idempotencyKeys`、`notificationOutbox`（代加）、`auditLogs`，且多表写入须走 §3 RPC |
| **必须等新表（可见性）** | `POST /visibility`、家长模块 watch 闸门 | 依赖 `parentVisibility` |
| **不可用（本轮不实现）** | 任何假设 `tags/devices/attendance/dutyLog` 存在的调用 | 零消费者，按能力缝规则删除/不实现 |

---

## §3 事务原子性方案（二选一，已决：RPC，不采用非原子）

### 3.1 决策与理由

spike 与 SDK 文档确认：PostgREST 数据面**无 `runTransaction` 等价物**（每个请求是独立 HTTP 调用）。现有 `db.runTransaction()` 用于：

- `ledger/service.ts:69/107/202`：写流水 + 幂等键（+ 代加的审计 + outbox）
- `redeem/service.ts:72/139`：库存/余额校验 + ledger 扣款 + redeems + 幂等键；撤销时反向
- `otp-code.ts:192`、`binding.ts:116/154`、`import/service.ts`：多表写

**决定：改用云端 SECURITY INVOKER RPC 函数承载上述原子操作**，不接受「非原子 + 标注风险」。理由：兑换涉及 `stock` 扣减与余额校验，非原子会出现超卖/负余额，属 P0 数据正确性缺陷，不能靠标注风险交付。

**为何 SECURITY INVOKER 而非 DEFINER**：DEFINER 绕过 RLS，等于把 §1 辛苦搭好的用户身份桥作废，越权面回到「服务端一段代码决定一切」。INVOKER 在函数调用者身份下执行，RLS 照旧生效，原子性由单个函数调用天然保证（函数体内多条 SQL 在同一事务）。server 仍保留 `assertCan/requireChildInScope/requireClassInScope` 作为业务层第二道闸——两道闸取交集。

### 3.2 函数签名草稿（需 migrate 新建；本轮不写库）

命名统一 `wb_` 前缀；返回 JSONB 便于 server 解析；参数全为 text/integer/jsonb，避免 bigint 暴露。以下为**签名与语义草稿**，字段以 §2 实测列为准，落地前须由后端按真实 `gifts.config` 结构补齐 body。

```sql
-- 1) 普通加分 / 代加：原子写流水 + 幂等键（+ 代加审计与 outbox）
create or replace function public.wb_ledger_add(
  p_org_id text, p_class_id text, p_child_id text,
  p_delta integer, p_reason text, p_tags text[], p_batch_id text,
  p_operator_id text, p_on_behalf_of_class_id text, p_settle_date date,
  p_at timestamptz, p_idempotency_key text, p_is_on_behalf boolean default false
) returns jsonb language plpgsql volatile security invoker as $$ ... $$;
-- 语义：先 INSERT idempotency_keys（唯一冲突→返回 {conflict:true} 不写流水）；
--       INSERT ledger(owner_id 默认 auth.uid(), org_id,... idempotency_key=p_key)；
--       代加时另 INSERT audit_logs 与 notification_outbox；全部成功返回 {entry:<row>}。

-- 2) 软撤流水
create or replace function public.wb_ledger_void(
  p_org_id text, p_ledger_bigint bigint, p_void_at timestamptz,
  p_void_by text, p_reason text
) returns jsonb language plpgsql volatile security invoker as $$ ... $$;
-- 语义：UPDATE ledger SET void=true,... WHERE id=p_bigint AND org_id=p_org_id AND void=false；
--       影响行数 0 → 返回 {not_found:true} 或 {already_voided:true}，由 server 映射 404/409；写审计。

-- 3) 兑换（最关键，防超卖）
create or replace function public.wb_redeem_create(
  p_org_id text, p_class_id text, p_child_id text,
  p_gift_bigint bigint, p_cost integer, p_cost_big integer,
  p_week_start date, p_at timestamptz, p_idempotency_key text
) returns jsonb language plpgsql volatile security invoker as $$ ... $$;
-- 语义：SELECT ... FROM gifts WHERE id=p_gift_bigint AND org_id=p_org_id FOR UPDATE（行锁）；
--       从 gifts.config(jsonb) 取 stock/type/fulfill/weeklyLimit/instantRedeem（真实键名待核）；
--       校验库存/周限/开放年级/余额（余额从 ledger 未撤销行 SUM(delta) 现算，不落库）；
--       INSERT ledger(负 delta) + INSERT redeems + 条件扣减 stock + 幂等键；任一失败整体回滚。

-- 4) 撤销兑换：反向 ledger + redeems + 库存归还 + 审计
create or replace function public.wb_redeem_void(
  p_org_id text, p_redeem_bigint bigint, p_at timestamptz, p_void_by text
) returns jsonb language plpgsql volatile security invoker as $$ ... $$;

-- 5) 验证码发码/消费（原子 60s 冷却 + 一次性）
create or replace function public.wb_otp_consume(
  p_org_id text, p_phone_hash text, p_scene text, p_code_hash text, p_now timestamptz
) returns jsonb language plpgsql volatile security invoker as $$ ... $$;

-- 6) 身份/孩子切换写审计（可选，普通 INSERT 即可；列出仅为完整）
create or replace function public.wb_audit_write(
  p_org_id text, p_action text, p_result text, p_target jsonb, p_at timestamptz
) returns jsonb language plpgsql volatile security invoker as $$ ... $$;
```

### 3.3 调用与降级约定

- server 适配器暴露 `rpc(name, args)`（SDK `cloud.database.rpc()`；spike 已确认导出 `WorkBuddyDatabaseModule` 且文档明确 rpc 可用），不走 `collection()` 模拟事务。
- 幂等语义不变：`idempotencyKey` 由 server 生成并作参数传入；唯一冲突由函数返回 `{conflict:true}`，server 映射 `409 IDEMPOTENCY_CONFLICT`，不重试。
- 401（token 失效）时不重试 RPC；写操作禁止自动重试，避免重复扣款。
- 若 RPC 函数尚未建（迁移未完成），对应端点按 §2.5 标为不可用，**不得**退回多请求非原子实现。
- `import/service.ts` 的批量导入：逐条调用 `wb_ledger_add`；跨条原子性不保证（导入是运维操作，失败可重跑，按原 id 幂等去重）。

---

## §4 HTTP 入口与路由映射契约（文件级职责 + 导出签名）

### 4.1 模块清单与路由归属（源码核对：functions 下 8 个业务模块）

每个模块已导出 `main(event: CloudEvent): Promise<CloudResponse>`（`CloudResponse = {statusCode, headers, body: ApiResponse}`）。按路径前缀分发：

| 路径前缀 | 模块 | 导出 | 说明 |
|---|---|---|---|
| `/api/v1/auth/`、`/api/v1/me/` | `functions/auth/index.ts` | `main` | 含 3 个公开路由 + 8 个鉴权路由（见下） |
| `/api/v1/ledger/` | `functions/ledger/index.ts` | `main` | 5 路由 |
| `/api/v1/redeem` | `functions/redeem/index.ts` | `main` | 2 路由 |
| `/api/v1/care/` | `functions/care/index.ts` | `main` | 动态集合段，4 方法 |
| `/api/v1/parent/` | `functions/parent/index.ts` | `main`（另有 `createMain(db)`） | 动态模块段，仅 GET |
| `/api/v1/visibility` | `functions/visibility/index.ts` | `main`（另有 `createMain(db)`） | GET/POST |
| `/api/v1/sync/` | `functions/sync/index.ts` | `main` | 2 路由 |
| `/api/v1/import` | `functions/import/index.ts` | `main` | 2 路由 |
| `/healthz` | 新增 `http/router.ts` 内建 | — | 存活探针，返回 `{code:0,data:{ok:true},message:''}` |

注意 `/api/v1/me/*` 归属 auth 模块（路由表写在 auth/index.ts），不要为 `me` 单建模块。

### 4.2 HTTP → CloudEvent 装配（字段逐项定死）

`CloudEvent` 定义见 `handler.ts:9-19`：`{ action?, path?, method?, body?, queryString?, headers?, token?, ip?, requestId? }`。

| CloudEvent 字段 | HTTP 来源 | 规则 |
|---|---|---|
| `path` | `new URL(req.url,'http://localhost').pathname` | **完整保留** `/api/v1/...`，含动态段；不得归一化（归一化由各模块自己处理） |
| `method` | `req.method` | 大写 |
| `body` | 请求体 JSON.parse | `Content-Type: application/json`；空体→`{}`；非对象→400 `INVALID_ARGUMENT`；**上限 1MB**，超限→413 |
| `queryString` | `URLSearchParams` | `Record<string,string>`，重复键取最后一个 |
| `headers` | `req.headers` | 原样小写键传入；`parseContext` 同时认 `Authorization`/`authorization`（context.ts:111） |
| `token` | **不设置** | 只走 `Authorization` 头，避免双来源分叉 |
| `ip` | `req.socket.remoteAddress` | 反向代理后取 `x-forwarded-for` 第一段（若存在） |
| `requestId` | `randomUUID()` | 每次请求新生成，写进响应头 `X-Request-Id` |

`X-WorkBuddy-Token` 从 `req.headers` 中读取并校§1.2 后，从传给业务模块的 `event.headers` 中**删除**，避免业务层误用/日志泄露。

### 4.3 文件级职责与导出签名（新增 4 个文件，不改现有业务模块）

```
server/http/
  index.ts       # 进程入口：读 $PORT → createApp() → listen('0.0.0.0', port)
  app.ts         # export function createApp(deps?: { db?: DbAdapter }): http.RequestListener
  router.ts      # export function dispatch(event: CloudEvent): Promise<CloudResponse>
  request.ts     # export async function toCloudEvent(req: IncomingMessage): Promise<CloudEvent>
  context.ts     # export const workbuddyTokenStorage: AsyncLocalStorage<string | undefined>
```

- `context.ts`：请求级 token 容器。仅 `app.ts` 用 `workbuddyTokenStorage.run(token, () => router...)` 设置；DB 适配器 fetch 包装器用 `workbuddyTokenStorage.getStore()` 读取。这是「server 读完不向下游透传」的实现手段。
- `router.ts`：按 §4.1 前缀表选模块 `main`；未命中返回 `{statusCode:404, headers:{}, body:{code:'NOT_FOUND',data:null,message:'no such endpoint'}}`；`main` 抛异常用 `fail(e)`（errors.ts:89）统一映射。
- `app.ts`：try/catch 包住 dispatch；把 `CloudResponse` 写成 `statusCode` + `content-type: application/json; charset=utf-8` + `X-Request-Id` + `JSON.stringify(body)`；未捕获异常 → 500 `INTERNAL`。
- `index.ts`：`const port = Number(process.env.PORT)`；非正整数则启动即失败（不自动换端口，配置错误大声失败）；监听 `0.0.0.0`；进程级只初始化一次 cloud client 与 DbAdapter。
- 模块 `main` 的鉴权仍由各模块内部 `parseContext`/`createHandler` 负责，HTTP 层**不重复做 JWT 校验**；HTTP 层只做 §1.2 的 WorkBuddy token 格式校验。

### 4.4 状态码映射（保持现有语义，不新增分叉）

- 业务错误：`errors.ts CODE_STATUS` 是唯一来源（401/403/404/400/409/429/500/503），HTTP 层直接采用 `CloudResponse.statusCode`，不二次改写。
- `WB_TOKEN_REQUIRED`/`WB_TOKEN_INVALID` → 401，由 §1.2 校验点构造 `fail(new AppError(...))`。
- 数据面 401/42501/42P01/23505 由 DB 适配器翻译成现有 `AppError`（401→`UNAUTHORIZED`；42501→`FORBIDDEN_ROLE` 或 `NOT_FOUND` 按读/写；42P01→`INTERNAL` 并记运维告警；23505→`IDEMPOTENCY_CONFLICT` 或 `CONTACT_ALREADY_BOUND` 按场景），禁止把 PostgreSQL 原始 code 直接吐给前端。

### 4.5 端到端验收（部署后第一条，覆盖成功流 + 关键错误流）

1. `GET /healthz` → 200 `{code:0,data:{ok:true}}`。
2. 真手机号走 `POST /auth/send-login-code` → `POST /auth/login` 拿自签 JWT；**server 在该 `/auth/login` 内以同一手机号代建 WorkBuddy 会话（`sendOtp/verifyOtp/getAccessToken`），把裸 token 作为 `LoginResult.workbuddyToken` 随响应下发**（§1.5，D-M2=A）；小程序端不自行调 SDK，从响应取该字段放入 `X-WorkBuddy-Token`。
3. 带双头调 `POST /ledger/entries/query`（body `{}`）→ 200 且 `rows.length` 与库中本人/org 行一致（**own 行 >0 是身份桥成功判据**）。
4. 用 B 用户的双头读 A 的 childId → 404 / 0 行（越权用例）。
5. 去掉 `X-WorkBuddy-Token` 调同一端点 → 401 `WB_TOKEN_REQUIRED`（fail-closed 判据）。
6. 带 `X-WorkBuddy-Token: Bearer xxx`（带错前缀）→ 401 `WB_TOKEN_INVALID`。
7. `POST /redeem` 并发两次同 idempotencyKey → 一次 200、一次 409 `IDEMPOTENCY_CONFLICT`，库存不重复扣（RPC 原子性判据）。
8. 第 3 步若返回 0 行且无错误 → **先怀疑 id 空间不一致**（自签 JWT sub vs WorkBuddy uid），核对 `memberships.owner_id` 与本 token 的 uid，不得判为「暂无数据」。
