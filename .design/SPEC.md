# SPEC · 幼儿积分系统多端化（红花树）

|   |   |   |
| - | - | - |

> 架构师：高见远　|　状态：可执行规格 + 项目骨架蓝图　|　版本：规划稿 v0.1（**不改版本号**，待团队汇编后交用户确认）  
> 消费输入：PROJECT_STATE.md 锁定决策 D1–D4、团队补充 D1–D3、现有 `app/` 源码实读（store.js 893 行 / care.js 209 行 / roles.js 407 行 / pages* 2507 行，共 5558 行、约 353KB）  
> 本文是 Phase 1 交付物。**未使用用户 IMA 知识库（连接器不可用）**，改用专家包 `references/` 检索。

---

## 必做

> 格式：`- [ ] 需求（证据：可搜到的标识）`。证据为后续代码里的路由/函数名/表名/字段。

- [ ] 教师对本班加分，家长端 3 秒内可见（证据：`POST /api/v1/ledger/entries`）
- [ ] 园长代加需显式端点并通知该班主班教师（证据：`/api/v1/ledger/entries/on-behalf`）
- [ ] 兑换/撤销精确对冲流水且事务一致（证据：`ledgerId`）
- [ ] 四类身份切换按级别重验，服务端重签令牌（证据：`POST /api/v1/me/switch-identity`）
- [ ] 家长凭口令只读本人孩子，越界返回 404（证据：`pin:readonly`）
- [ ] 一家长绑多娃，切娃免重验但留审计（证据：`parentChild`）
- [ ] 七类保教记录独立集合，不进积分账本（证据：`care_health`）
- [ ] 单机备份导入云端，按原 id 幂等去重（证据：`/api/v1/import`）
- [ ] 离线写入队列恢复后重放不重复（证据：`local-outbox`）
- [ ] 桌面壳用系统 WebView2，不打包浏览器（证据：`webviewInstallMode`）
- [ ] 家长可见性按园所默认+班级覆盖合并，红线项恒关不可配置（证据：`resolveVisibility`）
- [ ] 家长端模块关闭时读接口返回 404，敏感项关闭时字段脱敏（证据：`MODULE_NOT_VISIBLE`、`sensitiveTouched`）
- [ ] 家长每次请求服务端重算 scope，缓存按 `visibilityVersion` 指纹失效（证据：`resolveChildView`、`visibilityVersion`）

## 明确不做

> 至少 3 条，防止执行者镀金。

- 排行榜与横向比较：违背「红花只给该夸的事」，家长端尤其禁止
- Electron 自带 Chromium：体积 100+MB、内存高，用户明确拒绝
- 家长写操作：家长端全程只读，服药签名走纸质/独立链接（D4）
- 多园集团架构：一期单园多班，orgId 预留但无集团层级
- 收费、招生、食谱营养：属园务系统，不在本项目边界
- 独立班主任身份：D8 已合并为教师，主班仅岗位标记
- 家长可见性开启红线项：其他孩子信息、班级汇总排名、加分撤销/兑换执行、规则/设备/口令/导出/结转、handovers 与 danger、身份升级——配置接口一律拒绝，入参为 true 也强制 false

## 数据归属

- 归属维度：`orgId`（园所=租户，所有业务表必带）+ `classIds`（教师本班）+ `childId`（家长本人孩子）
- 是否多租户：是，园所给 `tenant_id`，查询由 `_lib/repo.ts` 无条件注入 orgId
- 家长可见范围：仅 `parentChild` 绑定内的 childId，服务端过滤，越界 404
- 系统管理员可见范围：枚举保留但八端 UI 不呈现，跨园访问双人审批+审计
- 账本归属：`ledger` 带 orgId/classId/childId；余额不落库，由流水投影
- 可见性配置归属：`organizations.parentVisibilityDefault`（园所默认，classId 空）+ `configs.parentVisibility`（班级覆盖，带 classId）；家长 scope = `allowedChildIds` ∩ `allowedModules/allowedSensitive`，服务端每次重算

## 金额表示法

本项目无货币金额；礼品兑换用**小红花整数**，不存在浮点计价。金额表示法对齐整数分原则：一切计数用整数，浮点只允许出现在比率配置与展示层。

- 单位：小红花整数（`delta: int`，可负表示兑换扣款），等价于「整数分」的计数版
- 数据库类型：`integer` / `bigint`
- 大红花：`⌊小花数/合成比⌋` 显示态，**永不落库**（与「金额不缓存」同理）
- 展示层：仅在渲染时由 core 纯函数投影

## 事务边界

- 兑换：ledger 扣款 + redeems 落库 + 库存扣减 → **同一事务**
- 撤销兑换：void redeems + void 挂 ledgerId 的流水 + 还原库存 → **同一事务**
- 代加通知：DB 事务提交后写 `notificationOutbox`，**不进事务**（外部动作无法回滚），失败重试 3 次 + 告警
- 离线重放：按幂等键去重，服务端重算归属与成本，不信任客户端传值
- 可见性配置写入：配置值更新 + `parent_visibility` 版本递增 + `auditLogs` → **同一事务**；读路径遇配置缺失/损坏/DB 超时则保守全关并记审计，不猜默认值

## 数据与备份

- RPO：≤ 5 分钟（云实时写入 + 每日全量快照，待业务方书面确认）
- RTO：≤ 1 小时（云函数无单点，最坏重建环境 + 导回快照，待确认）
- 备份范围：数据库 / 对象存储 / 配置 / 密钥 / 定时任务 / 第三方流水
- 审计留存：≥ 6 个月；切换日志 90 天

## 验收方式

- [ ] 教师加分后，家长端 3 秒内看到（实测时间戳）
- [ ] 两个园所账号互查 → 403 / 404，审计有记录
- [ ] 口令令牌调身份切换接口 → 403
- [ ] 同一礼品兑换两次，撤销其中一笔只回退一笔（余额不虚增）
- [ ] 连续 5 次升权验证失败 → 锁定 60s，auditLogs 有 6 条记录
- [ ] 断网加分 → 联网重放 → 无重复流水
- [ ] 家长切孩子 → 加载态不闪现上一个孩子的晨检/服药记录
- [ ] 跑 `node --check` 与端到端探针，window.onerror = 0
- [ ] 班级强开园所锁定敏感项 → 403，auditLogs 有记录；园长可在园所默认层改锁定项
- [ ] 家长读被关模块（含 watch）→ 404 不泄露存在性；敏感项关 → 200 且体温/药名/缺勤原因/照片字段已移除
- [ ] 口令令牌读敏感项 → 脱敏或 404，不可越出单 childId；红线项在所有配置组合下恒 false

---

## 0. 约束识别（先写清，再谈选型）

| 类别        | 本项目的具体约束                                                                                          | 来源                           |
| --------- | ------------------------------------------------------------------------------------------------- | ---------------------------- |
| 规模        | 园所级，单园 6–20 班、每班 20–35 孩；一期目标 ≤ 50 园。数据量为「万级流水 / 十万级 care 记录」，不是百万级                               | PROJECT_STATE 园所级            |
| 延迟        | 加分后家长端可见 ≤ 3s（实时推送）；首屏小程序 < 1.5s、网页 LCP ≤ 2.2s（4G 中端机）                                            | wechat-miniprogram.md / 体验指标 |
| 成本        | MVP 阶段云成本优先落在免费额度内；桌面端**不接受自带 Chromium**（体积 100+MB、内存高）                                           | 用户明确约束                       |
| 合规        | 涉及**未成年人个人信息**（照片、体温、健康、服药、观察记录）；采集需监护人同意、最小必要、留存期限、可删除；国内存储                                      | care.js 字段 + compliance 常识   |
| 团队能力      | 现有团队只写过原生 HTML/CSS/JS，无框架、无构建、无后端经验 → MVP 不选陌生技术                                                  | mvp-stack.md 权重「学习成本高」       |
| 工具链现状（实测） | 本机 `node v22.23.4 / npm 10.9.9 / python 3.13.14 / git 2.55` **已装**；`rustc/cargo`、`dotnet` **均未装** | 本机命令实测 2026-12-09            |

**八端口径（纠正派单笔误）**：小程序 3（家长 / 教师 / 管理）+ 网页 4（班级 / 管理 / 教师 / 家长）+ 桌面 1。

---

## 1. 选型结论表

> 每个决定三行：**决定 / 我选了什么 / 一句话人话 / 改的代价**。代价列是给用户的风险地图。

### 1.1 主表

| 决定     | 我选了什么                              | 一句话人话                                         | 改的代价                                    |
| ------ | ---------------------------------- | --------------------------------------------- | --------------------------------------- |
| Web 前端 | Vue 3 + Vite + TypeScript          | 把你现在的原生 JS 包成组件，页面逻辑照搬，构建更快                   | **中**：需一次性抽出共享层，之后全端复用                  |
| 小程序框架  | Taro 3 + Vue 3                     | 同一套 Vue 组件编译成微信小程序和 H5，不用写两遍                  | **中**：Taro 有少量写法约束，换框架要重写 UI            |
| 后端与数据库 | 腾讯云 CloudBase：云函数 + 云数据库（文档型）+ 云存储 | 不用自己买服务器，微信登录、实时推送、文件存储都现成                    | **中高**：厂商锁定，迁出要重写数据访问层（用 adapters 隔离降低） |
| 认证     | 统一账号（微信/手机号）+ 孩子专属口令双 scope        | 老师园长用微信登，家长输一串数字就能只看自己孩子                      | **高**：认证模型后补要改所有接口的令牌校验                 |
| 文件存储   | CloudBase 云存储私有读 + 签名 URL          | 照片不进数据库，链接临时有效，谁都能访问不了                        | **中**：换存储要改 URL 签发与迁移历史文件               |
| 桌面壳    | Tauri 2（用户已定稿）                     | 用系统自带的 Edge WebView2，不打包浏览器，安装包从 100MB 降到几 MB | **中**：前置需装 Rust 工具链 + 系统 WebView2 运行时   |

