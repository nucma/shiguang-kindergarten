# 拾光 · 路径 A 云架构现状核查报告

> 架构师 高见远｜2026-12-14｜只读核查（未改任何代码、未开服、未写库、未花钱）
> 任务来源：主理人指出上一轮 `cloud-service-plan.md` 把路径 A 描述成"从零搭服务器+备案、数周至两月"，**遗漏了 `platform/` 里已存在的一整套云架构代码库**。本报告逐个 Read/Grep 用证据说话，并纠正上一轮不准确之处。
> 证据口径：文件绝对路径 + 行号 + 原文；对"已部署"的判断来自 2026-12-14 对公开域名的只读探测。

---

## 给老师的一页纸结论

你手上其实有**两套东西**，不是两套重复的软件：

- **`app/`** —— 你现在双击就能用的单机版。功能最全（红花树、7 个 tab、教室大屏、签到值日），数据存在这台电脑的浏览器里。
- **`platform/`** —— 一年多前团队就已经搭好的"上云版骨架"。**后端几乎写完了**（登录、账本、兑换、保教、家长权限等 29 个接口），云数据库的表也建好了。但**给用户看的云版页面还是"占位样板"**——显示的是"陈奕礼 6 朵花"这种写死的假数据，还没接真数据。

一句话关系：**它们是同一个产品的两个形态，共用同一套算分规则；`app/` 是能用的成品，`platform/` 是云端的半成品地基。**

关于上一轮说的"要花几个月搭服务器+备案"——**这句话要改**。云服务其实早就开通了，域名也有，不需要自己买服务器、也不需要为网页版单独备案（只有将来做微信小程序提审才要 AppID 和企业主体）。真正还没做完的是三件事：①把写好的后端真正部署上线（现在域名打不开接口）；②把云版页面从假数据改成真数据；③验证一个关键身份问题（下面第 6 节，不解决会导致"登录后一条数据都看不到"）。

---

## 核心结论速览

| 问题 | 结论 | 完成度/状态 |
|---|---|---|
| 1 两套代码库关系 | 同产品两形态，共用 `@hhf/core` 算分规则，`cloud.js` 作桥；数据模型同源但结构不同（JSON vs 16 张关系表） | — |
| 2 云后端完成度 | 代码骨架 ~90% 完成、可本地起服；但①写操作原子性未接线（RPC 孤儿）②server 实际**未部署**③真 OTP/身份桥未端到端 | 约 65%（能读不能用写） |
| 3 前端云版 | 6 个端目录+dist 都在，但**全是硬编码占位的静态样板**，功能远不如单机 app | 约 15%，**不能直接用** |
| 4 路径 A 工作量 | 技术大头=前端接真数据+RPC 原子性收口+身份桥实测+数据迁移；基础设施大头≈0（已开通），只有微信小程序资质绕不过 | 见 §4 |
| 5 实时同步 | PostgREST 无 watch；现实方案=**15s 轮询（准实时，最坏 15 秒延迟）**；要秒级需新做 SSE，本轮没有 | 准实时 |
| 6 身份桥 | 自签 JWT `sub`=server 用户文档 id ≠ 云端 `auth.uid()`=WorkBuddy uid，未实测；不解决→RLS 命中 0 行且不报错 | P0 阻断，须先做端到端实验 |

---

## §1 两套代码库的关系

### 1.1 不是两套独立实现，是同一产品的两个形态 + 一个共享内核

证据链：

1. **共享算分内核**：`platform/packages/core/src/ledger.ts:2` 原文 —
   `照搬 app/assets/store.js 同名函数，去掉 DB/Storage I/O`。
   对比 `app/assets/store.js:485-491` 的 `balance()`/`bigOf()` 与 core 的 `balance()`/`bigOf()`：`bigOf = floor(balance / mergeRatio)`、`balance = Σ未撤销 delta`，逐字一致。`GRADE_RULES` 合成比（小班3/中班5/大班8/学前10）在 `store.js:83-109` 与 `packages/core/src/rules.ts` 同源（server 的 `redeem/service.ts:17` 专门 import 它，并曾在 2026-12-10 修过"硬编码 5:1 让大班少扣一半"的真 bug，见 `PROJECT_STATE.md:28`）。
