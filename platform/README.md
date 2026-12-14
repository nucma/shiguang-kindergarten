# 幼儿积分多端化 · platform

pnpm monorepo 骨架（Phase 3）。现有 `app/` 单机工程保持不动，作为迁移源。

> 当前状态：**骨架已落地，未构建、未发布、未推送**。本轮只写代码与文档，不含任何安装依赖、编译、打包、发版动作。
> 用户长期规则：构建、发版、推送需明确要求后才执行，不代做。

## 启动（三条命令）

前置：
- **Node >= 20**（本机 v22.23.4 已满足），包管理器 **pnpm 9.15.4**。
- **桌面端额外前置**：Rust 工具链（`rustup`）+ 系统 WebView2 运行时。本机 `rustc/cargo` 实测**未安装**，本次未安装、未编译。
- Tauri 2 **复用系统 WebView2，不自带 Chromium**，安装包 1–10MB、内存低；不需要随包安装浏览器内核。WebView2 运行时 Win10/11 多数已内置，缺失时需装 Evergreen Runtime。

```bash
# 1) 安装依赖（在 platform 目录）
cd F:/0Project/幼儿积分/platform && pnpm i

# 2) 启动网页教师端（Vite dev server，保持运行）
pnpm --filter @hhf/web-teacher dev

# 3) 启动桌面壳（另开终端；依赖第 2 步的 dev server 在跑）
cd F:/0Project/幼儿积分/platform/apps/desktop/tauri/src-tauri && cargo run
```

- 网页教师端浏览器打开 http://127.0.0.1:5173 。
- 桌面壳开发态窗口加载 `http://127.0.0.1:5173`；打包态加载 `apps/web-teacher/dist`（需先构建前端，本轮未构建）。
- 第 3 步仅当本机已装 Rust 工具链后可用；未装时命令会失败，这是预期行为，不是配置错误。

## 端清单（八端）

口径取自根 `SPEC.md` §0：小程序 3 + 网页 4 + 桌面 1。

| 端 | 目录 | 状态 |
|----|------|------|
| 网页-教师端 | `apps/web-teacher/` | 骨架已落（红花树列表，占位数据） |
| 网页-班级端 | `apps/web-class/` | 本轮未落目录 |
| 网页-管理端 | `apps/web-admin/` | 本轮未落目录 |
| 网页-家长端 | `apps/web-parent/` | 本轮未落目录 |
| 小程序-家长 / 教师 / 管理 | `apps/miniapp/`（Taro 3 分包） | 本轮未落目录 |
| 桌面端（Tauri 2） | `apps/desktop/tauri/` | 配置 + Rust 壳骨架已落，未编译 |

## 目录

- `packages/core/src/` — `@hhf/core`：零 DOM、零 Storage、零网络纯函数；余额与大红花全部由流水投影。
- `apps/web-teacher/` — Vite + Vue 3 教师端；当前数据为「迁移前占位」，服务端接入后替换。
- `apps/desktop/tauri/tauri.conf.json` — Tauri 2 配置：窗口（label `main`）、devUrl、frontendDist、`webviewInstallMode: skip`（不随包安装 WebView2）。
- `apps/desktop/tauri/src-tauri/` — Rust 壳：`Cargo.toml`（Tauri 2 依赖，版本 0.1.0）、`build.rs`（`config_path` 指向上一级 conf）、`src/main.rs`（最小启动，`generate_context!("../tauri.conf.json")`）、`capabilities/default.json`（最小权限，仅 `core:default`）。
- `server/`、`tests/` — 后端与测试（后端成员负责）。
- `docs/`、`scripts/gates-local.mjs` — 文档契约与本地门禁（架构师成员负责）。
- `evidence/恢复演练.md` — 备份恢复演练模板（未演练，留空待真实填写）。

## 本地验证（不构建、不发版）

```bash
cd F:/0Project/幼儿积分/platform

# core 纯函数单测：用 Node 原生 test runner 直接跑 TS，无需安装依赖或构建
node --experimental-strip-types packages/core/src/visibility.test.ts

# 本地门禁（脚本由架构师成员落地；落地前该命令不可用）
node scripts/gates-local.mjs
```

- 单测走 `node:test` + `node:assert/strict`，依赖 Node >= 22 的 `--experimental-strip-types`（本机 v22.23.4 满足）。
- 门禁脚本尚未在本轮交付范围内；若报「找不到文件」，属预期，待架构师成员补齐后再跑。

## 契约

- 角色四级：`parent 0 / teacher 1 / principal 2 / sysAdmin 3`；不设独立班主任身份。
- `pin:readonly` 是令牌 scope，不是成员角色；口令会话不可切换身份。
- 流水只追加 + 软撤；余额、大红花、进度永不落库缓存。
- 图标只用本地 Remix Icon sprite，禁 emoji 作功能图标；间距全部 4 的倍数。

## 数据与恢复

- RPO ≤ 5 分钟、RTO ≤ 1 小时（草案，**待业务方书面确认**，见根 `SPEC.md` §4.4）。
- 备份范围六类：数据库 / 对象存储 / 配置 / 密钥 / 定时任务 / 第三方流水。
- 恢复演练模板见 `evidence/恢复演练.md`；**尚未做过真实演练，不得视为已有可恢复备份**。

## 未决 / 风险

- 本机无 Rust 工具链：桌面壳源码未编译验证，首次 `cargo run` 可能因工具链或 WebView2 缺失而失败。
- 桌面壳 permissions 仅 `core:default`；后续如需文件/对话框等原生能力，须按最小权限逐项增补并在 capabilities 显式声明。
- 前端 dist 未构建，桌面壳打包态暂时无法验证。
