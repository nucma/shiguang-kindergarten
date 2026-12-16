# 幼儿积分 · 长期记忆

## 产品命名（2026-12-11 用户拍板）
- 主品牌「拾光」；教师端「拾光 · 班级工作台」、家长端「拾光 · 成长足迹」、教室大屏「拾光」。
- 命名不围绕「红花树」视觉意象，取"拾起每一次被肯定的光"之意，对齐"不做排行榜/每个孩子都被看见"。
- 品牌展示位仅 4 处：`app/index.html` title、`app/assets/roles.js` 三端登录/授权门 h1（114/178/308/326）、`app/assets/cloud-ui.js` 云端登录 h1、应用 marker 与 `.workbuddy/applications.yaml` 显示名。已全部改完。
- 「小红花/大红花/红花树首页」是业务术语与功能名，不是品牌名，禁止在改名时替换。

## 交付形态
- `app/index.html` 双击即用的单机网页（file:// 运行，localStorage 持久化，无构建、无外部依赖）；`app/assets/` 下为分模块 JS 与样式。
- `红花积分系统-设计稿.html` 是最初的设计稿（教师端 5 屏 + 家长端 2 屏），v1.0 起改为直接做可运行项目，设计稿仅作视觉参考。
- ~~首页为「红花树」~~（2026-12-15 已废止）：红花树从教师端与大屏**两端全删**。现教师端首页=「全班状态」22卡工作台；教室大屏默认=「幼儿视图」kidwall（22张大脸身份牌、状态全用图形、零文字依赖、不认字幼儿可看）；教师端看积分/给花走新「积分明细」页（路由 score）。历史 `#/tree` 兜底。旧 tree-* CSS 与 treeBg 字段仅作兼容保留。

## 核心规则（改动必须遵守）
- 单一原子单位：只存小红花整数，大红花=⌊n/10⌋ 的显示态，不是独立余额；兑换按小花扣款。
- 账本式记账：ledger 流水是唯一真相源，余额由流水汇总；加分/兑换/撤销各留一条记录。
- 只有撤销没有扣分，撤销留痕（voidedBy/voidedAt）；`batchId` 支持整批撤回。
- 不做排行榜；教师端做「连续 3 天未被肯定」零红花预警。
- 维度标签六类（助人/专注/自理/表达/运动/礼貌），期末按维度聚合生成评语素材。
- 分龄换算与日上限：小班 5 合 1、日上限 8；中班 8/6；大班 10/5。单班制（托/小/中/大四选一），设置切换即全局换参数。
- 原则：不是所有事都值得奖励，红花只给该夸的事（如随机选人/分组不给花，喝水满 5 杯才 +1）。

## 文件与实现
- `store.js`：账本、存储、迁移、LS 安全层；`ui.js` 通用组件；`pages.js`/`pages2.js` 各页面；`roles.js` 三端启动与权限；`icons-remix.js` 图标 sprite；`style.css` 全部样式。
- `tools/make_icons.py`：从 Remix Icon 4.5 提取 74 个图标生成 sprite（list → curl 下载 → build），支持设置页粘贴 SVG 覆盖。
- 数据模型：child / ledger / gift / redemption / config；主库 `sg_kindergarten_v2` 与图片库 `sg_media_v2` 分离（2026-12-13 由 hhf_ 改为 sg_，全部 localStorage 键名/identifier/exe 名已去 hhf）。
- 三端：教师端 PIN 登录（默认 1234，sessionStorage）；教室端 6 位授权码（FNV 哈希 seed+日期，绑定 180 天）；家长端孩子专属 6 位口令，全程只读。