### 1.2 「为什么选 / 为什么不选」与体积·内存·构建难度

| 项       | 选              | 为什么选（一句）                                      | 不选的（一句）                                                              | 体积                | 内存               | 构建难度        |
| ------- | -------------- | --------------------------------------------- | -------------------------------------------------------------------- | ----------------- | ---------------- | ----------- |
| Web 前端  | Vue 3 + Vite   | 学习成本最低，且 Taro 3 支持 Vue 3，能与小程序共用组件            | 不选 React：团队无基础；不选纯原生：八端 + 实时 + 归属无法维护                                | 首屏 JS ≤180KB(gz)  | 浏览器级             | 低           |
| 小程序     | Taro 3 + Vue 3 | 一套代码出微信 + H5，与 Web 共用 `@hhf/core` 与 `@hhf/ui` | 不选原生 WXML：无法复用 Web；不选 uni-app：插件生态优势用不上、TS 支持弱于 Taro                 | 主包 ≤2MB / 总 ≤20MB | <300MB           | 低           |
| 后端 / DB | CloudBase      | 国内 + 微信生态 + 实时推送 + 免运维，四项全中                   | 不选 Supabase/自建 PG：国内访问与小程序备案麻烦、微信登录要自己接（若坚持标准 SQL/RLS 见 ADR-002 备选）  | 无客户端体积            | 服务端              | 低           |
| 认证      | 双 scope 令牌     | 既满足家长免注册快捷入口，又能防止口令令牌被当成教师令牌                  | 不选「一套账号全打通」：家长口令泄露就等于泄露教师权限                                          | 令牌 JS 开销可忽略       | 低                | 中           |
| 文件存储    | 云存储私有 + 签名 URL | 与 CloudBase 一体、天然带归属路径与临时授权                   | 不选继续塞 localStorage：5MB 上限正是现有系统最大痛点                                  | 不占包体              | 低                | 低           |
| 桌面壳     | Tauri 2（用户定稿）  | 复用系统 WebView2、**不打包浏览器**，体积 1–10MB            | **Electron 直接排除**（自带 Chromium 100+MB、内存高，违反硬约束）；pywebview/.NET 瘦壳均未选 | Tauri 1–10MB      | 系统 WebView2 共享，低 | 中（前置装 Rust） |

**桌面壳定稿（用户已拍板 Tauri 2，不再有决策卡）**：

- **前置步骤**：本机实测无 Rust，**先装 Rust 工具链**（`rustup`，一次性）；Tauri 2 依赖系统 **WebView2 运行时**（Win10/11 多数已内置，缺失则需装 Evergreen Runtime）——这是运行前提，不是自带浏览器。
- **硬约束已满足**：Tauri 2 复用系统 WebView2，**不自带 Chromium**，安装包 1–10MB、内存低。
- pywebview / WebView2 .NET 瘦壳方案已废弃，不在本 SPEC 范围。

### 1.3 高代价术语（术语 / 人话 / 决定 / 代价）

```
[术语] 多租户
[人话] 一套系统给很多家幼儿园用，各家看不见各家的数据
[决定] 园所=租户（orgId）；共享库共享集合 + orgId 字段隔离；所有写入经云函数强制注入 orgId
[代价] 高：后补要改所有表和查询，现在不做以后卖不出去

[术语] 实时
[人话] 老师加完花，家长不用刷新就能看到
[决定] 云数据库 watch 推送 + 安全规则做只读过滤；敏感集合（健康/服药）走云函数不走 watch
[代价] 高：长连接比轮询贵一个量级，但体验差别明显

[术语] 统一账号身份令牌 / 口令只读令牌（D2）
[人话] 老师园长用微信登是「全身份」，家长输数字是「只能看自己孩子的临时证」
[决定] 两种 scope 分离：identity token 携带可切换角色集；pin token 锁定单 childId、只读、不可切换、短 TTL
[代价] 高：令牌模型一旦混乱，口令泄露=权限泄露，上线后改要动全部接口

[术语] 代加（D1）
[人话] 园长帮别班加花，系统自动记一笔并通知该班主班教师（岗位标记）
[决定] 独立写通道 + 审计字段 operatorId / onBehalfOfClassId / notifiedAt + 审计日志
[代价] 中：不做则园长越权无痕，事后说不清

[术语] 账本唯一真相源
[人话] 红花余额不是存出来的，是每次加分/撤销流水算出来的
[决定] ledger 只追加 + void 软撤；余额/大红花数/进度全是投影，永不落库缓存
[代价] 高：一旦开始缓存余额，撤销与并发就会对不上账

[术语] 家长可见性配置
[人话] 老师园长能决定家长在手机上看到哪几块内容，但有几样永远不许开
[决定] 园所默认+班级覆盖合并；四项敏感默认关且园所锁定；红线项恒 false；家长每次请求服务端重算 scope
[代价] 高：后补会让前端各处写死入口，服务端没有强制过滤就要改所有家长读接口
```

---

## 2. 一份代码多端复用策略

现有 `app/` 是 IIFE 全局脚本（`window.Store/Care/UI/App/Roles`），无模块、无类型、DOM 与逻辑混写。复用按「**先抽纯函数 → 再换传输层 → 最后换 UI**」三段走，禁止一上来重写。

### 2.1 直接搬（纯逻辑，零 DOM、零 Storage）

| 现有位置                                                                                                                                   | 搬去哪里                              | 处理                                             |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------- |
| `store.js` 的 `GRADE_RULES`、`DEFAULT_TAGS/DUTIES/GIFTS`                                                                                 | `packages/core/src/rules.ts`      | 原样转 TS 常量，四端唯一规则源                              |
| `store.js` 的 `uid/today/nowTime/iso/dateAdd/daysBetween/weekKey/clone/pad`                                                             | `packages/core/src/date.ts`       | 原样搬，补单测                                        |
| `store.js` 的 `balance/bigOf/smallLeft/progressToNext/todayCount/tagStat/tagName/tagColor/costSmall`                                    | `packages/core/src/ledger.ts`     | **保持纯函数**：输入 ledger 数组 + childId，输出数字/对象，无 I/O |
| `care.js` 的 `tempTrend/tempAlerts/healthAlerts/pendingMedicine/continuousAbsence/absenceAlerts/dailyOf/observationsOf/commentMaterial` | `packages/core/src/care.ts`       | 纯查询函数，输入 care 集合，输出预警/素材                       |
| `store.js` 的 `settleAttendance` 的**计算部分**                                                                                              | `packages/core/src/attendance.ts` | 拆成纯函数：给定 attendance + config + 已结算标记 → 应发奖励列表  |

### 2.2 抽成共享层（逻辑保留，I/O 换掉）

| 现有能力                                                                         | 抽法                                                                                          | 关键点                                               |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `addPoints / voidEntry / voidBatch / unvoid / redeem / voidRedeem / fulfill` | `packages/core/src/commands.ts` 生成**命令对象**（不落库）；`server/functions/*` 服务端用同一个 core **重算并裁决** | 客户端 core 只做乐观 UI；**服务端是权威**，绝不信任前端传的 balance/cost |
| `exportsJSON / importJSON`                                                   | `packages/core/src/backup.ts` 定义备份 schema；`server/functions/import` 做迁移                     | 见 §6                                              |
| 图标 `icons.js` + `icons-remix.js`（Remix Icon 4.5, Apache 2.0, 已内置离线）          | `packages/icons/` 单一 SVG sprite，全端**只此一套**                                                  | **P0：全项目统一 SVG 图标库，禁 emoji 当功能图标，禁混用 iconfont**   |
| `store.js` 的 `LS` localStorage 包装                                            | `packages/adapters/src/local-outbox.ts` 降级为**离线队列 + 读缓存**                                   | 不再作为真相源，仅离线暂存                                     |

### 2.3 重写/替换（不能搬）

| 现有                                         | 替换为                                                  | 原因                           |
| ------------------------------------------ | ---------------------------------------------------- | ---------------------------- |
| `teacherPin` 明文比对 + `sessionStorage`       | 服务端令牌服务（§3.4 / §4）                                   | 明文口令在前端 = 无安全；D2 要求双 scope   |
| `deviceCode` FNV 离线哈希 + `hhf_device`       | 服务端设备注册表 + 授权码令牌                                     | 离线可伪造，教室端应为只读看板 + 服务端授权      |
| `roles.js` hash 路由门禁（`markReadonly()` 删按钮） | 各端路由 + **服务端权限中间件**                                  | **不能只靠前端隐藏按钮**，改 URL/调接口照样越权 |
| `pages/pages2/pages3`（2507 行 DOM 模板）       | Web 端保留 DOM 逻辑封装为 Vue SFC；小程序端由 Taro 复用 `@hhf/ui` 组件 | 业务逻辑先抽走，UI 分端适配              |

### 2.4 八端权限的服务端校验（硬要求）

