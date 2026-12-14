# MINIAPP-IMPLEMENTATION-SPEC · 拾光/幼儿积分微信小程序技术实施 Spec

> 签发：高见远（架构师）｜日期：2026-12-11｜版本：0.1.0｜状态：规划（只写文档，未改业务源码、未改版本号、未构建、未真机、未发布）
> 口径来源：`TECH-STACK.md`（单一真相源）、`WORKBUDDY-IMPL-SPEC.md`（后端逐字契约）、`API.md` + `openapi.yaml`（端点唯一签发）、`ADR-003`/`ADR-006`、`PROJECT_STATE.md`，以及 `apps/miniapp/**`、`packages/core/src/**`、`packages/adapters/src/**` 逐文件实读。
> 证据纪律：文中每条现状判断都附源码路径与行号；无法实证的一律标「待探针」，不编造。

---

## 0. 前提与假设（用户已拍板，本 Spec 不再讨论）

1. **三端纳入规划**：家长 → 教师 → 管理 的排期建议被采纳；本 Spec 的 Phase B/C/D 即按此顺序。
2. **不另起工程**：延续 `platform/apps/miniapp`（Taro 4 + Vue 3 + TS，一个 `package.json` 承载三端分包）。理由：规则单一真相源在 `@hhf/core`，另起工程会重写规则导致分叉（`TECH-STACK.md §0`）。
3. **接已部署 server + WorkBuddy Cloud 云库**：三项前置依赖未闭合 —— server 尚未部署、真 OTP 未联调、`wb_redeem_void` RPC 未建（`PROJECT_STATE.md` 云库结构变更段）。本 Spec 把三者列为 Phase A 入口条件，不假设它们已可用。
4. **目标真机 + 提审上线**：用户自备 AppID 与企业主体；本轮止于规划，构建/提审须另行授权。
5. **发布纪律**：构建、发版、推送、写生产库需用户明确要求后才执行。

### 0.1 版本锚定（按源码实际值，不按印象）

| 项 | 实际值 | 证据 |
|---|---|---|
| Taro | `@tarojs/* ^4.0.0`（cli/taro/components/plugin-framework-vue3） | `apps/miniapp/package.json:16-20` |
| Vue | `^3.5.13` | 同上 `:13` |
| TypeScript | `~5.7.2` | 同上 `:20` |
| 包管理 | `pnpm@9.15.4`，`engines.node >=20` | `platform/package.json:6-9` |
| 编译 | `framework: 'vue3'`、`compiler: 'vite'`、`designWidth: 750` | `apps/miniapp/config/index.ts:19-20,12` |
| API 版本 | `/api/v1`，OpenAPI 3.0.3 | `API.md:3,11` |

坑（内嵌）：`app.tsx:2` 与 `config/index.ts:1` 的注释仍写「Taro 3」，代码是 Taro 4。按 `TECH-STACK.md §1` 的纠偏口径，所有新文档/注释写 4；本轮不改这两处注释（属业务源码，另授权）。

---

## 1. 现状盘点：miniapp 资产逐项定性

判定标准：**真实现** = 有真实网络/状态逻辑且端点对齐 `API.md`；**占位空壳** = 只有静态渲染或演示数据、零 API 调用；**缺失** = 规划要求的文件/能力在仓库中不存在。

| 文件/资产 | 定性 | 源码证据 | 结论 |
|---|---|---|---|
| `src/pages/binding/index.tsx` | **真实现** | 表单校验 62-69/105-116、真实 `sendBindingCode/bindPhone/bindEmail` 74/121/123、60s 倒计时 39-49、卸载清 interval 51-54、按 code 提示 79/128 | 唯一完整业务页，可保留并接双头传输层 |
| `src/api/binding.ts` | **真实现（但契约不完整）** | `Taro.request` 50-76、10s 超时 61、`{code,data,message}` 解包 62-70、错误码表 16-23、4 端点 87/96/100/104 | 端点路径正确；只发 `Authorization: Bearer`，**无 `X-WorkBuddy-Token`**（详见 §2.4） |
| `src/app.config.ts` | **真实现（分包定义）** | 主包 `pages/index/index` + `pages/binding/index`（:6），三分包各一个 `index`（:7-11），`lazyCodeLoading`（:19） | 分包骨架可用；但每分包只有 1 页，远未覆盖三端业务 |
| `config/index.ts` | **真实现** | `optimizeMainPackage.enable`（:24）、750rpx、`compiler:'vite'` | 主包优化已开；`TARO_APP_API_BASE` 注入点在 binding.ts:41 |
| `src/app.css` | **真实现** | 88 行完整 token（暖白/花红/金、8rpx 网格、`--tap:88rpx`）、绑定页样式 38-88 | 可直接沿用；图标库锁定 Remix（`gates-local.mjs` C3） |
| `src/app.tsx` | **占位空壳** | 仅 `createApp` + `mount`（:15-16），`setup()` 返回空（:9-13） | 无登录、无身份、无全局请求上下文 |
| `src/components/RoleGate.tsx` | **占位空壳** | 只把 `identities` 渲染成卡片（:22-29）；无跳转、无路径、无权限拦截；`RoleItem.path` 定义后从未使用（:13） | 不是守卫，是展示组件；三端入口防越权目前为零 |
| `src/pages/index/index.tsx` | **半真半占位** | 真实 binding 标记跳转 27-32；角色入口写死常量 `roles`（:11-15），注释明示「示意」「按用户已登录占位」（:3,40） | 无微信登录、无 `GET /me/identities`、无 token 落位 |
| `src/pages/parent/index.tsx` | **占位空壳** | 硬编码孩子名「陈奕礼」:14、硬编码「6 朵」:32、`showToast('切换孩子（演示）')`:19、零 API 调用 | 家长端业务实现为 0 |
| `src/pages/teacher/index.tsx` | **占位空壳** | `view.value` 只在两串文案间切换（:18-23），零 API 调用 | 教师端业务实现为 0 |
| `src/pages/admin/index.tsx` | **占位空壳** | 三张静态卡片 + 「0 条」（:13-25），零 API 调用 | 管理端业务实现为 0 |
| `apps/miniapp/tsconfig.json` | **缺失** | `ls apps/miniapp/` 仅 `config/ node_modules/ package.json src/`；`config/index.ts` 未指向其他 tsconfig | Taro4+Vite 编译缺少端级 TS 配置；Phase A 补（继承 `platform/tsconfig.base.json`） |
| 微信登录链路 | **缺失** | 全仓 miniapp 内 grep `hhf_token\|wx.login\|Taro.login\|getAccessToken\|sendOtp\|verifyOtp\|auth/login` 仅命中 `binding.ts:8,13` 两处注释/常量 | **无任何写入 `hhf_token` 的代码**，binding 请求必带空 Authorization |
| SDK 会话与双头 | **缺失** | miniapp 内 grep `X-WorkBuddy-Token` 零命中；`openapi.yaml:745-760` 已声明该头，实现缺 | 唯一"真实现"的绑定页在真环境会 401（见 §2.4） |
| 照片链路 | **缺失（按裁决不实现）** | `PROJECT_STATE.md` 照片链路裁决：零业务调用点、server 无上传/签名端点 | 列入 out-of-scope，不新建端点 |

### 1.1 与 `TECH-STACK.md §0`「分包页面齐备」的出入（用源码对齐）

`TECH-STACK.md:17-18` 写「目录与 `@tarojs/* ^4.0.0` 已落；**分包页面齐备**」。核实结论：

- **成立的部分**：`app.config.ts:6-11` 确实声明了 3 个分包，每包有 `index` 页，物理文件都在（`src/pages/{parent,teacher,admin}/index.tsx`）。
- **不成立的部分**：三页均为静态占位（上表证据），合计零个 server 端点调用；`app.config.ts` 每分包只有 1 页，而三端最小闭环需要家长 7 页 / 教师 6 页 / 管理 3 页（§3）。
- **口径修正建议（给主理人，不改 TECH-STACK 原文）**：把「分包页面齐备」理解为「分包目录与入口文件齐备」，业务页面齐备**不成立**。本 Spec 以源码为准，不沿用该措辞推导工作量。

### 1.2 门禁基线（本次真跑，只读）