2. **桥接文件**：`app/assets/cloud.js:21-22` 把 API 基址指向 `https://honghua-points.app.workbuddy.host/api/v1`，与 `platform/server` 部署后的域名（`cloudClient.ts:61` 的 `DEFAULT_ENDPOINT`、`.env.example` 的 `VITE_API_BASE_URL`）**是同一个服务**。即单机的云登录页登录后，账本读写走的是 platform server 的端点，不再是本机 localStorage。
3. **形态分工**：`app/index.html` 加载 15 个本地 JS（含 `cloud.js`/`cloud-ui.js`），双击 file:// 运行（`cloud.js:72` `isFile()`）；`platform/` 是 pnpm monorepo（Vue3 八端 + Node server + core/adapters/ui/icons）。桌面壳 `platform/apps/desktop/tauri/tauri.conf.json:7` 的 `frontendDist` 在建本地大屏版时指向单机 `app/`（`PROJECT_STATE.md:253`），`build.sh` 已用 ASCII 路径编译出 `release/shiguang-classroom-desktop.exe`。

### 1.2 数据模型：规则同源，存储结构不同

| 维度 | 单机 `app/` | 云 `platform/` | 是否一致 |
|---|---|---|---|
| 账本规则 | `store.js` 余额=Σ未撤 delta、void 留痕、余额不落库 | core/server 同规则（`ledger.ts:16-25`、`projection.ts`） | **一致** |
| 存储结构 | 一个 JSON 对象 `sg_kindergarten_v2` + 媒体库 `sg_media_v2`（`store.js:6,8`） | PostgreSQL 16 张关系表（`WORKBUDDY-IMPL-SPEC §2.0` 列 11 张核心 + `PROJECT_STATE.md:228` 新建 5 张） | 不同（JSON vs 关系） |
| 命名 | camelCase、业务字符串 id | snake_case、`bigint` 自增 id + text 业务 id（`WORKBUDDY-IMPL-SPEC §2.3`） | 机械映射 |
| 归属维度 | 无（单班） | `orgId` 园所级 + `class_id`/`child_id`（`WORKBUDDY-IMPL-SPEC §2.0`） | 云端新增 |
| 已知映射缺口 | — | `ledger.voidReason` 云端无列；`gifts.stock` 等在 `config(jsonb)` 内需实测键名；`users` 用 `profiles` 补列（phone_hash 等） | 见 `WORKBUDDY-IMPL-SPEC §2.1/2.4` |

结论：**账本规则完全一致，这是最大的利好——算分不会两边打架**；但数据结构是两套，路径 A 的数据迁移必须写转换脚本，不能整包搬。

---

## §2 云后端（`platform/server`）完成度

### 2.1 已经写好的（有代码、有测试、本地起服验证过）

- **HTTP 入口五件套**：`server/http/{index,app,router,request,context}.ts` 全部存在。`router.ts:25-35` 分发 9 个模块前缀；`app.ts:20-23` 统一 CORS（含 `X-WorkBuddy-Token`）、`:54` OPTIONS 预检短路、`:62` token 门禁 fail-closed；`index.ts:24-26` 监听 0.0.0.0:$PORT。`package.json:7` 启动命令 `node --experimental-strip-types http/index.ts`。
- **8 个业务模块全在**：auth / ledger / redeem / care / parent / visibility / sync / import（`server/functions/` 目录）。`auth/index.ts:22-44` 已挂 3 个公开端点 + 8 个鉴权端点；`ledger/service.ts` 实现了加分/代加/软撤/余额投影/流水查询（含 5000 条硬上限、越界断言，`:143-189`）。
- **契约完整**：`docs/API.md` + `docs/openapi.yaml`（实测 **29 个 paths**）、`WORKBUDDY-IMPL-SPEC.md`（335 行逐字契约）、`ARCH.md`/`TECH-STACK.md`。
- **测试充分**：`platform/tests/` 共 **1776 行**（unit/integration/security），`PROJECT_STATE.md:147,155,164` 记录全量测试一路加到 86/86 PASS、门禁 7/7 exit 0。
- **数据库已在云上建好**：`PROJECT_STATE.md:225-233` 记录主理人已执行 MCP `db_exec_sql`：profiles 补 4 列、新建 5 表（verification_codes/idempotency_keys/notification_outbox/audit_logs/parent_visibility）、建 5 个 RPC（wb_audit_write/wb_otp_consume/wb_ledger_add/wb_ledger_void/wb_redeem_create）。表数 11→16。

