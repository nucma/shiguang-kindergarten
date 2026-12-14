# 拾光 · Apple Design 落地契约

> 生成日期：2026-12-14 ｜ 设计师：颜好看 ｜ 输入：apple-design SKILL.md（emilkowalski/skills，17 节 + 速查表）
> 作用域：`F:/0Project/幼儿积分/app/assets/style.css`（全局单文件）+ `desktop-shell.js` 注入的 `#sg-shell`
> 性质：**可直接执行的设计契约**。给出确切 CSS 值与选择器范围，前端照抄即可；不改写业务代码。
> 前提：用户诉求「卡通但不幼稚、配色优雅、去 AI 感」；Apple 风的克制精确要服务这个调性，不是替代它。

---

## 0. 一句话结论

**Apple 风落到这个产品上 = 把"手绘的不确定"全部收进插画（树和花），把"界面框线"全部改成精确对称 + 单发丝 + 功能化半透明。**

- 变：**框线、材质、动效、字号字重、对比度**、外壳栏。
- 不变：**暖白纸底、花红与金、手绘 SVG 大树与花朵、快看世界体（仅展示位）、RemixIcon、单机零依赖**。
- 三轴刻度：`Variance=3`（对称、左对齐、无居中 Hero）／`Motion=3`（仅状态变化动效，无装饰动画）／`Density=6`（教师工作台信息密，教室大屏另算）。

---

## 1. 判据：Apple 的哪部分真的适用于本项目（先判这个，否则会照抄一堆无关的东西）

apple-design skill 的 §2–§11（直接操控、可打断、速度交接、动量投影、橡皮筋、手势并行识别）**全部基于"用户正在拖动某个东西"**。本项目全量 JS 检索结果：

- 唯一的 `press()`（`app.js:90-110`）是长按计时 + 8px  hysteresis，**没有 1:1 跟手追踪**；
- 转盘（`pages.js:505-517`）是一次性结果动画：`transform 3.2s cubic-bezier(.16,.86,.24,1)`，**不可拖拽**；
- 花朵是点击/长按，**不是 drag 对象**。

**结论：本项目没有任何 gesture-driven 表面 → §2–§11 不适用。不要引入 Motion/Framer Motion，不要写 rAF 弹簧。**
适用的只有：§1 Response、§7 Spatial consistency、§12 Materials & depth、§14 Reduced motion & a11y、§15 Typography、§16 Foundations、§17 Process。

这条判断本身就是最重要的成本控制：Apple 的"流体"在这里只落到**按下即反馈**和**材质层次**两件事上。

---

## 2. 框线（问题 1）

### 2.1 现状 → 目标

| 项 | 现状 | 目标 | 理由 |
|---|---|---|---|
| 大框 `--r` | `28px 10px 24px 14px / 15px 26px 11px 22px`（四角不对称） | `20px`（四角相等） | Apple 的精确 = 对称 + 连续曲率；不规则来自插画，不来自框 |
| 小控件 `--r-sm` | `15px 5px 13px 7px / 8px 14px 6px 13px` | `12px`（四角相等） | 标准控件 H36 → R12（按角色查表，见 §2.3） |
| 双线错位描边 | `--shadow` 第一层 `1px 2px 0 rgba(180,150,130,.16)` + `border:1px` | **删除该层**；浮起面只用阴影、平面面只用 0.5px 发丝，永不叠加 | `radius-elevation.md §三`：中性描边 + 高度阴影 = 双线，明令禁止 |
| 线色 | `--line:#E9E1D6`（1px 实线） | `--hairline: rgba(46,40,34,.08)`（0.5px） | Apple 的发丝线是"光缝"，不是画出来的边框 |

### 2.2 新 token（贴进 `:root`，替换旧的 `--r`/`--r-sm`/`--shadow`）