- **身份只从令牌取**，绝不信 body/query 里的 `userId/orgId/childId`。
- **归属条件写进查询**：数据访问层 `_lib/repo.ts` 无条件注入 `orgId`；家长再注入 `childId ∈ 绑定集`；禁止裸 `collection().get()`。
- **角色→操作矩阵**在云函数中间件判定，前端隐藏按钮只是体验。**自然人角色枚举（4 类，D8 已定稿「合并」——班主任与配班统一叫教师）**：`parent`(0) / `teacher`(1) / `principal`(2，园长管理员) / `sysAdmin`(3，系统管理员)。括号内为**安全级别**，升权链 `家长0 < 教师1 < 园长2 < 系统3`：平级/降级切换免重验但记日志；升级（差值≥1）必须重验（密码/生物）+ 重签令牌、旧令牌立即失效。教师以 `classIds=[本班]` 限本班，承接原班主任独占的「规则设置 / 设备授权 / 家长口令 / 学期结转」四项本班写权。
- **设备凭证单列**：`classroom-device`（教室大屏 6 位授权码）是**设备**不是自然人，**不进 `users`/`memberships`、不出现在自然人身份切换列表**，只签只读看板令牌（对应 DECISIONS.md §3 网页·班级端）。
- **两类主体必须分开（D2 锁定）**：①「统一账号主体」= `users` + `memberships`，可持 identity token 并在其授权的身份集内切换；②「口令快捷会话主体」= 由 `children.parentCode` 直接解析，**不挂 `memberships`、不含任何教师/园长身份**，只持 `pin:readonly`。后端禁止把 pin 会话映射回统一账号——否则口令泄露即等于教师权限泄露。
- **两条令牌路径别混为一谈**：`pin:readonly` 令牌**完全不可切换身份**（D2 锁定，连升到家长之外的任何身份都不允许）；统一账号签发的**家长 identity token 可在本账号授权集内切换**，但升到教师(1)/园长(2)/系统(3)必须按四级链重验（DECISIONS.md §4）。`pin:readonly` 是 **token scope，不是 `memberships` 里的成员角色**。
- **代加（D1 锁定）**：园长默认**无普通加分权**（普通 `POST /api/v1/ledger/entries` 对 principal 拒绝 403）；代加是**独立受控端点** `POST /api/v1/ledger/entries/on-behalf`，**仅 `role=principal` 可提交**，`onBehalfOfClassId` 必填；`teacher` 带该字段指向别班一律 403。写 `operatorId`、`auditLog`，通知对象=**该班主班教师**（按 `classes.headTeacherId` 岗位标记定位该班的教师，见 §3.1；`headTeacherId` 是岗位标记，非身份、不进 memberships、不升权）。这是受控动作，不是给园长开放的常规加分能力。
- **通知失败语义（D1 问责关键）**：通知**不进 DB 事务**（外部动作无法随事务回滚）；DB 事务先提交，通知写入 `notificationOutbox`，投递失败按指数退避重试 3 次，仍失败则告警 `sysAdmin` 并在 `auditLog.notifyStatus=failed` 标记——**绝不出现「记了账但没通知主班教师」的静默成功**。账本已提交，通知失败不回滚账（家长侧照常可见）。
- **口令令牌（D2）**：scope=`pin:readonly`，`childId` 固定；访问任何其它 `childId` → 404；不可调身份切换接口。
- **切换孩子（D3）**：一个 `parentUserId` 经 `parentChild` 绑多 `childId`；切换=服务端重算 `allowedChildIds` + 写 `auditLogs`，**免重验令牌**；每孩独立 `parentCode` 保留。
- **越权测试必须有**：A 园 token 访问 B 园资源 → 404；口令令牌读他人孩子 → 404；principal 走普通加分端点 → 403；teacher 代加指向别班 → 403（见 §7 门禁）。
- **D7/D8 已定稿**：D8=合并（班主任并入教师，四级枚举），D7=设 `sysAdmin`(3) 但八端 UI 不呈现。两者均已按定稿落地，不再是可变依赖。
- **sysAdmin 在 RBAC 与 UI 的差别（对齐 DESIGN-identity.md §0）**：`sysAdmin`(3) 是**平台运维账号**，RBAC 侧**保留这一级**（默认零儿童明细、跨园访问双人审批+审计）；但八端**均不作为可切换身份、UI 不呈现、不进身份切换菜单**。数据模型保留 role 枚举值即可，不下发到普通用户的身份清单。


### 2.5 身份清单下发契约（前后端唯一依据，前端只读不判权限）

设计师的身份切换/升权验证三端统一由后端驱动：**前端不写死身份列表、不硬编码分级与验证策略**。

|  |  |  |
| --- | --- | --- |
- **端点** `GET /api/v1/me/identities`：返回当前用户**有权限的身份清单**（无权限身份不返回，前端据此隐藏而非置灰）。每项至少含 `{ role, level, label, scope: orgId|classId|childId, scopeId }`。`sysAdmin` 不下发给普通用户；口令 token 调此端点只返回家长只读项（且无切换控件所需的多身份）。
- **前端取这个清单渲染菜单，候选排序也按后端给的 level 倒序**（园长2→教师1→家长0），不按最近使用。
- **升权验证策略后端下发 + 后端校验**：`GET /api/v1/me/identity-policy` 返回 `{ levels, escalateRule: "delta>=1", retryLimit: 5, lockSeconds: 60 }`。前端仅按 `escalateRule` 决定**是否弹验证框**，真正的权限提升在 `POST /api/v1/me/switch-identity` 由后端校验并通过后**重签令牌 + 旧令牌立即失效**；前端弹框成功≠权限生效，越权调用一律 403。
- **D8 已定稿=合并**：不再有分/合切换，`d8Merged` 配置字段**固定为 true**（可保留字段但恒 true，或直接移除）。角色为四级 `parent(0)/teacher(1)/principal(2)/sysAdmin(3)`，班主任不单列；`levels` 由后端按此固定下发，前端状态机按四级渲染，不再读分/合标志。
- **两套日志分开（对齐 DESIGN-identity.md §3）**：`switchLogs` 只记**成功切换行为**（时间/账号/from→to/端/结果，含平级降级）；`auditLogs` 记**安全事件**（越权 403、关键写、敏感读、**升权 PIN 验证失败及锁定事件**）。验证失败**不进 switchLogs 但进 auditLogs**；取消两者都不记。
- **升权 PIN 验证失败/锁定的后端审计口径（我定，回应设计师 §3 待对齐项）**：
  - **权威来源必须是服务端**：PIN 校验在 `POST /api/v1/me/switch-identity` 内由后端执行并**在后端直接写 auditLogs**（result=verify_fail/lock），**不依赖前端上报**——客户端自报失败可被篡改/抑制，不能作为安全审计真相源。前端的 `POST /api/v1/audit/events` 仅作**补充遥测**（如纯前端的路由 403 提示），后端收到也不替代自身校验产生的记录，且**不记录任何 PIN 明文**（安全基线：口令绝不入日志）。
  - **粒度**：每次失败写**一条** `verify_fail`（含 userId、fromRole/toRole、fromLevel/toLevel、client、ip、at）；连续 5 次触发锁定时**另写一条** `lock` 记录（含 lockUntil=60s、触发的失败数=5、ip）。即 5 次失败 = 5 条 verify_fail + 1 条 lock，不做聚合吞并，便于追溯暴力破解。
  - **计数与锁定状态放服务端**（Redis/DB，key=`verifyfail:{userId}:{ip}`），成功或锁定到期后清零；前端 60s 倒计时只是展示，不构成安全边界。
  - **限流双维度**：按账号 + IP 双维度限流（安全基线 §三），与失败计数共用状态。
  - **保留期**：`auditLogs` 保留 ≥6 个月（PM DECISIONS §5 合规基线），`switchLogs` 保留 90 天（产品行为口径，短于审计）。

---

## 3. 数据模型与租户边界

**归属维度：每张业务表必有 `orgId`（园所=租户）；班级数据再带 `classId`；孩子数据再带 `childId`。**
**金额表示法：本系统无真实货币，但积分等价金额——`delta`、`costSmall` 全部整数（朵），服务端计算，禁止浮点；兑换累计扣款 ≤ 余额由服务端校验（非 DB 约束，因文档库无 CHECK，改在云函数事务内断言）。**
**时间：统一 `ISO 8601 UTC` 字符串（等价 TIMESTAMPTZ）；状态用受控字符串常量枚举；软删除用 `deletedAt`。**

### 3.1 集合/表清单（CloudBase 集合，字段名对齐现有代码）