### 2.2 没做完 / 有隐患的（这些才是路径 A 的真实缺口）

1. **【P0】写操作的原子性没接线**。业务 service 仍调 `db.runTransaction()`（`ledger/service.ts:69,107,202`、`redeem/service.ts`），而 `workbuddyAdapter.ts:146-152` 里 `runTransaction` 是**非原子 pass-through**，原文注释：
   `console.warn('runTransaction has no PostgREST equivalent; multi-table writes must move to wb_* RPC')`；函数体只有 `return fn(self)`。
   六个 `wb_*` RPC 的封装写在 `_lib/workbuddyRpc.ts`（`:60-111`），但 **grep 全仓 `wbLedgerAdd|wbRedeemCreate|from...workbuddyRpc` 只有该文件自身命中——零业务消费者**，是典型"孤儿能力"。后果：兑换防超卖、多表原子写在真实 PostgREST 上不成立（PROJECT_STATE.md:222 已把这条记为部署前 advisory）。
2. **【P0】第 6 个 RPC `wb_redeem_void` 未建**。`PROJECT_STATE.md:231` 原文：`第 6 个 wb_redeem_void 未建：SQL 草稿库存归还 TODO 未解`；`db/migrations/004_workbuddy_rpc.sql:141` 有 `TODO(迁移前必办): redeems.gift_id 是 text，库存归还需按 text 反查 gifts.id`。撤销兑换会失败。
3. **【P0】server 实际没有部署上线**（本次只读探测实证，2026-12-14）：
   - `GET https://honghua-points.app.workbuddy.host/healthz` → HTTP 200，body `{"code":200,"msg":"Health Checked","data":"Pod alive"}`。
     **这不是我们 router 的响应**——`router.ts:44-49` 定义的是 `{code:0,data:{ok:true},message:''}`；且响应头无 `X-Request-Id`（我们的 `app.ts:42` 必加）。说明打到的是 WorkBuddy 平台的默认 pod 探针，不是我们的 server。
   - `POST /api/v1/ledger/entries/query`、`GET /api/v1/nope` → 都返回 HTML 页面 `<title>链接已失效</title>`，不是我们 401/404 的 JSON。
   - 结论：**域名在，但自定义 server 没跑在上面**。上一轮方案说的"已有 endpoint 是否可沿用"答案是"域名可沿用、服务要重新部署"，这是路径 A 的第一 blocker。
4. **真 OTP / 腾讯云 SMS-SES 未联调**：`_lib/tencent-otp.ts` 已写零依赖 TC3 签名（`:13,81,86`），但 `PROJECT_STATE.md:156,174` 记"真实短信/邮件连通须上线前联调"；验证码适配器缺失时发码端点返回 503 是刻意 fail-closed。
5. **照片链路零实现**：`cloud.js` 的 `uploadSharedPhoto/uploadPrivatePhoto/signedPhotoUrl`（`:577-619`）只在单机侧定义；server 无任何上传/签名端点（`PROJECT_STATE.md:176-181` 主理人裁决"本轮不收口"）。

**完成度判断**：说"骨架/TODO"不完全对——读路径（查询/投影/权限/身份）是真实现；但写路径的原子性和部署是空的。横向估：**能读不能写、能本地跑不能线上访问，约 65%**。

### 2.3 部署副本 `.deploy-server`

在 `platform/.deploy-server/`（**根目录 `F:/0Project/幼儿积分/.deploy-server/` 不存在**，实测 `Test-Path` = False）。内容是 server 的一份"部署适配副本"：与 server 几乎逐文件相同，差异仅 3 处：`redeem/service.ts` 把 import 从 `packages/core` 改指本地 `_vendor/core`（脱离 monorepo 用）、`package.json` 精简、少几个 `.bak`。`_vendor/core/{rules,types}.ts` 已内置。即**部署物料已经备好，缺的是把它部署上去这一步**。

---

## §3 前端云版（`platform/apps`）完成度

### 3.1 目录齐全，但全是占位样板

六个端目录都在（`web-teacher`/`web-parent`/`web-class`/`web-admin` 有 Vite+Vue3 源码与 `dist/` 构建产物；`miniapp` 是 Taro4；`desktop/tauri` 是壳）。工具链已打通（`PROJECT_STATE.md:191`：npm install 782 包、typecheck/build 全过）。**但打开源码，是没有接真数据的静态演示**：