```css
:root {
  /* —— 圆角：六档，按角色取，四角恒等 —— */
  --radius-xs:    4px;   /* H<20 键帽/行内码 */
  --radius-sm:    8px;   /* H20–28 紧凑按钮、分段内段 */
  --radius-md:   12px;   /* H32–40 按钮/输入/导航行 —— 默认控件 */
  --radius-lg:   16px;   /* 成组内容、大按钮 */
  --radius-xl:   20px;   /* 独立内容卡：panel/卡片/树舞台 */
  --radius-panel:28px;   /* 主容器表面：modal/gate */

  /* 兼容旧选择器名，值改为精确对称（一处改，全站生效） */
  --r:    var(--radius-xl);   /* 20px，替代不对称 8 值 */
  --r-sm: var(--radius-md);   /* 12px，替代不对称 8 值 */

  /* —— 高度：阴影自带发丝，不再配 border —— */
  --hairline: rgba(46,40,34,.08);
  --elev-1: 0 0 0 .5px var(--hairline), 0 1px 2px rgba(44,38,34,.05);
  --elev-2: 0 0 0 .5px var(--hairline), 0 4px 16px rgba(44,38,34,.08), 0 1px 3px rgba(44,38,34,.05);
  --elev-3: 0 0 0 .5px var(--hairline), 0 12px 40px rgba(44,38,34,.14), 0 4px 12px rgba(44,38,34,.06);
  --shadow:    var(--elev-2);   /* 旧引用不报错 */
  --shadow-lg: var(--elev-3);

  /* 连续圆角（Apple 签名）：渐进增强，不支持时对称 px 已达标 */
}
@supports (corner-shape: squircle) {
  .panel, .btn, .inp, .sel, .ta, .att-card, .duty-card, .grp, .gift-card,
  .modal, .gate, .give-bar, #sg-shell {
    corner-shape: squircle;
  }
}
```

### 2.3 选择器 → 圆角映射（照抄）

| 选择器 | 圆角 | 材质（与 §3 对齐） |
|---|---|---|
| `.panel` `.duty-card` `.grp` `.gift-card` `.att-card` `.picked` `.bgprev` `.icocell` | `var(--radius-xl)` = 20px | 平面：`.5px solid var(--hairline)`，**无阴影** |
| `.tree-stage` `.give-bar` | `var(--radius-xl)` = 20px | 树舞台平面；give-bar 浮起 |
| `.btn` `.inp` `.sel` `.ta` `.tagpick` `.nav-item` `.seg` `.sg-tab` `.sg-wb` `.mode-switch button` | `var(--radius-md)` = 12px | 平面：发丝描边；primary/gold 实色无描边 |
| `.btn.sm` | **仍 12px** | 变体共享同一圆角，不因变矮而降档 |
| `.seg button` | `var(--radius-sm)` = 8px | 分段控件内段 R8（`radius-elevation.md` 默认值） |
| `.chip` `.flower .nm` | `999px` + `corner-shape: round` | 明确胶囊；名字牌是产品自己的信息装置，保留 |
| `.av` `.flower .core` `.tree-legend i` | `50%` + `corner-shape: round` | 圆形必须同规则配 `corner-shape`，否则超椭圆引擎会"方中带圆" |
| `.modal` `.gate` | `var(--radius-panel)` = 28px | 浮起：`border:0` + `--elev-3` |
| `.toast` `.tree-meta` `.tree-legend` | `var(--radius-md)` = 12px | 浮起：`border:0` + `--elev-2` |
| `.coupon` | `12px` | 打印专用，虚线是业务语义，保留 |
| `.p-h` / `.modal .mh` 与卡片齐平 | **朝外两角 20px、内接缝方角** | 不要给头部单独四角全圆 |

> 关键禁令：hover / active / selected / focus **都不改变圆角**；不许出现 10/14/18/24px 这类孤立值。

---

## 3. 材质与层次（问题 2）

### 3.1 材质权重表（厚 → 薄）

