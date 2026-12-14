# PROJECT_STATE · 幼儿积分多端化

## 目标与阶段
目标：把现有单机网页（红花树积分 + 7 项保教记录）扩成八端实时共享系统：微信小程序 3 端（家长/教师/管理）、网页 4 端（班级/管理/教师/家长）、桌面程序 1（Tauri 2）。权限按园所级多租户隔离，一人多身份可切换。

当前阶段：**Phase 3 八端骨架已补全并全量门禁通过（7/7）+ 云服务已开通并完成单机 app 云端适配；待发布后做真登录验证**。

## 本轮启动：微信小程序落地规划（2026-12-11，团队 honghua-miniapp-plan）
- 用户诉求：本对话专做小程序，先规划。判全团档，只走 Phase 0/1（说清+调研定案），不动业务源码、不改版本号、不发布。
- 用户四项拍板：①三端纳入规划（家长/教师/管理，建议家长先→教师次→管理后）；②工程落点延续 `platform/apps/miniapp`（Taro 4 + Vue3），不另起独立工程——核心理由是规则单一真相源在 `@hhf/core`，独立工程会重写规则导致分叉；③数据链路接已部署 server + WorkBuddy Cloud 云库（server 未部署/真 OTP 未联调/wb_redeem_void 未建为前置依赖）；④发布目标真机调试 + 微信提审上线，用户自备 AppID 与企业主体。
- 有效技术栈口径：`platform/docs/TECH-STACK.md`（2026-12-11 架构师签发，7 节单一真相源；ARCH.md/ADR 历史口径以它为准）。
- 并行派单：PM 写 `platform/docs/MINIAPP-LAUNCH-PREP.md`（上线前置依赖+验收标准），架构师写 `platform/docs/MINIAPP-IMPLEMENTATION-SPEC.md`（现状盘点+身份链路+分阶段路线+门禁）。主理人汇编后交用户确认再进 Phase 2。
- **两份产出已交付并主理人独立核验**（2026-12-11）：MINIAPP-LAUNCH-PREP.md 232 行、MINIAPP-IMPLEMENTATION-SPEC.md 392 行；门禁 `node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分` 实跑 7/7 PASS exit 0（46/46 目录、142 文件语法、29 paths/147 refs）。未改业务源码/版本号、未构建/部署/发布。
- **现状核实（推翻旧措辞）**：TECH-STACK §0「分包页面齐备」只在目录层成立。parent/teacher/admin 三个 index.tsx 全是静态占位（硬编码「陈奕礼」「6 朵」「0 条」，零 API 调用）；RoleGate 只渲染卡片、RoleItem.path 定义后从未使用，不是真守卫；全仓唯一真业务实现是 `binding.ts`（4 端点）+ binding 页。miniapp 缺 tsconfig.json；app.tsx/config 注释仍写 Taro 3（代码是 4）。口径修正：应写「分包目录与入口文件齐备」。
- **发现身份死锁（Phase A 必裁决）**：WORKBUDDY-IMPL-SPEC §1.5 用同手机号 sendOtp/verifyOtp 取第二头，但微信新用户 needBinding=true 无手机号 → 拿不到 SDK token → binding 端点缺 X-WorkBuddy-Token → 401 → 永远绑不上。候选 A server 换发 token（改 ADR-006）/ B getPhoneNumber 授权解密 / C binding 端点临时公开（削安全，不推荐）。
- **提审成熟度**：PM 判定当前 Bronze 以下，不具备提审条件（server 未部署、真 OTP 未联调、身份桥未端到端）。三端现在提交必被拒。硬阻断验收：P2/P3 家长本人行>0/他人行=0+去头 401、T2/T3/T4 教师 RPC 齐+幂等一次200一次409+撤销留痕、M1/M5 管理端小程序只查看+审批。
- **用户已裁决 D-M1~D-M4（2026-12-11）**：
  - D-M1 = **B 微信授权手机号**：`wx.getPhoneNumber` 用户授权 + 后端解密得手机号，再走 OTP 建 SDK 会话。不选 A（改 ADR-006 契约）/ C（binding 临时公开削安全）。缺口：server 当前无微信手机号解密端点，Phase A 需新建或确认。
  - D-M2 = **A 全经 server**：小程序只调自建 server `/api/v1`，server 持 token 访云库，不直连 WorkBuddy SDK；合法域名只需配一个 API_BASE。
  - D-M3 = **建 wb_redeem_void**：授权生产库变更，按 gifts.id 反查 gift_id 在 RPC 内原子归还库存，解除教师端 go/no-go 阻塞（架构师已把该项从 Phase D 提前为 Phase C 入口条件）。
  - D-M4 = **资质都还没有**：AppID / Secret / 企业主体 / 备案域名均未办。真机微信登录探针无法做；已派架构师补不依赖资质的降级路径（用 H5 build + 手机号通道先验身份桥 E2E-1/E2E-2 与 id 空间，微信特有项列为资质齐备后的后置阶段）。