- `apps/web-teacher/src/App.vue:13-39`：注释 `迁移前占位，服务端接入后替换`，`SEED` 硬编码"陈奕礼/王小满/李知遥/周予安"4 个孩子和 9 条流水；`:105` 页面上有 `迁移前占位数据` 标签；`:181-183` 明说"服务端接入后由 GET /ledger/entries 替换以上占位"。
- `apps/web-parent/src/App.vue:24-27`：硬编码"陈奕礼/陈奕安"两个孩子；`:67` 红花数写死 `:count="6"`。
- `apps/web-class/src/App.vue:15-20`、`web-admin/src/App.vue`：同样的 seed 占位。
- `apps/miniapp/src/pages/teacher/index.tsx:13-25`：纯静态文字卡片，零 API 调用。`PROJECT_STATE.md:14` 主理人核实原文：`parent/teacher/admin 三个 index.tsx 全是静态占位（硬编码「陈奕礼」「6 朵」「0 条」，零 API 调用）；RoleGate 只渲染卡片...不是真守卫`。唯一真业务实现是 `apps/miniapp/src/api/binding.ts`（4 个绑定端点）。
- 各 `main.ts` 只有 3-7 行 mount，无数据请求。

### 3.2 与单机 app 的功能对等性

| 能力 | 单机 `app/` | 云版 `platform/apps` |
|---|---|---|
| 红花树 + 投影 | 完整（含动画/木牌/大红花角标） | 静态列表样板 |
| 7 个业务 tab（签到/值日/晨检/服药/缺勤/观察/在园动态） | 完整 | 没有 |
| 教室大屏双模式 + 儿童互动操作 | 完整（`classroom-mode.js`） | 没有 |
| 家长可见性设置 | 后端+core 完整，前端单机无入口 | 有静态面板样板 |
| 登录/账本/照片云函数 | `cloud.js` 已接 server 端点（账本）/SDK（照片） | 未接 |
| 备注 | — | `dist/` 能构建，但构建的是假数据页 |

**结论：云版前端不能直接给用户用。** 它证明的是"设计规范和投影逻辑落地了"，不是"功能可用"。把单机 15 个 JS 里的业务逻辑搬成 Vue 组件 + 接真 API，是路径 A 里**最大的一块工作量**。

---

## §4 路径 A 的真实工作量（技术 vs 基础设施分开）

### 4.1 先纠正上一轮方案的不准确描述

| 上一轮 `cloud-service-plan.md` 的写法 | 核查后应改成 |
|---|---|
| §2 路径 A「复杂档（数周至一两个月）」，依据含"从零搭服务器" | 云服务已开通、后端已写 90%，**不是从零**。工作量主要来自"前端接真数据 + 原子性收口 + 身份桥实测 + 数据迁移"，仍是不小的工作量，但成因完全不同（见 §4.2）。 |
| §5.1「服务器 ¥100–500/月 + 域名+SSL+CDN ¥100–300/年 + 备案是时间成本大头」 | 对本项目路径 A **不成立**：走 WorkBuddy Cloud 托管 PostgreSQL + PostgREST（`TECH-STACK.md:40`），域名 `*.app.workbuddy.host` 由平台提供（`cloud.js:16`、`cloudClient.ts:61`），云服务 `activated:true/billingStatus:normal`（`PROJECT_STATE.md:45`）。**无需自购服务器、网页版无需单独 ICP 备案**。真实绕不过的费用只有：腾讯云 SMS/SES 按量（`.env.example` 需真实密钥）、将来微信小程序提审的 AppID+企业主体+备案域名（用户自备，`PROJECT_STATE.md:21` D-M4）。 |
| §0.2「platform 是建设规划，云能力大部分还没有业务调用点」 | 对**后端严重低估**：8 模块 + 29 端点 + 16 表 + 5 RPC 都已落地，不是纸面规划；只有**前端**确实是占位（§3）。 |
| §0.3「cloud.js 默认全关，骨架是能接入不是已接入」 | 这条**准确，保留**。但补充：`cloud.js` 账本三函数已在 2026-12-10 改成走 server JWT 端点（`PROJECT_STATE.md:167-174`），只是业务层零调用点；`canUseCloud()` 的 file/Tauri 四重关闭（`cloud.js:88`）是路径 A 交付形态必须处理的点。 |