| 表面 | backdrop-filter | 背景 | 第一层发丝 | 深度 | 为什么 |
|---|---|---|---|---|---|
| `#sg-shell` 桌面标题栏 | `blur(20px) saturate(180%)` | `rgba(255,252,248,.72)` | 阴影第一层亮白 | `--elev-1` 改亮边 | 内容在下方滚动 → 真正的浮动功能层 |
| `.ctabs` 教室端底栏 | `blur(20px) saturate(180%)` | `rgba(255,252,248,.78)` | 亮白 | `--elev-1` | 同上，toolbar 典型 translucent chrome |
| `.mask` 模态遮罩 | `blur(4px)` | `rgba(46,40,34,.32)` | 无 | 无 | dim to focus，把背景推后 |
| `.modal` 弹窗 | **无** | `var(--paper)` 实色 | 无 | `--elev-3` | **底下已有模糊 scrim，再叠半透明 = 双层浅透明，可读性崩塌** |
| `.tree-meta` / `.tree-legend` | **无**（见 3.3） | `var(--paper)` 实色 | 无 | `--elev-2` | 插画上方的信息牌；把色放在实色层，不是半透明前景 |
| `.give-bar` | **无** | `var(--paper)` 实色 | 无 | `--elev-3` | 操作表面，不是 chrome；避免同屏第三个 blur 区 |
| `.nav` 教师侧栏 | **无** | `var(--paper)` 实色 | 右侧 `.5px` 发丝 | 无 | 底下没有滚动内容，毛玻璃没有功能收益 → 不做装饰性玻璃 |
| `.btn` `.chip` `.seg` `.toast` | **无** | 实色 | 按 2.3 | 按 2.3 | 小控件用 lighter material 指"颜色浅"，不是 blur |

### 3.2 可直接贴的 CSS（替换现有对应规则）

```css
#sg-shell {
  /* 原 background: var(--paper); border-bottom: 1px solid var(--line) 全部删除 */
  background: rgba(255, 252, 248, .72);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  backdrop-filter: saturate(180%) blur(20px);
  border-bottom: 0;
  box-shadow: 0 .5px 0 rgba(255,255,255,.75), 0 1px 8px rgba(44,38,34,.06);
}
.ctabs {
  background: rgba(255, 252, 248, .78);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  backdrop-filter: saturate(180%) blur(20px);
  border-top: 0;
  box-shadow: 0 -.5px 0 rgba(255,255,255,.7), 0 -2px 12px rgba(44,38,34,.06);
}
.mask {
  background: rgba(46,40,34,.32);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
}
.modal {
  background: var(--paper); border: 0; border-radius: var(--radius-panel);
  box-shadow: var(--elev-3);
}
.tree-meta, .tree-legend, .give-bar {
  background: var(--paper); border: 0; border-radius: var(--radius-md);
  box-shadow: var(--elev-2);
}
.give-bar { box-shadow: var(--elev-3); }
.nav { background: var(--paper); border-right: .5px solid var(--hairline); }
.panel, .duty-card, .grp, .gift-card, .att-card, .picked {
  border: .5px solid var(--hairline); border-radius: var(--radius-xl);
  box-shadow: none;
}
.btn, .inp, .sel, .ta, .tagpick, .nav-item, .sg-tab {
  border: .5px solid var(--hairline); border-radius: var(--radius-md);
  box-shadow: none;
}
/* 白底 sticky 头与内容相接处：渐变遮罩代替 1px 硬分割线（仅浮层实际压住内容处） */
.tree-stage::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 24px;
  background: linear-gradient(transparent, rgba(250,247,243,.6));
  pointer-events: none; z-index: 4;
}
```

### 3.3 硬约束：同视窗 blur 区 ≤ 2，且不嵌套

教师端红花树页原本会有 3 个 blur 区（shell + tree-meta + tree-legend）。**规则：shell 保留 blur，树上的两块信息牌改实色**。这也符合 skill §12 的 "vibrancy"：颜色与文字放在实色层上，不放半透明前景。
教室大屏：shell blur + ctabs blur = 2，合规（`show-mode` 下 ctabs 隐藏，则只剩 1）。

### 3.4 材质化入场（不是纯淡入）

`.modal` 入场同时动 `transform` 与 `opacity`；scrim 的 blur 从 0 → 4px。**不要给 `.modal` 自身加 blur 动画**（`backdrop-filter` 动画昂贵），只动 scrim。

---

## 4. 动效（问题 3）

### 4.1 结论先行

> **全部用 CSS transition 即可；0 处 rAF；0 个新依赖。** 理由见 §1——没有可拖拽表面，spring / velocity handoff / momentum projection 无处可用。

### 4.2 动效令牌

