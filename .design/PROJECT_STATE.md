# PROJECT_STATE · 幼儿积分多端化

## 目标与阶段
目标：把现有单机网页（红花树积分 + 7 项保教记录）扩成八端实时共享系统：微信小程序 3 端（家长/教师/管理）、网页 4 端（班级/管理/教师/家长）、桌面程序 1（Tauri 2）。权限按园所级多租户隔离，一人多身份可切换。

当前阶段：**Phase 3 骨架已落地 + 云服务已开通并完成单机 app 云端适配（本地适配阶段收尾，待发布后做真登录验证）**。

## 云服务开通（2026-12-10）
- 环境已激活：`activated:true`、`billingStatus:normal`、`provisionStatus:assigned`；applicationId `wbapp_dbJ6e99kko7YfkCfsjjRiv`。
- 用户锁定四项决策：①教师/管理员与家长均用手机号验证码登录；②先本地适配、真登录验证留到发布后；③旧 localStorage 数据不迁移、云端从零开始；④班级共享隔离（教师看本班全部、家长只读绑定孩子）。
- 首轮开通失败原因：可信确认弹窗被关闭（`activated:false/count:0`），非网络或代码问题；重发后用户确认成功。此前 `npm install` 的 ECONNRESET 是另一回事（platform 依赖下载）。
- 待办钩：真登录必须在已发布 HTTPS 域名验证（file:// 与预览均不行）；登录方式开关需用户在管理页打开，模型不可代开。

## 范围
- 做：后端与云数据库、四级 RBAC、八端前端、账本迁移、身份切换、离线队列、备份恢复。
- 不做：排行榜、家长写操作、Electron 自带浏览器、收费/招生/食谱、多园集团架构。

## 已完成（产物路径）
- `DECISIONS.md` — 权限矩阵、八端映射、身份规则、隐私边界（PM）
- `SPEC.md` — 选型、复用策略、数据模型、目录骨架、迁移、门禁（架构师）
- `DESIGN-identity.md` — 身份切换入口规范、四级状态机、视觉 token（设计师）
- `INVARIANTS.md` — 15 条全局不变量
- 现有单机工程 `app/`（v2.3，8px 网格整改完成，探针 32/32 PASS）
- `platform/` — pnpm monorepo 骨架（50 文件）：`packages/core`（4 文件纯函数账本）、`apps/web-teacher`（Vite+Vue3 真实红花树页）、`apps/desktop/tauri/tauri.conf.json`、`server/`（六组云函数 + 26 表迁移 + seed）、`tests/security/idor.spec.ts`（6/6 PASS）

## 本轮新增需求：家长可见性配置
教师/管理员可选设置对家长公开的班级功能与信息。主理人锁定三项骨架决策：
1. 层级 = 园所默认 + 班级覆盖；园所可锁定敏感项，班级不可解锁。
2. 粒度 = 模块级 + 敏感项级（共十项）。
3. 默认 = 保守：红花/签到/在园动态/值日开；保教整模块/观察关；四项敏感项默认关且锁定。

硬红线（配置不可打开）：他人信息、班级汇总排名、加分撤销兑换执行、规则/设备/口令/导出/结转、交接班、物品代管、身份升级。「只收窄」仅约束红线/锁定项/本人孩子范围；未锁定项班级可双向覆盖（含开启园所默认关闭的模块）。

本轮五人并行已完成并终稿：
- `DECISIONS.md` §2.1（10 项清单/默认口径/审计）、`SPEC.md` §4A（真值表 T1–T10、scope 交集、watch 闸门、脱敏表、迁移）、`DESIGN-parent-visibility.md`（设置入口、状态机、家长端降级）——三份与 .design 副本逐字节一致。
- `platform/packages/core/src/visibility.ts`（纯函数、Record<SensitiveKey,boolean> 锁集、版本号指纹）+ `visibility.test.ts`（7/7）。
- `platform/server/functions/{visibility,parent}/`（配置端点双向覆盖、家长读过滤、watch 闸门）、`db/migrations/002_parent_visibility.sql`（园所默认/班级覆盖在 organizations/configs，parent_visibility 仅存指纹）、`tests/security/visibility.spec.ts`（8/8）。
- 终稿四项：锁定仅四项敏感、指纹=园所版本.班级版本（禁哈希）、班级双向覆盖、错误码 MODULE_NOT_VISIBLE(404)/FORBIDDEN_VISIBILITY_KEY(403)。

## 待办
- `platform/` 前端依赖安装与本地启动实测未完成：`npm install --legacy-peer-deps` 在抓取 `https://registry.npmjs.org/vite` 时 ECONNRESET（exit=1，详见 npm debug log `2026-12-09T15_53_44_370Z-debug-0.log`）。ERESOLVE 已修，属网络中断；未反复重试。