一句话纠偏：**地基不但打好了，还浇了水泥；只是没通电（部署）、没装修（前端接真数据）。**

### 4.2 技术实施（真正要做的事，按依赖顺序）

| # | 事项 | 现状可复用 | 必须新写/修 | 量级 |
|---|---|---|---|---|
| T1 | 部署 server 到 WorkBuddy Cloud | `.deploy-server/` 部署副本、HTTP 入口、8 模块全现成 | 把副本部署上去 + 真 SDK 只读探针（已做过一次，见 `PROJECT_STATE.md:237`）+ 域名验证 healthz 返回我们的 `{code:0}` | 小（1–3 人日，取决于平台部署流程） |
| T2 | RPC 原子性收口 | 6 个 `wb_*` RPC 封装 `workbuddyRpc.ts`、5 个已建云端函数 | service 写路径从 `runTransaction` 改走 RPC；**新建 `wb_redeem_void`**（库存归还 TODO）；核实 `gifts.config` 键名 | 中（3–5 人日） |
| T3 | 身份桥端到端实测（见 §6） | `WORKBUDDY-IMPL-SPEC §4.5` 八步验收清单现成 | 用真手机号跑通、核对 id 空间、双发码同源 | 中（2–4 人日，含排查） |
| T4 | 云前端接真数据 | core/adapters/ui/icons、投影逻辑、dist 构建链全现成 | 6 个端的静态占位→真实 API 调用；补 `apps/miniapp` 缺的 tsconfig、`RoleGate` 真守卫、Taro3→4 注释 | **大（数周，最大头）** |
| T5 | 历史数据迁移 + 校验 | `import/service.ts` 按原 ledger id 幂等去重 | 写 localStorage→云端 16 表的转换脚本 + 逐孩余额校验（`cloud-service-plan §3.3` 的口径仍成立） | 中（3–5 人日） |
| T6 | 交付形态改造 | `canUseCloud()` 四重关闭条件已定位（`cloud.js:88`） | 决定 file:// 双击版与云同步如何共存（多设备要么改网页托管、要么桌面壳联网）；改 `canUseCloud` 与桌面壳云脚本接线 | 中（需用户拍板方向） |
| T7 | 照片链路（可选后置） | `cloud.js` 上传/签名函数已写 | server 新建上传/签名端点 + 对象存储 + RLS + 配额 | 中（可延后，主理人已裁决本轮不收口） |
| T8 | 备份与恢复演练 | `BACKUP.md`、`evidence/恢复演练.md` 模板 | 六类备份资产落地 + 一次真实恢复（现模板"尚未演练"，`PROJECT_STATE.md:120` 确认 RPO≤5min/RTO≤1h 已确认但演练待执行） | 中（上线前必做） |

### 4.3 基础设施前置（绕不过的，但比上一轮说轻得多）

| 项 | 状态（2026-12-14） | 是否真的绕不过 |
|---|---|---|
| 云服务账号 | 已开通，`activated:true`，applicationId `wbapp_dbJ6e99kko7YfkCfsjjRiv`（`PROJECT_STATE.md:45`） | 已完成 |
| 域名 + HTTPS | 平台提供 `honghua-points.app.workbuddy.host` | 已完成（网页形态） |
| 自购服务器 / ICP 备案（网页版） | 托管平台，无需自购；网页版不单独备案 | **不需要**（纠偏点） |
| 腾讯云 SMS/SES 密钥与模板 | `.env.example` 已列变量，真实值未配、未联调 | 要（登录必需） |
| 微信小程序资质（AppID/企业主体/备案域名） | D-M4 明确"都还没有"（`PROJECT_STATE.md:21`） | **只在做微信小程序提审时要**；用户自备 |
| 幼儿信息合规（告知同意/存储区域/删除链路） | `DECISIONS.md §5` 已定规则，落地待做 | 要（数据离开本机就要） |

---

## §5 实时同步：在这个约束下能到什么程度

### 5.1 硬约束（不是实现偷懒，是平台事实）