- PM 的 6 项待拍板（类目/演示数据/登录方式/撤销归还/监护人同意/备案域名）均带推荐、不阻塞；等执行到对应阶段再确认。
- **契约一致性收尾（Phase 1 完成）**：D-M2=A 使第二头生产者由前端改为 server，已同步 `WORKBUDDY-IMPL-SPEC.md §1.5 + §4.5 + §1.1:19`、`openapi.yaml`（LoginResult.workbuddyToken + securityScheme 描述）、`API.md §9.1/§9.1.1`、`TECH-STACK.md:86/109`。主理人逐行核验改动原文、旧串零命中、ADR-006 原文未动（08:49:38）；门禁终检 7/7 exit 0。ADR-006:47「前端须建 SDK 会话」为不可变历史原文，由 §1.5 优先级声明覆盖，如需留痕由 PM 在 DECISIONS.md 补 D-M2 落地说明。
- **降级验证路径（MINIAPP-IMPLEMENTATION-SPEC.md §14）**：A 拆 A1（无资质可立即启动：server 部署、6 RPC、双头格式、E2E-1 id 空间、E2E-2 发码同源、fail-closed、幂等、撤销留痕、只读脱敏）+ A2（资质齐备后微信登录/合法域名/真机）；B→A1 全绿即可；C→6 RPC 齐；D→H5 可全验；E→A2 + 全绿 + 资质。可迁移结论 = id 空间/OTP→token→RLS/双头 fail-closed/幂等/RPC 原子/库存口径；必须真机重验 = 谁建会话、code2Session/getPhoneNumber 解密、wx.request 自定义头、合法域名/包体/setData/性能、iOS 隐私审核。D-M1=B 体验代价：手机号解密后仍需多输一次 OTP（免 OTP 建会话未证实）。

## 本轮变更：八端 platform 骨架补全 + 云登录界面迭代（2026-12-10）
- 四成员并行按契约边界补全 `platform/`，**只落源码，未装依赖 / 未构建 / 未发布**：
  - 后端：`packages/core/src` 补 date/commands/attendance/care/backup 五纯函数（零 I/O），index 统一导出；server 补 `_lib/validate.ts` 入口校验、幂等冲突分流（23505/E11000）、修 release 后 claim 返回 null 缺陷；**两处真 bug 修复**：redeem 成本改走 `GRADE_RULES`（原来硬编码 5:1 让大班少扣一半）、ledger 余额投影改 `scoped()` 注入 orgId+classId（原 raw where 可跨班读）并设 5000 条硬上限。
  - 前端：新增 `packages/{adapters,ui,icons}`（cloudbase 对齐 cloud.js SDK 参数、local-outbox 200 条上限、Vue3 五组件、Remix 74 symbol 单一图标库）；新增 `apps/{web-class,web-admin,web-parent}` + `miniapp` 三角色分包骨架；web-teacher 核对契约未改。
  - 架构师：新增 `docs/{ARCH,API,openapi,BACKUP}` + `decisions/ADR-001~005` + `scripts/gates-local.mjs`（零依赖门禁）；修正 API.md `MODULE_NOT_VISIBLE` 403→404 矛盾（与 errors.ts 及 parent/service.ts 双分支一致）。
  - 运维：新增 `apps/desktop/tauri/src-tauri`（Cargo.toml/main.rs/build.rs/capabilities，Tauri2 复用系统 WebView2）、`evidence/恢复演练.md`（记录留空未伪造）、更新 README。
- **验收（主理人独立复跑）**：门禁 `node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分` → 7/7 PASS、46/46 目录、78 文件语法、openapi 23 paths/96 refs、exit 0；全量测试 54/54 PASS（core 32 + 集成 13 + 安全/可见性 9）；前端无 5:1 硬编码。
- 单机 `app/assets/cloud-ui.js` 三轮迭代（云登录页）：①删副标题+两 label 冗余小字（改 aria-label 保留读屏）；②生产态删「不迁移本机旧数据」提示条，仅降级态保留；③教师端（ic-cloud/云端登录/暖红）与家长端（ic-heart/家长入口/暖金）四处视觉差异，不只按钮文字。截图 `_login2_teacher.png`、`_login2_parent.png`。备份 `cloud-ui.js.bak_labels/.bak_note/.bak_roleview`。
- **环境限制（如实标注）**：本机无 pnpm/tsc/rustc，未 install / build / 真机 / 云事务验收；真登录 OTP 仍须发布 HTTPS 后在管理页开启登录开关验证。集成测试用内存 DbAdapter，事务原子性待云环境复验。

## 补：云登录角色越权修复（2026-12-10 任务 #7）
- 用户问「怎么区分教师/家长、怎么限制家长用教师入口登录」→ 查出真缺口：`cloud-ui.js` 把入口传参 `role` 直接写进 `roleSession`，谁走教师入口谁就是 teacher。
- 架构事实：单机 app 走 SDK 会话、platform/server 走自建 JWT，两套身份未打通且 server 未部署；客户端安全规则不允许直读 memberships（只读 watch 仅 6 集合）。故当前权威源只能是 SDK 会话元数据（app_metadata/user_metadata）。
- 修复（前端成员执行，主理人独立复跑核对）：`cloud.js` 新增 `roleOfSession`（白名单 parent/teacher/principal/sysAdmin）/ `sessionRole`，`setRoleSession` 只接受真实角色、一次只激活一端；`cloud-ui.js` 入口参数降为意图，登录成功后真实角色为空或与意图不符一律拒绝进入；`roles.js` 仅补注释，本地 PIN/口令不动。
- 验收：`node --check` 3/3 PASS；探针 `_probe_roleclaim.mjs` 独立复跑 25/25 PASS（家长号+教师入口 onSuccess=0、teacher=false、报错文；教师号正常；无角色拒绝；反向拒绝；principal/sysAdmin→教师侧）；本地回归 18 路由 0 报错、PIN/口令不受影响；分角色暖红/暖金样式未回退。
- **新增发布前依赖**：身份层必须在 SDK 会话 metadata 下发角色键（`role`/`app_role`/`hhf_role`），键名变更须同步 `ROLE_META_KEYS`；元数据未配好前云登录用户会因「无角色」被拒（fail-closed，刻意如此）。接 platform/server 自建 JWT 仍属发布后端到端待办。
- 备份 `cloud.js/cloud-ui.js/roles.js` 的 `*.bak_roleclaim`。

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

