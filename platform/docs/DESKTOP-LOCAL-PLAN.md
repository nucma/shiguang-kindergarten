# DESKTOP-LOCAL-PLAN · 本地单机桌面端技术方案

> 架构师签发｜2026-12-11｜版本 0.1.0（与全仓一致）
> 适用团队 kindergarten-local-desktop｜Phase 1 定方案，只出方案文档，不写业务代码
> 有效口径来源：`TECH-STACK.md`（2026-12-11 架构师签发，ADR-004 Tauri 2 已接受）、`INVARIANTS.md`、`PROJECT_STATE.md`、`app/README.md`，以及逐文件核对的桌面骨架源码与 Tauri 2 官方文档。凡无法实证者一律标「需实测」，不编造。

---

## 0. 一句话定位

**把已验收的单机 `app/`（纯静态 HTML/JS + localStorage 双库账本）原样嵌进 Tauri 2 的 Windows 壳，做成一台「双击即进 `#/classroom`、默认铺满屏幕」的教室大屏程序；数据只落本机 WebView2、离线可用、不接云、不共享、不引入 orgId/双头身份。**

本轮桌面端是「单机 app 的一个分发外壳」，不是 platform 八端里的云端协作客户端。**用户已拍板（2026-12-11，交付总监弹卡）：桌面程序定位 = 教室大屏程序，不是教师桌面程序——双击进大屏展示，教师端退到后台入口。** 该定位只改变窗口口径与启动路由，不改变 Tauri 2 选型、装载方式、数据落点、权限、仅 Windows、不接云等结论。八端口径保持不变。

---

## 1. 现状核对（哪些已落 / 哪些是坑）

### 1.1 已落（逐文件核实）

| 项 | 文件 | 实测值 |
|---|---|---|
| 桌面骨架 | `apps/desktop/tauri/tauri.conf.json` | `identifier: com.hhf.redflower.desktop`、`version: 0.1.0`、`productName: 红花树·教师桌面端`；`build.frontendDist: ../../web-teacher/dist`；`build.devUrl: http://127.0.0.1:5173`；`bundle.active: true`、`targets: all`、`webviewInstallMode: {type: skip}`；`security.csp: null` |
| Rust 壳 | `src-tauri/Cargo.toml` | `tauri = "2"`、`tauri-build = "2"`、edition 2021、无插件依赖；feature `custom-protocol = ["tauri/custom-protocol"]` |
| Rust 入口 | `src-tauri/src/main.rs` | 裸 `tauri::Builder::default().run(generate_context!("../tauri.conf.json"))`，无命令、无插件 |
| 构建脚本 | `src-tauri/build.rs` | `tauri_build::try_build(Attributes::new().config_path("../tauri.conf.json"))` |
| 权限 | `src-tauri/capabilities/default.json` | 仅 `core:default`，窗口 `main`，无 fs/shell/http/dialog 插件权限 |
| 单机 app | 仓库根 `app/` | `index.html` + `assets/*.js`（store/ui/app/pages/pages2/pages3/roles/care/cloud/cloud-ui/classroom-mode/icons/icons-remix），静态无构建；相对路径 `../../../../app` 从 conf 目录可达（已实测） |
| 账本内核 | `app/assets/store.js` | 主库 `hhf_kindergarten_v2` + 图片库 `hhf_media_v2`；`exportJSON()` 内联 `__media`；`importJSON()` 校验 children/ledger 后整体替换；流水软撤（void），不物理删除 |
| 备份 UI | `app/assets/pages2.js` / `ui.js` | 设置页「导出备份」`U.download(Blob+a.download)`、「导入备份」`U.pickFile(input type=file + FileReader)` 已落 |
| 路由 | `app/assets/roles.js` | `location.hash` + `hashchange`，`#/classroom`、`#/parent`，旧 `?mode=` 兼容 |

### 1.2 坑（必须写进方案，否则执行者会踩）

1. **frontendDist 指错端**：当前指向云端 `web-teacher/dist`（Vue 端），不是单机 app。这是本轮第一处必改。
2. **app/index.html 带云入口**：第 19–24 行加载 `cloud.js`、`cloud-ui.js` 和 jsDelivr 上的 WorkBuddy SDK。`cloud.js` 的 `canUseCloud()` 判据是 `!!client && !isFile() && !localChosen`；Tauri 自定义协议下 `location.protocol` **不是** `file:`，若联网且 CDN 成功，云登录反而会被激活——与「本地单机不接云」直接冲突。
3. **无 CLI / 无 package.json**：`apps/desktop/` 下没有任何 `package.json`，全仓无 `@tauri-apps/cli` 引用，根 `package.json` 无 tauri 脚本。所以 `cargo tauri dev/build` 目前跑不起来；要么补 CLI，要么走纯 cargo。
4. **工具链缺口（如实写）**：`rustc/cargo` 未安装（多份文档一致）。`pnpm` 状态存在冲突——本轮派单写「未装」，`PROJECT_STATE.md` 2026-12-11 工具链轮记录「corepack enable + prepare pnpm@9.15.4 已装、registry 可达」。**以执行时 `pnpm -v` 实测为准，不预设立场。**
5. **webviewInstallMode = skip**：安装包不会代装 WebView2，系统缺运行时则应用打不开（编译能过、运行白屏）。
6. **本机约束**：INVARIANTS 第 1/2/13/14/15 条必须保持——账本唯一真相源、流水只追加软撤、Remix 单图标库禁 emoji、8px 网格、桌面壳不自带 Chromium。app/ 现状已满足，桌面壳嵌入不改这些。
7. **窗口口径与新定位冲突（新增）**：当前窗口是教师桌面口径（1280×800 / min 960×640 / center），productName 与 title 均写「教师端」。新定位是教室大屏，窗口配置与启动默认路由须改（见第 2A 节「大屏定位修订」）。
8. **教室端有设备授权闸（新增）**：`roles.js:159-167` 的 `classroom()` 先查 `S.deviceBound()`（读 localStorage `hhf_device`），未授权则落到 `deviceGate()` 要求 6 位授权码。启动直达 `#/classroom` 会把这道闸变成首屏拦路——必须明确桌面端如何处理（见「大屏定位修订」第 3 条）。