`TECH-STACK.md:108` 原文：`PostgREST 无 watch 订阅；parent/*/watch 保留为闸门端点...降级：非敏感模块用 15s 轮询；watch 真推送本轮不实现，不编造 SDK 能力`。`TECH-STACK.md:118` 记录用户 2026-12-11 已拍板"全按推荐确认"，接受该降级。`MINIAPP-LAUNCH-PREP.md:82-85` 明确"WebSocket 本版不需要，提审无需配 socket 合法域名"。

### 5.2 现实方案

- **主路径：15 秒轮询**。家长端 `summary` 和当前模块每 15s 取一次；小程序 `onHide` 停、`onShow` 启，切孩子先清缓存再拉 `scope`（`MINIAPP-IMPLEMENTATION-SPEC.md:284,320`）。教师端加分后，家长端最坏 15 秒内看到——对"老师点完花、家长刷一下看到"的场景，人感知不到这点延迟。
- **敏感模块**：不走轮询推送，走 server 按需读 + 脱敏（家长可见性闸门 `GET /parent/:module/watch` 只做 403/404 拒绝订阅，不真订阅，`API.md:121`）。
- **SSE/WebSocket 路径**：本轮**没有**。技术上 server 是常驻 Node HTTP（不是云函数），要加 SSE 端点（长连接 + 逐客户端推送）是可行的，但属于新增能力，需单独立项和压测；不在"复用现有代码"范围内。

### 5.3 诚实结论

用户说的"实时更新、调用数据"——**能实现的是"准实时"：最坏 15 秒延迟，不是秒级推送**。这满足"多设备看到一致数据"，但不满足"改了立刻 0 延迟看到"。若真要接近 `ARCH.md:13` 写的 `P95 ≤3s`，必须新做 SSE/WebSocket 推送层（新增工作与运维面）。**这一条需要主理人明确：15s 准实时是否够？不够就要为秒级推送单独立项。**

---

## §6 身份桥：最关键的 P0 风险

### 6.1 问题是什么（用大白话）

系统里现在有**两张身份证**：

1. 平台自己发的 JWT（`Authorization: Bearer <自签JWT>`）——`context.ts:27,128` 与 `login.ts:107` 显示 `sub = found.id`，即**平台 `users` 文档里的用户 id**。
2. 云端数据库认的 WorkBuddy 用户身份（`auth.uid()`）——云表 `owner_id TEXT DEFAULT auth.uid()`、RLS 全靠它（`WORKBUDDY-IMPL-SPEC §2.0:112`）。

`WORKBUDDY-IMPL-SPEC.md:90`、`TECH-STACK.md:84` 都写明：**这两个 id 是不是同一套，至今没有实测**。注意 `cloud.js:284` 现在 JWT 登录后还会用同手机号 `sendOtp→verifyOtp` 补建 SDK 会话取第二头（`X-WorkBuddy-Token`），但"这两个头指向同一个人"这个假设还没被真实验证过。

### 6.2 不解决会导致什么（最隐蔽的失败模式）

`WORKBUDDY-IMPL-SPEC.md:72` 原文说透：`spike 实测 anon 查询返回 status 200 / rows 0 / error null。静默降级会把「身份桥断了」伪装成「没有数据」，家长端/教师端看到空列表而不报错，是最难排查的失败模式。`

具体后果：老师登录后**看不到本班流水、家长看不到自己孩子**，但界面一切正常、没有报错，会被当成"还没录入数据"。所以契约定了 fail-closed（`errors.ts:16-17,57`：`WB_TOKEN_REQUIRED`/`WB_TOKEN_INVALID` → 401，缺第二头直接拒绝而不是当 anon）。

### 6.3 必须先做的实验（部署后第一条，顺序固定）

依据 `WORKBUDDY-IMPL-SPEC.md §4.5:326-335` 与 `PROJECT_STATE.md:24` 的 A1 降级验证路径：