```
node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分
[PASS] C1 结构完整性（SPEC §5 清单） 46/46 项齐全
[PASS] C2 TS/JS 语法检查          142 个文件全部通过
[PASS] C3 SVG 图标库单一性（锁定 Remix） 未发现混用图标库
[PASS] C4 禁 emoji 功能图标 / 紫粉渐变 48 文件无命中
[PASS] C5 8px 网格抽查（spacing）  16 文件抽查通过
[PASS] C6 core 零 I/O（纯函数）    10 个源文件无 I/O 边界
[PASS] C7 OpenAPI 契约结构         openapi 3.0 / 29 paths / 147 refs 全部解析
总计：7 项 | PASS 7 | FAIL 0 | exit 0
```

**重要**：7/7 全绿只证明结构/语法/视觉纪律，不证明业务可用 —— 门禁 C1 只检查 `apps/miniapp/` 目录存在（脚本 `:69`），不检查页面是否调用端点。不要拿这个基线充当「小程序可用」的证据。

---

## 2. 身份链路在小程序侧的落地（最关键）

### 2.1 目标链路（逐步，点名端点与存储键）

| 步 | 动作 | 端点/API | 产物与落点 | 失败分支（必须实现） |
|---|---|---|---|---|
| 1 | 微信登录取 code | `Taro.login()`（`wx.login`） | `code`，仅内存 | `fail` → 提示「微信登录暂不可用」，不发空 code |
| 2 | code 换平台 JWT | `POST /api/v1/auth/login {channel:'wechat', code}`（`API.md §9.1.1`） | `{token, identities, policy, needBinding, bindingMethods?}`；`token` 存 `hhf_token`（与 `binding.ts:13` 同名） | 401/403/503 → 不写 storage、不进分包；server 微信通道缺 code→openid 注入会 503 fail-closed（`PROJECT_STATE.md` 身份统一段），须 Phase A 注入 |
| 3 | 用户授权手机号（**D-M1=B**） | `<Button open-type="getPhoneNumber">` → `phoneCode` → `POST /api/v1/auth/wechat-phone`（**新端点，本 Spec 点名，待签发进 `API.md`/`openapi.yaml`**，见 §2.7） | server 用 AppID/Secret 解密得手机号；明文不进日志/响应，只回传本次会话可用的手机号句柄 | 拒授权 → 走手机号手输 `send-login-code` 兜底；解密失败 → 503 `DEPENDENCY_UNAVAILABLE`；当前 server **无此端点**（`login.ts` 仅有 `channel:'wechat'` 的 code 校验） |
| 4 | 建 WorkBuddy 会话取第二头（**D-M2=A：server 代建，小程序不直连 SDK**） | 小程序只提交用户收到的 OTP；server 侧 `sendOtp → verifyOtp → getAccessToken()`，再经登录响应把裸 token 下发 | 裸 token **只留内存**，不进 storage/URL/日志；第二头生产者由「前端 SDK」改为「server」（头格式不变，见 §2.6） | 会话建不起来 → 登录成功但受保护端点 401 `WB_TOKEN_REQUIRED`；前端 fail-soft 不回滚 JWT，统一提示「云端身份未就绪」 |
| 5 | 每次业务请求带双头 | `Authorization: Bearer <hhf_token>` + `X-WorkBuddy-Token: <裸 token>` | 走统一 `apiFetch`（新增 `src/api/client.ts`）；**所有业务请求只打 `/api/v1`，不走其他域名** | 见 §2.3 fail-closed 表 |
| 6 | 身份清单驱动入口 | `GET /api/v1/me/identities`、`GET /api/v1/me/identity-policy` | `RoleGate` 按清单渲染可用入口 | 清单为空 → 只显示绑定入口与提示，不显示三端入口 |
| 7 | 升权/切娃/切身份 | `POST /me/switch-identity`、`POST /me/switch-child`（`API.md §9.1`） | Δ≥1 重验重签、`tokenVersion` 自增；切娃先清旧 `childId` 缓存 | `pin:readonly` 调切换 → 403 `PIN_TOKEN_CANNOT_SWITCH`；禁止前端自报角色 |

### 2.2 微信 code 登录与 OTP 会话的耦合风险（已裁决 D-M1=B）

`WORKBUDDY-IMPL-SPEC.md §1.5` 的 SDK 会话方案用的是**同一手机号** `sendOtp/verifyOtp`。但微信 code 登录的新用户可能 `needBinding=true`（`API.md §8A`：微信账号无已验证手机号/邮箱时）。原死锁：

```
无手机号 → 拿不到 SDK access token → binding 端点缺 X-WorkBuddy-Token → 401 WB_TOKEN_REQUIRED → 仍无法绑定手机号
```

**用户裁决 D-M1 = B**：采用 `wx.getPhoneNumber` 用户授权 + 后端解密得到手机号，再走 OTP 建 SDK 会话。不采用 A（改 ADR-006 由 server 换发 token）、不采用 C（binding 临时公开）。

裁决后的链路与代价（诚实标注，不粉饰）：
- 手机号来源由「用户手输」变为「微信授权 + server 解密」，**OTP 那一步仍保留**——`getPhoneNumber` 证明用户拥有该手机号，但 WorkBuddy 会话仍靠 OTP 建立；除非实测 WorkBuddy 支持 server 侧免 OTP 建会话（**待探针，未证实前不得假设**），用户仍需多输一次验证码。这是 B 方案的体验代价。
- 后端缺口：当前 server **无微信手机号解密端点**（`grep` 证据：`server/functions/auth/login.ts:61` 只有 `channel==='wechat'` 的 code 非空校验，全仓无 `getPhoneNumber`/`code2Session`/`decrypt` 实现）。须新建 §2.7 点名的 `POST /api/v1/auth/wechat-phone`，并注入 AppID/Secret（缺失即启动失败，E07/E18）。
- 拒授权兜底：用户拒绝手机号授权时，退回现有手输 `send-login-code` 通道（`API.md §9.1`），不阻断登录本身。
- 与 D-M2=A 的关系：解密与 OTP 会话都在 **server 侧**完成，小程序只拿 server 下发的裸 token，不直连 WorkBuddy SDK。

### 2.3 fail-closed 规则（小程序侧逐条落地）

| 场景 | 小程序行为 | 依据 |
|---|---|---|
| 无 `X-WorkBuddy-Token` | server 返 401 `WB_TOKEN_REQUIRED`；前端统一提示「云端身份未就绪」，**不**清 JWT 后无限拉登录页 | `WORKBUDDY-IMPL-SPEC.md §1.4/§1.5-3` |
| SDK token 带 `Bearer ` 前缀 | 本地断言禁止前缀；server 返 401 `WB_TOKEN_INVALID` | 同上 §1.2 |
| 数据面 401（过期/伪造） | 透传 `UNAUTHORIZED`，前端跳重新登录；**不重试、不换 anon 重发** | 同上 §1.4 |
| `TOKEN_EXPIRED` / `TOKEN_INVALID` | 15min identity token 过期不静默续期，跳登录 | `API.md §1` |
| 越权 404 / `CHILD_OUT_OF_SCOPE` / `MODULE_NOT_VISIBLE` | 资源不可见，前端不重试、不展示存在性 | `API.md §2/§5` |
| 无 JWT | 受保护端点 401；公开端点（login/send-login-code/pin）除外 | `API.md §1` |
| WorkBuddy token 存储 | 只内存；JWT 存 `hhf_token`（现状 storage）；退出登录两个都清 | `binding.ts:13`、`cloud.js:170-180` 的"不进 localStorage"纪律 |

### 2.4 当前 `binding.ts` 与双头契约是否一致：**不一致**

逐条比对（`binding.ts:50-76` vs `WORKBUDDY-IMPL-SPEC.md §1`）：

| 契约要求 | binding.ts 现状 | 判定 |
|---|---|---|
| `Authorization: Bearer <自签 JWT>` | `:59` 有，token 取自 `hhf_token`（`:51`） | 头格式一致，但**无写入点**：全仓 miniapp 无 `setStorageSync(TOKEN_KEY)`（grep 证据 §1） |
| `X-WorkBuddy-Token` 裸 token | 完全没有（grep 零命中） | **缺**，且 binding 端点非公开端点（`API.md §9.10` 公开清单无它）→ 真环境必 401 `WB_TOKEN_REQUIRED` |
| 请求头大小写/格式 | `Content-Type` + `Authorization`（:58-59）；server 认小写 `authorization`（`WORKBUDDY-IMPL-SPEC.md §4.2`） | 一致 |
| 统一解包 `{code,data,message}` | `:44-48/62-70`；`SUCCESS_CODES` 含 `'0'`（`:25`） | 与运行态 `code=0`（数字）兼容：`String(0)='0'`。新传输层沿用白名单思路，不要只比字符串或只比数字 |
| 超时 | `:61` 10s | 符合外层预算 5s 的约束偏宽；建议新传输层收敛到 5s（`API.md §7` 超时预算） |