| 集合 | 归属字段 | 关键字段 | 索引建议 | 说明 |
|------|---------|---------|---------|------|
| `organizations` | `_id=orgId` | name, plan, config, identityConfig{levels,escalateRule,retryLimit,lockSeconds}, createdAt | — | 租户根；identityConfig 为升权策略唯一源，levels 固定四级（见 §2.5） |
| `users` | —（全局） | openid, phone, displayName | uq_openid, uq_phone | 统一账号，一人一条 |
| `memberships` | orgId | userId, role(parent/teacher/principal/sysAdmin，四级), classIds[], status | (orgId,userId), (userId,status), (orgId,role,classIds) | 一人多身份：一个 user 多条；teacher 用 classIds 限本班；**无 pin-readonly 行**（那是 token scope） |
| `classes` | orgId | name, grade, headTeacherId, teacherIds[], term | (orgId,grade) | 班级；`headTeacherId` 直接关联一个 **teacher 身份的 user**（主班教师岗位标记，用于 D1 代加通知定位），非独立身份、不入 memberships 角色枚举、不参与身份切换与升权验证 |
| `parentChild` | orgId | parentUserId, childId, relation | (orgId,parentUserId), (childId) | **D3 多对多**：一个家长绑多孩、一孩可多家长 |
| `children` | orgId, classId | name, gender, color, active, joinedAt, note, parentCode | (orgId,classId,active), (orgId,parentCode) | parentCode 仍每孩独立（D3） |
| `ledger` | orgId, classId, childId | delta, reason, tags[], batchId, operatorId, onBehalfOfClassId, notifiedAt, void, voidAt, voidBy, at, settleDate | (orgId,childId,void,at), (orgId,batchId), (orgId,classId,at) | **只追加**，撤销=改 void；代加审计字段在此 |
| `attendance` | orgId, classId, childId | date, status, at, method, photoKey, temp, throat, hand, note | (orgId,childId,date), (orgId,date) | 签到 |
| `dutyLog` | orgId, classId, childId | dutyId, date, status, confirmedAt, confirmedBy | (orgId,date,dutyId) | 值日 |
| `redeems` | orgId, classId, childId | giftId, costSmall, costBig, ledgerId, instant, status, void, voidAt, at | (orgId,childId,void,at), (orgId,giftId,at) | ledgerId 精确关联扣款流水 |
| `gifts / tags / duties` | orgId | 同现有结构 + grades[] | (orgId) | 园所级配置 |
| `configs` | orgId, classId? | classLevel, grades, attendance, duty, safety, term, storage | (orgId,classId) | 规则配置 |
| `devices` | orgId | name, kind, boundAt, expire, lastAt | (orgId,expire) | 教室端设备注册 |
| `care_health` | orgId, classId, childId | date, temp, symptom[], disposition, notifiedAt, takenAt, observer | (orgId,childId,date), (orgId,date) | 晨检 |
| `care_medicine` | orgId, classId, childId | date, name, dose, time, guardian, sign, verifyBy, status | (orgId,date,status) | 服药 |
| `care_absence` | orgId, classId, childId | date, type, symptoms, followUp, contactedAt, escalated | (orgId,date,symptoms) | 缺勤 |
| `care_daily` | orgId, classId, childId | date, category, value, note, at | (orgId,childId,date) | 在园动态 |
| `care_observations` | orgId, classId, childId | date, text, tags[], photoKey | (orgId,childId,date) | 观察速记 |
| `care_handovers` | orgId, classId | date, from, to, text, done | (orgId,classId,date) | 交接班（无 childId） |
| `care_danger` | orgId, classId, childId | date, item, foundBy, keptBy, returnedTo, returnedAt | (orgId,date) | 物品代管 |
| `auditLogs` | orgId | operatorId, onBehalfOfClassId, action, target, result(403/verify_fail/lock/...), fromRole, toRole, ip, retryCount, lockUntil, notifiedAt, notifyStatus, at | (orgId,operatorId,at), (orgId,result,at) | 安全审计：越权/关键写/敏感读/升权验证失败与锁定/代加；**服务端直接写，不依赖前端上报，不含 PIN 明文**；保留 ≥6 个月；与 switchLogs 分开 |
| `switchLogs` | orgId | userId, fromRole, toRole, fromLevel, toLevel, client, at | (orgId,userId,at) | 行为日志：仅成功切换（含平级降级）；验证失败/取消不记；保留 90 天 |
| `notificationOutbox` | orgId | toRole=teacher, toUserId, classId, ledgerId, attempts, status, nextRetryAt | (orgId,status,nextRetryAt) | 代加通知重试队列，收件人=classes.headTeacherId 指向的主班教师，失败告警 sysAdmin |
| `idempotencyKeys` | orgId | key, scope, result, createdAt | uq_(orgId,key) | 加分/兑换幂等 |

> care 七集合**不产生流水、不给花**，与 ledger 完全隔离（沿用 care.js 设计）。

### 3.2 RLS / 查询归属怎么落地

CloudBase 是文档库，无 PostgreSQL RLS，**用「云函数归属注入 + 数据库安全规则只读 watch」两层实现同等效果**：

1. **写入层（唯一入口）**：所有客户端写操作调云函数；客户端对云数据库**无写权限**。云函数 `_lib/context.ts` 从令牌解析 `orgId/role/roleLevel/classIdScope/childIdScope`（role 四级见 §2.4，pin 令牌恒为 `pin:readonly`），`_lib/repo.ts` 每条查询强制拼 `orgId`，再按角色拼 `classId ∈ 绑定集`（teacher）或 `childId ∈ 绑定集`（家长），园长按 orgId 全量、sysAdmin 默认零儿童明细。升级切换须重验后重签令牌方可提升 roleLevel。
2. **实时读层（watch）**：仅对 `ledger / attendance / dutyLog / redeems / care_daily / care_observations` 开放只读 watch，安全规则按 `orgId == auth.orgId && childId in auth.allowedChildIds` 过滤；敏感集合（`care_health / care_medicine / care_absence`）**禁止 watch**，家长端走云函数按需读取。
3. **家长只读仅自己孩子**：`parentChild` 表是绑定真相源；令牌里的 `allowedChildIds` 由服务端查该表生成，前端传的 childId 一律无视；换孩子（D3）= 重算 scope + 写 auditLog，**免重验令牌**。
4. **文件**：对象 key = `orgId/classId/childId/<随机id>`，下载走签名 URL 并校验归属；不能靠「链接隐蔽」当安全。
5. **测试**：`tests/security/idor.spec.ts` 必须含「A 园 token 读 B 园 → 404」与「口令令牌读他人孩子 → 404」两条。

### 3.3 写操作的事务边界（哪几句必须同一个事务）

| 操作 | 同一事务内的动作 |
|------|-----------------|
| 加分（教师本班） | 校验 role=teacher + 归属 classId + dailyLimit → 写 ledger 行 → 幂等键落库 |
| 代加（仅园长，独立端点） | 校验 role=principal + onBehalfOfClassId 必填 → 写 ledger 行(operatorId/onBehalfOfClassId) → 写 auditLog → **写 notificationOutbox** → 幂等键落库；通知投递在**事务外**重试+告警（§2.4），不进本事务 |
| 兑换 | 断言余额≥cost、库存>0、周名额未满、年级开放 → 写 ledger(-cost) → 写 redeems(挂 ledgerId) → 扣库存 → 幂等键 |
| 撤销兑换 | void redeems → void 对应 ledger(按 ledgerId 精确) → 还原库存 → 写 auditLog |
| 自动结算签到 | 批量写自动奖励 ledger + 写结算标记（同一天同一项只发一次） |
| 切换孩子 / 口令登录 | 仅写 auditLog，不改业务数据 |

幂等：加分/兑换/导入带 `Idempotency-Key`（客户端生成 UUID），`idempotencyKeys` 唯一索引兜底；查询、撤销明确「不可重试」以外的用同键去重；删除/普通查询无幂等要求。

---

## 4. 端到端数据流

### 4.1 加分 → 多端同步 → 家长可见

```
教师本班加分 / 园长代加（两条独立端点）
  → core.commands.buildAddPoints() 生成命令（乐观UI先从本地 core 投影出余额）
  → 普通加分：POST /api/v1/ledger/entries（role=teacher，classId=本班）
    代加：POST /api/v1/ledger/entries/on-behalf（仅 role=principal，必带 onBehalfOfClassId）
      → 鉴权(令牌scope/roleLevel) → 归属(orgId/classId) → 角色矩阵
      → 事务写 ledger + auditLog + notificationOutbox(代加) + 幂等键
      → 事务提交后由 worker 通知该班主班教师（classes.headTeacherId 指向的 teacher；重试3次，失败告警 sysAdmin + notifyStatus=failed）
  → 云数据库 watch 推送变更
  → 网页班级端/教师端/管理端 + 小程序三端 + 桌面壳 收到增量
  → 家长端（网页/小程序）根据新 ledger 重新投影 balance/bigOf → UI 更新
目标：加分到家长可见 P95 ≤ 3s；失败时云函数返回明确错误码，乐观 UI 回滚
```

### 4.2 兑换与撤销的一致性

- 兑换：**事务**内 ledger 扣款 + redeems 落库 + 库存扣减，三者同生共死；`ledgerId` 精确关联，杜绝「老记录匹配最近一笔」的误撤（这正是现有 `voidRedeem` 的隐患）。
- 撤销：事务内 void redeems + void 挂 ledgerId 的那笔 + 还原库存。
- 幂等键防重复提交；服务端重算 cost（不信前端 `costSmall`）。

### 4.3 离线场景

- **写**：离线时命令进 `local-outbox`（带幂等键），UI 用 core 做乐观投影并标「待同步」；恢复网络重放 outbox，服务端按幂等键去重；ledger 只追加，无内容冲突。
- **读**：缓存 last-known 余额/看板，显式标「离线数据，非最新」。
- **口令只读家长端**：离线看缓存；不做任何写。
- **冲突裁决**：余额一律服务端重算为准；撤销类冲突 last-write-wins + 审计。
- 上传照片：离线排队，联网后走签名 URL 直传云存储。

### 4.4 非功能闭口（数字）

| 项 | 数字/决策 |
|----|----------|
| RPO | ≤ 5 分钟（云实时写入 + 每日全量快照）—— **需业务方确认** |
| RTO | ≤ 1 小时（云函数无单点，最坏重建环境 + 导回快照）—— **需业务方确认** |
| 备份范围六类 | 数据库 / 对象存储 / 配置 / 密钥 / 定时任务 / 第三方（见 docs/BACKUP.md） |
| 超时预算 | 客户端→云函数 5s > 云函数→DB 2s > 云函数→存储 1s（外层>内层） |
| 分页 | 列表默认 20，上限 100；ledger/redeems 时间倒序 |
| 安全 | identity token 15min + refresh httpOnly；pin token 短 TTL 且只读；登录/口令按 IP+账号双维度限流 |