## 本轮变更：积分树样式优化 + 适配（2026-12-10）
- 单机 `app/` 红花树样式重做，保持账本/授课规则不变：
  - 花瓣由尖角五角改为圆润椭圆五瓣 + 浅色花心；花色统一暖红系（自定义色经亮度映射下发红，不再出现紫/蓝/绿）。
  - 名字与朵数合并为一条小木牌（替代原飘散的 `cnt` + `nm`）；大红花角标改为纯数字金色徽标（去掉小图标避免糊）。
  - 整十金花、请假灰花语义保留。
  - 响应式：窄屏（≤720px）侧栏收为顶部横条、主区满宽；树舞台加高，信息牌/图例收成细条不遮挡；花朵尺寸用 `--s` 变量随屏缩放。
  - 改动文件：`app/assets/ui.js`（花瓣/花色/角标）、`app/assets/style.css`（树样式 + 响应式）。备份 `*.bak_tree`。
  - 验收：Edge headless 截图 `_tree_final2.png`（6 人）、`_tree22.png`（22 人满班）、`_treem3.png`（390px 手机）；全 17 路由 + 设置 tab 探针 0 报错。
- 云服务：首轮确认弹窗被关闭（`activated:false/count:0`）；重发并经用户确认后开通成功，见上方「云服务开通」段。

## 本轮变更：云服务适配（2026-12-10，后端 + 前端并行）
- 数据库终态（后端，`wbapp_dbJ6e99kko7YfkCfsjjRiv`）：11 张核心表（organizations/classes/profiles/memberships/parent_child/children/ledger/redeems/gifts/configs/care_reports）+ 33 条 RLS + 4 个 SECURITY INVOKER 辅助函数；`owner_id TEXT DEFAULT auth.uid()`；ledger 只追加（无 DELETE 策略，撤销改 `void`）；`idempotency_key` + 部分唯一索引 `ledger_org_idempotency_uq`。
  - 复核抓到并修复真越权：`parent_child_insert` 首版恒真可跨园绑孩子，已改为 `m.org_id = parent_child.org_id`。
  - 家长只读绑定孩子；`care_reports` 对家长屏蔽 health/medicine/absence；`memberships` 客户端无写策略防自我提权。
  - 决策 A：本地阶段全 mock，不建 demo/bootstrap、不加宽松策略、不 REVOKE 平台默认 TRUNCATE；seed 0 行。
- 前端适配（新建 `app/assets/cloud.js`、`app/assets/cloud-ui.js`；改 `index.html`、`roles.js`）：
  - CDN 全局 `WorkBuddyCloud`，三参数原样取 publicConfig；async 加载失败只置标志，file:// 与 CDN 失败自动降级原 PIN/口令单机流程，旧数据不迁移。
  - 手机号 OTP：send/verify 分离、挑战闭包保存、60 秒重发、/^1\d{10}$/ 校验；所有云读写前 `requireSession()` 门禁。
  - ledger 按 snake_case 对接；`orgIdOf()` 从 entry/session/user metadata 取 org_id，缺失时读/写/撤销均返回「缺少园所归属，请先完成园所初始化」，不发虚构列、不发 owner_id；家长端前端层拒写。
  - 验收：node --check 全过；Edge headless 全 17 路由 + SDK 屏蔽本地降级探针 0 报错（主理人独立复跑）；假 client 契约测试 10/10（成员自述）。
- 发布前待办：①管理页打开手机号登录开关（模型不可代开）；②真登录 OTP 端到端验证须在已发布 HTTPS 域名做；③受控 bootstrap 首个园所 + principal 成员；④真登录接上后由身份层下发 orgId；⑤发布前安全评审处理平台默认 TRUNCATE 权限；⑥照片存储路径补 org_id/class_id 前缀以对齐 SPEC §3.2（当前为 `sharedPath(uid, '<childId>/photos/...')`）。

## 已锁定决策
D1 园长只读+显式代加留痕通知 ｜ D2 统一账号+孩子口令只读入口 ｜ D3 一账号多娃切换免重验 ｜ D7 设系统管理员但 UI 不呈现 ｜ D8 **合并**：班主任并入教师，四级角色 ｜ 桌面壳 **Tauri 2**

## 待决策（每条带推荐项）
- D4 服药委托家长签名机制 → 推荐纸质/独立链接，家长端保持只读。不阻塞骨架。
- D5 家长能否看班级汇总 → 推荐否（避免隐性比较）。不阻塞骨架。
- D6 学期结转执行端 → 推荐仅网页管理端/桌面。不阻塞骨架。
- D9 教室大屏是否显示晨检/服药明细 → 推荐否（公开场合暴露健康信息）。不阻塞骨架。
- 后端厂商 CloudBase + PostgreSQL 备选 → 推荐维持 CloudBase（SPEC ADR-002）。不阻塞骨架。
- RPO ≤5min / RTO ≤1h → 推荐沿用草案，上线前书面确认。不阻塞骨架。