**补法（点名文件）**：
1. 新增 `src/api/client.ts`：唯一 `apiFetch(path, body, opts)`，内置双头、5s 超时、`{code,data,message}` 解包、按 code 抛 `ApiError`（复用 `BindingError` 的错误表思路）。
2. 改 `src/api/binding.ts`：删掉本地 `request<T>`（50-77），改为 `client.ts` 的 `apiFetch`；保留其 4 个端点函数签名与错误码表不变（契约不兼容变更禁止）。
3. 新增 `src/api/auth.ts`：`loginWithWechatCode`、`requestWechatPhone`、`loginWithPhoneCode`、`sendLoginCode`、`submitWorkbuddyOtp`（提交 OTP、接收 server 下发的裸 token；**小程序侧不再自建 SDK 会话**，D-M2=A）、`loadIdentities`、`switchIdentity/Child`。
4. 新增 `src/pages/login/index.tsx`（主包）：`Taro.login` → `/auth/login` → `getPhoneNumber` → `/auth/wechat-phone` → 提交 OTP 取第二头 → 按 `identities` 决定进哪端。
5. `apiBase()` 修正：`binding.ts:41` 缺省返回 `''`，但 `wx.request` 不支持相对 URL —— 生产必失败。改为缺省 `https://honghua-points.app.workbuddy.host`（`WORKBUDDY-IMPL-SPEC.md §1.3` 实测 endpoint），由 `TARO_APP_API_BASE` 覆盖。

### 2.5 端到端第一验收项（go/no-go，与 PM `MINIAPP-LAUNCH-PREP.md` 对齐）

这两条**先于任何业务页开发**，任一不过不得进 Phase B。依据：`TECH-STACK.md §3` 风险 1/2、`PROJECT_STATE.md` 前端身份桥 advisory。

| # | 待验事实 | 判据（可机械判定） | 不过的后果 |
|---|---|---|---|
| E2E-1 | 自签 JWT `sub`（server `users` 文档 id）与云端 `auth.uid()`（WorkBuddy uid）是否同一 id 空间 | 真 token 带双头读同一 `childId`：`own 行 > 0` 且 `他人行 = 0`；**若返回 0 行且 `error=null`，判失败**，先查 id 对齐，不得判「暂无数据」 | RLS 全拒，家长看不到自己孩子；静默放行即上线事故 |
| E2E-2 | SDK `sendOtp/verifyOtp` 发码与 `POST /auth/login` 发码是否同源 | 同一手机号同一条 OTP，既换回 `/auth/login` 的 JWT，又经 SDK `verifyOtp` 拿到 `getAccessToken()` 非空字符串 | SDK 会话建不起来 → 受保护端点 401 `WB_TOKEN_REQUIRED`，双头拿不全 |

补充 go/no-go 判据（家长端）：去掉 `X-WorkBuddy-Token` 必须是 **401 `WB_TOKEN_REQUIRED`**；若出现 `200 / rows 0 / error null`，一律判失败（PM P2/P3 口径），不得当作「该孩子暂无记录」放行。

> D-M2=A 后 E2E-2 的载体变化：最终形态下第二头由 **server 代建会话并下发**，不是小程序自己调 SDK `getAccessToken()`。但 E2E-2 要验的事实不变——「发码是否同源、拿到的 token 能否让 RLS 放行」，无资质阶段可在 H5 用单机 `cloud.js` 的浏览器 SDK 形态先验，结论可迁移（见 §14 分界表）。

### 2.6 D-M2=A：双头契约的实现载体更新（头格式不变）

**用户裁决 D-M2 = A**：小程序所有业务请求只打 server 的 `/api/v1`，server 持 token 访云库；小程序**不直连 WorkBuddy SDK**（无 SDK 依赖、无 SDK 域名、无 CDN 全局注入）。

| 项 | 裁决前（`WORKBUDDY-IMPL-SPEC.md §1.5`） | 裁决后（本 Spec） | 契约是否变 |
|---|---|---|---|
| 第二头生产者 | 前端 `client.auth.getAccessToken()` | **server**：`/auth/login` 成功后用手机号建会话，取 token 并在登录响应下发 | 头名/格式不变；**生产者变更需回写契约文档** |
| 小程序侧动作 | 自建 SDK 会话 `sendOtp/verifyOtp` | 只提交用户收到的 OTP，接收并内存保存 server 下发的裸 token | 新增一个登录态字段（可选，向后兼容） |
| 请求头 | `X-WorkBuddy-Token: <裸 token>` | 完全相同 | 不变 |
| 数据面访问 | server DB 适配器 fetch 包装器注入 | 完全相同 | 不变 |
| 合法域名 | SDK  endpoint + OAuth 域名 + API_BASE | **只需 API_BASE 一个域名** | 收敛 |

**需同步的契约文档**：`WORKBUDDY-IMPL-SPEC.md §1.5` 写的是「前端必须补 `sendOtp/verifyOtp` 建立 SDK 会话」，在小程序形态下已被 D-M2=A 取代。本轮按 team-lead 指令**只改本文件**，不动该契约原文；但实现前必须由架构师把「第二头生产者改为 server 下发」回写进 `WORKBUDDY-IMPL-SPEC.md §1.5` 与 `openapi.yaml` 的 `LoginResult`（新增可选字段 `workbuddyToken`），否则前后端会各按一套走。**这是口径变化，不是结论分歧**。

安全不变量（不得因载体变化放宽）：裸 token 只在内存与 HTTPS 请求头中出现；不进 storage、不进日志、不进响应 message、不进审计；server 收到后只用于数据面 fetch 包装器，格式校验与 fail-closed 规则（`WORKBUDDY-IMPL-SPEC.md §1.2/§1.4`）逐字不动。

### 2.7 待签发端点：`POST /api/v1/auth/wechat-phone`（D-M1 后端缺口）

> 本 Spec 作为 API 契约唯一签发人在此**点名端点草稿**；按 team-lead 本轮指令只落本文档，正式签发进 `API.md`/`openapi.yaml` 须单独授权（与 §0 发布纪律一致）。未签发前，Phase A 改动面里的该端点按「契约已定、待实现」处理。

| 项 | 定义 |
|---|---|
| Method/Path | `POST /api/v1/auth/wechat-phone` |
| 权限 | 公开（用户尚未绑手机号）；按 IP 限流，复用 `RATE_LIMITED` 429 |
| Request | `{ code: string }`（`<Button open-type="getPhoneNumber">` 回调里的手机号凭证，一次性） |
| 处理 | server 用 `WX_APPID`/`WX_SECRET`（env，缺失即启动失败）换 `access_token` → 调微信 `phonenumber.getPhoneNumber` 解密；明文手机号**不写日志/响应/审计**，仅保留 HMAC 摘要与本次会话句柄 |
| Response | `{ phoneVerified: true, phoneHint: '138****1234' }`（成功 `code=0`）；明文不回传小程序 |
| 错误 | `INVALID_ARGUMENT` 400（code 缺失/格式错）、`VERIFY_FAILED` 403（解密失败/凭证失效）、`DEPENDENCY_UNAVAILABLE` 503（AppID/Secret 未配置）、`RATE_LIMITED` 429 |
| 幂等 | 该 code 一次性，重复提交按 `VERIFY_FAILED` 拒绝，不重放 |
| 兼容 | 新增端点 = 向后兼容；既有 `/auth/login {channel:'wechat',code}` 的 code 是 `wx.login` 登录码，**与手机号码不同**，禁止混用 |

---

## 3. 三端页面与 API 映射

### 3.0 分包结构调整（改 `app.config.ts`）

```
主包（≤2MB）: pages/index/index（登录+身份入口）, pages/binding/index, pages/login/index
分包 parent:   index, flower, care, observation, daily, attendance, duty
分包 teacher:  index, tree, care, visibility, redeem, sync
分包 admin:    index, on-behalf, visibility
预加载: 按 identities 只预下载命中的分包（现 app.config.ts 无 preloadRule，Phase B 补）
```