---

## 2. 七个核心问题逐条结论

### 问题 1：壳装载什么 / frontendDist 怎么改 / dev-prod 两套配置 / hash 路由可用性

**可行路径三种（每条写明代价）：**

| 路径 | 做法 | 代价 | 结论 |
|---|---|---|---|
| A 直接嵌入 app/ | `frontendDist: "../../../../app"`，Tauri 递归把 app/ 嵌进二进制、以 `index.html` 为入口；`devUrl: null`，Tauri CLI 内置 dev server 直接服务该目录（无需 Vite） | 单源无拷贝；需处理 index.html 里的云脚本 | **选定** |
| B 专用静态目录 | 复制 app/assets 到 `apps/desktop/tauri/webroot/`，配桌面专用 index.html | 双份源码，app/ 改动需手动同步，易漂移 | 备选（若拒绝改 app/） |
| C 运行时读盘 | `bundle.resources` + 自定义协议 / fs 插件，从磁盘加载 app/ | 需写 Rust 命令 + 放权 + 更新要重打包资源，面更大 | 否决（超出 MVP） |

**选定 A。理由**：官方文档确认 `frontendDist` 可以是任意含 `index.html` 的静态目录（不必须是打包器产物），路径相对 conf 文件解析；已实测 `../../../../app` 从 `apps/desktop/tauri/tauri.conf.json` 精确落到仓库根 `app/`。单机 app 是纯静态 JS、零构建，嵌入即可，最省事且单一真相源。

**dev / prod 两套配置落法：**

```jsonc
// dev（cargo tauri dev 或 cargo run）：不启前端服务，Tauri 内置 dev server 服务 app/
"build": {
  "frontendDist": "../../../../app",
  "devUrl": null
}
// prod（cargo tauri build / cargo build --release --features custom-protocol）：
// frontendDist 同上；tauri-build 由 build.rs 把 app/ 嵌入二进制，离线可用
```

- `devUrl: null` 的有效性有官方文档依据（无 dev server 时忽略该项、由 CLI 用 frontendDist 起内置服务）。**内置 dev server 对纯静态目录的实际表现需实测**。
- 生产态 Windows 加载嵌入资源用的是 Tauri 自定义协议（`http://tauri.localhost` 或 `tauri://localhost`，具体 scheme **需实测**），不是 `file://`。这直接决定问题 1 的云脚本坑。

**云脚本处理（必做，否则不算「不接云」）**：在 `app/assets/cloud.js` 的 `canUseCloud()` 增加一条 Tauri 判定——检测到 `window.__TAURI_INTERNALS__`（Tauri 2 全局）时返回 `false`。这是加法改动：浏览器单机版无该全局，行为不变；桌面端云能力被彻底关掉，所有 `if (window.Cloud && Cloud.canUseCloud())` 分支自然走本地 PIN/口令。检测全局名与协议值**需实测**确认。可选加固：桌面入口去掉 index.html 第 19–24 行的 CDN script，避免每次启动的网络尝试（离线时虽快速失败但属多余面）。

**hash 路由结论**：`#/classroom`、`#/parent` 是 URL fragment，只由 `location.hash` + `hashchange` 在客户端处理，不参与任何网络请求、不经服务器路径解析。在 Tauri 自定义协议下行为与 file:// 一致，**确认可用，无需改造**（这也正是当初选 hash 而非 `?mode=` 的原因）。路由遍历仍列入验收清单实测。

### 问题 2：离线数据落点

