# 拾光 · 幼儿园班级工作台 — 长期记忆

## 定位与命名
- 主品牌「拾光」；教师端「拾光·班级工作台」、家长端「拾光·成长足迹」、教室大屏「拾光」。取「拾起每一次被肯定的光」，不做排行榜、每个孩子都被看见。
- **2026-12-17 方向调整（用户最新）**：班级大屏是主角，要直观显示幼儿状态/信息、可编辑幼儿信息、设置头像、调用摄像头拍照并自动居中裁剪；教师工作台转向后台/进阶设置/高级功能/进阶数据。
- 「小红花/大红花/红花树」是业务术语，改名时不得替换。

## 交付形态与版本
- `app/index.html` 单机网页（file:// + localStorage，无构建）；`app/assets/` 分模块 JS/CSS；桌面端 Tauri 壳 `platform/apps/desktop/tauri`，`dist/` 是 `app/` 的同步副本，两边必须一致。
- 版本 `APP_VERSION` 唯一源在 `app/assets/app.js`（现 v1.1 / BUILD_DATE 2026-12-17）。改版本须同步 `app/assets`→`dist/assets`（app.js、pages2.js）+ 重跑 build.sh + ISCC；`dist/index.html` 仅在 style.css 变化时重建内联 CSS。
- 安装包 `.workbuddy/installer/setup.iss`（未跟踪），作者「李晓静&陈虎飞」无联系方式；`PrivilegesRequired=admin`（UAC 后即为所有用户，不显示选择页），中文语言包 ChineseSimplified.isl；产物 `installer/shiguang-setup-v1.1.exe` + `F:/sg-installer/`，9,694,545 B，SHA256 e787c90c…2ff40d。桌面/开始菜单快捷方式用 [Tasks] 勾选。
- build.sh 后 exe 在 `F:/0Project/.shiguang-target/release/`，须手动拷回 `platform/apps/desktop/tauri/release/` 再 ISCC。
- v1.1 已全套发布：commit 4e09ca3 + 文档 e1b7e5b、tag v1.1、Gitee/GitHub main+tag 已推、双平台 Release（GH 485151478 public / Gitee 1464618 仍 private）、通知邮件已发。GitHub 用 `~/.git-credentials` gho_ token，Gitee 用 `~/.workbuddy/mcp.json` Bearer；脚本在 `.workbuddy/release-v1.1-evidence/`。

## 业务规则（改动必须遵守）
- 只存小红花整数，大红花=⌊n/10⌋ 显示态；ledger 流水唯一真相源；只有撤销无扣分（留 voidedBy/voidedAt），batchId 支持整批撤回。
- 不做排行榜；教师端做「连续3天未被肯定」零红花预警。
- 六维标签：助人/专注/自理/表达/运动/礼貌，期末聚合评语素材。
- 分龄换算与日上限：小班 5/8、中班 8/6、大班 10/5；单班制（托小中大四选一）。
- 红花只给该夸的事：随机选人/分组不给花，喝水满5杯才+1。
- 值日一周一轮、全员覆盖、下周换岗：默认 cup/towel/napkin/table(中班起)/sweep(大班起)，请假跳过、done 锁定；算法 autoRoster（FNV-1a+mulberry32），rosterStats 统一口径。显示文案「班级值日」。

## 关键实现
- `store.js` 账本/存储/迁移/LS安全层；`ui.js` 组件；`pages.js`+`pages2.js` 页面；`roles.js` 三端启动；`icons-remix.js` sprite（74图标）；`style.css` 全部样式。
- 数据模型 child/ledger/gift/redemption/config；主库 `sg_kindergarten_v2`、图片库 `sg_media_v2` 分离。
- 三端：教师 PIN 1234（sessionStorage）、教室端免验证（首次选班存 `sg_classroom_class`，顶栏切换，大屏只读）、家长端孩子6位口令只读。
- 大屏默认 kidwall 幼儿视图（22张大脸身份牌、状态全图形、零文字依赖、不认字也能看）；教师端首页「全班状态」22卡；积分/给花走 score 页；`#/tree` 历史兜底。
- 教师端侧栏3组18项：班级日常9 / 保育与红花6 / 管理3（孩子名册·关于拾光·设置），关于拾光紧邻设置上方。
- 关于页：作者署名、版本、在线更新（GitHub releases/latest 优先→Gitee 兜底，8s）、运行日志双Tab（`sg_runlog_v2` 各200条）。
- 在线更新网页版用 `<a download>` 提交浏览器下载（绝不自动运行/写路径）；桌面 Rust 5命令 update_dir/download_update/download_status/install_update/open_update_dir，下载到 `<exe>/update`，不可写降级 `%LOCALAPPDATA%\拾光\update`，白名单 github.com|gitee.com + path 校验 + canonicalize 防穿越。

## 踩过的坑
- 行尾符：**2026-12-21 实测 6 个目标文件全为 CRLF**（app/pages/pages2/store/style/classroom-mode），旧「style.css/pages2.js 是 LF」断言已废止。改写前一律读磁盘实测再按原样写回，不信记忆。Git 自动合并曾**静默丢整段值日实现**——合并后必须按功能锚点扫描。
- 内联 SVG 默认 300×150 会爆版，`.ic > svg` 约束 100%；Tauri CSP 剥离 inline style，颜色用 data-bg+CSSOM；缺 `.kw-mood` 会让生肖 SVG 撑成黑色大圆环（24px/大屏32px）。
- 第三方 iframe 里 localStorage 抛 SecurityError：LS 安全层连续3次才降级内存，内部用 `window.localStorage` 防递归。
- 路由用 hash（`#/classroom`、`#/parent`），`?mode=` 在静态服务会 404。
- 转盘指针取 `avail.slice` 后的展示集；喝水满8杯给花需 `todayWaterEntry` 防重；照片独立媒体库压缩（签到160/q0.55、头像160/q0.72、背景900/q0.62）保留3天、>92% 自动清。
- 沙箱仅 jsdelivr/npmjs 可达；ImageGen/VideoGen 耗积分，生成前须告知并等用户确认。

## 用户偏好与验收
- 幼儿园教师：卡通但不幼稚、配色优雅、去 AI 感；矢量 SVG 图标，零 emoji；文案具体少营销。
- 验收：页面探针遍历全部路由与设置 tab（window.onerror=0）+ Edge headless 截图核对；不拿「类型检查+单测通过」当验收。
- 通知邮件模板 `.workbuddy/email-template.html`（{{占位符}}）：暖白 #F5F1EC / 卡片 #FFFDF9 圆角20 / 花红品牌头 #C97C7E / 深墨 #2E2822 / 金圆点 #D9A441 / 深砖红链接 #B23E42 / 落款「拾光 · 拾起每一次被肯定的光」；table+内联样式、零外图。收件 2024169682@qq.com + admin@xiui.cc，发件 2648273395@qq.com。

## 未完成
- 设计稿第09节6项规则细节待拍板（如一天加分上限、新学期清零口径），代码按默认实现。
- 多设备/局域网共享未做，当前为单机单浏览器存储。
