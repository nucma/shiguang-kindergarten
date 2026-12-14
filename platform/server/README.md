# 幼儿积分系统 · 后端（CloudBase 云函数 + 文档库）

权威依据：`SPEC.md` §3/§4/§5/§8、`DECISIONS.md` §2/§4/§5、`INVARIANTS.md` 15 条。
本目录只放后端；前端在 `platform/packages/` 与 `platform/apps/`，互不越界。

## 目录职责

```
functions/
  _lib/          context(令牌→身份) / authz(角色矩阵) / repo(归属注入) /
                 audit(双日志) / idempotency(幂等) / errors(错误码) /
                 projection(账本投影) / handler(入口装配) / id / token
  auth/          微信/手机号登录、口令只读令牌、身份切换、孩子切换
  ledger/        普通加分 / 代加(独立端点) / 软撤 / 通知 outbox
  redeem/        兑换 + 撤销（ledger + redeems + 库存 同事务）
  care/          七集合 CRUD + 敏感读审计
  sync/          离线 outbox 重放 + 幂等
  import/        单机备份导入（按原 ledger id 幂等）
db/
  migrations/001_init.sql   建表 + 索引 + 回滚注释
  seed/seed.sql             测试园所（2班/3教师/6孩子，全虚构）
  rls/                      安全规则（只读 watch 过滤，见下）
```

## 关键安全约束（改代码前必读）

1. **账本是唯一真相源**：余额/大红花/进度由 `projection.ts` 从 `ledger` 实时投影，
   **永不落库**。服务端重算 cost/delta，不信客户端传值。
2. **归属注入**：任何读从 `repo.ts::scoped()` 出发，强制拼 `orgId`；家长/pin 再拼
   `childId ∈ 绑定集`；教师拼 `classId ∈ 本班`。禁止裸 `collection().get()`。
3. **四级角色**：`parent(0)/teacher(1)/principal(2)/sysAdmin(3)`。不设独立班主任身份；
   `classes.headTeacherId` 只是岗位标记（D1 通知定位），不进 memberships 角色枚举。
4. **代加**：仅 `principal` 走 `POST /api/v1/ledger/entries/on-behalf`，`onBehalfOfClassId` 必填；
   通知写 `notificationOutbox`，**事务提交后**投递，失败退避重试 3 次 + 告警 sysAdmin。
5. **两类令牌**：`identity`（可切换）/ `pin:readonly`（锁定单 childId、只读、不可切换、短 TTL）。
   pin 会话不挂 memberships，后端禁止映射回统一账号。
6. **撤销只软撤**：`ledger.void=true` + `voidAt/voidBy/voidReason`，永不物理删除。
7. **双日志分表**：`auditLogs`（越权403/关键写/敏感读/升权失败）保留 ≥6 个月；
   `switchLogs`（仅成功切换）保留 90 天。服务端直接写，不记录 PIN 明文。
8. **机器可读错误**：一律 `{ code, data, message }`，code 见 `_lib/errors.ts::Code`。

## 端点速查

| 方法 路径 | 角色 | 说明 |
|---|---|---|
| `POST /api/v1/auth/login` | 公开 | 微信/手机号 → identity token + 身份清单 + 策略 |
| `POST /api/v1/auth/pin` | 公开 | 6 位口令 → pin:readonly token（单 childId） |
| `GET /api/v1/me/identities` | 登录 | 有权限身份清单（sysAdmin 不下发） |
| `GET /api/v1/me/identity-policy` | 登录 | `{levels, escalateRule, retryLimit, lockSeconds}` |
| `POST /api/v1/me/switch-identity` | identity | Δ≥1 重验 + 重签 + 旧令牌失效 |
| `POST /api/v1/me/switch-child` | parent | 切娃免重验 + 审计 |
| `POST /api/v1/ledger/entries` | teacher | 普通加分（本班） |
| `POST /api/v1/ledger/entries/on-behalf` | principal | 代加 + 通知主班教师 |
| `POST /api/v1/ledger/entries/void` | teacher/principal | 软撤留痕 |
| `GET /api/v1/ledger/balance` | 登录 | 投影余额（不落库） |
| `POST /api/v1/redeem` / `/redeem/void` | teacher/principal | 兑换 / 撤销（事务） |
| `GET/POST/PATCH/DELETE /api/v1/care/:collection[/:id]` | 见矩阵 | 七集合 CRUD |
| `POST /api/v1/sync/replay` | 登录 | 离线 outbox 重放 |
| `POST /api/v1/import` | principal | 单机备份导入 |

七集合 collection 名：`health / medicine / absence / daily / observations / handovers / danger`
（对应表 `care_*`）。`handovers`、`danger` 家长端不可见（404）。

## 本地调试

前置：Node ≥ 18、Python 3、`@cloudbase/cli`。

```bash
# 1) 环境变量（真实密钥不入 git）
export JWT_SECRET='dev-only-secret-change-me'
export CORS_ORIGIN='http://localhost:5173'

# 2) 初始化数据库（本地 PG）并灌种子
psql "$DATABASE_URL" -f db/migrations/001_init.sql
psql "$DATABASE_URL" -f db/seed/seed.sql

# 3) 越权与幂等单测（无框架依赖）
npx tsx ../tests/security/idor.spec.ts
#   通过标准：idor.spec: 6/6 passed

# 4) 云函数本地调试（CloudBase CLI）
cloudbase login
cloudbase functions:deploy ledger --env <envId> --force
cloudbase fn invoke ledger --env <envId> --params '{"action":"...","token":"..."}'
```

> 无 CloudBase 环境时，可用 `tests/security/memory-db.ts` 的 `createMemoryDb()` 注入
> `_lib/repo.ts` 的 `DbAdapter`，在纯 Node 下跑 service 层逻辑。

## 部署

```bash
# 云函数逐个部署（骨架阶段先 ledger/redeem/auth）
for fn in auth ledger redeem care sync import; do
  cloudbase functions:deploy "$fn" --env "$ENV_ID" --force
done

# 安全规则：敏感集合禁止客户端 watch；只读集合按 orgId+childId 过滤
#   见 db/rls/README.md
```

## 上线前六问（每模块交付都过）

1. 换 id 能查到别人数据吗？—— `scoped()` 强制 orgId + 归属；越权测试覆盖。
2. 列表数据库调用次数随条数增长吗？—— 单查询 + 分页（默认 20，上限 100）。
3. 写操作重试会怎样？—— 写带幂等键；删除零重试。
4. 每层有超时吗？—— client 5s > DB 2s > 存储 1s（在适配器配置）。
5. 依赖挂了返回什么？—— 结构化错误码，不直接 500 白屏；通知失败告警不静默。
6. 日志带出手机号/token 吗？—— `audit.ts` 有 DROP_FIELDS 黑名单，PIN 绝不入日志。