```css
:root {
  --dur-press:  100ms;  /* 按下即时反馈 */
  --dur-state:  150ms;  /* 状态确认：hover / 选中 / 焦点 */
  --dur-enter:  240ms;  /* 内容进入：树信息牌、kid-layer */
  --dur-modal:  300ms;  /* 跨层过渡：modal / scrim */
  --ease-out:   cubic-bezier(.22, 1, .36, 1);  /* 近似 damping 1.0 / response .3–.4，无回弹 */
  --ease-decel: cubic-bezier(.16, .86, .24, 1); /* 转盘一次性结果动画，保留现值 */
}
```

Apple spring 参数对照（写在这里供前端理解为什么 CSS 够用）：

| Apple 参数 | 适用 interaction | 本项目落点 |
|---|---|---|
| damping `1.0` / response `0.3–0.4` | Move / reposition | `--ease-out` + 240–300ms，无 overshoot |
| damping `~0.8` / response `0.3` | Drawer / sheet，且**手势带动量** | 本项目无 drawer 手势 → **不使用** |
| 速度交接 / 动量投影 | flick 之后 | 转盘是固定结果，非 flick → **不使用** |

### 4.3 按下即反馈（skill §1：respond on pointer-down，不是 release）

```css
.btn:active {
  transform: scale(.97);
  transition: transform var(--dur-press) ease-out;
}
.flower:active {
  transform: translate(-50%,-50%) scale(.94);   /* 必须保留 translate 基态，否则花朵跳位 */
  transition: transform var(--dur-press) ease-out, filter var(--dur-state) ease-out;
}
.kid-layer .kcell:active {
  transform: scale(.96);
  transition: transform var(--dur-press) ease-out;
}
.sg-tab:active, .sg-wb:active, .nav-item:active {
  transform: scale(.97);
  transition: transform var(--dur-press) ease-out;
}
/* hover / 选中只动颜色，不动 transform、不动圆角 */
.btn, .nav-item, .sg-tab, .sg-wb {
  transition: background-color var(--dur-state) ease-out,
              color var(--dur-state) ease-out,
              transform var(--dur-press) ease-out;
}
```

> `.btn:active { transform: translateY(1px) }` 与 `.flower:active { scale(.95) + .2s cubic-bezier(.34,1.4,.5,1) }` 删除——后者是带 overshoot 的回弹曲线，违反 damping 1.0 默认值。

### 4.4 入场 / 退场同路径（skill §7）

现状：`.modal` 用 `@keyframes up` 从下方 14px 进入，但关闭是瞬间移除 → 空间不连续。

```css
.modal  { animation: modal-in var(--dur-modal) var(--ease-out) both; }
.modal.closing { animation: modal-out 200ms var(--ease-out) both; }  /* 从下方进，也从下方出 */
@keyframes modal-in  { from { transform: translateY(14px) scale(.98); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes modal-out { from { transform: none; opacity: 1 } to { transform: translateY(14px) scale(.98); opacity: 0 } }
```

`ui.js::closeModal()` 需加一个 200ms 的 `.closing` 类再移除节点（这是一处必要的极小 JS 改动，交给前端；不改业务逻辑）。弹窗来源元素可用 `transform-origin` 锚定到触发按钮；桌面端居中模态可省略。

### 4.5 动效预算与例外登记

- 每屏同时运行的装饰性动画：**0 个**。所有动效必须由状态变化触发。
- **唯一保留的 overshoot**：`.merge-fx .big` 的大红花合成庆祝（`bloom 1s`）——这是"delight"装置，不是控件反馈，且一生一次。登记为例外，理由：孩子得到大红花是本产品的核心情绪时刻。
- `.flower.pick` 的 `.4s cubic-bezier(.34,1.5,.5,1)` 改为 `var(--dur-enter) var(--ease-out)`（去回弹）；`.flower.shake`、`.fsd-num.flash` 保留，但纳入 §6 降级。
- 转盘 `3.2s cubic-bezier(.16,.86,.24,1)` **保留不动**：一次性结果动画，结果确定，不是可打断手势。
- 禁止 `will-change` 常驻；只动 `transform` / `opacity` / `background-color`。