### 3.1 家长端（只读，7 页）

| 页面（分包内路径） | 用途 | 调用的 server 端点（均引自 `API.md §9`） |
|---|---|---|
| `pages/parent/index` | 孩子切换 + 红花余额卡 + 可见模块入口 | `GET /api/v1/parent/scope?childId=`、`GET /api/v1/parent/summary?childId=`、`GET /api/v1/ledger/balance?childId=` |
| `pages/parent/flower` | 红花流水明细 | `POST /api/v1/ledger/entries/query`（body `{childId}`；**是 POST 不是 GET**，见 `API.md §9.2`） |
| `pages/parent/care` | 晨检/服药/缺勤摘要（敏感字段由服务端脱敏） | `GET /api/v1/parent/care?childId=`；模块关 → 404 `MODULE_NOT_VISIBLE`，页面不渲染入口 |
| `pages/parent/observation` | 在园观察（照片键默认关） | `GET /api/v1/parent/observation?childId=` |
| `pages/parent/daily` | 在园动态 | `GET /api/v1/parent/daily?childId=` |
| `pages/parent/attendance` | 签到 | `GET /api/v1/parent/attendance?childId=` |
| `pages/parent/duty` | 值日 | `GET /api/v1/parent/duty?childId=` |

家长端**不出现**：`handovers`/`danger`（`API.md §9.4` 家长不可见）、任何写端点、身份切换控件、班级汇总/排名（`RED_LINES`，`core/src/visibility.ts:48-55`）。

### 3.2 教师端（6 页）

| 页面 | 用途 | 端点 |
|---|---|---|
| `pages/teacher/index` | 工作台（本班范围、身份展示） | `GET /api/v1/me/identities` |
| `pages/teacher/tree` | 本班红花树、点花加分、软撤 | `GET /api/v1/ledger/balance?childId=`、`POST /api/v1/ledger/entries`（**必带 Idempotency-Key**）、`POST /api/v1/ledger/entries/void` |
| `pages/teacher/care` | 七集合保教录入 | `GET/POST /api/v1/care/:collection`、`PATCH/DELETE /api/v1/care/:collection/:id`（collection ∈ health/medicine/absence/daily/observations/handovers/danger） |
| `pages/teacher/visibility` | 本班家长可见设置（仅未锁定项） | `GET /api/v1/visibility?classId=`、`POST /api/v1/visibility`（teacher 写 locks → 403 `FORBIDDEN_VISIBILITY_KEY`） |
| `pages/teacher/redeem` | 兑换与撤销 | `POST /api/v1/redeem`、`POST /api/v1/redeem/void`（**后者阻塞于 `wb_redeem_void` 未建**） |
| `pages/teacher/sync` | 离线重放 | `POST /api/v1/sync/replay`、`GET /api/v1/sync/status` |

### 3.3 管理端（3 页，园长 principal）

| 页面 | 用途 | 端点 |
|---|---|---|
| `pages/admin/index` | 园所概览/待审批 | `GET /api/v1/me/identities` |
| `pages/admin/on-behalf` | 代加与异常撤销审批 | `POST /api/v1/ledger/entries/on-behalf`（仅 principal，必带 `onBehalfOfClassId`）、`POST /api/v1/ledger/entries/void` |
| `pages/admin/visibility` | 全园默认/锁定/任意班覆盖 | `GET /api/v1/visibility`（省略 classId = 园所默认）、`POST /api/v1/visibility`（`locks` 仅园所层 principal 可写） |

管理端**不做**：学期结转执行、完整备份导出、规则批量改、**口令/设备码明文展示**（D6/M5；骨架注释 `pages/admin/index.tsx:3-5`）；审计日志无对外读端点（`audit_logs` 客户端不可读），**不做审计查询页**。小程序侧只做「查看 + 审批」，结转/导出/口令管理一律留网页端（`DECISIONS.md` M1/M5 口径）。

### 3.4 家长只读的双保险

| 层 | 措施 | 证据/落点 |
|---|---|---|
| UI 守卫 | 父分包源码内不出现任何 `POST /ledger/entries`、`POST /redeem`、`POST /visibility` 封装；`RoleGate` 按 `identities` 渲染入口（补 `path` 跳转）；家长端无 `me/switch-identity` 按钮 | 新 `RoleGate` 实现；`core/src/visibility.ts:47-55` 红线恒 false |
| 传输守卫 | 家长分包共享的只读 `apiFetch` 实例（不暴露 `.post()`），从结构上杜绝误调写端点 | 新 `src/api/client.ts` |
| 服务端权威（第一保险） | `API.md §1` 身份只从 JWT claims 取；`§2` parent scope 每次 `resolveParentScope` 重算；`ACTION_ROLES` 唯一判定源；写端点 403 `FORBIDDEN_ROLE` | `API.md §1/§2` |
| 数据库（第二保险） | 16 表 RLS，`owner_id DEFAULT auth.uid()`；`parent_child.parent_user_id` 归属；`care_reports` 对家长屏蔽 health/medicine/absence | `WORKBUDDY-IMPL-SPEC.md §2`、`PROJECT_STATE.md` 云库变更段 |

结论：前端隐藏按钮**只是体验**，越权拦截不依赖小程序（`API.md §1` 原话）。

---

## 4. 与 `core` / `adapters` 的复用边界

### 4.1 能力缝三角闭合表（填不满说明没落地）

| 能力 | 定义 | 实现 | 消费者 | 默认值 | 失败语义 |
|---|---|---|---|---|---|
| 规则与合成比 | `GRADE_RULES`/`gradeRule` | `@hhf/core/src/rules.ts:28-138` | 教师 tree 页、家长余额卡 | 常量（托3/小5/中8/大10） | 纯常量无失败；园所覆盖以服务端为准 |
| 账本投影 | `balance`/`bigOf`/`progressToNext` | `@hhf/core/src/ledger.ts:17-45` | 家长余额卡、加分后乐观 UI | 无 | 只展示；服务端重算，禁作裁决 |
| 可见性 | `resolveVisibility`/`isModuleVisible` | `@hhf/core/src/visibility.ts:152-206` | 家长模块入口渲染 | `DEFAULT_VISIBILITY` 保守默认 | 模块关 → 不渲染；红线恒 false |
| 离线队列 | `createOutbox` | `@hhf/adapters/src/local-outbox.ts:97-152` | 教师端弱网加分 | `KVStore` 必显式注入 | 200 上限丢弃最旧并 `onOverflow` 提示；重放服务端重算 |
| HTTP 传输 | `createFetchAdapter` | `@hhf/adapters/src/fetch.ts:64-136` | **小程序无消费者** | 5s | 小程序禁用，改 Taro 传输层 |
| SDK 会话 | `createCloudbaseAdapter` | `@hhf/adapters/src/cloudbase.ts:100-268` | **小程序无消费者** | — | 小程序禁用，新实现（§2.1 步3） |
| 桌面 IPC | `@hhf/adapters/src/ipc.ts` | 桌面预留 | 无（零消费者） | — | 不进小程序包 |
| 图标 | Remix 单 sprite | `packages/icons` | 需改写注入方式 | 锁 Remix | 见 §5 风险 1 |

### 4.2 判断依据（不是凭感觉）

| 资产 | 结论 | 依据（小程序运行时事实） |
|---|---|---|
| `core/src/{rules,ledger,visibility,date,care,attendance,commands,backup,types}.ts` | **直接 import** | 零 DOM/零 Storage/零网络；`gates-local.mjs` C6 实测 10 文件无 I/O 边界；`.ts` 扩展名 import 由根 `tsconfig.base.json:11,18-21` 的 `allowImportingTsExtensions` + paths 解析 |
| `core/src/visibility.test.ts` | **不进包** | `import { test } from 'node:test'`（`visibility.test.ts:7`）；Taro 打包不得包含测试文件 |
| `core/src/ledger.ts:49`、`date.ts:97` | **可用但注意** | 默认 `new Date()`/`Date.now()` 仅为便利默认值；权威时间由 server 传入（`at`/`since`），前端不得用本机时间做裁决 |
| `adapters/src/fetch.ts` | **必须改写** | 用全局 `fetch`（:91）、`AbortController`（:82）、`URL`（:69）、`credentials:'same-origin'`（:96）；小程序 wx 运行时无标准 fetch/凭据模型 → 用 `Taro.request`（照 `binding.ts:50-76`） |
| `adapters/src/cloudbase.ts` | **必须改写** | 依赖 `globalThis.WorkBuddyCloud` CDN 全局（:58-65,111）；`location.protocol` 判 file://（:125）；`CloudSdk` 接口**无 `getAccessToken()`**（:47-56）——取不到双头第二头 |
| `adapters/src/local-outbox.ts` | **条件复用** | `createOutbox(store = defaultStore())`（:97）允许注入；默认 `globalThis.localStorage`（:73）小程序无 → 显式注入 `Taro.getStorageSync/setStorageSync/removeStorageSync` 的 `KVStore` 适配；`clearChild` 依赖 `key()/length`（:184-196），Taro storage 无枚举 → 切孩子走 `clearAll()` 兜底 |
| `adapters/src/ipc.ts` | **不用** | Tauri 桌面预留，小程序无消费者（能力缝规则：删除/不打包） |
| `packages/icons` sprite 注入 | **改写** | `packages/icons/src/index.ts:21` 注入 `document.body`，小程序无 DOM → 用 `<image>` 引用本地单色 SVG/雪碧片段；仍锁 Remix 一套，禁混用（门禁 C3） |