---

## 4A. 家长可见性配置

> 本节为追加，不重排 §5–§8 编号（门禁引用保持不变）。契约归属：本节端点、字段、错误码、版本与指纹约定由架构师签发；后端可追加「实现注记」，不得改契约字段。权威输入：`DECISIONS.md` §2.1（10 项清单 / 默认 / 锁定 / 审计）。

### 4A.0 已锁决策与配置边界

| 已锁决策 | 本轮落地口径 |
|---------|------------|
| 层级 = 园所默认 + 班级覆盖；园所可锁，班级不可解锁 | `organizations.parentVisibilityDefault` 含 defaults + locks；`configs.parentVisibility` 只含班级覆盖、不含 locks；班级层对锁定项的任何写入一律 403 |
| 粒度 = 模块级 + 敏感项级 | 10 个平铺键；敏感项仅在所属模块有效值为开时生效（父模块闸口） |
| 默认 = 保守 | flower / attendance / duty / daily 开；care / observation 关；四项敏感关且默认锁定 |

**仅四项敏感项可锁，模块本轮不设锁**（主理人锁定口径，DECISIONS §2.1 已按此修正）。锁定 = 该项有效值恒取园所默认，班级层（含园长在班级层）不可覆盖、不可解锁；园长仅在**园所层**可解锁/重锁，记高等级审计。模块不可锁，班级可双向覆盖（含把园所关闭的模块打开，见 T3）。`locks` 中混入模块键属非法入参 → `INVALID_ARGUMENT` 400（不代表锁定语义）；红线/未知键写入仍为 `FORBIDDEN_VISIBILITY_KEY` 403。

红线（配置**不可**打开；园长显式开启亦无效）：其他孩子信息、班级汇总/排名/比较、写操作（加分/撤销/兑换执行/规则/设备/口令/导出/结转）、`handovers` 与 `danger`、身份升级。家长只读仅本人孩子（`parentChild` 绑定 ∩ 令牌 scope）；「只收窄」仅约束红线/锁定项/本人孩子范围，未锁定模块班级可双向覆盖（含开启园所默认关闭的模块，见 T3/T8）。

D10–D12（症状文字 / 通知触发 / 二次确认）尚待主理人拍板：本轮**不预设开放口径**；JSONB 配置天然可加键，不建无消费者的预留占位字段。

### 4A.1 数据落点（完整 TS 结构）

```ts
// packages/core/src/visibility.ts —— 纯函数，零 I/O、零依赖（契约；实现见 task #4）
export const MODULE_KEYS = ['flower', 'attendance', 'duty', 'daily', 'care', 'observation'] as const;
export const SENSITIVE_KEYS = ['healthTemp', 'medicineDetail', 'absenceReason', 'observationPhoto'] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];
export type SensitiveKey = (typeof SENSITIVE_KEYS)[number];
export type VisibilityKey = ModuleKey | SensitiveKey;

/** 敏感项依赖的父模块；敏感项仅在父模块有效值为开时生效。 */
export const SENSITIVE_OWNER: Readonly<Record<SensitiveKey, ModuleKey>> = {
  healthTemp: 'care', medicineDetail: 'care', absenceReason: 'care', observationPhoto: 'observation',
};

/** 硬红线：不进配置白名单；输出恒 false。 */
export const RED_LINE_KEYS = [
  'otherChildren', 'classAggregates', 'writeActions', 'handovers', 'danger', 'roleSwitch',
] as const;
export type RedLineKey = (typeof RED_LINE_KEYS)[number];

export type ParentVisibility = Record<VisibilityKey, boolean>;
/** 园所锁定集：只允许敏感键（四项）；模块本轮不设锁。模块键入集 → 写端点 400。 */
export type VisibilityLocks = Readonly<Record<SensitiveKey, boolean>>;

/** organizations.parentVisibilityDefault */
export interface VisibilityDefaultDoc {
  version: number;                  // 园所层每次写入 +1
  defaults: ParentVisibility;
  locks: VisibilityLocks;
  updatedBy: string;
  updatedAt: string;                // ISO 8601 UTC
}

/** configs.parentVisibility（班级覆盖；不存 locks） */
export interface VisibilityOverrideDoc {
  version: number;                  // 该班级每次写入 +1
  values: Partial<ParentVisibility>; // 仅显式项覆盖，其余继承园所默认
  updatedBy: string;
  updatedAt: string;
}

/** 合并结果：10 个有效开关 + 6 个恒 false 的红线键。 */
export type ResolvedVisibility = Record<VisibilityKey, boolean> & Record<RedLineKey, false>;

/** 保守默认：红花/签到/值日/在园动态开，其余全关；默认只锁四项敏感。 */
export const CONSERVATIVE_DEFAULT: ParentVisibility = {
  flower: true, attendance: true, duty: true, daily: true, care: false, observation: false,
  healthTemp: false, medicineDetail: false, absenceReason: false, observationPhoto: false,
};
export const DEFAULT_LOCKS: VisibilityLocks = {
  healthTemp: true, medicineDetail: true, absenceReason: true, observationPhoto: true,
};

export function resolveVisibility(
  orgDefault: ParentVisibility,
  classOverride: Partial<ParentVisibility> | null | undefined,
  locks: VisibilityLocks,
): ResolvedVisibility;
/** 单个班级的缓存指纹：园所版本.班级版本；多娃全局指纹按 childId 排序拼接。 */
export function visibilityVersion(orgVersion: number, classVersion?: number): string;
```

指纹格式由 `DECISIONS.md` §5 授权：`visibilityVersion = 园所版本.班级版本`（缺失侧记 0），任一版本递增即变；多娃全局值按 childId 排序拼接，**不依赖 node:crypto**，core 与 server 同一算法。禁止使用 FNV-1a / SHA-256 等内容哈希作为本项目的权威指纹。`parent_visibility` 表只把指纹作为**通知载体**落一行，权威值始终是 configs，不把该表当真相源。

落库映射：`organizations.parentVisibilityDefault JSONB NOT NULL DEFAULT` 保守默认+locks；`configs.parentVisibility JSONB`（仅班级行，`classId` 非空）；`parent_visibility(org_id, class_id NULL=园所默认, visibility_version, changed_keys[], updated_by, updated_at)` 只存指纹与变更摘要，供家长安全 watch，不含配置明文。

### 4A.2 合并算法与真值表

`resolveVisibility` 纯函数步骤（无任何 I/O，输入决定输出）：

1. `base` = 园所默认 10 键；缺失键按 `CONSERVATIVE_DEFAULT` 取保守值。园所默认缺失/损坏 → 全关降级（见 §4A.5）。
2. 逐键取原始值：`raw(k) = (k 为敏感项且 locks[k] === true) ? orgDefault[k] : (classOverride?.[k] ?? orgDefault[k])` —— **锁定的敏感项直接取园所值，班级值被丢弃**；模块永不锁，班级可双向覆盖。
3. 敏感项闸口：`eff(s) = raw(s) && raw(SENSITIVE_OWNER[s])` —— 父模块有效值为关则敏感项必关。
4. 6 个红线键恒 false；入参中任何红线键或未知键忽略，不进入输出。
5. 指纹按 `visibilityVersion(orgVersion, classVersion)` 计算；任一版本递增即变，不依赖哈希算法。

| # | 项 | 园所值 | 班级显式 | 锁定 | 父模块 | 结果 | 说明 |
|---|----|-------|---------|------|-------|------|------|
| T1 | flower | 开 | ∅ | — | — | 开 | 继承默认 |
| T2 | attendance | 开 | 关 | — | — | 关 | 班级覆盖生效 |
| T3 | care | 关 | 开 | — | — | 开 | 非锁定模块班级可开 |
| T4 | healthTemp | 开 | 关 | 是 | care 开 | 开 | 锁定优先：班级不能关 |
| T5 | healthTemp | 关 | 开 | 是 | care 开 | 关 | 锁定优先：班级不能解锁 |
| T6 | medicineDetail | 开 | ∅ | 否 | care 开 | 开 | 未锁定则继承 |
| T7 | medicineDetail | 开 | 开 | 否 | **care 关** | 关 | 父模块闸门 |
| T8 | observationPhoto | 关 | 开 | 否 | observation 开 | 开 | 未锁定则班级可开 |
| T9 | flower（模块） | 关 | 开 | 拒绝锁模块 | — | 开 | 模块本轮不可锁；锁模块入参在写端点 400（`INVALID_ARGUMENT`）/ 纯函数层忽略，不进入合并 |
| T10 | otherChildren / classAggregates / writeActions 等红线 | 入参 true | 入参 true | — | — | **false** | 红线不可覆盖 |
| T11 | 任一配置 | — | — | — | 配置缺失/损坏 | 全关 | 保守降级，不猜默认值 |

### 4A.3 令牌 / scope 计算（每次请求服务端重算）

```ts
// server/_lib/visibility.ts
export interface ParentScope {
  allowedChildIds: string[];
  /** 10 键全局交集，用于入口渲染；任一个孩子关即隐藏入口 */
  allowedKeys: VisibilityKey[];
  /** 兼容命名：allowedKeys 的模块 / 敏感子集，语义与 allowedKeys 一致 */
  allowedModules: ModuleKey[];
  allowedSensitive: SensitiveKey[];
  /** 逐孩子生效集：详情接口按 childId 再判一次（D3 一家长绑多娃，班级可能不同） */
  perChild: Record<string, {
    classId: string;
    allowedKeys: VisibilityKey[];
    visibilityVersion: string;
  }>;
  visibilityVersion: string;   // visibilityVersion(orgVersion, classVersion)；多娃按 childId 排序拼接
  tokenScope: 'identity' | 'pin:readonly';
}
export function resolveParentScope(ctx: Context, db: DbAdapter): Promise<ParentScope>;
```