---

## 5. 字体（问题 4）

### 5.1 两条先决修正

1. **中文大标题不用负字距。** Apple §15 的 `-0.02em` 是为拉丁字母准备的；汉字几乎填满 em 框，负字距会黏字。→ 中文 tracking 恒为 `0`，负字距只加在拉丁/数字 span 上。
2. **中文行高反比于字号但下限更高。** 展示字 1.3–1.4，正文 1.65（UI）/ 1.75（长文），不用 Apple 拉丁的 1.05。

### 5.2 字号阶梯：现有 ~20 种 → 收敛到 5 档 + 1 功能例外

```css
:root {
  --fs-1: 12px;   --lh-1: 1.5;   /* caption  11 / 11.5 / 12 / 12.5 → 12 */
  --fs-2: 14px;   --lh-2: 1.65;  /* body     13 / 13.5 / 14 / 14.5 / 15 → 14 */
  --fs-3: 17px;   --lh-3: 1.45;  /* subhead  16 / 17 / 18 / 19 / 20 → 17 */
  --fs-4: 22px;   --lh-4: 1.34;  /* title    21 / 22 / 24 / 26 → 22 */
  --fs-5: 30px;   --lh-5: 1.28;  /* display  28 / 30 / 32 / 36 → 30 */
  --lh-prose: 1.75;              /* .gate-note 等长文 */
  --fs-timer: clamp(96px, 26vw, 380px);  /* 唯一功能例外：倒计时数字，装置不是文字 */
}
h1,h2,h3,h4 { font-weight: 500; letter-spacing: 0; }
body        { font-size: var(--fs-2); line-height: var(--lh-2); letter-spacing: 0; }
.phead h1   { font-size: var(--fs-4); line-height: var(--lh-4); }
.gate h1    { font-size: var(--fs-5); line-height: var(--lh-5); }
.phead .sub, .small, .muted { font-size: var(--fs-1); }
.latin-display { letter-spacing: -.02em; }   /* 仅拉丁展示字 */
.all-caps      { letter-spacing: .08em; }    /* ALL CAPS 必须 ≥.06em */
.fsd-num { font-size: var(--fs-timer); line-height: 1; letter-spacing: .02em; font-variant-numeric: tabular-nums; }
```

### 5.3 字重：功能界面 ≤ 500（`ui-judgment.md §一.3`）

| 位置 | 现状 | 目标 |
|---|---|---|
| `h1–h4` 全局 | 600 | **500** |
| `.nav-item.on` `.sg-tab.on` `.btn.primary` 等 | 600/700 | **500**，靠 `--red-text` 与底色做层级 |
| `.flower .nm i`（朵数） | 700 | **500** + `tabular-nums` + 深红文字 |
| `.sg-bname` 品牌字「拾光」 | 700 | **600，唯一登记例外**：品牌字标不是功能界面文字 |
| `.gate-logo` / 快看世界体展示位 | 600 | 保留 600（品牌展示位） |

层级靠"字号 + 色深 + 留白"建立，不靠加粗。`font-optical-sizing: auto` 在支持可变字体的环境开启。

### 5.4 字体栈（保留品牌声音，但不让它占据功能界面）

```css
--title: "KuaikanWorld", "PingFang SC", "HarmonyOS Sans SC", system-ui, sans-serif;
--sans:  -apple-system, "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", system-ui, sans-serif;
```

快看世界体**只保留在**：品牌字标、`.gate h1`、`.fsd-label/.fsd-num`、`.ph-c .n`（数字）。功能性小标题（`.p-h h3`、`.modal .mh h3`、`.nav-item`）改回 `--sans` + 500。理由：全站卡通字体会幼稚；收到展示位才是"卡通但不幼稚"。

> 不引入任何新字体文件；Apple §15 "default to platform system font" 在这里由 `--sans` 满足。

---

## 6. 无障碍（问题 5）

### 6.1 对比度：现状多数不达标，必须换值（实测，非估计）