---

## 5. 关键技术风险与对策

| # | 风险 | 证据 | 对策 | 级别 |
|---|---|---|---|---|
| 1 | **主包 2MB / 总包 20MB** | `wechat-miniprogram.md §包体积`；`app.config.ts:6-11` 主包两页 | 业务页全下沉分包；`optimizeMainPackage.enable`（`config/index.ts:24`）保留；图片走云签名 URL 不进包；每 Phase 用 `taro build --type weapp` 后核对主包产物体积；`setData` ≤256KB、列表 `wx:key` | P1 |
| 2 | **wx.request 合法域名（D-M4 卡点）** | 小程序 request 必须 https 绝对 URL；`binding.ts:41` 缺省 `''` 是相对路径；用户暂无备案域名 | **D-M2=A 后只需一个域名**：`request` 合法域名 = API_BASE（server 域名），无需 SDK/OAuth 域名；后台配置需备案域名 + 企业主体，**资质齐备后才做**（Phase A2/Phase E）；`apiBase()` 缺省仍改绝对 URL，H5 阶段可同域相对路径 | P0（资质后） |
| 3 | **双头 token 在小程序如何取（已裁决 D-M1=B + D-M2=A）** | 原死锁已由微信授权手机号解开；但 server 无解密端点、无代建会话下发 token 的代码 | 按 §2.1/§2.6/§2.7 实现：`wechat-phone` 端点 + server 代建 OTP 会话 + 登录响应下发裸 token；**待验证事实**：WorkBuddy 是否支持 server 侧免 OTP 建会话（未证实前用户仍输一次验证码）；token 只内存、禁 Bearer 前缀、10s→5s 超时 | P0 |
| 4 | **15s 轮询替代 watch** | `TECH-STACK.md §3` 能力缝：PostgREST 无 watch；`API.md §7` 降级 15s | 家长 `summary`/当前 module 15s 轮询；`onHide` 停、`onShow` 启；切娃先清缓存再取 `scope`；`GET /parent/:module/watch` 仅作闸门（403/404 即降级，不订阅） | P1 |
| 5 | **照片链路零调用点** | 主理人裁决（`PROJECT_STATE.md` 照片段）；server 无上传/签名端点 | 本轮不实现、不建端点；若后续业务接入，另立需求由 server 新建上传/签名端点（D-M2=A 下小程序不直连任何 SDK/对象存储） | P1（非阻断） |
| 6 | **`wb_redeem_void` 已裁决建、待执行** | 裁决 D-M3=建；现状 5/6（`PROJECT_STATE.md` 云库段）；`WORKBUDDY-IMPL-SPEC.md §3.3`：RPC 未建端点不可用 | 生产库建函数（需授权）：按 `redeems.gift_id` 反查 `gifts.id` 后在 RPC 内原子归还库存；**库存口径与单机版一致：`stock>0` 才扣减，`stock=0` 表示不限库存，归还时同样不得把 0 当有限库存加回**（`PROJECT_STATE.md` 云库变更段现场修正证据）；未建前不退回非原子实现 | P0（Phase C 入口） |
| 10 | **D-M4 资质全无，真机链路不可验** | 用户无 AppID / Secret / 企业主体 / 备案域名 | 不阻塞 Phase A1/B/C/D 的 server 侧与 H5 验证；微信特有验收移到 Phase A2/Phase E，入口条件标「资质齐备」；分界见 §14 | P0（仅对微信形态） |
| 7 | **身份桥 id 空间未实测** | `TECH-STACK.md §3` 风险 1/2：自签 JWT `sub` vs 云端 `auth.uid()` 可能不同空间 | **端到端第一验收项 E2E-1（§2.5）**：真 token 读 own 行 >0、他人行 =0；0 行且 `error=null` 判失败，先查 id 对齐，不判「暂无数据」 | P0 |
| 7b | **SDK 发码与 `/auth/login` 发码是否同源未验证** | `PROJECT_STATE.md` 前端身份桥 advisory：不同源则 SDK 会话建不起来 | **端到端第一验收项 E2E-2（§2.5）**：同一手机号同一 OTP 既换 JWT 又拿 `getAccessToken()`；不过则双头拿不全 | P0 |
| 8 | **微信 code→openid 适配器缺注入** | `PROJECT_STATE.md` 身份统一段：微信通道缺注入 503 fail-closed | Phase A 注入 code2Session（AppID/Secret 走环境变量、缺失即启动失败）；未注入前真机微信登录不可用 | P0 |
| 9 | `openApi.code` 类型 advisory | `API.md` 运行态数字 0，文档曾写字符串 `'0'`（`PROJECT_STATE.md` 裁决项） | 新 `client.ts` 用 `String(raw.code) === '0'` 判定，兼容两种形态；不硬比单一类型 | P2 |

### 5.1 团队 P0 视觉规则（架构层锁定，写入 Spec 约束）

- 禁 emoji 功能图标：全部图标用锁定的 **Remix Icon** 单套 SVG；门禁 C3/C4 每次改动后跑。
- 禁紫→粉渐变方案：暖白/花红/金 token（`app.css:2-30`）已定，不引入紫粉渐变。
- 禁 AI 模板味文案：按钮/空态按业务语义写（如「今日还没有保教记录」），不用「暂无数据」万能占位。

---

## 6. 分阶段实施路线（每阶段：入口条件 → 改动面 → 产出 → 门禁命令）

### Phase A1 · 无资质前置依赖打通（可立即启动）

- **入口条件**：用户授权生产库变更 + 部署；云库 16 表、RPC 现状 **5/6**（缺 `wb_redeem_void`，`PROJECT_STATE.md`）——教师端 go/no-go 要求 6 个齐备；**不需要 AppID / Secret / 企业主体 / 备案域名**（D-M4）。
- **改动面**：server 部署（真 SDK 只读探针、手机号通道）；补 `wb_redeem_void` RPC（D-M3=建，`stock=0` 不限库存口径）；server 侧代建 OTP 会话并把裸 token 随登录响应下发（D-M2=A，同步 `openapi.yaml` 的 `LoginResult.workbuddyToken`）；`/auth/wechat-phone` 端点按 §2.7 建好桩（无 AppID 时返回 503 `DEPENDENCY_UNAVAILABLE`，真解密留 A2）；miniapp 补 `tsconfig.json`、`src/api/client.ts`、`src/api/auth.ts`、`src/pages/login/index.tsx`（**先实现手机号通道**，微信通道留 A2）。
- **产出**：H5 形态手机号通道跑通 **E2E-1 id 空间**（own>0 / 他人=0）与 **E2E-2 发码同源**；6 RPC 齐备；全部 `/api/v1` 端点在浏览器可验证；去头 401 `WB_TOKEN_REQUIRED`。
- **门禁（go/no-go）**：`node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分`；`pnpm --filter @hhf/core test`；`pnpm --filter @hhf/miniapp build:h5` + §14 身份桥探针（结果记录到 `platform/evidence/`）；E2E-1/E2E-2 不过不得进 Phase B。

### Phase A2 · 微信资质后置（入口条件：资质齐备）