- **localStorage 在 WebView2 的持久化**：Tauri 2 Windows 用系统 WebView2，localStorage 落在 WebView2 用户数据目录（与 bundle identifier 关联）。只要 `identifier` 保持 `com.hhf.redflower.desktop`，应用重启与升级后数据保留；**精确磁盘路径需实测**（取决于 Tauri userDataDir / WebView2 版本）。
- **可靠性取舍**：本规模（单班点数 + 照片 base64）用 localStorage 足够；理论上 WebView2 可能在极端磁盘压力下淘汰存储，故备份是安全网，不改存储引擎。保留 `hhf_kindergarten_v2` + `hhf_media_v2` 双库设计（账本与图片分离，写满只丢照片）——不重写。
- **备份导出/导入接法**：直接复用设置页现有链路——`S.exportJSON()`/`S.importJSON()` + `U.download`（Blob + a.download）/ `U.pickFile`（input type=file + FileReader）。两者都是 WebView2 原生能力：下载落到默认下载目录（弹窗行为**需实测**），导入走系统文件对话框。**不新建备份系统。**
- **要不要 Tauri fs 插件做文件级备份**：**本轮不引入**。理由：现有 Web API 已覆盖导出/导入、零额外权限、零 Rust 代码；fs 插件只增加 scope 配置与代码面，无用户可见收益。触发重估的唯一条件：实测证明 `<a download>` 在 WebView2 被拦截——届时按问题 3 的 fallback 加 dialog + fs（见风险项 R2）。
- **INVARIANTS #1/#2 不被破**：账本仍由流水纯函数投影、流水软撤不物理删。`importJSON` 是「恢复」操作、整体替换 DB，属显式用户动作，不是运行时写路径；需确认导入后 void 标记原样保留（列入验收）。

### 问题 3：权限收敛

- **推荐配置 = 保持不变**：`capabilities/default.json` 维持 `["core:default"]`。因为不引插件、不用 Rust 命令、备份走 Web API，最小权限就是当前状态。这是最强的收敛答案：不加即是最优。
- **禁止项**：不得出现 `fs:allow-full-access*`、宽泛 `fs:scope: $HOME/**`、`shell:allow-open` 任意参数、放开的 `http` scope。
- **仅当问题 2 的 fallback 触发**才加插件与权限（需用户拍板，见待拍板项 D2）：

```jsonc
// capabilities/default.json（fallback，非本轮默认）
"permissions": [
  "core:default",
  "dialog:allow-save",
  "fs:allow-write-text-file",
  "fs:allow-read-text-file",
  { "identifier": "fs:scope", "allow": ["$DOWNLOAD/**"] }   // 只放下载目录，不碰 $HOME
]
```
  同时 `Cargo.toml` 加 `tauri-plugin-dialog = "2"`、`tauri-plugin-fs = "2"`，`main.rs` 链 `.plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_fs::init())`。

### 问题 4：工具链前置（如实写，不含糊）

**Windows 确切步骤：**

1. **WebView2 Runtime（Evergreen）**：必装前提，因为 `webviewInstallMode: skip`。多数 Win10/11 已随 Edge 内置，先验证；缺则从 Microsoft 下载 Evergreen Runtime 安装。
2. **Rust 工具链**：装 rustup → stable。Windows 默认 host triple `x86_64-pc-windows-msvc` 需要 MSVC 链接器（Visual Studio Build Tools 2022 勾「Desktop development with C++」）；或改用 `x86_64-pc-windows-gnu`。装完 `rustc -V` / `cargo -V` 验证。
3. **Node / pnpm（仅 CLI 与打包需要）**：纯 `cargo build --release --features custom-protocol` 不需要 npm；`cargo tauri dev/build` 与 MSI/NSIS 打包需要 `@tauri-apps/cli`（npm 全局或 pnpm dlx），故 Node+pnpm 需要在位。pnpm 实际状态**需实测**（见 1.2 坑 4）。

**命令矩阵：**

| 目的 | 命令 | 前置 |
|---|---|---|
| 编译校验（不出包） | `cargo check`（src-tauri 目录） | rustup stable + MSVC |
| 开发启动 | `cargo tauri dev`（需 CLI）或 `cargo run`（走 devUrl/dev server） | + WebView2 + CLI |
| 生产 exe | `cargo build --release --features custom-protocol` | rust + MSVC |
| 安装包 | `cargo tauri build` | + CLI + WiX/NSIS（MSI/NSIS 目标） |

**授权边界：**

| 角色 | 可做 |
|---|---|
| 交付总监 / 团队 | 写文档、改配置与源码、跑只读检查（`node --check`、`gates-local.mjs`、静态核对） |
| **必须用户明确授权** | 安装 rustup / MSVC Build Tools / WebView2（系统级变更）；任何 `cargo build` / `cargo tauri build`（构建）；打包、签名、发版、推送（长期规则） |

**常见失败与降级判断：**

| 现象 | 判定 | 降级 |
|---|---|---|
| 装了工具链没装 WebView2 | build 成功、启动白屏或报「WebView2 Runtime not found」 | 装 Evergreen Runtime；MVP 先保持 `skip` 并把前提写进入口说明；后续再评估 `downloadBootstrapper` |
| 装了 rust 但网络受限（crates.io ECONNRESET / EALLOWREMOTE） | `cargo fetch` 失败，非代码问题 | 配 crates.io 镜像或离线 vendor；参照既往 npm ECONNRESET 教训不盲目重试；首次 `cargo fetch` 拉 Tauri 依赖是重网络步骤，**需实测** |
| MSVC 链接器缺失 | `link.exe not found` | 装 VS Build Tools Desktop C++ 或切 gnu triple |

### 问题 5：与现有八端 / 云端的关系（隔离口径）