| 用途 | 现状 | 现状比值 | 新值 | 新比值 |
|---|---|---|---|---|
| 正文 `--ink` / bg | `#2E2A26` / `#FAF7F3` | 13.33:1 ✓ | 不变 | 13.33:1 |
| 次文字 `--ink2` / bg | `#6B645C` | 5.46:1 ✓ | 不变 | 5.46:1 |
| 弱文字 `--ink3` / bg | `#A29A90` | **2.60:1 ✗** | `#756D65` | **4.76:1** |
| 弱文字 / paper | `#A29A90` / `#FFFCF8` | **2.72:1 ✗** | `#756D65` | **4.97:1** |
| 红文字 / paper | `#D0575A` | **3.95:1 ✗** | `#B23E42` | **5.61:1** |
| 红按钮白字 | `#FFF` / `#D0575A` | **4.04:1 ✗** | `#FFF` / `#B23E42` | **5.39:1** |
| 金文字 / paper | `#D9A441` | **2.20:1 ✗** | `#8A6415` | **5.25:1** |
| 金按钮白字 | `#FFF` / `#D9A441` | **2.25:1 ✗** | `var(--ink)` / `#D9A441` | **6.33:1** |
| 成功文字 / soft | `#6E9A72` / `#EDF4ED` | **2.87:1 ✗** | `#517352` | **4.78:1** |
| 警告文字 / soft | `#C98A3E` / `#FBF3E2` | **2.65:1 ✗** | `#90611A` | **4.86:1** |

新 token（**一处改，全站生效**）：

```css
:root {
  --ink3: #756D65;         /* 替换 #A29A90 —— dimmed 色不许直接用在文字上 */
  --red-d: #B23E42;        /* 替换 #D0575A —— 文字色与实色按钮 */
  --red-art: #D0575A;      /* 原值保留：仅 SVG 插画/装饰填充，不承载文字 */
  --red: #C97C7E;          /* 不变：品牌插画花红 */
  --gold-text: #8A6415;    /* 金作文字时用 */
  --gold: #D9A441;         /* 不变：品牌插画与填充 */
  --ok: #517352;           /* 替换 #6E9A72 */
  --warn: #90611A;         /* 替换 #C98A3E */
}
.btn.gold { color: var(--ink); }             /* 6.33:1，保住金按钮的视觉 */
.flower .big-badge { color: var(--ink); }    /* 金底改深字，不再白字 */
```

> 边界：红花树插画里的花红/金属于**内容色**，不算"每屏强调色"配额；强调色配额只统计 UI 控件（CTA、选中态、关键数字），≤2 处 / 屏。

### 6.2 三个降级规则（skill §14，可直接贴）

```css
/* A. 减少动态：用短交叉淡入替代位移/回弹，保留有助于理解的透明度与颜色 */
@media (prefers-reduced-motion: reduce) {
  .modal, .modal.closing {
    animation: fade-only 120ms ease-out both !important;
  }
  .toast { animation: fade-only 120ms ease-out both !important; }
  .flower, .flower.pick, .flower.shake {           /* 保留 translate 基态，不要 transform:none */
    animation: none !important;
    transition: background-color 120ms linear, filter 120ms linear !important;
  }
  .merge-fx, .merge-fx .big, .merge-fx .ring, .fsd-num.flash {
    animation: none !important;
  }
  .wheel-wrap svg {
    transition: opacity 120ms linear !important;   /* 结果仍呈现，只是不转 */
  }
  .ctabs, .kid-layer { transition: opacity 120ms linear !important; transform: none !important; }
  .btn:active, .flower:active, .kid-layer .kcell:active, .sg-tab:active {
    transform: none !important;                     /* 颜色反馈仍在 */
  }
}
@keyframes fade-only { from { opacity: 0 } to { opacity: 1 } }

/* B. 减少透明：半透明改实色，去掉 blur */
@media (prefers-reduced-transparency: reduce) {
  #sg-shell, .ctabs {
    background: var(--paper) !important;
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;
  }
  .mask {
    background: rgba(46,40,34,.52) !important;
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;
  }
  .tree-meta, .tree-legend { background: var(--paper) !important; }
}

/* C. 更高对比：近实底 + 明确描边 */
@media (prefers-contrast: more) {
  :root { --hairline: rgba(46,40,34,.28); --ink3: var(--ink2); --line: #8C8278; }
  .mask { background: rgba(46,40,34,.6); }
  .btn, .inp, .sel, .ta, .panel { border-width: 1px; }
}
```

