# 幼儿积分 · 长期记忆

## 产品命名（2026-12-11 用户拍板）
- 主品牌「拾光」；教师端「拾光 · 班级工作台」、家长端「拾光 · 成长足迹」、教室大屏「拾光」。
- 命名不围绕「红花树」视觉意象，取"拾起每一次被肯定的光"之意，对齐"不做排行榜/每个孩子都被看见"。
- 品牌展示位仅 4 处：`app/index.html` title、`app/assets/roles.js` 三端登录/授权门 h1（114/178/308/326）、`app/assets/cloud-ui.js` 云端登录 h1、应用 marker 与 `.workbuddy/applications.yaml` 显示名。已全部改完。
- 「小红花/大红花/红花树首页」是业务术语与功能名，不是品牌名，禁止在改名时替换。

## 交付形态
- `app/index.html` 双击即用的单机网页（file:// 运行，localStorage 持久化，无构建、无外部依赖）；`app/assets/` 下为分模块 JS 与样式。
- `红花积分系统-设计稿.html` 是最初的设计稿（教师端 5 屏 + 家长端 2 屏），v1.0 起改为直接做可运行项目，设计稿仅作视觉参考。
- 首页为「红花树」：手绘 SVG 大树，每朵花=一个孩子（头像首字+名字+朵数），大红花用金色花苞角标，请假灰花。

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