## 踩过的坑
- 行尾符不一致：仓库里 `app/assets/app.js`、`pages.js` 是 **CRLF**，`style.css`、`pages2.js` 等是 **LF**。Python 改写前先数 CRLF/LF，按原样写回，否则整文件 diff。
- 内联 SVG 默认 300×150 会爆版，`.ic > svg` 必须约束宽高 100%。
- 第三方 iframe（预览面板）里 localStorage 被禁用会抛 SecurityError 刷屏：加 LS 安全层，连续 3 次才判禁用并降级内存存储，boot 时 recheck 回写；包装层内部必须用 `window.localStorage`，否则全局替换会无限递归。
- `?mode=` 参数在静态预览服务会被当路径 404，三端路由改 hash（`#/classroom`、`#/parent`），旧参数兼容。
- 转盘指针必须取自实际扇区（`avail.slice` 后的展示集），否则角度对不上人。
- 喝水满 8 杯发花后可反复刷：加 `todayWaterEntry`，退回时自动 void 那笔。
- 照片 base64 内联主库会双倍占配额并写满：照片独立媒体库，压缩（签到 160/q0.55、头像 160/q0.72、背景 900/q0.62），保留 3 天，用量 >92% 自动清签到照片。
- 存储禁用时整页跳转会丢数据，三端切换改为同页 `start(role)` SPA 化。
- 沙箱网络仅 jsdelivr/npmjs 可达。ImageGen/VideoGen 耗积分（图 5–10 分/张、视频 50–100 分/5s），**生成前必须先告知用户并等确认**；2026-12-16 倒计时生肖经用户授权用 ImageGen 生成 12 只（用户提供的十二生肖奔跑图作参考），共约 45–60 分。
- 全屏倒计时 = 跑道 + 十二生肖贴图（`app/assets/zodiac/*.png`，透明底统一朝右，高 300px）+ 选择条（localStorage `sg_zodiac_anim`）；贴图是静态的，跑动靠整体弹跳动画；两帧翻页（`sprite-*-B*.png`）用户觉得头抖已弃用，方案留在 `.workbuddy/tmp/xiaohonghua/zodiac-ai/`。

## 用户偏好与验收
- 用户为幼儿园教师：要卡通但不幼稚、配色优雅、去 AI 感；小元素用矢量 SVG，不用 emoji。
- 文案具体、少营销；每章注明「给不给花、为什么」的边界。
- 验收方式：页面探针遍历全部路由与设置 tab（window.onerror 计数为 0）+ Edge headless 截图核对。

## 未完成
- 设计稿第 09 节仍有 6 项规则细节待用户拍板（如一天加分上限、新学期清零口径），代码按默认值实现。
- 多设备/局域网共享未做，当前为单机单浏览器存储。

## 通知邮件视觉（2026-12-15 用户拍板：以后通知邮件都按此视觉）
- 用户原话：「以后就按照这个视觉ui发通知邮件」。指 12-15 推送通知的精美版 HTML 邮件视觉。
- **模板文件**：`.workbuddy/email-template.html`（带 {{占位符}}，以后替换即可；body_format=HTML 发送）。
- 视觉规格：暖白纸底 #F5F1EC / 卡片 #FFFDF9 圆角20 / 花红品牌头 #C97C7E（左"拾光"右通知类型）/ 主标题26px深墨 #2E2822 / 金色序号圆点 #D9A441 / 分隔线 #E8E0D6 / 链接深砖红 #B23E42 / 版本信息条浅米 #F9F5EF / 落款"拾光 · 拾起每一次被肯定的光"。字体 PingFang SC / Microsoft YaHei。
- 结构固定：品牌头 → 主标题+副标题 → 双栏信息卡 → 编号清单 → 键值表 → 版本信息条 → 落款。可按需增删区块，但视觉语言不变。
- 零 emoji；table + 内联样式（邮件客户端兼容，不用 flex/grid）；不用外部图片和 CDN。
- 已知收件人：2024169682@qq.com（用户称"2024那个QQ邮箱"）、admin@xiui.cc；发件用 QQ 邮箱连接器 2648273395@qq.com。

## 桌面安装包（Inno Setup，2026-12-16 定案）
- 脚本 `.workbuddy/installer/setup.iss`，中文语言包 `ChineseSimplified.isl`（从 issrc 官方下载），作者 **李晓静&陈虎飞**（2026-12-17 用户改，AppPublisher；不要联系方式）。产物 `installer/shiguang-setup-v1.1.exe` + 英文路径副本 `F:/sg-installer/`（v1.0 旧包仍在）；v1.1 包 9,694,545 字节，SHA-256 e787c90c1664783c95fced428bc09c3ec94f0810f83ebf6f30442818352ff40d（中文路径提权会触发 ShellExecEx 错误5，故输出用英文路径）。
- **权限定案**：用 `PrivilegesRequired=admin`，**不要** lowest+dialog。Inno 提权后默认就是「为所有用户安装」且不显示选择页（用户确认合理）；lowest+dialog 选"为所有用户"会二次提权报代码5。双击→UAC点是→装给所有用户。桌面/开始菜单快捷方式用 [Tasks] 勾选保留。
- 打包内容：exe + WebView2Loader.dll + app/网页版(单机网页)。