- 本地桌面端 = 单机 app/ 的分发外壳，数据只在本地 WebView2 localStorage。
- **本轮明确不接**：platform server、WorkBuddy Cloud、`web-teacher` / `web-parent` / 小程序；不引入 `orgId`、自签 JWT、`X-WorkBuddy-Token`、双头身份契约、角色切换、离线 outbox。
- 账本内核用 app/ 自己的 `store.js`，不 import `@hhf/core`（那是 platform monorepo 的纯函数内核，属云端八端链路）。这条隔离刻意保留，避免把云端复杂度带进单机壳。
- `frontendDist` 从 `web-teacher/dist` 改走 `app/` 后，web-teacher 端本身不动，云端路径完整保留；将来若要做「云桌面端」另立 ADR，不与本轮混同。

### 问题 6：数据边界与备份

- 数据边界：仅本地 WebView2 存储的两个 key（`hhf_kindergarten_v2`、`hhf_media_v2`）；无服务端、无云盘、无跨设备同步。
- 备份路径：复用设置页「导出 / 导入 JSON」（含照片 `__media` 内联）；导出到默认下载目录、导入走系统文件对话框。不新建任何备份模块、不引入 fs 插件（见问题 2/3）。
- 约束：导出/导入不得改动账本语义；导入是显式恢复操作，需保留 void 留痕（列入验收 V-06）。

### 问题 7：验收口径（分两层）

**A 层——无 rustc 也能本地先验（现在就能跑）：**

| 编号 | 检查 | 命令 / 方法 | 期望 |
|---|---|---|---|
| V-A1 | JS 语法 | `node --check app/assets/*.js` | 全通过 |
| V-A2 | 静态门禁 | `node platform/scripts/gates-local.mjs --root F:/0Project/幼儿积分` | 7/7 PASS，exit 0 |
| V-A3 | 图标/网格/emoji | 门禁 C3/C4/C5（Remix 单库、无 emoji/紫粉渐变、8px 网格） | 通过；桌面壳嵌入 app/，门禁结果继承 |
| V-A4 | 账本不变量 | 既有 `_probe_*.mjs` / 单机探针，核对余额投影、void 软撤 | 通过 |
| V-A5 | 路由静态核对 | grep `location.hash` / `hashchange` / `#/classroom` / `#/parent` | 齐备 |
| V-A6 | 配置静态核对 | frontendDist 路径解析实测、`devUrl: null`、capabilities 仅 core:default、云判定已加 | 符合本方案 |
| V-A7 | 大屏窗口静态核对 | grep `tauri.conf.json` 的 `window`：`fullscreen`/`maximized`、`minWidth`/`minHeight`、`productName`/`title` | 符合「大屏定位修订」第 1 条字段值 |
| V-A8 | 启动路由静态核对 | `window.url` 或 hash 注入点指向 `#/classroom`；浏览器 `index.html` 未被改默认路由 | 桌面直达大屏、浏览器仍教师端 |

**B 层——须工具链 + 用户授权后实测：**

| 编号 | 检查 | 方法 | 期望 |
|---|---|---|---|
| V-B1 | 编译 | `cargo check` → `cargo build --release --features custom-protocol` | exit 0 |
| V-B2 | 启动加载 | `cargo tauri dev` / 双击 exe | **直达 `#/classroom` 大屏展示模式、铺满屏幕**，非教师端登录、非 web-teacher 界面 |
| V-B3 | 路由遍历 | webview 内走 `#/classroom`、`#/parent`、教师端 PIN 1234 | 全可用、0 报错 |
| V-B4 | 离线与不接云 | 断网启动；核对无云登录入口、无 CDN 请求 | 纯本地流程 |
| V-B5 | 重启持久化 | 写数据→关应用→重开 | 数据保留，路径与 identifier 关联 |
| V-B6 | 备份往返 | 设置页导出 JSON→清空→导入 | 账本恢复、void 留痕保留、照片还原 |
| V-B7 | 体积/冷启动 | 安装包 ≤15MB、冷启动 ≤3s（桌面端预算） | 达标；未达标记入风险 |
| V-B8 | 启动直达大屏 | 连续 3 次冷启动计时到大屏界面可见 | 每次直达大屏、满屏、无教师登录闪现、无授权码闸拦路（按第 3 条结论） |
| V-B9 | 设备授权闸 | 按第 3 条选定方案，首次启动与 180 天过期两种态 | 首屏不被授权码阻断（推荐案）；过期不误锁大屏 |
| V-B10 | 互动模式儿童守卫 | 桌面大屏切互动模式，点花 / 签到 / 值日 | 点花只播报不加分（账本 0 变化），签到 / 值日不进账本，与浏览器版一致 |

---

## 2A. 大屏定位修订（用户新决策 2026-12-11，逐条结论）

> 本节只对「桌面 = 教室大屏程序」这一新定位做增量结论；Tauri 2 选型、frontendDist 直接嵌 app/、localStorage 双库、`core:default`、仅 Windows、不接云——全部零改动。

### 修订 1：窗口配置（点名字段与最终值）

`apps/desktop/tauri/tauri.conf.json` 的 `app.windows[0]` 改大屏口径，给出明确值：