- **入口条件**：**用户办妥 AppID / Secret / 企业主体 / 备案域名**（D-M4 当前均未具备）；A1 全绿。
- **改动面**：注入微信 `code2Session` 与 `phonenumber.getPhoneNumber` 解密（§2.7，AppID/Secret 走 env、缺失即启动失败）；小程序后台配 `request` 合法域名 = API_BASE 单域名；登录页接 `getPhoneNumber` 授权回调。
- **产出**：真机 `Taro.login` → `/auth/login` → `getPhoneNumber` → `/auth/wechat-phone` → 双头 token → `GET /me/identities` 全通；E2E-1/E2E-2 在 weapp 真机重验（可迁移边界见 §14）。
- **门禁（go/no-go）**：真机探针（非脚本，结果记录 `platform/evidence/`）；去头 401 `WB_TOKEN_REQUIRED`，200/rows0 判失败；`pnpm --filter @hhf/miniapp build:weapp` 后核对包体。

### Phase B · 家长端最小闭环

- **入口条件**：Phase A1 全绿（H5 形态 E2E-1/E2E-2 已过）；家长账号 JWT 可拿双头。真机 weapp 验证留 A2 后，不阻塞本阶段。
- **改动面**：`app.config.ts` 加 parent 7 页 + `preloadRule`；`pages/parent/**` 从占位改真实读；`RoleGate` 补 `path` 跳转；15s 轮询封装；`GET /parent/:module/watch` 闸门降级。
- **产出**：家长能看到本人孩子的红花余额/流水/可见保教摘要；模块关 → 404 不渲染；切娃先清缓存；零写调用。
- **门禁（go/no-go，PM P2/P3）**：`node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分`；`pnpm typecheck`（platform 根）；**本人孩子行 >0、他人行 =0**（0 行且无错误一律判失败，不判「暂无数据」）；**去 `X-WorkBuddy-Token` 必须 401 `WB_TOKEN_REQUIRED`，200/rows0 判不通过**；越权用例（A token 读 B childId → 404）；家长分包 `grep -r "POST.*entries\|/redeem\|/visibility" pages/parent` 零命中。

### Phase C · 教师端

- **入口条件**：Phase B 全绿；**6 个 `wb_*` RPC 齐备**（`wb_audit_write`/`wb_otp_consume`/`wb_ledger_add`/`wb_ledger_void`/`wb_redeem_create`/`wb_redeem_void`，PM T2/T3/T4 go/no-go）——D-M3 已裁决「建」，由 Phase A1 补齐，无需豁免登记。
- **改动面**：teacher 6 页；幂等键生成（`crypto.randomUUID()`，小程序基础库支持，不足则用 Taro 自有 UUID）；`createOutbox` 注入 Taro KVStore；`care` 七集合表单；`visibility` 本班设置；撤销兑换页（含 `wb_redeem_void`）。
- **产出**：本班加分（带 Idempotency-Key）、软撤、保教录入、可见性设置、离线重放、兑换与撤销；教师跨班 403。
- **门禁（go/no-go，PM T2/T3/T4）**：`node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分`；**并发同键一次 200、一次 409 `IDEMPOTENCY_CONFLICT`**（幂等实测，余额/库存只变一次）；**撤销留痕：被撤行 `void=true` 且原行仍在，禁止物理 DELETE**；`POST /redeem/void` 真 RPC 成功且库存归还，**库存口径与单机版一致：`stock>0` 才扣减，`stock=0` 为不限库存，归还时不得给「不限库存」礼品凭空加库存**（D-M3，`PROJECT_STATE.md` 云库变更段）；`POST /visibility` 带 locks → 403；`POST /ledger/entries/on-behalf` 用 teacher token → 403。
- **口径调整说明**：原 Spec 将 `wb_redeem_void` 延后至 Phase D、教师端先交新增兑换；按 PM go/no-go 口径已**提前为 Phase C 入口条件**，撤销兑换不再延后。若用户裁决「不建第 6 个 RPC」，教师端 go/no-go 不通过，须显式登记豁免而非静默置灰。

### Phase D · 管理端

- **入口条件**：Phase C 全绿（含 6 RPC 齐备）；本阶段全部业务逻辑可在 H5 + 手机号登录下验证。
- **改动面**：admin 3 页；代加/异常撤销审批；全园默认与锁定。结转/导出/口令管理不进小程序（M1/M5）。
- **产出**：principal 代加留痕+通知、异常撤销审批、全园可见性与锁定；校长走普通加分 → 403。
- **门禁（go/no-go，PM M1/M5）**：`node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分`；代加通知 outbox 有行；teacher 写园所 locks → 403；**小程序端 grep 证实无结转执行/完整导出/口令明文入口**，仅在网页端提供。

### Phase E · 真机与提审

- **入口条件**：**D-M4 资质齐备（AppID / Secret / 企业主体 / 备案域名）** 且 Phase A2 全绿、A1–D 全绿；合法域名只配 API_BASE 一个（D-M2=A）。
- **改动面**：隐私协议与弹窗（`wechat-miniprogram.md §审核要点`：用户隐私合规）；`onShareAppMessage` 路径白名单；体验版二维码；包体积复核；提审材料。
- **产出**：体验版可在真机走完三端主流程；提交审核。
- **门禁**：`node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分`；`pnpm --filter @hhf/miniapp build:weapp` 后主包 ≤2MB / 总包 ≤20MB；审核要点自查（无引导关注公众号弹窗、无诱导分享、无 iOS 虚拟支付）；真机截图存 `platform/evidence/`。

---

## 7. 门禁命令清单（只列仓库中真实存在的脚本/命令）

| 命令 | 用途 | 真实来源 | 失败处置 |
|---|---|---|---|
| `node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分` | C1–C7 全量本地门禁（只读，exit 0=全绿） | `platform/scripts/gates-local.mjs:1-8`；本次已真跑 7/7 | `[FAIL]` 行按 owner 修，禁止调阈值/加 ignore |
| `pnpm --filter @hhf/core test` | core 纯函数单测 | `platform/package.json:13` | 退回后端 |
| `pnpm typecheck` | platform 根 TS 检查 | `platform/package.json:14` | 退回对应开发 |
| `pnpm --filter @hhf/miniapp build:weapp` | 小程序编译 + 包体检查 | `apps/miniapp/package.json:7` | 需用户授权构建；体积超主包 2MB → 下沉分包 |
| `pnpm --filter @hhf/miniapp build:h5` | **D-M4 无资质阶段的主验证通道**（手机号身份桥 + 全部 server 端点） | `apps/miniapp/package.json:8` | 构建失败 → 退回 A1；需用户授权构建 |
| `node --experimental-strip-types --check <file.ts>` | 单文件语法（C2 内部同款） | `gates-local.mjs:95-97` | 立即修 |
| `grep -r "X-WorkBuddy-Token" apps/miniapp/src` | 双头注入存在性 | 本次实读命令 | Phase B 起必须命中 `src/api/client.ts` |

说明：`platform/scripts/` 下**只有** `gates-local.mjs` 一个脚本；不存在 `gates.py`/`verify.py`/`spec_check.py` 等专家包门禁，本 Spec 不编造。若后续引入 `templates/gates/*`，须先跑 `verify.py --phase 3` 建基线再使用。

---

## 8. 端到端验证（Spec 收尾即验收，覆盖成功流 + 关键错误流）

**顺序即 go/no-go 顺序；前两项不过，后面一律不测、不放行。**

1. `node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分` → 7/7 PASS、exit 0。
2. **E2E-1（第一验收）**：真 token 带双头读同一 childId → `own 行 >0` 且 `他人行 =0`；`0 行 + error=null` 判**失败**（先查 JWT sub 与 auth.uid() 的 id 对齐），不得记为「暂无数据」。
3. **E2E-2（第一验收）**：同一手机号同一 OTP，既换回 `/auth/login` 的 JWT，又经 SDK `verifyOtp` 拿到非空 `getAccessToken()`；不过则双头拿不全。
4. 真机 `Taro.login()` → `POST /api/v1/auth/login {channel:'wechat',code}` → 200 且 `token` 落 `hhf_token`；补 SDK 会话 → `GET /api/v1/me/identities` 双头齐 → 200 且清单非空。
5. 家长分包：`GET /parent/summary` → 200；关掉某模块 → 该模块入口消失、`/parent/:module` → 404 `MODULE_NOT_VISIBLE`。
6. **fail-closed 硬判据**：去掉 `X-WorkBuddy-Token` → 必须是 401 `WB_TOKEN_REQUIRED`；**出现 200/rows0 即判不通过**；带 `Bearer ` 前缀 → 401 `WB_TOKEN_INVALID`；B 用户 token 读 A 的 childId → 404。
7. 教师加分：带 Idempotency-Key 连点两次 → 一次 200、一次 409 `IDEMPOTENCY_CONFLICT`，余额只加一次；无账本写权限的家长 token 调同一端点 → 403。
8. 撤销：被撤行 `void=true` 且原行仍在（**无物理删除**）；`POST /redeem/void` → 200、库存归还、反向 ledger 存在（依赖 6 RPC 齐备）。
9. 管理端代加 → `notification_outbox` 有对应行；teacher token 调 → 403；小程序端无结转/导出/口令明文入口。
10. 编译：`pnpm --filter @hhf/miniapp build:weapp` → exit 0，主包 ≤2MB。