## 补充：微信登录后提示绑定手机号或邮箱（2026-12-10）
- 用户要求：微信登录后提示绑定手机号，**或者邮箱**。定口径：微信登录成功但 users 表既无已验证手机号也无已验证邮箱 → `needBinding=true`，前端提示「绑定手机号或邮箱」，两种方式任选其一；**未绑定不阻断登录**，可「暂不绑定」但入口页常驻绑定卡片。
- 服务端（只落源码）：新增 `db/migrations/003_contact_binding.sql`（users 加 email/email_hash/phone_verified_at/email_verified_at + email_hash 唯一索引，含 DOWN）；`auth/login.ts` 按已验证联系方式算 needBinding 并条件下发 bindingMethods；新增 `auth/binding.ts` 三服务（binding-status / bind/phone / bind/email），验证码只走 globalThis 注入适配器（缺失→503 DEPENDENCY_UNAVAILABLE，错→403 VERIFY_FAILED），HMAC(SHA256, JWT_SECRET) 摘要查重、重复→409 CONTACT_ALREADY_BOUND，事务内写本人 users + 审计；`auth/index.ts` 三条路由挂 authed，pin:readonly 一律 403。errors.ts 补 CONTACT_ALREADY_BOUND→409；audit.ts 补 BIND_PHONE/BIND_EMAIL，并修原 `parentCode` 大小写导致脱敏失效的问题（DROP_FIELDS 现含 phone/email/hash）。
- 小程序：`apps/miniapp/src/api/binding.ts`（三端点逐字对齐、Bearer 令牌、成功码 0、按 code 中文错误映射、不写死成功）、`pages/binding/index.tsx`（分段选手机号/邮箱、表单与获取验证码仅提示不伪造、暂不绑定、成功后清标记）、`app.config.ts` 加主包页面、`app.css` 加样式（暖白红金、8px 网格、主按钮 44rpx/700 满足窄屏 WCAG 大字档）。入口页加常驻「账号与安全 · 绑定手机号或邮箱」。
- 契约：API.md 新增 §8A 八维绑定契约、五个错误码表、三端点清单；openapi 新增 3 paths/4 响应组件/4 schema，LoginResult 增 needBinding/bindingMethods。换绑/解绑不在本次契约内。
- **主理人独立验收**：全量测试 64/64 PASS（新增 auth binding 10 条 + 既有 54）；门禁 `node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分` → 7/7 PASS、26 paths/120 refs、exit 0；TS 语法、emoji、图标单一性、8px 网格均通过。前端成功码与 Bearer 头经源码核验与服务端一致。
- **未决**：真实短信/邮件验证码适配器（globalThis 注入点）尚未接，未配置时绑定端点返回 503；003 为 PostgreSQL 口径，若最终落 CloudBase 文档库需在 users 集合建等价 phone_hash/email_hash 唯一索引；本机无 pnpm/tsc/rustc，未构建、未真机、未发布。

## 补充：接真实验证码适配器（2026-12-10，团队 honghua-otp-adapters）
- 用户拍板：短信走腾讯云 SMS、邮件走腾讯云邮件推送，复用已有 CLOUDBASE_SECRET_ID/KEY；不装依赖、不构建、不实发。
- 后端：`auth/otp-code.ts`（sendCode/consumeCode：格式校验、`userId+channel+target` 60s 冷却、`randomInt` 6 位码、HMAC(SHA256,JWT_SECRET) 摘要含 userId|channel|targetHash|code、verificationCodes 集合、先发后写保证适配器失败时零有效码、一次性消费）；`_lib/tencent-otp.ts`（零依赖 TC3-HMAC-SHA256、SMS SendSms + SES SendEmail、4s 超时零重试、仅全局未注入时安装）；`auth/binding.ts` 校验改走 consumeCode；`auth/index.ts` 挂 `POST /api/v1/auth/send-binding-code`；errors 加 RATE_LIMITED 429、audit 加 SEND_BINDING_CODE；`.env.example` 加 6 个 SMS/SES 变量。
- 前端：`api/binding.ts` 加 sendBindingCode，`request<T>` 统一解包 `{code,data,message}`（一处修好四端点）；`pages/binding/index.tsx`「获取验证码」接真实端点 + 60s 倒计时 + 按 code 中文提示 + 卸载清 interval，不写死成功；`app.css` 按钮 min-width/nowrap/tabular-nums 防倒计时撑破。
- 契约：API.md §8A.1 验证码生命周期 11 条 + 双码语义（VERIFY_FAILED 单次错 / VERIFY_LOCKED 第 5 次锁，绝不合并）；openapi 27 paths/129 refs；BACKUP.md 补环境变量备份清单。
- **主理人独立验收**：全量测试 74/74 PASS（新增 otp 10 条 + 旧 binding 10 条迁移 + 既有 54 零回归）；门禁 7/7 PASS（exit 0）；抽读源码确认 429 在写入前抛出、发码失败零有效码、锁定计数无 off-by-one、前端解包与 60s 倒计时落地。
- **整合阶段纠正**：授权改旧 binding.spec.ts（否则 5 条必失败）；纠正派单 spec 两处偏差——锁定计数 off-by-one、60s 冷却不得覆盖旧码；前端响应解包由局部方案收口到 request<T> 统一解包。**未决**：真实腾讯云连通（SDKAPPID/模板/发件地址）须上线前联调；全仓 E29 限流扫描 27 处按宽泛误报处理（发码端点已有 target 维度 60s 闸门，按契约不加 IP 维度）；未构建、未真机、未发布。