```jsonc
"windows": [{
  "label": "main",
  "title": "拾光 · 教室大屏",
  "width": 1920,
  "height": 1080,
  "fullscreen": true,          // 默认铺满整屏（用户要的「直接进大屏」）
  "maximized": false,          // 与 fullscreen 二选一，避免语义冲突
  "minWidth": 1280,            // 见下方取舍
  "minHeight": 720,
  "resizable": true,
  "center": true
}]
```

- **`fullscreen: true`（推荐） vs `maximized: true`（备选）**：用户原话「默认铺满屏幕」→ 推荐 fullscreen 真全屏（含任务栏隐藏，一体机展示最干净）。代价：全屏下退出/切窗口需 Alt+F4 或 Esc，教师端入口要靠应用内 UI（见修订 3）。若现场需要保留任务栏/多任务，改 `fullscreen:false` + `maximized:true`，其余不变。两者不可同 true。**webview 启动后 fullscreen 真正生效需实测**（Tauri 2 Windows + 多显示器场景）。
- **`minWidth: 1280 / minHeight: 720`（推荐）**：从原 960×640 上调到 720p 底线。理由：大屏内容按 1920×1080 设计，窗口被压到 960×640 会破坏横屏布局；1280×720 是「够用又不至于锁死」的下限。代价：小屏设备上无法缩小窗口。备选：设 `minWidth:1920/minHeight:1080` 完全锁死（一体机专用机可考虑），但会牺牲调试便利。
- **`resizable: true` 保留**：全屏态下该值不生效，退出全屏后仍可调整，便于调试；无需改 false。
- **`productName` / `title`**：由旧骨架的「红花树·教师桌面端」「红花树 · 教师端」改为「拾光 · 教室大屏」（品牌名为用户已拍板的「拾光」；「红花树」仅作功能名保留，不作为产品展示名）——不影响 identifier、不影响 localStorage 归属（`identifier` 保持 `com.hhf.redflower.desktop`，否则数据隔离断裂，见问题 2）。

### 修订 2：启动直达 `#/classroom` 的实现路径

**三种做法：**

| 做法 | 落点 | 代价 | 结论 |
|---|---|---|---|
| A. 改 app/index.html 默认 hash | `app/index.html` 注入默认 `location.hash='#/classroom'` | 直接改浏览器单机版入口，会污染三端默认行为——双击 index.html 也进大屏 | **否决**（违反「浏览器单机版零影响」） |
| B. Tauri 启动时导航（窗口 `url` 带 hash） | `app.windows[0].url = "index.html#/classroom"`（或 prod 自定义协议下相对路径带 fragment） | 纯壳配置，不碰 app/ 任何文件；hash 是 fragment，roles.js `detectRole()` 在 `boot()` 时读取即进 classroom | **选定** |
| C. Rust 侧 `eval("location.hash='#/classroom'")` 导航 | `main.rs` setup 中 evaluate | 引入 Rust 代码 + `core:window:allow-eval` 权限，动 capabilities，破坏 core:default 收敛 | **否决**（超范围） |

**选定 B。理由**：`roles.js:15-20 detectRole()` 已支持从 `location.hash` 判定角色、`:22-28 boot()` 在加载时即 `start(detectRole())`， `:471-475` 的 `hashchange` 监听负责后续切换。因此只要窗口首屏 URL 带 `#/classroom`，无需改任何 app/ 源码即可直达教室端。

- **浏览器单机版零影响保证**：改动只在 `tauri.conf.json`，app/ 零改动；用户双击 `app/index.html` 时无 hash，`detectRole()` 仍返回 `teacher`，三端入口与默认口令流程原样。**验收 V-A8 静态核对 app/index.html 未被注入默认 hash。**
- **需实测**：Tauri 2 Windows 生产态自定义协议（`http://tauri.localhost` 类）下 `window.url` 带 fragment 能否正确解析为 `location.hash`；若 CLI 对 `url` 字段的 fragment 处理有差异，退路是做法 C 的最小化变体（仅 eval，需单独授权加权限）。dev 态 `devUrl: null` 内置服务同样需实测。

### 修订 3：教师端退后台入口 + 设备授权码处理

**教师端怎么进**：现有 `deviceGate()`（`roles.js:174-205`）与登录页已提供 `#/`（教师端）与 `#/classroom` 互相跳转的链接（`roles.js:122-123`、`:146-148`、`:192`），教师端仍需 PIN（`roles.js:99`、`:109-135`）。新定位下这些链接保留即为「后台入口」：大屏上通过右上角设备标签的「解除」或 URL 手动改 `#/` 进入教师端 PIN 登录。**本轮不改 roles.js 的入口链接与 PIN 逻辑**（改动它属 Phase 2 交互范畴，且会碰教师/教室端判定，非必要）。

**设备授权码首启处理（关键取舍）：**

| 方案 | 做法 | 代价 | 结论 |
|---|---|---|---|
| 桌面端本机信任、免授权码 | 首次启动自动写 `hhf_device` 本机信任标记（存放 localStorage），`deviceBound()` 直接通过 | 触碰 store.js `bindDevice/deviceBound`（`:778-804`）；需明确信任语义与过期策略；但首屏零阻断 | **推荐** |
| 保持一致仍需授权码 | 不动任何权限逻辑，首启弹 `deviceGate()` 要 6 位码（教师先在后台「设置→安全与设备」取码） | 与浏览器版行为一致、零权限改动；代价是双击首次进不去大屏，被授权码闸拦住，与「双击即进大屏」的用户诉求冲突 | 备选（若用户坚持与网页端完全一致） |