验证暴露的问题沉淀进 `platform/evidence/` 与回归用例；实现与本文冲突时**先改本 Spec 再改代码**（`spec-as-contract.md §5` 活规格）。

---

## 9. 本次不做（out-of-scope，防止范围蔓延）

- 不改业务源码、不改版本号、不构建、不真机、不发布（本轮规划）。
- 不另起小程序工程；不改 `server/functions/**` 业务逻辑；不改 `TECH-STACK.md`/`ADR-006` 原文。
- 不写生产库；`wb_redeem_void` 与任何 schema 变更须用户单独授权后由运维/架构师执行。
- 不做照片上传/签名链路（零业务调用点，服务端无端点）。
- 不做家长写操作、身份升级 UI、班级汇总/排名、学期结转执行、完整导出、规则批量改。
- 不做审计日志查询页（无对外读端点）。
- 不引入第二套图标库、不引入紫→粉渐变、不引入 emoji 功能图标。

---

## 10. 裁决记录（已裁决，用户原话结论落档）

> 用户已于 2026-12-11 拍板 D-M1~D-M4，结论由 team-lead 中转。按活规格纪律留痕，不再重开讨论；若需推翻，须新建决策并标注取代。

| # | 用户结论（原话要点） | 本 Spec 落地 | 影响面 |
|---|---|---|---|
| D-M1 | **B**：`wx.getPhoneNumber` 用户授权 + 后端解密得到手机号，再走 OTP 建 SDK 会话；不采用 A（改 ADR-006）与 C（binding 临时公开） | §2.1 步 3/4、§2.2、§2.7 新增 `POST /api/v1/auth/wechat-phone` | Phase A1 建端点桩，A2 资质齐备后启用真解密；用户仍多输一次 OTP（除非探针证实可免） |
| D-M2 | **A**：小程序全经 server 的 `/api/v1`，server 持 token 访云库；小程序侧不直连 WorkBuddy SDK | §2.6 双头实现载体更新；合法域名收敛为 API_BASE 一个；§14 降级路径 | 需回写 `WORKBUDDY-IMPL-SPEC.md §1.5` 与 `openapi.yaml` 的 `LoginResult.workbuddyToken` |
| D-M3 | **建**：授权生产库 `wb_redeem_void`，按 `gifts.id` 反查 `gift_id` 在 RPC 内原子归还库存；口径与单机版一致（`stock=0` 不限库存） | §5 风险 6、Phase A1 改动面、Phase C 门禁 | 已提前为 Phase C 教师端 go/no-go，**无需豁免登记** |
| D-M4 | **资质都还没有，需要先办**：用户目前没有 AppID / Secret / 企业主体 / 备案域名 | 新增 §14 降级验证路径；Phase A 拆 A1（无资质）/ A2（资质后）；Phase E 入口条件改为资质齐备 | 微信特有验收全部后置，不删项 |

---

## 11. 术语（人话 + 决定 + 代价）

```
[术语] 双头契约
[人话] 一条请求带两张证件：平台自己发的身份票 + 云端数据库的身份票，各管各的。
[决定] Authorization: Bearer <自签JWT>（server 鉴权）+ X-WorkBuddy-Token: 裸 token（RLS 身份）；缺第二张直接 401，不降级。
[代价] 高：任一端漏带就 401，前后端必须同时改；后补要动所有受保护端点。

[术语] 租户边界 orgId
[人话] 一所幼儿园是一户，用户只能看见自己这户的数据。
[决定] 每张业务表带 org_id，查询由数据访问层无条件注入；云端 RLS 再兜一层。
[代价] 高：后补要改所有表和查询，且历史数据要回填。

[术语] SECURITY INVOKER RPC
[人话] 把"加分/兑换"这几步打包成数据库里的一次原子动作，要么全成要么全退。
[决定] 多表写走 wb_* 函数，在函数里锁库存行；不用"分几次请求 + 标注风险"。
[代价] 中：每次加新原子动作都要写 SQL 迁移，须单独授权写生产库。

[术语] 主包 2MB
[人话] 微信用户点开就能下载的那部分代码最多 2MB，超了就打不开。
[决定] 登录/绑定留主包，三端业务全部下沉分包，图片走云签名 URL。
[代价] 中：分包后跨页跳转和公共组件引用要提前规划，后拆成本高。

[术语] fail-closed
[人话] 证件不全就明确拒绝，绝不"先放行当没数据"。
[决定] 缺 X-WorkBuddy-Token → 401 WB_TOKEN_REQUIRED，不降级 anon。
[代价] 低：短期会看到更多 401，但能第一时间发现断缝，避免静默丢数据。
```

---

## 12. 每个技术决定配「人话 + 代价」

| 决定 | 我选了什么 | 一句话人话 | 改的代价 |
|---|---|---|---|
| 工程落点 | 延续 `apps/miniapp`，Taro 4 + Vue 3 | 一套代码分三端，规则只读同一份核心 | 低：不新建工程，改现有分包 |
| 身份 | 双头 + fail-closed | 两张证件齐了才放行，缺一张立刻报错 | 高：漏带就 401，前后端要同步 |
| 传输 | 新 `client.ts` 用 `Taro.request` | 小程序用自己的网络通道，不用浏览器 fetch | 低：照 binding.ts 已有范式 |
| 实时 | 15s 轮询替代 watch | 每 15 秒问一次，而不是一直盯着 | 低：以后接真推送只需换消费者 |
| 规则复用 | `core` 直接 import，仅展示层 | 合成比/可见性只在一处定义，端上不再抄一遍 | 高：一旦分叉，四端数字会对不上 |
| 照片 | 本轮不实现 | 没有真实使用场景就不先建管道 | 中：以后真要传图，得从零建服务端端点 |

> 活规格：实现与本 Spec 冲突先改本 Spec；D-M1~D-M4 用户结论已落档于 §10，另需由 team-lead 补录 `DECISIONS.md`。

---

## 13. 与 PM `MINIAPP-LAUNCH-PREP.md` 验收口径对齐表

> 由 team-lead 2026-12-11 中转 PM 口径后逐条对齐。**未改 PM 文档**；下表记录本 Spec 的结论与调整。

| PM 口径 | 本 Spec 判定 | 落点 | 结论 |
|---|---|---|---|
| P2/P3：本人孩子行 >0、他人行 =0 | 一致，且升级为 go/no-go 第一验收项 | §2.5 E2E-1、§6 Phase A/B 门禁、§8 第 2/6 条 | 一致 |
| P2/P3：去 `X-WorkBuddy-Token` 必须 401 fail-closed，禁止 200/rows0 被当「暂无数据」放行 | 一致；0 行且无错误一律判失败 | §2.3 fail-closed 表、§6 Phase B 门禁、§8 第 6 条 | 一致（已补硬判据） |
| T2/T3/T4：6 个 `wb_*` RPC 齐备才准写 | **一致，但调整了时序**：原 Spec 只要求教师端 3 RPC、把第 6 个延后到 Phase D；现提前为 Phase C 入口条件 | §6 Phase A 入口（现状 5/6）、Phase C 入口与门禁 | **口径已调整（非结论分歧）**：教师端 go/no-go 现在要求 6/6 |
| T2/T3/T4：幂等实测，并发一次 200 一次 409 | 一致 | §6 Phase C 门禁、§8 第 7 条 | 一致 |
| T2/T3/T4：撤销留痕、无物理删除 | 一致，补为显式门禁判据（`void=true` 且原行保留） | §6 Phase C 门禁、§8 第 8 条 | 一致（已补） |
| M1/M5：小程序只做查看+审批，结转/导出/口令明文留网页端 | 一致，补入管理端「不做」清单与 Phase D 门禁 | §3.3、§6 Phase D、§9 | 一致（已补） |
| 最大风险：JWT `sub` vs 云端 `auth.uid()` id 空间未实测 | 一致；列为端到端**第一验收项** E2E-1，未过不进 Phase B | §2.5、§5 风险 7、§8 第 2 条 | 一致（已提为第一项） |
| 最大风险：SDK 发码与 `/auth/login` 发码是否同源未验证 | 一致；列为端到端**第一验收项** E2E-2 | §2.5、§5 风险 7b、§8 第 3 条 | 一致（原 Spec 遗漏，已补） |
| `wb_redeem_void` 未建，兑换撤销不可用 | 一致；且按 PM 硬阻断口径从 Phase D 提前到 Phase C go/no-go | §5 风险 6、§10 D-M3、§6 Phase C | 一致（时序已调整） |
| 业务硬红线（家长只读、health/medicine/absence 屏蔽、不做排行榜） | 技术层保证不违反，不重复定义产品规则 | §3.1/§3.4 双保险、§9 out-of-scope | 一致 |