## 本轮变更：八端身份统一 — platform JWT 为唯一权威（2026-12-10，团队 honghua-identity-unify）
- 用户拍板两项：①八端统一身份以 **platform 自建 JWT** 为唯一权威（非云 SDK 会话元数据）；②先改代码、不发布。
- 查实真缺口：server 登录链路「壳写好、芯没接」——`__resolveUser` 只有注入点无生产实现、无公开登录发码端点、`login()` 强制前端传 orgId 而登录时无 SDK 会话可取。
- 后端（server）：新增公开 `POST /api/v1/auth/send-login-code`（scene=login，phoneHash 锚定，与 binding 场景隔离、码不可串用）；`login.ts` 补生产 resolveUser（消费登录码→phone_hash 反查 users，微信通道缺注入 503 fail-closed）；orgId 服务端按 memberships 解析、跨园 403、多 org 未指定 400；JWT claims 六字段权威。文件：`server/functions/auth/{otp-code,login,types,index}.ts`、`_lib/audit.ts`、`tests/unit/auth/login-chain.spec.ts`（11 条）。
- 前端（单机 app）：云登录改为 server 发码 → `/auth/login` 换 JWT；`roleOfSession` 优先读 JWT claims，入口 intent 仍只决定视觉不参与授权；`requireSession()` 与 SDK 数据库读写保持不动；本地 PIN/口令降级、暖红/暖金分角色视觉不变。文件：`app/assets/{cloud,cloud-ui,roles}.js`、新增 `_probe_jwtlogin.mjs`（39 条）。
- 契约：API.md 新增 §9.1.1 login 细则与 §8A.1-12 场景隔离；openapi 28 paths/139 refs；JWT 唯一权威写入 §1。
- **主理人独立验收**：全量测试 **85/85** PASS；门禁 **7/7**（exit 0）；JWT 探针 39/39 + 旧越权探针 25/25 + 本地 18 路由零报错。
- **未决（重要）**：JWT 登录不产生 SDK 会话，而云端账本读写仍依赖 SDK `auth.uid()`——真实发布后可能出现「JWT 登录成功但账本读写又拉起登录视图」。需裁决：账本读写改走 server 账本端点（已有 `/ledger/entries`、`/ledger/balance`、`/ledger/entries/void`，但需补批量 void 与按 childId 全流水查询），或 server 换发 SDK 凭据。file:// 与本机无工具链下无法端到端验证；未构建、未真机、未发布。

## 本轮变更：账本链路断缝修复 — 账本读写改走 server JWT 端点（2026-12-10，团队 honghua-ledger-server）
- 用户拍板二选一选 A：JWT 登录不产生 SDK 会话、账本读写断链 → 账本改走 server 端点（不选 server 换发 SDK 凭据）。前一轮「关键未决」已解。
- 事实：server 账本端点已有 4 个（entries/on-behalf/void/balance）；前端 `readLedger/writeLedger/voidLedger` 是预留接口（当前业务层全走 store.js localStorage，零业务调用点），改动不碰单机功能。SDK snake_case vs server camelCase 的口径差已处理。
- 后端（只落源码）：`server/functions/ledger/{index,service,types}.ts` 新增 `POST /api/v1/ledger/entries/query`（body childId/classId/since/limit 全可选；scoped 注入归属 + assertCan(LEDGER_READ)；since 规范 UTC 毫秒串；返回 `{rows}` camelCase 含 void 行、at 倒序）；`_lib/validate.ts` 新增 `validateLedgerQueryInput`（orgId/ownerId/role 出现即 400）；新增 `tests/unit/ledger-query.spec.ts` 8 条；API.md §9.2/§9.2.1 + openapi 1 path/3 schema（29 paths/147 refs）。
- 前端（只落源码）：`app/assets/cloud.js` 三函数改走 `apiFetch` + Bearer JWT，新增 `requireApiAuth()`（无 JWT 静默降级、不抛错），`balanceFromRows` camelCase 优先 snake_case 兜底；writeLedger 本地校验 childId/classId 必填（缺则拒绝不发请求）；家长只读守卫、requireSession（照片）、本地 PIN/口令流程均不动。备份 `cloud.js.bak_ledgerserver`。修了真 bug：原 jwtToken 只在导出对象内联、闭包无标识符会 ReferenceError，已补具名函数。
- **主理人独立验收**：门禁 7/7（exit 0）；全量测试 86/86（含新增 8 条，首跑漏根目录 spec 78→补跑 86）；JWT 探针 39/39、角色越权探针 25/25、本地 18 路由 ERRORS=0；node --check 0。
- **裁决**：readLedger limit 保持前端显式 100（与后端上限一致）；openapi `ApiResponse.code` 文档写字符串 `'0'` 而运行态为数字 0（errors.ts ok() 与前端 `json.code!==0` 均为数字）——历史文档 advisory，非本轮范围，待架构师修订。
- **未决（仍存）**：真发布后 OTP 端到端、云事务原子性、真实腾讯云 SMS/SES 联调均未做；本机无 pnpm/tsc/rustc，未 install/build/真机/发布。照片存储仍走 SDK requireSession（JWT 登录后照片功能仍可能拉登录页，本轮未处理）。