计算顺序：

1. `allowedChildIds`：**identity** = `parentChild` 实时绑定集（`orgId + parentUserId`）∩ `ctx.childIdScope`；**pin:readonly** = `ctx.childIdScope[0]` 且须在 `children` 中 `orgId` 匹配、`active=true`（不依赖 parentChild，因为 pin 由 `parentCode` 直接解析）。客户端传的 `childId/classId/version` 一律忽略。
2. 逐孩子取 `classId` → 读 `organizations.parentVisibilityDefault` 与该班 `configs.parentVisibility` → `resolveVisibility(orgDefault, classOverride, locks)`。
3. `allowedKeys` = 全部 `perChild.allowedKeys` 的**交集**；`allowedModules/allowedSensitive` 为其子集；红线项不在任何集合中出现。
4. `visibilityVersion` 由园所版本与班级版本按 `visibilityVersion(orgVersion, classVersion)` 生成；多娃按 childId 排序拼接，任一版本递增即变。
5. **不信任前端缓存**：每个家长读入口、每次 watch 订阅建立都调 `resolveParentScope`；前端只读渲染，不判权限、不自行缓存结果作为授权依据。

### 4A.4 后端强制过滤落点

**端点契约（架构师签发）**：

| 端点 | 权限 | 说明 |
|------|------|------|
| `GET /api/v1/visibility?classId=` | teacher 本班 + 园所默认只读；principal 任意班 | `classId` 省略 = 读园所默认（教师只读，DECISIONS §2 第二行） |
| `POST /api/v1/visibility` body `{classId?, config, locks?}` | teacher 本班；principal 任意班/园所 | `classId` 省略 = 写园所默认；`locks` **仅 `classId` 省略时可写**，teacher 不可写 locks |
| `GET /api/v1/parent/scope` | parent / pin | 返回 `ParentScope`，每次重算；前端只消费，不缓存为授权依据 |
| `GET /api/v1/parent/summary?childId=` | parent / pin | 只返回 `allowedKeys` 内数据，**关闭模块跳过不报错**（唯一的 404 例外） |
| `GET /api/v1/parent/:module?childId=` | parent / pin | `module ∈ MODULE_KEYS`；关模块 → `MODULE_NOT_VISIBLE` 404 |

`childId` 查询参数**只作目标定位，绝不用于授权**；授权只取 `resolveParentScope` 的 `allowedChildIds`。

**模块关 → 404**（不暴露存在性；与现有 `assertReadable` 对 `handovers/danger` 的口径一致）：

| 模块 | 家长读入口 | 关时 | watch 处理 |
|------|-----------|------|-----------|
| flower | `GET /api/v1/parent/flower` | `MODULE_NOT_VISIBLE` 404 | `ledger` 可 watch（仅开时；无敏感字段） |
| attendance | `GET /api/v1/parent/attendance` | `MODULE_NOT_VISIBLE` 404 | `attendance` 含 `temp/throat/hand`：`healthTemp` 关则**禁 watch**，改云函数读脱敏结果 |
| duty | `GET /api/v1/parent/duty` | `MODULE_NOT_VISIBLE` 404 | `dutyLog` 可 watch（仅开时） |
| daily | `GET /api/v1/parent/daily` | `MODULE_NOT_VISIBLE` 404 | `care_daily` 可 watch（仅开时） |
| care | `GET /api/v1/parent/care/{health\|medicine\|absence}` | `MODULE_NOT_VISIBLE` 404 | 三集合本就禁 watch，走云函数按需读 + 脱敏 |
| observation | `GET /api/v1/parent/observation` | `MODULE_NOT_VISIBLE` 404 | `observationPhoto` 关则**禁 watch**，走云函数读（正文可看、照片剥离） |
| — | `redeems`（兑换执行） | 红线：家长端不开放 | 家长 watch 恒关 |

**敏感项关 → 200 + 字段级脱敏**（不返回 404：模块开着、记录存在，只隐藏明细）：

| 敏感项 | 关时保留 | 关时移除 |
|--------|---------|---------|
| healthTemp | `{id, date, childId, checkedAt, summary:'已晨检'}` | `care_health.temp/symptom/disposition/note/observer`；以及 `attendance.temp/throat/hand`（防从签到表绕过）。症状文字处理待 D10 拍板，本轮不预设口径 |
| medicineDetail | `{id, date, summary:'已服药'}` | `care_medicine.name/dose/time/guardian/sign/verifyBy/note` |
| absenceReason | `{id, date, summary:'缺勤'}` | `care_absence.type/symptoms/followUp/note/contactedAt`；聚集性预警仅管理端 |
| observationPhoto | 正文 `text` / `tags`（文字无图） | `care_observations.photoKey`，签名 URL 一并不签发；照片范围仍受 DECISIONS §5 约束 |

脱敏由 `maskSensitiveFields(entity, key, resolved)` 纯函数完成；服务端在返回前执行，前端拿不到原字段。敏感读仍按现有口径写 `auditLogs`。

**配置写端点（`server/functions/visibility/index.ts`）**：

| 操作 | teacher | principal | parent / sysAdmin / pin |
|------|---------|-----------|----------------------|
| 读本班生效配置 | 本班 | 任意班 | 无 |
| 读园所默认（了解继承值） | 只读 | 读写 | 无 |
| 改园所默认（非锁定项） | 403 | 允许 | 403 |
| 改园所锁定集 / 园所层解锁或重锁 | 403 | 允许（高等级审计） | 403 |
| 改班级覆盖（非锁定项） | 本班 | 任意班 | 403 |
| 改锁定项在**班级层**的值 | 403 | 403（须先在园所层解锁） | 403 |
| 写红线项 / 未知键 / teacher 写 locks | 403 | 403 | 403 |

**错误码（架构师签发，后端同步 `errors.ts`）**：

- `MODULE_NOT_VISIBLE` → **404**：家长读被关模块；不泄露存在性，前端只按 code 分支。
- `FORBIDDEN_VISIBILITY_KEY` → **403**：班级层写锁定项、写红线/未知键、teacher 写 locks。写前先记 `auditLogs(VISIBILITY_KEY_DENIED)`。
- `INVALID_ARGUMENT` → **400**：`locks` 中混入模块键（模块本轮不可锁，属非法入参而非锁定语义）。
- 跨班仍用 `FORBIDDEN_CROSS_CLASS` 403；通用资源缺失仍用 `NOT_FOUND` 404。原草案中的 `VISIBILITY_LOCKED` / `VISIBILITY_REDLINE` **作废**，不要实现。

**审计契约（DECISIONS §2.1 强制字段）**：每次变更在**同一事务**写 `auditLogs(VISIBILITY_CHANGE)`，字段含 `operatorId` + 变更时身份、动作（设默认/覆盖/锁定/解锁/开启/关闭）、项名、变更前值、变更后值、作用范围（`orgId` 或具体 `classId`）、时间、原因。敏感项开启与园所锁定/解锁记**高等级**，留存 ≥6 个月，班级或租户停用不删审计。事务同时写配置值与 `parent_visibility` 指纹行（只含 `orgId/classId/visibilityVersion/changedKeys/updatedBy/updatedAt`）。

### 4A.5 端到端数据流与失败降级

```
教师/园长改开关（POST /api/v1/visibility）
 → 校验角色/归属/白名单/锁定/红线（越权先记 auditLogs(VISIBILITY_KEY_DENIED)）
 → 事务：写配置值 + parent_visibility 指纹行 + auditLogs(VISIBILITY_CHANGE)
 → 响应返回新 visibilityVersion
 → 家长端 watch parent_visibility（只推 orgId/classId/visibilityVersion，不含配置明文）
 → 客户端比对指纹：不等 → 丢弃已缓存敏感内容 → GET /api/v1/parent/scope 重取
 → 下次请求/订阅按新 scope 渲染：入口隐藏（模块关）或字段脱敏（敏感项关）
```

失败降级（保守优先，静默提权绝不允许）：

| 失败 | 行为 |
|------|------|
| `orgDefault` 文档缺失 / JSON 解析失败 | 全关 + auditLogs + 告警；不沿用上次内存值 |
| DB 读取超时 / 依赖不可用 | 全关 + auditLogs + 告警；watch 断开时降级 15s 轮询（对齐 §8.1） |
| 班级覆盖缺失 | 正常继承园所默认（不算失败） |
| 配置里出现红线键 / 未知键 | 写入时已 403；读时忽略并记 auditLogs，防止手改库提权 |

### 4A.6 迁移与回滚

从现有家长端**写死页面**迁到配置驱动，默认口径映射：

| 现有家长端页面 | 模块键 | 默认 |
|--------------|-------|------|
| 红花树 / 积分流水 | flower | 开 |
| 签到 | attendance | 开（但 `healthTemp` 默认关且锁 → 签到表体温字段脱敏） |
| 值日 | duty | 开 |
| 在园动态 | daily | 开 |
| 保教（晨检/服药/缺勤） | care | 关 |
| 观察 | observation | 关（`observationPhoto` 关且锁） |

步骤：① 迁移脚本写 `organizations.parentVisibilityDefault = { version:1, defaults:CONSERVATIVE_DEFAULT, locks:DEFAULT_LOCKS, updatedBy, updatedAt }`；② 不建班级覆盖，全园继承；③ 家长端页面改为读 `GET /api/v1/parent/scope` 的 `allowedKeys` 渲染，删除写死的模块入口判断；④ 对账：10 项生效值与 DECISIONS §2.1 一致，6 个红线键恒 false。