- **推荐「本机信任免授权码」的理由**：本机单机、无网络、无多设备接入，设备授权码原本防的是「未授权设备接入共享大屏」，在桌面壳场景该威胁不存在；强制授权码与用户「双击即进大屏」直接冲突。
- **是否触碰 roles.js 权限逻辑**：推荐案**不触碰 roles.js**——`roles.js:159-167` 的 `classroom()` 判定分支不动；改动落在 `store.js`（本机信任标记的生成与 `deviceBound()` 放行），属数据层信任初始化，不属角色权限判定。备选案则是 roles.js/store.js 全不动。两条路都不改 INVARIANTS 第 4/5 条（家长只读、口令 scope）。
- **信任标记的边界**：本机信任标记写入 localStorage，同样受备份导出/导入覆盖；需保证「导入备份后大屏仍可用」——列入验收 V-B9。授权码机制本身不删除、浏览器单机版仍照旧使用；仅桌面端首次启动不再被拦。此方案是否采纳属用户可选项，放在待拍板项 D5。
- **需实测**：`deviceBound()` 放行后 `classroom()` 后续 `buildTabs` → `ClassroomMode.attach()` 全流程正常；授权码过期逻辑（180 天）对桌面信任标记不误触发（V-B9）。

### 修订 4：互动模式儿童操作守卫（必须保留）

- 桌面大屏必须原样保留 `classroom-mode.js` 的守卫：互动模式点花只播报名字+朵数、不触发加分（capture 拦截 press 按下/抬起），签到只记考勤、值日只写 pending 排班、二者均不进账本。源码依据 `classroom-mode.js:284-298`；INVARIANTS 第 8 条（七类保教不进账本）。
- 本轮不改 classroom-mode.js 任何逻辑；列为验收 V-B10（桌面大屏实测），并要求与浏览器版探针结果一致。

---

## 3. 工具链清单（含授权边界）

| 工具 | 版本 | 本轮是否必须 | 谁装 / 授权 |
|---|---|---|---|
| WebView2 Runtime | Evergreen（最新） | 必须（skip 模式前提） | 用户授权安装；先查是否已随 Edge 内置 |
| Rust（rustup stable） | 装时最新 stable，host `x86_64-pc-windows-msvc` | 必须 | 用户授权安装（系统级） |
| VS Build Tools 2022 | Desktop development with C++（MSVC linker） | 必须（MSVC triple） | 用户授权安装 |
| Node + pnpm | Node 20+（实测 v22.23.4）、pnpm 9.15.4 | 仅 CLI/打包需要；状态需实测 | 若缺失，用户授权补装 |
| @tauri-apps/cli | 与 tauri 2 匹配 | 仅 `cargo tauri *` 与安装包需要；纯 cargo 路线可省 | 用户授权安装 |

> 构建/发版按用户长期规则需明确要求后才执行；本轮只落方案与后续源码改动，不擅自安装、不编译、不打包、不发布。

---

## 4. 落地目录与文件改动清单

| 文件 | 改动 | 说明 |
|---|---|---|
| `platform/docs/DESKTOP-LOCAL-PLAN.md` | 新增（本文） | 本方案，版本 0.1.0 |
| `apps/desktop/tauri/tauri.conf.json` | 改 `build.frontendDist` → `webroot`（由 app/ 生成的干净网页目录）；**窗口改大屏口径**：`app.windows[0].title`→「拾光 · 教室大屏」、`width/height`→`1920/1080`、`fullscreen:true`、`maximized:false`、`minWidth/minHeight`→`1280/720`；顶层 `productName`→「拾光 · 教室大屏」；`security.csp` 对齐 V2 已发布配置 | 装载单机 app + 大屏口径 + 双击直达大屏（见第 2A 节修订 1/2）。`identifier` 保持不动。注：启动路由实践中发现窗口 `url` 带 hash 会导致资源加载不全，已改为默认加载 index.html 由 app 自身 hash 路由进入大屏 |
| `app/assets/cloud.js` | 加法改动 `canUseCloud()`：检测 Tauri 全局时返回 false | 关掉桌面端云能力，不改浏览器单机版；检测名需实测 |
| `app/assets/store.js`（条件改动） | 仅当采纳待拍板 D5「本机信任免授权码」：首次启动写 `hhf_device` 信任标记 + `deviceBound()` 放行 | 改数据层信任初始化，**不动 roles.js 权限判定**；浏览器单机版行为不变；不采纳则本文件不改 |
| `app/index.html` | **不改默认路由**（不加默认 hash），保证浏览器双击仍进教师端；CDN/cloud 脚本去除为可选加固 | 桌面直达靠 tauri.conf 的 `url` 带 hash，不靠改浏览器入口（见修订 2） |
| `apps/desktop/tauri/README.md`（建议新增） | 记录启动/编译命令、WebView2 前提、授权边界、教师端后台入口与退出方式 | 交接运维，避免下次再踩工具链坑 |
| `src-tauri/capabilities/default.json` | **不改**（保持 core:default） | 除非触发 fallback（待拍板 D2）；启动导航走配置、不走 eval，故不需要新权限 |
| `src-tauri/Cargo.toml` / `main.rs` / `build.rs` | **不改** | 骨架已正确；启动直达用窗口 url 配置实现，Rust 侧零改动 |
| `app/assets/roles.js` | **不改**（教师端入口链接与 PIN 逻辑原样，作为「后台入口」） | 大屏可经现有 `#/` 链接 + 教师 PIN 退到后台；改它属非必要交互变更 |
| `app/assets/classroom-mode.js` | **本轮不改**（视觉归 Phase 2 设计师，见第 8 节）；互动模式儿童守卫原样保留（V-B10） | 桌面壳装载交互不变；卡通视觉落点在展示 / 互动模式，设计稿另交付 |