## 值日生周轮换规则（2026-12-16 用户拍板）
- 用户原话：「值日生是需要一周的值日，一周需要让所有的小朋友都分到值日。下一周则变换一下值日生的项目」。澄清：项目固定不变、换的是人/岗位；请假跳过不强制补；项目可自定义。
- **默认5项**：收小水杯(cup,小班起)、收毛巾(towel,小班起)、收发餐巾纸(napkin,小班起)、擦桌子(table,中班起)、扫地(sweep,大班起)。托班/小班不排擦桌子扫地（沿用 duty.grades 开放年级）。
- **算法**（pages.js autoRoster + helper）：目标周=weekKey起周一到周五；开放项=grades∩当前年级；请假者整周不排；FNV-1a(weekKey)+mulberry32 确定性洗牌优先序；逐格取"本周已排次数最少"一档→人人先轮1次，岗位富余才第2轮；跨周换岗读上周dutyLog建child→duty集合优先避开；status='done'格锁定不覆盖；只写本周5天。rosterStats() 统一口径供toast/表格提示。
- 大班22人×5项=25岗→22/22全覆盖；小班3项=15岗→15/22提示"7人下周优先"。老库normalize一次性迁移补cup(ui.seededDuties标记，用户删后不复活)。
- 验收证据 `.workbuddy/duty-evidence/`（result.json 17/17 + 4截图）。**未提交/未推送/未重编译exe**。

## 关于页与教室端免验证（2026-12-16 用户拍板）
- **关于页**（三端可进，教师端侧栏「管理」组 about 路由）：作者 **李晓静&陈虎飞**（2026-12-17 用户改，无联系方式）、版本 APP_VERSION='v1.1'（app.js 集中常量，侧栏/关于页共用；BUILD_DATE 2026-12-17）、检测更新（GitHub releases/latest→Gitee 兜底，8s超时，file:// CORS失败给友好提示+手动链接）、运行日志双Tab（操作日志+错误日志，store.js 独立键 sg_runlog_v2，各200条滚动，logOp/logError 埋点于给花/撤销/值日/签到/兑换等，清空二次确认）。证据 .workbuddy/about-evidence/（25/25）。
- **教室端免验证**：#/classroom 不再要6位授权码；首次无 `sg_classroom_class` 显示选班页（班级名+年级），确认后存本地标记进大屏；顶栏「切换班级」可改。假设：只改显示/年级口径，不做多班数据隔离。deviceGate/S.deviceBound 保留供教师端设置用。大屏仍只读。
- **喝水打卡独立**：从工具箱搬出成侧栏「班级」组独立导航项 water（A.pages.water），22人杯子墙+满8杯给花+防重+清空；工具箱只剩计时器。教室端 tools tab 文案「喝水」→「工具」（避免第二打卡入口）。
- **值日生命名**：显示文案统一改「班级值日」（导航+页面标题），数据字段 duties/dutyLog、路由 duty、store 函数不动。
- 证据 .workbuddy/water-duty-evidence/（15/15）。**以上全部未提交/未推送/未编译exe**。

## 融合 aron 视觉重构（2026-12-16，HEAD=b611ce8）
- aron 新提交11个：全站视觉token统一(style.css 2654→3176行)、签到页重构、飞花/给花局部更新、12张生肖PNG、生肖全屏倒计时。
- 我方未提交5功能(值日周轮换/关于页/教室端免验证/喝水独立/值日改名+黑圈修复)与 aron 大改撞车，stash→merge→pop 产生6文件9块冲突。以 aron 版为基底逐项补回我的功能；style.css 用 aron token版移植 .kw-mood(24px/大屏32px)等样式；版本统一 APP_VERSION=v1.0(去掉aron的App.VERSION=1.2.0双源)。
- **重要教训**：git 自动合并曾**静默丢掉整段值日实现(无冲突标记)**！以后合并后必须按功能锚点清单逐项扫描(water/about/autoRoster/kw-mood/sg_classroom_class/APP_VERSION...)，不能只看冲突标记。
- 验收 `.workbuddy/merge-evidence/result.json` 62/62(值日17+关于25+喝水15+视觉5)，黑圈未复发截图确认；dist 18文件sha256一致+12生肖PNG已复制+内联CSS重建。**仍未提交/未推送/未编译exe**；stash@{0} 保留未drop。