## 下一步（≤3 条）
1. 用户确认骨架方向与范围。
2. 补齐 core 剩余纯函数（date/commands/attendance/care/backup）与 adapters、桌面 Rust 壳。
3. 用户确认后进 Phase 3 完整八端实现。

## 本轮变更：教室端大屏双模式（2026-12-10）
- 用户要求三种方向「都要」→ 落为一个教室端、两套模式，共用一套放大基础层。账本规则、合成比、撤销、保教数据均未改。
- 新建 `app/assets/classroom-mode.js`（模式切换、中文语音播报、互动模式点花只读守卫）；改 `index.html`（加载新脚本）、`roles.js`（`buildTabs` 末尾 attach）、`style.css`（双模式 + 手机适配）。备份 `*.bak_bigscreen`。
- 展示模式（默认）：红花树全屏主体，教师 7 个 tab 收进「操作」二级面板；信息牌与名字牌放大，隐藏说明小字和教师统计。右上角设备标签内切换模式。
- 互动模式：底部 7 个大图标按钮（88px 高），点击语音报出功能名；点花只播报「名字 + 朵数」，capture 拦截按下事件使 `press` 不触发，孩子不会误加分；设备解除入口隐藏。
- 基础层：教室端字号与触控目标统一放大（按钮 56px、tab 88px），保持 8px 网格、暖白红金配色、Remix 矢量图标、无 emoji；Web Speech 不可用时静默降级。
- 手机适配：模式切换独占顶部、班级信息牌下移避开；花朵随屏缩放不再挤成一团；树舞台填满视口。
- 验证：双模式五组探针 PASS（切换 3 / 花 8 / tab 7 / 0 报错）；守卫探针 PASS（互动点花触发 0 次、展示点花 1 次、账本 1/1 未变、18 路由 0 报错）；截图 `_big_show2.png`、`_big_kids2.png`、`_big_show_m2.png`、`_big_kids_m2.png`。

## 补充：横屏大屏实测与修正（2026-12-10）
- 用户明确大屏是横屏电视/一体机。实测 1920×1080 发现 `.wide{max-width:1240px}` 让树只占 1240×944、左右各留 340px → 教室端双模式取消宽度限制与主区左右 padding，树铺满至 1920×1064。
- 横屏再调：花朵与名字牌按视口放大（花最大 176px、名字最大 20px），图例下移避开右上切换条；满班（>14 人）自动降档，避免 22 人时名字牌互相压住。树舞台按人数加 `dense` class，仅大屏展示模式生效，不影响教师端/家长端。
- 回归抓到真 bug：手机端图例本是底部横条（`top:auto/bottom:8px`），新加的 `top:56px` 优先级更高把它撑成 302×598 遮罩 → 限定 `@media (min-width:721px)`，手机恢复 302×37 细条。
- 证据：`_wide_final.png`（8 人横屏）、`_wide_22b.png`（22 人满班）、`_wide_phone2.png`（手机回归）；守卫探针 PASS（kid=0/show=1/dense=false→true/18 路由 0 报错）。

## 补充：互动模式儿童可操作（2026-12-10）
- 用户拍板两项：签到=点自己头像即到园；值日=选本周哪天值日（三步：我是谁→做什么→哪天）。
- `classroom-mode.js` 新增儿童面板：互动模式下点底部「签到/值日」大按钮拦截教师页面（capture 阶段 stopPropagation），弹出全屏面板；其余 tab 仍语音报功能名。
- 签到：`S.setAtt(cid, 今天, {status:'ok'})`；请假孩子点击只语音提示不改写、已签到重复点不重入；**只记考勤不进账本**（自动发花仍由结算负责）。
- 值日：三步向导，`S.setDuty(cid, dutyId, 周一~周五日期)` 写入 `pending` 排班；已被占用的日子禁用；**确认与发花仍在教师端**，儿童端不碰账本。
- 语音：每一步 Web Speech 中文播报；不可用静默降级。面板卡片横屏（≥1200px）头像 128px、手机 3 列，居中、8px 网格、无 emoji。
- 修正的 bug：模块内误用裸 `S`（`store.js` 的 `S` 在 IIFE 里未全局暴露）导致渲染空列表 → 统一改 `window.Store`。
- 验证：儿童操作探针 PASS（签到 ATT_STATUS=ok、值日三步 4/4/5、写入 DUTY_WRITTEN=1/PENDING=1、账本两次 same、面板关闭、18 路由 0 报错）；边界探针 PASS（请假保留、重复点不进账本、占用日不可选）；截图 `_kid_attend4.png`、`_kid_duty4.png`、`_kid_attend_m4.png`、`_kid_duty_m4.png`。
- 备份 `classroom-mode.js.bak_kidop`、`style.css.bak_kidop`。