> 明确不做（out-of-scope，杜绝范围蔓延）：不接云/不共享数据、不引入 orgId 与双头身份、不重写账本内核、不引入 SQLite/fs 插件（除非 fallback）、不引入自动更新与代码签名、不做多平台（仅 Windows）、不改 web-teacher/web-* /miniapp/server、不改 app/index.html 默认路由与 roles.js 权限逻辑、本轮不做卡通视觉设计（仅登记落点与边界，见第 8 节）。

---

## 5. 端到端验证（规格收尾——做到这条才算交付）

1. A 层 V-A1~V-A8 全绿（现在即可跑，含大屏窗口字段与启动路由静态核对）。
2. 用户授权装工具链 → V-B1 编译成功。
3. V-B2 / V-B8 连续冷启动确认**直达 `#/classroom` 大屏展示、铺满屏**，无教师登录闪现、无授权码闸拦路（按第 2A 节修订 2/3）；V-B3 三入口路由遍历 0 报错。
4. V-B9 设备授权闸按 D5 选定方案验首启与过期两态；V-B10 互动模式儿童守卫（点花不加分、签到/值日不进账本）与浏览器版一致。
5. V-B4 断网启动确认无云登录、无 CDN 请求；V-B5 重启数据保留。
6. V-B6 备份导出→清空→导入，账本与 void 留痕完整还原（导入后大屏仍可用）。
7. 以上全通过且门禁回归 0，才判本轮实现完成；暴露的问题沉淀回本方案（活规格：先改文档再改代码）。

---

## 6. 风险与待拍板项（每条带推荐项）

| 编号 | 事项 | 推荐项 | 代价 / 说明 |
|---|---|---|---|
| D1 | 云脚本处理方式 | **推荐**：cloud.js 加 Tauri 判定关云（单源、改 1 处）；不推荐桌面专用入口拷贝 | 改共享文件影响面小（加法、浏览器行为不变）；拷贝方案双源易漂移 |
| D2 | fs/dialog fallback | **推荐**：本轮不引插件，先实测 `<a download>`；被拦截再单独授权补插件 | 提前引插件=无收益的授权面扩大；但实测被拦截时需返工一次 |
| D3 | webviewInstallMode | **推荐**：MVP 保持 `skip` + 文档写明 WebView2 前提 | 省打包复杂度；代价是用户须自备运行时，白屏需靠文档兜 |
| D4 | CLI vs 纯 cargo | **推荐**：验收先用 `cargo build --release --features custom-protocol`（免 CLI）；要安装包再补 CLI | 分阶段降低前置；代价是 B 层 exe 验收先于安装包验收 |
| D5 | 桌面首启设备授权码 | **推荐**：本机信任免授权码——首次启动写 `hhf_device` 信任标记、store.js 放行，不动 roles.js 权限判定 | 双击即进大屏、贴合用户诉求；代价是桌面端授权闸被本机信任取代（单机无网无多设备，威胁不存在）。备选「仍需授权码」零权限改动但首屏被拦，与诉求冲突 |
| D6 | 全屏 vs 最大化 | **推荐**：`fullscreen:true` 真全屏（贴合「铺满屏幕」） | 全屏退出需 Alt+F4/应用内入口；备选 `maximized:true` 保留任务栏但不算真铺满。两者不可同 true |
| R1 | 云判定检测名/协议需实测 | 实测 `window.__TAURI_INTERNALS__` 与 `location.protocol`；不符则改用协议白名单判定 | 判错则云可能误激活，破坏「不接云」硬约束 |
| R2 | WebView2 localStorage 淘汰风险 | 依赖备份兜底，不换存储引擎 | 极端磁盘压力下可能丢数据；本规模可接受，属已知取舍 |
| R3 | 工具链网络受限 | 预算 `cargo fetch` 镜像/离线方案；不盲目重试 | 首次拉 Tauri 依赖较重，可能重演 npm ECONNRESET |

---

## 7. 知识库落地说明（可读性回执）