回滚 = 把 `parentVisibilityDefault` 恢复为 `CONSERVATIVE_DEFAULT + DEFAULT_LOCKS`、删除所有 `configs.parentVisibility` 班级覆盖、`version` 各 +1 并写审计；**业务数据（ledger / care_* / attendance 等）原样不动**，只回滚可见性配置。

### 4A.7 门禁用例（补 §7）

| 编号 | 类型 | 用例 | 通过标准 |
|------|------|------|---------|
| V01 | 纯函数 | 6 个红线键入参全 true | 输出全 false，未知键不出现 |
| V02 | 纯函数 | 锁定敏感项班级给反值（T4/T5） | 恒取园所值；模块无锁，T9 验证锁模块入参被拒 |
| V03 | 纯函数 | 无班级覆盖 + 班级显式值（T1/T2/T3） | 分别验证继承与覆盖 |
| V04 | 纯函数 | 父模块关但敏感项开（T7）+ 脱敏函数 | 有效值 false；关时保留「已晨检/已服药/缺勤」摘要，敏感字段键不存在 |
| V05 | 越权 | 班级强开园所锁定项 / 写红线键 / teacher 写 locks | 403 + `FORBIDDEN_VISIBILITY_KEY` + auditLogs |
| V06 | 越权 | 家长读被关模块（列表/详情/watch） | 404 + `MODULE_NOT_VISIBLE`，不泄露存在性 |
| V07 | 越权 | 口令令牌读敏感项 / 跨 childId | 脱敏或 404；跨 childId 恒 404 |

---

## 5. 目录骨架（标注每个文件职责）

```
hhf-kindergarten/                       # pnpm monorepo 根
├── package.json                        # 根脚本：dev/build/test/gates
├── pnpm-workspace.yaml                 # workspace: packages/* apps/* server
├── tsconfig.base.json                  # 全端共享 TS 严格配置
├── .env.example                        # 密钥模板（真实值不入库）
├── docs/
│   ├── SPEC.md                         # ← 本文
│   ├── ARCH.md                         # 选型对比（≥3方案+评分）、分层图、约束清单
│   ├── API.md                          # 契约（架构师唯一签发）；八维+端点清单+错误码+分页+幂等
│   ├── openapi.yaml                    # OpenAPI 3.0，前后端唯一依据
│   ├── DECISIONS.md                    # 用户决策台账（PM 主责，本文引用）
│   ├── BACKUP.md                       # RPO/RTO + 六类备份 + 恢复路径
│   └── decisions/
│       ├── ADR-001-monorepo-and-core.md
│       ├── ADR-002-backend-cloudbase.md      # 含 PostgreSQL 备选与代价
│       ├── ADR-003-dual-scope-auth.md
│       ├── ADR-004-desktop-shell.md
│       └── ADR-005-tenant-boundary.md
├── packages/
│   ├── core/src/                       # @hhf/core 纯函数、零依赖、零I/O
│   │   ├── types.ts                    # 全端唯一领域类型
│   │   ├── rules.ts                    # GRADE_RULES/默认标签/值日/礼品
│   │   ├── date.ts                     # 时间工具（搬 store.js）
│   │   ├── ledger.ts                   # 余额/大红花/进度/成本投影（纯）
│   │   ├── commands.ts                 # 加分/兑换/撤销命令构造（纯）
│   │   ├── attendance.ts               # 签到自动奖励纯计算
│   │   ├── care.ts                     # 七集合纯查询/预警/评语素材
│   │   ├── visibility.ts               # 家长可见性纯函数：resolveVisibility/脱敏/红线常量（零 I/O）
│   │   └── backup.ts                   # 备份 schema 与校验
│   ├── adapters/src/                   # @hhf/adapters 传输适配
│   │   ├── cloudbase.ts                # Web/小程序云函数调用
│   │   ├── fetch.ts                    # HTTP 适配器
│   │   ├── ipc.ts                      # 桌面壳 IPC 适配器
│   │   └── local-outbox.ts             # 离线队列 + 读缓存
│   ├── ui/src/                         # @hhf/ui Vue3 通用组件（Web+小程序共用）
│   └── icons/                          # 单一 SVG 图标库 Remix Icon 4.5（锁定，禁混用）
├── apps/
│   ├── web-teacher/                    # 网页-教师端（全班、改规则）
│   ├── web-class/                      # 网页-班级端（大屏/门口机，只读看板）
│   ├── web-admin/                      # 网页-管理端（园所级、多班级）
│   ├── web-parent/                     # 网页-家长端（只读、仅自己孩子）
│   ├── miniapp/                        # Taro3 小程序：家长/教师/管理 三角色分包
│   │   ├── config/index.ts             # Taro 编译配置（主包≤2MB、分包）
│   │   └── src/{app.tsx,app.config.ts,pages/<role>/,components/}
│   └── desktop/
│       └── tauri/src-tauri/            # Tauri2 壳（用户定稿；前置装 Rust，依赖系统 WebView2）
├── server/
│   ├── functions/
│   │   ├── auth/index.ts               # 微信/手机号登录、口令令牌、身份切换、孩子切换
│   │   ├── ledger/index.ts             # 加分/撤销/代加/自动结算（服务端权威重算）
│   │   ├── redeem/index.ts             # 兑换/撤销事务
│   │   ├── care/index.ts               # 七集合 CRUD + 归属 + 敏感读
│   │   ├── visibility/index.ts         # 可见性配置读写：园所默认/班级覆盖/版本/审计
│   │   ├── parent/index.ts             # 家长聚合读入口：每次重算 scope + 模块404 + 敏感脱敏
│   │   ├── sync/index.ts               # outbox 重放 + 幂等
│   │   ├── import/index.ts             # localStorage 备份迁移
│   │   └── _lib/{context,authz,repo,audit,idempotency,errors}.ts
│   │       └── visibility.ts           # resolveParentScope + assertModuleVisible + maskSensitiveFields
│   ├── db/migrations/                  # 001_init.sql …（expand/migrate/contract 三阶段）
│   │   └── 002_parent_visibility.sql   # 两处 JSONB 列 + parent_visibility 版本表（回滚见 §4A.6）
│   ├── db/rls/                         # 安全规则 / 归属策略
│   └── db/seed/                        # 园所种子数据
├── scripts/gates/                      # 机械门禁（从专家包 templates/gates 复制）
│   ├── verify.py, spec_check.py, api_contract_check.py,
│   │   backup_check.py, handoff_check.py, deps_check.py, …
├── scripts/terms/terms.py              # 术语契约检查
├── tests/
│   ├── unit/core/                      # 账本不变量/纯函数（余额=流水汇总、撤销回退）
│   │   └── visibility.spec.ts          # V01–V04：红线不可覆盖/锁定优先/继承/脱敏
│   ├── integration/                    # 云函数归属/幂等/事务
│   ├── e2e/                            # 加分→家长可见（≤3s）
│   └── security/
│       ├── idor.spec.ts                # 越权：A园读B园、口令读他人孩子 → 404
│       └── visibility-idor.spec.ts     # V05–V07：班级强开锁定项/家长读被关模块/口令读敏感项
└── evidence/恢复演练.md                # 备份恢复演练记录（B08）
```

> 门禁脚本随骨架一起落地并跑首次基线（见 §7）；无基线则「改坏了」无法判定。

---

## 6. 迁移路径（localStorage → 云端）

复用现有 `exportJSON()`（已把 `__media` 内联进备份），**不重写导出逻辑**。

### 6.1 字段映射

| 本地（hhf_kindergarten_v2） | 云端 | 处理 |
|---------------------------|------|------|
| `meta.school / className` | `organizations.name` + `classes.name` | 先建测试园所 orgId |
| `children[]` | `children`（注入 orgId/classId） | 保留 id、parentCode |
| `ledger[]` | `ledger`（注入 orgId/classId） | **保留原 id / at / void / voidBy / settleDate**；原 id 作幂等键 |
| `attendance[] / dutyLog[] / redeems[]` | 同名集合 | redeems 补 `ledgerId`（老记录缺失时按规则匹配一次，不反复） |
| `gifts / tags / duties / config` | `gifts / tags / duties / configs` | 挂 orgId |
| `care.*` 七集合 | `care_*` 七集合 | 注入 orgId/classId |
| `__media`（base64） | 云存储对象 + 签名 URL | 字段存 `photoKey`；按内容哈希去重 |
| `auth.teacherPin / deviceSeed / devices` | **丢弃明文口令**；devices→`devices` | 账号走微信/手机号重建，口令不迁移 |

### 6.2 冲突处理

- 账本只追加：以原 `id` 作幂等键，重复导入跳过，**不产生重复流水**。
- 余额不导入，导入后由 ledger 重新投影并**对账**：`重算余额 == 本地导出时 balance()` 应一致。
- 照片按哈希去重；同名不同内容保留并加序号。
- parentCode 保持唯一（沿用 `genParentCode` 的去重逻辑）。

### 6.3 回滚

1. 先导入到**测试 orgId**，跑对账 + 越权测试；
2. 对账通过才切换真实 org 指针；
3. **本地 localStorage 备份在用户签字确认前不动**；
4. 回滚 = 删除测试 org（云函数提供 `import:rollback`），本地数据原样可继续单机使用。

### 6.4 家长可见性配置迁移（写死页面 → 配置驱动）