## 主理人裁决：照片链路暂不收口（2026-12-10，用户授权「你决定」）
- 核实结论（主理人亲自 grep/读码）：`uploadSharedPhoto/uploadPrivatePhoto/signedPhotoUrl` 在 `app/` 下仅定义+导出，**零业务调用点**，与账本三函数同为预留接口；服务端 `server/functions` 中 photo 命中仅为 `observationPhoto` 可见性开关与备份 `__media` 哈希占位，**无任何存储上传/签名端点**。
- 裁决：**本轮不开照片收口**。三点依据：①零业务调用点 → 缝不落地，属纸面风险；②服务端无可接端点，收口需从零建上传+签名+对象存储+RLS+配额，是新增功能面而非接线，不该在「你决定」下自行扩范围；③本机无构建工具链、server 未部署、真 OTP 未联调，改完只能纸面正确无法真验证。
- 真正关键路径：部署 platform server + 真 OTP/腾讯云联调，这是跨设备打通的前提。继续在前端纸面改代码的边际价值低。
- **发布前必做清单（照片缝并入此处）**：①部署 server 并跑通真登录 OTP；②端到端验证账本 server 端点（JWT→query/entries/void）；③按届时真实调用面决定是否收口照片（若业务层接入云端照片，则新建 server 上传/签名端点替代 SDK requireSession）；④真实腾讯云 SMS/SES、云事务原子性、真机验证。
- 结论：账本链路 A 方案已完成并验收（见上条），照片缝为已知未决、非阻断，滚动到发布前处理。未改任何代码、未改版本号。

## 本轮变更：本地工具链打通 + 编译成功（2026-12-11，团队 honghua-toolchain-setup 进行中）
- 用户授权从"发布第一步"开始：装工具链 + 装依赖 + 本地编译通过（明确授权构建，符合长期规则）。
- 判档：小组档（运维单端环境准备，不改业务源码/不发布/不部署）。团队建 honghua-toolchain-setup，运维卜宕机 + 架构师高见远并行。
- 环境基线：本机 Node v22.23.4 / npm 10.9.9 / corepack 0.36.0；pnpm 经 corepack enable + prepare pnpm@9.15.4 装好；registry 可达。rustc/cargo 仍无，桌面 Tauri 壳不编译。
- **修复三个项目结构缺陷（均为主理人独立核验属实后授权，只补配置、不改源码）**：
  1. `packages/core/` 缺 package.json → workspace 为空、5 个 app 的 `@hhf/core: workspace:*` 解析失败。补清单（照 adapters 模式，build=tsc --noEmit 纯类型检查不产 dist，test=node --experimental-strip-types visibility.test.ts）。
  2. 4 个 web app 缺 tsconfig.json → vue-tsc 退化打印帮助并 exit 1。补统一基线（extends 根配置、types=[vite/client]、include src+vite.config、exclude dist）。
  3. web-admin/parent/class 的 vite alias `@hhf/ui` 指向 index.ts 文件，子路径 `@hhf/ui/tokens.css` 被拼成 index.ts/tokens.css → ENOENT。alias 改指向 src 目录（ui exports 本已正确声明 ./tokens.css）。
- **主理人独立复跑验收**：npm install exit 0（782 包）；pnpm typecheck exit 0；根 pnpm build exit 0（web-teacher 26 modules）；web-admin/parent/class 串行单独 build 全 exit 0、dist 全生成；门禁 7/7 exit 0（29 paths/147 refs）。并发跑三个 app 曾全 exit 1，串行复跑正常 → 系共享缓存竞态，非源码缺陷。
- 未改任何业务源码、未改版本号、未装 Rust、未发布/部署/推送。