- 按 `spec-as-contract`：本文点名到具体文件与字段、显式列出 out-of-scope、钉死版本（Tauri 2 / pnpm 9.15.4 / identifier 0.1.0）、内嵌 6 个已知坑，并以第 5 节可执行端到端验证收尾——据此把本方案从「描述」升级为「可直接执行的契约」。
- 按 `desktop-app`：补入 WebView2 分发前提、包体 ≤15MB / 冷启动 ≤3s 预算、最小权限与「不做签名/自动更新」的 MVP 取舍。
- 按 `data-migration`：账本不改 schema、流水软撤不物理删、备份 JSON 是唯一恢复通道——沿用「不可逆变更先备份」纪律，本轮无迁移。
- 按 `mvp-stack`：桌面端推荐栈为 Tauri + 本地存储；本项目**不引入 SQLite**（沿用已验收的 localStorage 双库），避免在单机壳里重写账本内核，属有意的偏离。

---

## 8. 幼儿卡通视觉的落点与边界（Phase 2 设计登记）

> 用户新增需求「需要做适合幼儿看的卡通风格」，交付总监已弹卡锁定。本节**只登记落点、参考手法与边界**，不改变本文任何桌面壳技术选型结论（Tauri 2 + 直接嵌入 app/ 不变）。架构师本轮不设计视觉、不写 CSS、不定角色。

### 8.1 视觉作用范围（唯一落点）

- **落点**：`app/assets/classroom-mode.js` 的展示模式与互动模式，即 `#/classroom` 教室大屏端，横屏电视 / 一体机 1920×1080。**桌面程序已定位为教室大屏程序（见第 0 / 2A 节），双击直达此界面——因此本节落点不再是「壳内的一个入口」，而是桌面程序的主界面 / 默认首屏。**
- **不是**：教师操作界面（已退为后台入口）、家长端（`#/parent`）、网页四端、小程序端。这几端视觉本轮不动。
- **桌面壳职责**：只负责装载 app/（frontendDist / devUrl 按问题 1、窗口与启动路由按第 2A 节修订 1/2 落定），默认铺满全屏呈现本节落点。视觉改动全部在 `app/assets/` 前端层，**不触碰** `src-tauri/` 的 Rust 代码、`tauri.conf.json` 的装载 / 窗口 / 路由字段与 `capabilities`。
- **卡通视觉仍是 Phase 2 设计师产出范围**：本轮不改 `classroom-mode.js`、不写 CSS、不设计角色；桌面壳先以既有大屏 UI 交付，设计稿到位后再替换视觉层。

### 8.2 不可破的既有约束（卡通但不幼稚）

| 约束 | 口径 | 门禁 / 核对 |
|---|---|---|
| 配色 | 暖白红金主色，卡通但不幼稚；不因卡通化引入薄荷绿 / 珊瑚红等参考色 | C4 |
| 网格 | 8px 网格（间距 4 的倍数） | C5 |
| 图标 | Remix 单一 SVG sprite，禁混用 | C3 |
| emoji | 禁 emoji 作功能图标 | C4 |
| 渐变 | 禁紫粉渐变 | C4 |
| 语义 | 红花树手绘大树、「每朵花 = 一个孩子」语义不动 | 人工核对 |
| 维度 | 六类维度标签（助人 / 专注 / 自理 / 表达 / 运动 / 礼貌）不动 | 人工核对 |

### 8.3 参考手法（只取手法，不照搬）

- 来源：站酷 "Yay World! 儿童教育应用"（https://www.zcool.com.cn/work/ZNjY3MjM3NjQ=.html），截图由用户提供并核对。第二份《幼儿全过程跟踪分析》仅标题、无图且偏分析看板，**不作视觉参考**。
- 造型手法：动物角色头大身小、四肢圆短、豆豆眼、张嘴笑；纯色块填充 + 极简描边、圆润无棱角；角色以不同主色区分。
- 配色手法：暖底 + 大块舞台色 + 白色圆角卡片浮层 + 暖按钮色 + 手绘涂鸦波浪线点缀。
- 界面手法：大圆角近胶囊卡片带柔和投影、圆形角色头像横排、大色块舞台承载互动元素。
- 角色化手法：以拟人动物角色承载品格 / 维度，可映射本项目六类维度（助人 / 专注 / 自理 / 表达 / 运动 / 礼貌）。

### 8.4 取舍边界（明确不做）

- **不照搬**参考的具体角色与配色：项目配色以暖白红金为准，不是参考的薄荷绿 + 珊瑚红；角色由 Phase 2 设计师另定，不复用参考的诚实熊 / 温柔兔 / 无忧浣熊 / 谦虚刺猬。
- **按大屏重排**：落点是横屏 1920×1080 教室大屏，不是手机竖屏；不套参考的手机界面结构。既有横屏满班降档、窄屏适配逻辑不回退。
- **不动账本与规则**：红花树手绘大树、「每朵花 = 一个孩子」语义、六类维度标签、互动模式点花只读守卫、签到 / 值日不进账本等逻辑均不改。
- **产出归属**：本节是 Phase 2 设计师的产出范围。架构师本轮只登记落点、参考手法与边界；**不写 CSS、不设计具体角色**、不指定色值。设计稿交付时须回归 8.2 约束与全局 INVARIANTS 第 13/14 条（Remix 单图标库禁 emoji、8px 网格）。