## 在线更新功能（2026-12-16 用户拍板）
- 关于页「检测更新」升级为「在线更新」：GitHub releases/latest 优先 → 失败/无资产兜 Gitee → 8s超时（双平台冗余，用户明确优先GitHub）。
- 发现新版后**自动发起下载**安装包：pickInstaller 从 release assets[] 找 .exe/.msi（优先.exe），URL 取 browser_download_url||html_url（Gitee兼容）；用临时 `<a download target=_blank rel=noopener>` click 交给浏览器默认下载目录；1500ms后移除节点。
- **安全红线**：绝不自动运行/安装exe、不写任意本地路径、不读原生下载完成事件；"下载成功"埋点语义=已提交浏览器，900ms后切 downloaded 态，文案用"已发起下载"避免误导。downloaded态提示"到下载目录双击安装、UAC点是、没自动下载请手动"+"重新下载"按钮。
- 状态机：checking/latest/new(含"暂未提供安装包"分支)/downloading/downloaded/download_error/error；new态刻意留500ms可见再自动下载。S.logOp埋点：发现新版/开始下载/已提交/失败/无资产。
- 现状：GitHub releases=0、Gitee端点404 → 真实环境走"发现新版但仓库未提供安装包"+手动链接（预期）；走全套上传v1.2 release资产后自动切真实下载。
- 证据 `.workbuddy/online-update-evidence/`（25/25）。dist pages2.js/style.css sha256一致、内联CSS重建。**未升版本/未提交/未推送/未编译exe/未传release**。