## 本轮变更：WorkBuddy Cloud 服务端契约调研 + Node spike（2026-12-11，架构师高见远）
- 用户拍板：后端部署选 WorkBuddy Cloud（放弃腾讯云 CloudBase CLI）。环境矛盾消除（前端 API_BASE 本就指向 workbuddy.host）。
- 调研结论：WorkBuddy Cloud 数据面 = 托管 PostgreSQL + PostgREST（supabase-js 形状），路径 /.cloud/database/rest/**、/.cloud/auth/**、/.cloud/storage/**；客户端 SDK `@tencent-ai/workbuddy-cloud-sdk`。**无服务端 service-role 凭据**，只有 publishableKey（靠 origin/头匹配）。server 现状是 CloudBase 云函数形态（纯 handler + @cloudbase/node-sdk），无 HTTP 入口 → 不能直接部署。
- 身份两套：server 自签 JWT（sub=users 文档 id）vs 云端 RLS 的 auth.uid()（WorkBuddy uid），未映射。
- **Node spike 实测（临时目录隔离、只读、未碰项目/未写库，已清理）**：
  * 点1 Node 22 import+初始化：PASS。SDK 0.1.4-dev，零运行时依赖，21 导出；`createWorkBuddyCloud({endpoint,publishableKey,storage:createMemoryStorage()})` 有官方依据（Node 无 localStorage）。
  * 点2 publishableKey 非浏览器 Origin：**PASS，原 Origin 阻断解除**。Node 无 Origin 头，仅 `x-wb-webapp-access-key`，只读 SELECT 真实打到云端 organizations/ledger/profiles → status 200 + RLS 求值 0 行（anon 预期）。返回包多字段 `{success,error,data,count,status,statusText}`，unwrap 须按 success/status 判断。
  * 点3 token→auth.uid()：**装配链通过，真值待部署实测**。前端 token 可经 fetch 包装注入 Authorization（SDK 保留外部已设头）；哨兵 token→网关 401（验签生效，无法伪造）。真 token 需真实 OTP 登录，spike 无法生成。
- **A 方案（补 HTTP 入口 + WorkBuddy DB 适配器 + 前端透传 token）不被 block**，骨架不变，两处微调：①token 由前端透传、fetch 包装注入；②unwrap 按 success/status 且区分 401 与 anon 0 行。
- **仍存核心风险（部署后第一条端到端必测）**：真 token 的 RLS 命中；auth.uid() 与 memberships 的 owner_id/parent_user_id 是否同一 id 空间；runTransaction 无 PostgREST 等价物（影响 redeem/void 原子性）；schema 云端 11 表 vs server ~25 集合映射工作量。ADR-002 需新建 ADR 取代（不可改原文）。

## 契约锁定：ADR-006 + WorkBuddy 实现契约（2026-12-11，架构师高见远）
- 用户拍板按 A 方案改造并部署后，架构师签发两份文档（主理人核验真实落盘）：`platform/docs/ADR-006.md`（取代 ADR-002，原文不动）、`platform/docs/WORKBUDDY-IMPL-SPEC.md`（329 行，四节契约）。
- §1 身份桥双头：`Authorization: Bearer <自签JWT>` 不动（cloud.js:157）；新增 `X-WorkBuddy-Token: <裸token，禁 Bearer 前缀>`，来自前端 `client.auth.getAccessToken()`，server 仅 DB 适配器 fetch 包装器换成数据面 Authorization、写 AsyncLocalStorage，不进日志/业务层。缺失 fail-closed（受保护端点无头→401 WB_TOKEN_REQUIRED，格式非法→401 WB_TOKEN_INVALID，数据面 401 不重试），**不降级 anon**（anon 是 200/rows0 会把断缝伪装成无数据）。两新错误码须进 errors.ts/API.md/openapi。前置硬依赖：现 JWT 登录不产生 SDK 会话、getAccessToken=undefined，前端须在 JWT 登录后补 sendOtp/verifyOtp 建 SDK 会话。
- §2 schema：以只读 MCP 实测 11 表真实列为准。care 七集合合并 care_reports + report_type 判别列 + data(jsonb)。10 个无对应表集合：verificationCodes/users/idempotencyKeys/notificationOutbox/auditLogs/parentVisibility 需新建表或补列，switchLogs 并入 audit_logs，tags/devices/attendance/dutyLog 本轮不建。映射完成前不可用端点：auth 全套（等 users/verificationCodes）、ledger 写/redeem/sync/import（等新表+RPC）、visibility POST；可用：ledger/balance、entries/query、care 读、visibility GET、parent/*、me/*、sync/status。
- §3 事务：已决 SECURITY INVOKER RPC（非 DEFINER，保 RLS），不接受非原子；6 函数签名草稿（wb_ledger_add/ledger_void/redeem_create/redeem_void/otp_consume/audit_write），redeem_create 用 FOR UPDATE 行锁防超卖。需 migrate 新建，本轮不写库。
- §4 HTTP：8 业务模块（/me/* 归 auth），新增 server/http/{index,app,router,request,context}.ts，HTTP→CloudEvent 装配逐字段定死，X-Request-Id 回写，§4.5 部署后端到端 8 步验收。
- 排期主风险：10 集合无对应表 + 云库 schema 变更（建表/补列/建 RPC）是硬门槛，属生产库结构变更，须单独授权，不擅自写库。本地前后端代码改造先行（可逆、本地可验证）。

## 前端身份桥完成（2026-12-11，团队 honghua-toolchain-setup）
- 文件：`app/assets/cloud.js` 唯一改动（cloud-ui.js 未动）。L38 sdkSessionReady 标志；L149-158 WB_TOKEN_MESSAGE/isWbTokenError/ledgerFail；L170-180 apiFetch 请求前 await getAccessToken()，有值加裸 X-WorkBuddy-Token，Authorization: Bearer JWT 不动；L224-248 ensureSdkSession(phone,otp) 用同手机号 sendOtp→verifyOtp→getAccessToken 建 SDK 会话，失败只置标志不回滚 JWT；L278-284 loginWithCode 成功后 await；L392/437 signOut/clearRoleSessions 清标志；L484/542/557 三账本 catch 走 ledgerFail 统一 401 文案；L638 导出只读观测。
- 主理人独立验收：node --check cloud.js/cloud-ui.js 全 exit 0；双头注入源码行核验；本地 18 路由探针 ERRORS=0（PIN/口令/cloud 降级未回退）。前端临时探针 25/25（自述，主理人未采信其自述但源码与本地回归已核验）。
- advisory（记入端到端）：ensureSdkSession 复用当次短信 otp 调 SDK verifyOtp，若 SDK 发码与 /auth/login 发码不同源则 SDK 会话建不起来→受保护端点 fail-closed 401。部署后端到端第 2 步必须确认码同源。

## 后端 HTTP 入口 + WorkBuddy 适配层完成（2026-12-11，团队 honghua-toolchain-setup）
- 新增 server/http/{index,app,router,request,context}.ts（HTTP→CloudEvent、8 模块路由、/healthz、X-Request-Id、1MB 限额、CODE_STATUS 状态码）；server/functions/_lib/{workbuddyAdapter,workbuddyMappings,cloudClient,workbuddyRpc}.ts（11 表映射 + camel→snake + care 七集合合并 care_reports + bigint id + $in→in；六 RPC 封装）；server/db/migrations/004_workbuddy_rpc.sql（草稿，未执行）。
- 修改 errors.ts（+WB_TOKEN_REQUIRED/INVALID 401）；8 个业务 index.ts 仅 db 工厂 cloudbaseAdapter→workbuddyAdapter（scoped/stampOrg/BUSINESS_COLLECTIONS 一行未改，业务逻辑零改）；server/package.json +start 脚本 +SDK 声明 ^0.1.4（未 install）；docs/API.md +openapi.yaml 同步错误码与头。
- 主理人独立验收：门禁 7/7 exit0（C2 95 文件、C7 147 refs）；10 新文件全在；scoped/stampOrg 未动、8 模块工厂已换、两新码就位；真实起服 PORT=39002/39003 + curl 实测：healthz 200+X-Request-Id、无头 401 WB_TOKEN_REQUIRED、Bearer 前缀 401 WB_TOKEN_INVALID、带合法形状 token 未知路径 404、>1MB 413。**关键设计确认**：token 门禁先于路由，无 token 未知路径返回 401（fail-closed 不泄露路由存在性），正确非缺陷。
- 后端 advisory（记入部署前）：①SDK from/select/eq 未对真包实测（spike 仅确认模块与 rpc 导出），部署前必须真 SDK 只读探针核对，不符只改 cloudClient.ts；②SDK 动态 import 推迟到首次调用、启动仅校验 env（工程取舍待架构师确认）；③runTransaction 顺序透传非原子，六 RPC 封装未接 service，写端点仍不可用；④004 SQL 草稿 gifts.config 键名假设、redeem_void 库存归还 TODO，迁移前必须补齐；⑤care PATCH 为 jsonb 全量替换；⑥sync/status 仍需自签 JWT。
- 编译/门禁/前后端探针全绿；本地代码改造阶段完成。**下一关：云库 schema 变更（生产库建表/补列/建 RPC）+ 部署 + 真 token 端到端，须用户单独授权。**

## 云库结构变更执行完成（2026-12-11，用户授权"按契约直接执行变更并部署"）
- 主理人亲自执行 MCP db_exec_sql（applicationId wbapp_dbJ6e99kko7YfkCfsjjRiv；建表/补列/建函数/建策略均属 skill 定义的安全操作，用户已授权）。
- **profiles 补列**：phone_hash/email_hash/phone_verified_at/email_verified_at（登录/绑定依赖，云端原无这些列）。
- **新建 5 表**：verification_codes / idempotency_keys / notification_outbox / audit_logs / parent_visibility，均 id bigint IDENTITY + owner_id text DEFAULT auth.uid()。表数 11→16。
- **RLS 三道门**：5 表全部 ENABLE RLS；4 表 GRANT SELECT/INSERT/UPDATE/DELETE + owner/org 隔离策略（idempotency_keys/notification_outbox 用 owner_id=auth.uid()，parent_visibility 用 memberships org 归属）；audit_logs 仅 GRANT INSERT + only-insert 策略（服务端可写审计、客户端不可读，符合契约 server-only 精神）。
- **验证码表策略特别处理**：初建 owner_id=auth.uid() 策略会阻断未登录发码（anon auth.uid()=空），已 DROP 重建为 vc_flow FOR ALL USING(true) WITH CHECK(true)——码是 HMAC 哈希+60s 冷却+一次性消费在应用层控制，必须允许 anon 读写。
- **建 5 个 RPC（SECURITY INVOKER）**：wb_audit_write / wb_otp_consume / wb_ledger_add / wb_ledger_void / wb_redeem_create，只读核验签名与后端封装一致。第 6 个 wb_redeem_void **未建**：SQL 草稿库存归还 TODO 未解（redeems.gift_id 是 text 需反查 gifts.id），带 TODO 不落生产。
- **现场修正两处草稿逻辑坑**：①wb_redeem_create 初建时误写 `v_stock>0 AND v_stock<=0` 恒假条件，已重建去掉并对齐单机版语义（stock>0 才扣减，stock=0=不限库存）；②注意 gifts.config 的 stock/weeklyLimit 键名已用单机 store.js 实证确认（非臆造）。
- 冒烟只读核验：5 新表均可查、0 行；RLS 全貌 33 原有 + 5 新增策略完好。
- **未完成**：①wb_redeem_void 函数（库存归还 TODO）；②server 部署到 WorkBuddy Cloud（含真 SDK from/select/eq 探针、SDK npm install）；③真 token 端到端（身份 uids 空间对齐、own 行>0/他人=0、双发码同源）；④前端 sendOtp/verifyOtp 与 /auth/login 发码是否同源待验。

## 部署前适配完成（2026-12-11，团队 honghua-toolchain-setup）
- 真 SDK 只读探针（临时目录 /tmp/hhf_sdkcheck，已装 @tencent-ai/workbuddy-cloud-sdk@dev）：from/select/insert/update/delete + select()返回的 PostgrestFilterBuilder 上 eq/in/gte/lte/order/limit 全是真方法，链式查询 status200/error:null/data:[]（anon RLS 正确）。结论：后端适配器链式 API 正确，from/select/eq 风险关闭；offset=undefined（SDK 用 range()），当前查询端点不调 skip 不阻断，后续加分页须改 range()。
- 后端部署适配（改前备份 *.bak_deployadapt）：① server/http/app.ts 统一出口给所有响应加 CORS（allow-origin:* / methods POST,GET,OPTIONS / headers 含 X-WorkBuddy-Token / expose X-Request-Id）+ OPTIONS 预检 204 短路不进 token 门禁（file:// 前端跨域必需）；② cloudClient.ts env 优先、缺失回退 publicConfig 公开值（endpoint/publishableKey 是公开配置非密钥，部署工具无法注入 env）；③ server/package.json 删未用 @cloudbase/node-sdk。
- 主理人独立复跑：语法 check 0/0、门禁 7/7、真实起服（无 WORKBUDDY_* env）healthz 200+4 CORS 头+X-Request-Id、OPTIONS 204+4 CORS 头、401 也带 allow-origin。部署前本地关卡全清。
- 部署拓扑：复用应用 wbapp_dbJ6e99kko7YfkCfsjjRiv，使 server 域名 = 前端 API_BASE(honghua-points.app.workbuddy.host)。本地 file:// app → HTTPS server → WorkBuddy Cloud DB。
- 待部署后真实验证：真 token→auth.uid() 的 RLS 命中（own 行>0/他人=0）；自签 JWT sub 与 WorkBuddy uid 是否同 id 空间；SDK OTP 与 /auth/login 发码是否同源；wb_redeem_void 未建（库存归还 TODO）。

## 本轮范围变更：本地单机桌面端（2026-12-11，团队 kindergarten-local-desktop）
- 用户原话「先做一个本地桌面端」。已弹卡锁定三项：①桌面定位=本地单机（推翻此前「云端协作客户端」选择，本轮桌面端不接云、不共享、不引入 orgId 双头身份）；②目标平台=仅 Windows；③目标=方案+完整实现（工具链与真实验证前置如实列出）。
- 判档：小队档（架构师→前端/运维→测试），复用已验收的单机 app/ 界面与账本内核，不派设计与后端。
- 现状核对：`platform/docs/TECH-STACK.md` 为当前有效技术栈口径（ADR-004 Tauri 2 有效）；桌面骨架已落但 frontendDist 指向云端 web-teacher/dist、权限仅 core:default；本机 rustc/cargo、pnpm 均未装，从未编译。
- Phase 1 已派单：架构师高见远产出 `platform/docs/DESKTOP-LOCAL-PLAN.md`（7 个核心问题逐条结论 + 工具链授权边界 + 验收口径）。待回传后转前端/运维。
- 下一步（≤3 条）：①收架构师方案并审；②按方案定前端改动与工具链补齐；③编译+真机验收（需用户授权装工具链）。

### Phase 1 定案完成（2026-12-11）
- 方案：`platform/docs/DESKTOP-LOCAL-PLAN.md`（354 行，架构师签发 0.1.0）。主理人独立核验：路径 `../../../../app` 实测精确、门禁 7/7 exit0、13 个 app/assets/*.js 语法全过、第 2A/8 节逐条核对。
- 最终定位：**教室大屏程序**——双击直达 `#/classroom`、1920×1080 铺满、教师端退后台（用户弹卡拍板，推翻「教师桌面程序」默认）。
- 技术栈锁定：Tauri 2 + frontendDist=`../../../../app` 直接嵌单机 app/；devUrl=null；localStorage 双库不重写；capabilities 保持 core:default；仅 Windows；不接云/不共享/不引 orgId-JWT；frontendDist 改后 web-teacher 等八端不动。
- 按推荐默认敲定（可推翻）：D1 cloud.js 加 Tauri 判定关云（加法、浏览器版不变，检测名需实测）｜D2 本轮不引 fs/dialog 插件｜D3 webviewInstallMode 保持 skip + 文档写 WebView2 前提｜D4 先 `cargo build --release --features custom-protocol` 免 CLI｜D5 桌面首启本机信任免授权码（改 store.js、不动 roles.js）｜D6 fullscreen:true（真全屏）。
- 视觉：卡通风格做教室大屏展示/互动模式，取「圆润角色+角色化承载六维度+大圆角卡片」手法，不照搬站酷参考的角色/配色，守暖白红金+8px 网格+Remix 单库禁 emoji+禁紫粉渐变；**本轮不改 classroom-mode.js**，属 Phase 2 设计师产出。
- 待授权（硬门槛）：装 rustup stable + MSVC Build Tools + WebView2 Runtime，以及任何 cargo build / 打包——按用户长期规则须明确授权，未授权前不装不编译。
- 下一步（≤3 条）：①请用户授权装工具链；②授权后前端改壳配置+cloud.js、运维补工具链；③编译+大屏实测（V-B1~V-B10）+ Phase 2 卡通视觉。