### 6.3 焦点与触控

```css
:focus-visible { outline: 2px solid var(--red-text); outline-offset: 2px; }
.flower:focus-visible { outline-offset: 3px; }        /* 花瓣按钮，保持 translate 基态 */
/* 教室端触屏：指针粗时统一 44px；教师端精确指针保持 36/40 */
@media (pointer: coarse) {
  .btn { min-height: 44px; }
  .nav-item, .sg-tab { min-height: 44px; }
  .chip, .tagpick { min-height: 44px; }
}
```

弹窗打开时焦点移入 `.modal` 首个可聚焦元素，关闭后回到触发按钮；Esc 可关、点击遮罩可关、贴边不溢出、不被 `overflow` 裁剪（`ui.js` 的 `#modalRoot` 挂在 body 末尾，已满足 portal 要求，保持）。

---

## 7. 保留边界（问题 6）

| 类别 | 项目 | 决策 |
|---|---|---|
| **保留** | `--bg #FAF7F3` / `--paper #FFFCF8` 暖白纸底 | 不动。Apple 克制 ≠ 换纯白冷灰。点阵纸纹 `radial-gradient` 仅把透明度 `.09 → .045`，且不进卡片内部 |
| **保留** | 花红 `#C97C7E` / `#D0575A`、金 `#D9A441` | 不动（新增可访问文字变体，见 6.1）；插画用色零改动 |
| **保留** | 手绘 SVG 大树 + 花朵（`app.js` / `ui.js` 里的插画） | **完全不动**。这是品牌独特性与"delight"的来源，也是 Apple §16 说的"从产品本身取材" |
| **保留** | RemixIcon sprite（`icons-remix.js`） | 已锁定一套，零 emoji；不动 |
| **保留** | 快看世界体 | 收窄到展示位（见 5.4），不删除 |
| **保留** | 单文件 CSS + 零构建 + 零新依赖 | 不动 |
| **改变** | 框线 / 材质 / 动效 / 字号字重 / 对比度 / 外壳栏 | 按 §2–§6、§8 |
| **禁止** | 紫→粉渐变、渐变文字、发光、emoji 图标、eyebrow 小标签、嵌套卡片、彩色粗左边框 | 本项目原本为零命中，改版后仍必须为零 |
| **禁止** | 把树/花改成拟物、3D、毛玻璃卡片 | 插画是内容，不是界面材质 |
| **禁止** | 引入 dark 主题 | 本项目无深色模式；`prefers-contrast` 用近实底降级，不是换肤 |
| **禁止** | 因"Apple 风"删掉内容或功能 | 只改表达方式，不改业务 |

**去 AI 感自检**：遮住 logo 后能否认出？——能，因为暖白纸底 + 红花树插画 + 花的 SVG 造型只属于这个产品。若改完后只剩"干净的米白卡片"，说明洗过头了，回退。

---

## 8. 桌面外壳栏（问题 7）

**决定：跟着变，做轻量毛玻璃标题栏**——这是全窗口唯一"内容从下面滚过"的无条件位置，是 skill §12 最站得住脚的落点。

```css
#sg-shell {
  position: fixed; top: 0; left: 0; right: 0; height: 48px; z-index: 600;
  display: flex; align-items: center; gap: 24px; padding: 0 8px 0 16px;
  background: rgba(255, 252, 248, .72);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  backdrop-filter: saturate(180%) blur(20px);
  border-bottom: 0;
  box-shadow: 0 .5px 0 rgba(255,255,255,.75), 0 1px 8px rgba(44,38,34,.06);
  user-select: none;
}
.sg-tab.on { background: rgba(178,62,66,.10); color: var(--red-text); font-weight: 500; }
.sg-wb.close:hover { background: #B23E42; color: #fff; }   /* 5.39:1 */
```