- 迁移脚本：`server/db/migrations/002_parent_visibility.sql`，给 `organizations` 加 `parent_visibility_default JSONB`、给 `configs` 加 `parent_visibility JSONB`，新建 `parent_visibility` 版本表（`org_id, class_id NULL=园所默认, scope, version, visibility_version, changed_keys[], updated_by, updated_at`）。
- 默认播种：`organizations.parentVisibilityDefault = CONSERVATIVE_DEFAULT + DEFAULT_LOCKS, version=1`；`configs.parentVisibility` 暂不建班级行；逐项核对 §4A.6 映射表。
- 前端改造：家长端删掉写死的模块入口判断，改为渲染 `/api/v1/parent/scope` 返回的 `allowedModules/allowedSensitive`；服务端过滤不动业务数据。
- 回滚 = 恢复 `CONSERVATIVE_DEFAULT + DEFAULT_LOCKS`、删除班级覆盖、版本各 +1 并写审计；ledger / care_* / attendance 等业务数据不动。详见 §4A.6。

---

## 7. 门禁清单（命令与通过标准）

> 门禁脚本放 `scripts/gates/`，从专家包复制：`cp -r "$PKG/templates/gates/"* <项目>/scripts/gates/`。
> 下列命令均在**项目根**执行；`--root` 显式指向用户项目，避免脚本向上爬到错误目录。

```bash
# 0) 落地门禁脚本 + 首次基线（必须先做）
cp -r "C:/Users/Admin/.workbuddy/plugins/marketplaces/experts/plugins/mvp-dev-expert-team/templates/gates/"* ./scripts/gates/

# 1) 规格一致性 S01–S10（Spec 每条「必做」都带 (证据: xxx)，代码里搜得到）
python3 scripts/gates/spec_check.py --root .
#    通过标准：exit 0；每个「必做」条目的证据标识在代码中命中命中率 ≥ 0.8

# 2) 接口契约八维 AC01–AC08（API.md + openapi.yaml，架构师签发）
python3 scripts/gates/api_contract_check.py --root .
#    通过标准：exit 0；资源/方法/状态码/命名/分页/筛选/错误/兼容 八维齐全且填结论，
#    有端点清单、分页约定、幂等约定、错误码表、版本策略

# 3) 备份与恢复 B01–B10
python3 scripts/gates/backup_check.py --root .
#    通过标准：exit 0；B01方案文件、B02 RPO数字、B03 RTO数字、B04六类资产、
#    B07恢复步骤≥3步、B08恢复演练记录 齐备（B01/B02/B07/B08 为必填）

# 4) 阶段门禁（开工/开发中 phase3，验收 phase4，交付 phase5）
python3 scripts/gates/verify.py --phase 3
#    通过标准：exit 0

# 5) 交接物检查
python3 scripts/gates/handoff_check.py --phase 1 --root .     # Spec 阶段
python3 scripts/gates/handoff_check.py --phase 3 --root .     # 骨架阶段

# 6) 术语契约与工具链
python3 scripts/terms/terms.py spec "..." --title "幼儿积分多端化"
python3 scripts/gates/deps_check.py --root .
python3 scripts/gates/craft_rules_check.py --root .           # P0：无 emoji 功能图标、无紫粉渐变

# 7) 代码级门禁（骨架落地后）
pnpm typecheck && pnpm test                                   # TS 严格模式 + 单测/集成/越权用例
pnpm --filter @hhf/core test                                  # 账本不变量专项
#    通过标准：余额==流水汇总、撤销回退、兑换事务原子性、两条越权用例全过

# 8) 家长可见性专项（本轮新增；用例 V01–V07 见 §4A.7）
pnpm --filter @hhf/core test -- visibility.spec.ts            # V01–V04 纯函数：红线不可覆盖/锁定优先/继承/脱敏
pnpm --filter @hhf/server test -- visibility-idor.spec.ts     # V05–V07 越权：班级强开锁定项/家长读被关模块/口令读敏感项
#    通过标准：红线输出恒 false；锁定项班级值被丢弃；父模块关则敏感项关；
#    脱敏后敏感字段键不存在；三类越权分别 403/404/脱敏且 auditLogs 有记录
```

> 注：`spec_check` 采用「证据搜不到=证据不足（不等于没实现）」判定；每条必做要在代码里留下可搜的标识（路由/表名/字段/函数名），否则视为愿望而非需求。

---

## 8. 能力缝三角闭合 + 需用户决策项

### 8.1 能力缝闭合表（定义 / 实现 / 消费者 / 默认值 / 失败语义）

| 能力 | 定义 | 实现 | 消费者 | 默认值 | 失败语义 |
|------|------|------|--------|--------|----------|
| 文件存储 | `StorageAdapter` | CloudBase 云存储 | 头像/签到照/观察照/背景图上传 | 私有读+签名URL TTL=10min | 超限 413、校验魔数、不静默截断 |
| 实时同步 | `RealtimePort` | 云数据库 watch | 八端看板 | watch 开；敏感集合关 | 推送失败降级为 15s 轮询 |
| 认证 | `AuthPort` | 云函数 auth | 全端 | identity token 15min；pin token 短 TTL | 令牌失效→401，不静默续期 |
| 身份清单与升权 | `IdentityPort` | `/me/identities` + `/me/identity-policy` + `/me/switch-identity` | 八端身份切换器（前端只读渲染） | 四级固定、delta>=1 升权需验证 | 升权校验失败→403 + 审计；前端弹框成功≠权限生效 |
| 账本计算 | `@hhf/core/ledger` | 纯函数 | 客户端乐观UI + 服务端裁决 | delta 整数、void=软撤 | 余额为负→兑换拒绝 + 错误码 |
| 代加通知 | `NotificationPort` | notificationOutbox worker | D1 代加通知该班主班教师（classes.headTeacherId 指向的 teacher） | 指数退避重试 3 次 | 3 次失败→告警 sysAdmin + notifyStatus=failed，账本不回滚 |
| 离线队列 | `local-outbox` | 本地适配器 | Web/小程序/桌面 | 最多缓存 200 条 | 超量丢弃最旧并提示 |
| 家长可见性 | `VisibilityKey` / `resolveVisibility`（§4A.1） | `core/visibility.ts` + `_lib/visibility.ts` + `visibility/parent` 云函数 | 家长端八端入口与所有家长读接口 | 保守默认（4 开 / 6 关 / 4 敏感锁） | 配置缺失或损坏→全关+审计+告警；红线不可覆盖；watch 断开降 15s 轮询 |

### 8.2 决策状态（已定稿项 + 仍开放项）

**已定稿，不再发卡**：
- **桌面壳 = Tauri 2**（用户拍板）：前置装 Rust 工具链 + 系统 WebView2 运行时；不自带 Chromium 硬约束已满足。pywebview/.NET 瘦壳方案废弃。
- **D8 = 合并**：班主任并入教师，四级枚举 `parent(0)/teacher(1)/principal(2)/sysAdmin(3)`；原班主任四项本班写权下放 teacher（classIds 限本班）。
- **D7 = 设 sysAdmin**：RBAC 保留该级，八端 UI 不呈现、不可切换。
- **D1 连带**：代加通知对象由「班主任」改为「该班主班教师」，由 `classes.headTeacherId`（岗位标记，非身份）定位；通知失败语义不变。
- **家长可见性三项**：层级=园所默认+班级覆盖（仅四项敏感可锁、模块本轮不设锁，班级不可解锁敏感项但可双向覆盖模块）；粒度=模块级+敏感项级；默认=保守（红花/签到/值日/在园动态开，保教/观察关，四项敏感默认关且锁定）。主理人已锁定，不再发卡；实现契约见 §4A。

**仍开放（不新增决策卡，保持现状/待业务方确认）**：
1. **后端厂商**：保持 CloudBase 方案 + PostgreSQL 备选（ADR-002），用户未拍板，不新增决策卡。
2. **RPO/RTO 数值**：草案 RPO ≤5min / RTO ≤1h，待业务方书面确认（架构师域）。
3. **未成年人信息合规**：按 PM `DECISIONS.md` §5 已定默认执行（监护人单独同意、签到照默认 3 天/0=不存、注销后 15 工作日全链路删除、敏感信息加密+访问审计、境内存储）；如需覆盖由业务方提出。
4. **PM 台账 D4 服药家长签名**（推荐纸质/独立链接）：与 `care_medicine.guardian/sign` 字段相关，机制未定不影响字段落地（字段先留空待 D4 锁定后接）；D5/D6/D9 不影响骨架数据模型。

### 8.3 质量属性附则

- **数据演进**：Schema 变更走 expand→migrate→contract；禁直接改字段类型；不可逆操作单独发布 + 备份。
- **对外复用**：一期不提供 SDK；`@hhf/core` 为内部包，破坏性变更走版本号 + 迁移说明。
- **SEO/渲染**：本系统是登录后工具，无 SEO 需求；内容页用 CSR 即可，无需 SSR/SSG/hreflang。
- **商业化**：一期无收款、无支付、无订阅（礼品用积分兑换，不涉及真实货币）；如后续收款须重做订单+支付状态机（整数分、退款累计≤支付额）。
- **交付附言**：
  - `[预算]` 首屏 JS ≤180KB(gz)、LCP ≤2.2s、小程序首屏 <1.5s —— 见 §4.4
  - `[决策]` 鉴权双 scope；租户隔离由数据访问层强制注入 orgId
  - `[风险]` 本机无 Rust，Tauri 2 前置装 Rust + 系统 WebView2；未成年人信息合规按 PM §5 默认执行

---

> **契约归属**：`API.md` 的端点、字段、错误码、分页与幂等约定由架构师（我）唯一签发；后端可追加「实现注记」小节但不得改契约字段，要改须先回到我这里改契约。