## 桌面版Rust后端在线更新（2026-12-16 用户选方案1）
- 用户问"为何不下载的update目录/系统缓存+直接启动安装"→ 解释浏览器沙箱限制 + 桌面Tauri壳可突破。拍板：下载到update目录+手动点安装、Rust后端下载方案1。
- **admin安装矛盾**：装到Program Files普通权限不可写，故 update_dir() 优先<exe目录>/update/、探针检测不可写则降级 `%LOCALAPPDATA%\拾光\update\`（LOCALAPPDATA缺失再temp）。
- Rust后端(`src-tauri/src/main.rs`) 5命令：`update_dir`/`download_update`(url+filename,域名白名单github.com|gitee.com且path在/nucma/shiguang-kindergarten下,filename basename+.exe/.msi,流式.part后rename,单例状态)/`download_status`({state,percent,path,error})/`install_update`(绝对路径+canonicalize必须在update目录内防穿越,spawn立即返回)/`open_update_dir`。Cargo.toml reqwest提直接依赖(0.13.5已在lock,native-tls),**零新增tauri插件、capabilities不动**。cargo check+build.sh全通过。
- 前端(pages2.js)：`isDesktop()`认__TAURI_INTERNALS__.invoke；桌面走tauriInvoke+400ms轮询download_status(3分钟超时、MutationObserver清理interval)；done显示真实path+「立即安装」「打开目录」双按钮，点安装才invoke install_update并提示UAC；网页版分支逐字不变(25/25回归)。updHTMLDesktop独立函数只在state.desktop时委托。
- **真机CDP联调**（新exe+CDP:9460）确认前后端契约：invoke存在、update_dir返回update路径、status结构完整、install拒绝越界路径、download拒绝白名单外域名——全PASS。
- 证据 `.workbuddy/tauri-update-evidence/`(后端cargo/build/降级验证) + `.workbuddy/desktop-update-evidence/`(桌面29/29+网页25/25)。**仍未提交/未推送/未重打安装包/未升版本(APP_VERSION仍v1.0)**。

## 融合 aron 兑换台/晨检改动（2026-12-16，HEAD=b1993a0）
- aron 推39提交：兑换台(撤销兑换原地更新/兑换券内联SVG+打印只打印券面/下拉错位截断修复/确认兑换二级弹窗)、晨检(卡片网格/一天一条/宽屏双列/虚线底边/单条靠左)、签到页重构、ui.js 237行、v1.3 redesign文档。未碰Rust侧。
- stash→merge→pop 3文件冲突(app.js/pages.js/style.css)。**根因诊断：app.js/pages.js 整文件冲突是行尾差异(aron CRLF vs 我stash LF)，归一化三方合并干净解决；style.css 是真块冲突(双方文末各追加一段)，保留双方拼接**。LF/CRLF 坑再次印证。
- **额外修复**：发现 dist 的 pages2.js/pages3.js/ui.js 是旧版(csel=0)，已 app→dist 同步，现共享JS/CSS sha256全一致。
- 全锚点42项(我28+aron14)全PASS；验收 `.workbuddy/merge-evidence2/result.json` 15/15，大屏截图确认无黑圈。stash@{0}/@{1} 保留未drop。仍未提交/推送/编译exe。

## v1.1 发布与侧栏精简（2026-12-17 用户拍板）
- **侧栏 3 组**（app.js App.nav）：班级日常(9: 全班状态/积分明细/每日签到/喝水打卡/班级值日/观察速记/随机选人/随机分组/班级工具箱) → 保育与红花(6: 晨检与体温/服药委托/缺勤追踪/在园动态/兑换台/班级数据) → 管理(3: 孩子名册/**关于拾光**/设置)，关于拾光紧邻在设置上方。删失效的交接班(`handover`)/物品代管(`danger`)；`tree` 兜底仍在（映射 score）。child/kidwall/careBoard 不进侧栏。
- **作者署名**：关于页与安装包 AppPublisher 均为「李晓静&陈虎飞」；删除联系行 mailto，全站不得出现 XIUI/admin@xiui.cc/mailto。setup.iss 仍为未跟踪文件（历史惯例）。
- **版本 v1.1**：APP_VERSION 唯一源（app.js），pages2 关于页兜底同改；改版本必须同步 `app/assets` → `dist/assets`（app.js、pages2.js）+ 重跑 build.sh + ISCC；dist/index.html 仅在 style.css 变化时重建内联。
- **走全套定义（本次执行）**：升版 → 静态校验+网页探针+桌面 exe CDP 探针 → commit → tag `v1.1` → push gitee+github main+tag → 双平台创建 Release 并传安装包 → 发通知邮件。
- **双平台 Release**：GitHub id 485151478（public，匿名 releases/latest=200 可用）；Gitee id 1464618（仓库仍 private，匿名 fallback 待公开后可用）。资产名统一 `shiguang-setup-v1.1.exe`，两份 sha256 与本地一致。
- **发布脚本/凭据**：GitHub 用 ~/.git-credentials 里的 `gho_` token（scopes gist,repo,workflow）走 curl REST + uploads.github.com；Gitee 用 ~/.workbuddy/mcp.json 的 Bearer token 走 api/v5 create-release + attach_files（multipart）。脚本在 `.workbuddy/release-v1.1-evidence/`（publish-github.py / publish-gitee.py），令牌不打印。
- **验收证据** `.workbuddy/release-v1.1-evidence/`：静态 16/16 + 网页探针 15/15 + 桌面 exe CDP 6/6；截图 01-overview-sidebar / 02-about / 03-about-390 / 04-classroom-pick / 01-desktop-about-v11。**注意**：build.sh 后 exe 在 `F:/0Project/.shiguang-target/release/`，要手动拷回 `platform/apps/desktop/tauri/release/` 再 ISCC。
- **通知邮件（v1.1 发布）**：已发（queued=true，Sent 已见）：发件 2648273395@qq.com，收件 2024169682@qq.com + admin@xiui.cc，抄送 admin@nucma.cn；主题「【拾光班级工作台】v1.1 正式发布 · 安装包已上传 Gitee + GitHub」。QQ 邮箱确认令牌有效期约 5 分钟，过期须重走两阶段确认。