**分歧点：无。** 唯一需要 team-lead 知悉的口径变化是 `wb_redeem_void` 的时序——原 Spec 视为「仅阻塞 Phase D 撤销页」，按 PM go/no-go 已提升为「教师端（Phase C）上线前置」，并同步更新 D-M3 裁决影响面。**用户已裁决 D-M3=建，该调整成立，无需豁免登记**（§10）。

---

## 14. 无资质降级验证路径（D-M4，Phase A/B 不被资质卡死）

> D-M4 结论：用户目前**没有 AppID / Secret / 企业主体 / 备案域名**。这四项目前只卡「微信形态」，不卡 server 逻辑与身份桥本身。原则：**能验的先验，必须等的标清入口条件，不从路线里删除。**

### 14.1 可做 / 必须等 分界表

| 验收项 | 无资质可做 | 验证形态与命令 | 依据 |
|---|:---:|---|---|
| C1–C7 本地门禁 | 是 | `node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分` | 只读源码 |
| server 部署 / `/healthz` / 双头格式校验（去头 401、Bearer 前缀 401） | 是 | 真起服 + curl | `PROJECT_STATE.md` 部署前适配段已验证 |
| 6 个 `wb_*` RPC 齐备 + `stock=0` 不限库存归还口径 | 是 | MCP 迁移 + 只读核验 | D-M3 已授权 |
| **E2E-1 id 空间**（own>0 / 他人=0） | **是** | **H5 + 手机号通道**（`build:h5`） | 手机号 OTP 与微信 code 无关；单机 `cloud.js:254-285` 已有完整 `channel:'phone'` 链路 |
| **E2E-2 发码同源** | **是（浏览器 SDK 形态）** | H5 + 手机号 OTP | 同上；结论可迁移，实现载体差异见 §14.3 |
| 双头 fail-closed（去头 401、`200/rows0` 判不通过） | 是 | H5 + curl | 纯 server 逻辑，与端形态无关 |
| 幂等并发（一次 200 / 一次 409）、撤销留痕无物理删除 | 是 | H5 | server + RPC 逻辑 |
| 家长只读 / 可见性脱敏 / 模块关 404、管理端 M1/M5 边界 | 是 | H5 + grep | server 逻辑 + §3.4 双保险 |
| `Taro.login` → code 换 JWT | **否** | 真机 weapp | 需 AppID + `code2Session` |
| `getPhoneNumber` 授权 + server 解密 | **否** | 真机 weapp | 需 AppID/Secret + 认证小程序 |
| `request` 合法域名 | **否** | 小程序后台配置 | 需备案域名 + 企业主体 |
| 真机 iOS/Android（基础库差异、主包 2MB、`setData` 256KB、登录态维持） | **否** | 真机体验版 | 无资质无法生成体验版 |
| 提审上线 | **否** | — | 需企业主体 |

### 14.2 H5 验证路径（无资质阶段的具体步骤）

1. 前置：Phase A1 产出（server 已部署、6 RPC 齐备、手机号通道可用、`LoginResult.workbuddyToken` 已下发）。
2. 门禁：`node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分` → 7/7 PASS。
3. 构建：`pnpm --filter @hhf/miniapp build:h5`，浏览器打开 H5；`API_BASE` 指向已部署 server（绝对 URL，H5 下 CORS 已由 server `app.ts` 放行）。
4. 走手机号通道：`POST /api/v1/auth/send-login-code {phone}` → 收 OTP → `POST /api/v1/auth/login {channel:'phone', phone, otp}` → 拿 JWT + server 下发的裸 token（与单机 `cloud.js:254-285` 同款链路，与微信通道无关）。
5. **E2E-1**：带双头调 `POST /api/v1/ledger/entries/query {}` → own 行 >0、他人行 =0；`0 行 + error=null` 判失败，先查 id 对齐。
6. **E2E-2**：同一手机号同一 OTP 经 SDK `verifyOtp` → `getAccessToken()` 非空；比对 server 下发 token 与 SDK token 指向同一 uid（发码同源判据）。
7. fail-closed：去 `X-WorkBuddy-Token` → 401 `WB_TOKEN_REQUIRED`；带 `Bearer ` 前缀 → 401 `WB_TOKEN_INVALID`；`200/rows0` 判不通过。
8. 业务流：家长只读与模块关 404、教师幂等与撤销留痕、管理端代加与 outbox、可见性 403/404。
9. 结果写 `platform/evidence/`，作为 Phase B/C/D 放行证据。

> 说明：H5 第 6 步用浏览器 SDK 是**验证工具**，不是最终产品形态。最终 weapp 按 D-M2=A 由 server 代建会话并下发 token。两者「token 访云库」的后半段完全相同，所以前半段结论可迁移；「谁建会话」这一步必须在 A2 用真机重验（§14.3）。

### 14.3 可迁移边界（哪些结论能带过去、哪些必须真机重验）

| 结论 | H5 → weapp | 理由 |
|---|:---:|---|
| JWT `sub` 与 `auth.uid()` 同一 id 空间 | **可带**（A2 冒烟复核） | 微信授权与手机号 OTP 只是手机号来源不同，token 落点同一 id 空间 |
| 手机号 OTP → WorkBuddy token → RLS 放行 | **可带** | 生成与求值都在 server/云端，与端形态无关 |
| 双头 fail-closed、错误码、幂等、RPC 原子性、撤销库存口径 | **可带** | 全部 server 侧逻辑 |
| 家长只读 / 可见性脱敏 / 模块关 404 / 管理端边界 | **可带** | 同上 |
| **谁建 SDK 会话** | **必须 A2 重验** | H5 用浏览器 SDK；weapp 用 server 代建 + 下发（D-M2=A），实现载体不同 |
| 微信 `code2Session` / `getPhoneNumber` 解密 | **必须 A2 重验** | 微信特有，H5 无此通道 |
| `Taro.request` 在 wx 运行时的自定义头行为 | **必须真机重验** | `wx.request` 与浏览器 XHR 头处理不同 |
| 合法域名、主包 2MB、`setData` 256KB、真机性能 | **必须真机重验** | 平台约束 |
| iOS 虚拟支付、隐私弹窗、审核要点 | **必须提审前验** | 平台审核规则 |

### 14.4 受影响的阶段入口条件变化

| 阶段 | 原入口 | 裁决后入口 |
|---|---|---|
| Phase A | 需 AppID/Secret/主体 | 拆 **A1（无资质，可立即启动）** + **A2（资质齐备）** |
| Phase B | Phase A 全绿 | **A1 全绿**（H5 身份桥 E2E-1/E2E-2 已过）；真机 weapp 验证后置到 A2 |
| Phase C | 6 RPC 齐备 | A1 已建齐（D-M3=建），**无需豁免登记** |
| Phase D | Phase C 全绿 | 不变；全部业务逻辑可在 H5 + 手机号登录下验证 |
| Phase E | A–D 全绿 + AppID | **A2 全绿 + A1–D 全绿 + D-M4 资质齐备**；合法域名只配 API_BASE 一个 |

### 14.5 用户需办清单（D-M4）

AppID、AppSecret、企业主体、备案域名。四项未齐前：不发版、不提审、不做真机微信登录验收；**Phase A1/B/C/D 照常推进，不被资质卡死**。