1. `GET /healthz` → 必须是我们的 `{code:0,data:{ok:true}}`（先确认部署的是我们的 server，不是平台默认页）。
2. 真手机号 `POST /auth/send-login-code` → `POST /auth/login` 拿自签 JWT；确认 `/auth/login` 内用**同手机号**建 SDK 会话、下发 `LoginResult.workbuddyToken`（`WORKBUDDY-IMPL-SPEC §1.5`）。
3. **判据实验 A**：带双头 `POST /ledger/entries/query`（body `{}`）→ `rows.length` 与库中本人/本 org 行数一致，**own 行 >0 = 身份桥成功**。
4. **判据实验 B**：用 B 用户双头读 A 的 childId → 0 行 / 404（越权拦截）。
5. **判据实验 C**：去掉 `X-WorkBuddy-Token` → 401 `WB_TOKEN_REQUIRED`；带 `Bearer ` 前缀 → 401 `WB_TOKEN_INVALID`（fail-closed）。
6. **双发码同源**：确认 `cloud.js` 的 SDK `sendOtp` 与 `/auth/login` 的发码是同一个码源（`PROJECT_STATE.md:216` 已标为 advisory——若不同源 SDK 会话建不起来，第二头就拿不到）。
7. **如果第 3 步返回 0 行且无错误**：按 `WORKBUDDY-IMPL-SPEC.md:335` 铁律——**先怀疑 id 空间不一致**，核对 `memberships.owner_id`/`parent_child.parent_user_id` 与 token 的 uid，**不得判为"暂无数据"**。这是这次实验最核心的目的。

---

## §7 建议的下一步（供主理人决策，不替用户拍板）

1. **先做 T1+T3（部署 + 身份桥实验）**，这是所有后续工作的前置。当前域名返回"链接已失效"，必须先让 server 真正跑起来并验证 id 空间，否则前端接真数据也是白接（会查到 0 行）。
2. **需要用户/主理人拍板的三件事**（我不替用户定）：
   - **交付形态**（T6）：多设备方案下，file:// 双击用法是保留、还是改成网页托管/联网桌面壳？这决定 `canUseCloud()` 怎么改。
   - **"实时"标准**（§5.3）：15 秒准实时够不够？要秒级就得为 SSE 单独立项。
   - **数据迁移**（T5）：现有本机历史数据要不要迁到云？上一轮云服务开通时用户曾定"旧数据不迁移、云端从零开始"（`PROJECT_STATE.md:46`），路径 A 下这条是否维持？
3. **合规确认**（数据离开本机就要）：幼儿敏感信息的家长告知/同意、数据驻留地区、删除链路（`DECISIONS.md §5`）。
4. 微信小程序提审是**另一条带资质的后置线**（D-M1~D-M4），可与网页版路径 A 解耦；先用 H5 + 手机号通道验身份桥（`PROJECT_STATE.md:24` 的 A1）。

---

## 附录：本报告证据索引

| 结论 | 主证据（路径:行） |
|---|---|
| 共享内核 | `platform/packages/core/src/ledger.ts:2`；`app/assets/store.js:83-109,485-491` |
| cloud.js 指向 platform server | `app/assets/cloud.js:21-22`；`platform/server/functions/_lib/cloudClient.ts:61` |
| 后端 8 模块 + HTTP | `platform/server/http/router.ts:25-35`；`functions/auth/index.ts:22-44` |
| 29 端点 | `platform/docs/openapi.yaml`（29 个 `  /api` 路径） |
| 16 表 + 5 RPC | `WORKBUDDY-IMPL-SPEC.md:96-112`；`PROJECT_STATE.md:225-233` |
| runTransaction 非原子 + RPC 孤儿 | `workbuddyAdapter.ts:146-152`；`workbuddyRpc.ts:60-111`（grep 零消费者） |
| wb_redeem_void 未建 | `PROJECT_STATE.md:231`；`004_workbuddy_rpc.sql:141` |
| server 未部署（实测） | 2026-12-14 curl：`/healthz`=`Pod alive`（非我方响应）、`/api/v1/*`=「链接已失效」HTML |
| 前端全占位 | `web-teacher/src/App.vue:13-39,105`；`web-parent/src/App.vue:24-27,67`；`miniapp/.../teacher/index.tsx:13-25`；`PROJECT_STATE.md:14` |
| 15s 轮询降级 | `TECH-STACK.md:108,118`；`MINIAPP-LAUNCH-PREP.md:82-85`；`MINIAPP-IMPLEMENTATION-SPEC.md:284` |
| 身份桥未实测 + 失败模式 | `WORKBUDDY-IMPL-SPEC.md:72,90,326-335`；`TECH-STACK.md:84`；`context.ts:27,128`；`login.ts:107` |
| 备份未演练 | `platform/evidence/恢复演练.md`（"尚未演练"模板）；`PROJECT_STATE.md:120` |