- `data-tauri-drag-region` 与三个窗口按钮逻辑**不动**。
- `html.sg-desktop .cdevtag { top: 60px }` 保留（透过毛玻璃时设备标签仍在栏下方，避免压字）。
- `show-mode` 全屏时 shell 由 JS 隐藏（`fullscreenchange`），逻辑不动。
- 降级见 §6.2：`prefers-reduced-transparency` 下回实色 `--paper` + 发丝分割线。

---

## 9. 知识库规则引用（各取一条，写清出处）

1. **`references/50-design-systems/ui-judgment.md` §一.2（第 27–31 行）** —— "每个颜色都要在明暗两个主题下验；**dimmed 色永远不许直接用在文本上**，除非两套主题都验过。"
   → 落地：本项目无 dark 主题，按单主题实测；`--ink3 #A29A90` 在暖白上仅 2.60:1，直接判失败，改 `#756D65`（4.76:1）。§6.1 全表即这条规则的执行证据。

2. **`references/50-design-systems/radius-elevation.md` §三（第 87–101 行）** —— "浮起表面用阴影不用描边，平面表面用 0.5px 发丝描边不用阴影，**两者永远不叠加**；禁止中性描边配高度阴影（再加一条边框就是双线）。"
   → 落地：现状 `--shadow` 第一层 `1px 2px 0 rgba(180,150,130,.16)` + `.panel{border:1px}` 正是被禁的双线，删除该层并按 §2.3 拆成两类表面。

3. **`references/50-design-systems/design-tells.md` §三 规则二（第 106–117 行）+ §三之四 硬禁（第 191–198 行）** —— "每个视觉决定必须有一句理由，回答不出就是默认值"；eyebrow / emoji 图标 / 嵌套卡片 / 装饰渐变文字 / 彩色粗左边框为本团硬禁。
   → 落地：本契约每个数值都附理由（§2.1、§3.1、§4.5、§5.4、§7）；改版后硬禁仍为零命中。特别警惕"因为 Apple 这样"这类理由——不成立，必须回到"因为内容从下面滚过 / 因为 H36 → R12"。

4. **`references/50-design-systems/token-standard.md` §六（第 162–176 行）** —— "中性色 70–90%、强调色 5–10%、语义色 0–5%、效果色 <1%；**每屏强调色 ≤ 2 处**。"
   → 落地：新增 `--red-text` 只用于 CTA、选中态、关键数字；树上的花红插画归类为**内容色**不计配额（边界写死在 §6.1），否则会把品牌主体误判为超标而误删。

---

## 10. 落地顺序与验收

### 顺序（一步一处，便于回滚）
1. `:root` token 全量替换（圆角 / 阴影 / 对比度色 / 字号 / 时长）——**一处改，全站生效**。
2. 选择器圆角与阴影映射（§2.3）→ 去掉所有 `border-radius: var(--r)` 的不对称值引用残留。
3. 材质（§3.2）→ 确认同视窗 blur ≤ 2。
4. 动效（§4.3/4.4）→ 确认无 overshoot 残留（除登记例外）。
5. 字体（§5.2/5.3）→ 确认字重 ≤500（品牌字标除外）。
6. 无障碍三段媒体查询（§6.2）+ 焦点/触控（§6.3）。
7. 外壳栏（§8）。

### 验收探针（Edge headless + CDP）
```
getComputedStyle(document.querySelector('.panel')).borderRadius === '20px'
getComputedStyle(document.querySelector('.panel')).boxShadow 不含 '1px 2px 0'（双线已删）
getComputedStyle(document.querySelector('.btn')).borderRadius === '12px'
getComputedStyle(document.querySelector('#sg-shell')).backdropFilter 含 'blur(20px)'
模拟 :active → .btn transform matrix ≈ scale(.97)
弱文字对比度实测 ≥ 4.5:1（§6.1 全表复测）
1440×900 / 768 / 390 三档截图：无破角、无双线、树与花插画零改动
遍历全部路由与设置 tab，window.onerror 计数为 0
prefers-reduced-motion: reduce 下无 transform 动画；prefers-reduced-transparency 下 blur=none
```

### 交付判定
满足以上全部 = 通过。任何一条打回，按"改（保留识别度）"处理；若出现"遮住 logo 认不出是拾光" = 洗过头，按"重做（回退品牌表达）"处理。
