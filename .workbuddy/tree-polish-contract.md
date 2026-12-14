# 拾光 · 红花树视觉精修契约（第 6 条：优化红花树的样式）

> 生成：2026-12-15 ｜ 设计师：颜好看 ｜ 性质：**只读研究产出，前端可直接照做的精修方案**
> 作用域：`app/assets/app.js`（`treeSVG()` 230–289、`App.pages.tree` 291–360）、`app/assets/ui.js`（`layoutFlowers()` 231–249、`warmRed()` 252–259、`flowerHTML()` 262–285）、`app/assets/style.css`（299–401、719–758、834–875）
> 上位契约：`.workbuddy/apple-design-contract.md`（本文件只精修**插画与插画周边**，不推翻其任何一条）

---

## 0. 一句话结论 + 三个最关键确切值

**结论：树不重画，只把「冷灰绿」整体往「暖春绿」推一个色相档，并把花朵尺寸从「按 viewBox 间隙当像素用」改为「按舞台实际宽度缩放」——拥挤的真正根因是尺寸算法，不是螺旋。**

三个最关键值（前端先落这三条，视觉问题解决 80%）：

1. **尺寸公式（22 人 / crowded 档）**：`sz = clamp(44, 88, lay.gap * (stageW / 1200) * 0.80)`，替换现在的 `clamp(48, 96, lay.gap * 1.02)`；`k` 从 **1.02 → 0.80**（1.02 意味着花比最小间距还大，必然重叠）。crowded 采样改为 `rx=CROWN.rx*0.80, ry=CROWN.ry*0.76, cy=CROWN.cy+22`。
2. **树冠主色**：基础圆 `#9DBE9C → #A6C38A`，高光圆 `#C3DABB → #D5E7B6`（色相 ~118° → ~85–91°，饱和度 18% → 20–31%，明度带不变）。远山 `#E6EBDF → #F0ECD6`、`#DCE7D5 → #DDE6C4`；草地 `#CFE0C6 → #D6E4B4`、`#C2D8B7 → #C7DCA0`。
3. **信息牌**：`.tree-meta` / `.tree-legend` 统一 `padding:16px`、`border-radius:var(--radius-md)`、`gap:8px`、`.tree-meta{min-width:184px}`；提示行内联 `margin-top:4px` 删除，交 CSS 管 `margin-top:8px`。名牌 crowded 态 `max-width:calc(var(--s)*1.2)`（原 2 倍）、`top:calc(50% + var(--s)*.28)`（原 .31）。

### 0.1 刻度继承（本方案不新造任何刻度，前端无需再问 px）

| 组 | 值 | 本方案用法 |
|---|---|---|
| 间距 | `4 / 8 / 12 / 16 / 24 / 32 / 48 / 72` | 信息牌 padding/gap 只用 16 与 8；4 仅用于紧凑名牌内边距（登记例外） |
| 字号 | `--fs-1:12 / --fs-2:14 / --fs-3:17 / --fs-4:22 / --fs-5:30` | 不新增中间字号；名牌即便拥挤也保持 12px，靠宽度与省略号控 |
| 圆角 | `4 / 8 / 12 / 16 / 20 / 28` | 信息牌 12，树舞台 20，名牌胶囊 999 |
| 容器宽 | 树舞台满宽（`.wide` 桌面 max-width 按上位契约），主左沿统一 | 所有信息牌以舞台左/右 16px 对齐，不与 `.wide` 打架 |

---

## 1. 树 SVG 精修（`app.js:230–289`）

### 1.0 方法说明（每个色值为什么更暖）

现状的「灰暗感」有明确物理原因：**绿不是绿得不够，而是绿得发蓝、且饱和度太低**。
- 树冠主圆 `#9DBE9C` = HSV(118°, 18%, 75%)（等价 HSL 118°/21%/68%）：R≈B，是中性偏蓝的鼠尾草绿（sage），低饱和 = 蒙灰。
- 远山 `#E6EBDF` HSV 饱和度只有 5%，几乎就是灰。灰 + 低饱和绿叠在一起 = "阴天感"。

> **度量口径（QA 复算必读）**：本文所有"饱和度 %"均为 **HSV 饱和度**（`max-min / max`，衡量"发灰程度"最直观），**不是 HSL 饱和度**；"明度带 %"为 **HSL 亮度 L**。用 HSL 复算饱和度会得到更大数值（如 `#D5E7B6` HSL-S=51%、HSV-S=21%），这不是错误——浅色在 HSL 下饱和度天然偏高。判定"更暖/不灰"请用 HSV。

精修规则（三条，逐色执行）：
1. **色相**：绿系从 118° 往 **82–95°（暖黄绿）** 推。春天新叶、绘本树冠都在这一段；不是荧光黄（那需要 sat>45%，我们不碰）。
2. **饱和度**：树冠 18% → **20–31%**；远山 5% → **11–15%**（只加一点点，远山必须后退不能抢戏）。明度带（顶亮底暗）原样保留，所以插画的体积感不变。
3. **暖棕与暖黄**：树干、木牌、太阳本来就暖，只做小幅「降蓝提黄」（每个通道 B 减 4–16），不动造型。

> 所有改动都是 `fill` / `stroke` 字符串替换。**任何 `d`、`cx/cy/r`、`viewBox`、`preserveAspectRatio="none"` 一个字符都不动。**

### 1.1 色值总表（现状 → 新值 → 理由，可直接替换）

**A. 天空组**

| 元素 | 位置 | 现状 | 新值 | 理由 |
|---|---|---|---|---|
| 太阳盘 | 234 行 circle | `#F6E2B8` | `#F9E3AB` | 蓝通道 184→171，从"米白太阳"变暖金日光；不提饱和，避免橙 |
| 太阳光芒 | 235 行 stroke | `#E9CE97` | `#ECCB86` | 同上，与盘保持同色温 |
| 云 | 239 行 fill | `#FFFFFF` | 保持 | 纯白是云的自然色，不是灰暗源；动它反而脏 |
| 飞鸟 | 244 行 stroke | `#B9AC9A` | `#AE9E89` | 略降明度让远景鸟不抢主树；仍是暖灰褐，不是冷灰 |

**B. 远山组（去灰暗的主战场）**

| 元素 | 行 | 现状 | 新值 | 理由 |
|---|---|---|---|---|
| 远山 1（远/浅） | 247 | `#E6EBDF` | `#F0ECD6` | 饱和 5%→11%，色相转到 49° 暖奶油绿；更亮更退后，"晨光里的远山" |
| 远山 2（近/深） | 248 | `#DCE7D5` | `#DDE6C4` | 饱和 8%→15%，绿味保留但转暖，比远山深 4.5% L，层次不变 |

**C. 草地组**

| 元素 | 行 | 现状 | 新值 | 理由 |
|---|---|---|---|---|
| 草地 1（远/浅） | 250 | `#CFE0C6` | `#D6E4B4` | HSV 99°/12% → 78°/21%，从灰绿变暖嫩绿，明度带基本不动 |
| 草地 2（近/深） | 251 | `#C2D8B7` | `#C7DCA0` | 81°/27%，比上一层深 5% L，前深后浅的绘本层次保留 |
| 草丛笔触 | 286 行 stroke | `#A8C09E` | `#AEC583` | 同色相族加深，草尖有"被太阳照到"的暖意 |
| 草地小花·粉 | 281 | `#E8C0C2` | `#EAB0AC` | 往暖珊瑚推，和花红同族（原偏冷粉） |
| 草地小花·米 | 282 | `#F0D6A8` | 保持 | 已是暖米黄 |
| 草地小花·绿 | 283 | `#DCE7D5` | `#DDE6C4` | 与远山 2 同步，整幅绿只有一个暖调 |

**D. 树干组（小幅提暖，不动结构）**

| 元素 | 行 | 现状 | 新值 | 理由 |
|---|---|---|---|---|
| 树干主 | 253 | `#B08669` | `#B58963` | B 105→99，变成"晒过太阳的木色" |
| 树枝 ×2 | 254–255 | `#A57C62` | `#A97D57` | 同上，与树干保持 6% 明度差 |
| 树干高光线 | 256 行 stroke | `#9C7360` | `#9A6F52` | 暖深棕，仍是半透明高光，不加粗 |

**E. 树冠组（核心；保持九圆叠压顺序不变）**

> 明度带严格保持：顶（78–81% L）> 侧（70–72%）> 底（62%）> 基础外圈（65%）。这样"上亮下暗"的绘本体积感不变，只是把灰绿换成暖绿。

| 圆 | 行 | 现状 | 新值 | 明度带 | 理由 |
|---|---|---|---|---|---|
| 基础大圆 r206 | 259 | `#9DBE9C` | `#A6C38A` | 65% | 外圈暖橄榄绿，作树冠轮廓；29% sat 给足"鲜活" |
| 左圆 r152 | 260 | `#A8C6A5` | `#B4CE9B` | 71% | 侧受光，暖一档 |
| 右圆 r156 | 261 | `#A8C6A5` | `#B4CE9B` | 71% | 与上对称（插画本身近对称，不改） |
| 上左 r120 | 262 | `#B7D0B1` | `#C4DAAE` | 77% | 顶部受光最亮区 |
| 上右 r124 | 263 | `#B7D0B1` | `#C4DAAE` | 77% | 同上 |
| 下圆 r140 | 264 | `#A3C0A0` | `#9FBB82` | 62% | 背光最深处，31% sat 压住不飘 |
| 高光左 r62 | 265 | `#C3DABB` op.85 | `#D5E7B6` op.85 | 81% | 暖奶油高光，透明度不动 |
| 高光右 r54 | 266 | `#C3DABB` op.8 | `#D5E7B6` op.8 | 81% | 同上 |
| 中调 r74 | 267 | `#B2CCAC` op.7 | `#BED4A0` op.7 | 73% | 过渡层，透明度不动 |
| 叶片点缀 | 270 | `#8FAE8F` op.5 | `#93B272` | 57% | 最深的暖绿点缀，op.5 保持克制 |
| 木牌底 | 277 | `#E8D6B8` | 保持 | — | 已暖；木牌文字 `#7A6A55` 是对照色，**绝不动** |
| 木牌描边 | 277 | `#C9AF89` | 保持 | — | 同上 |

> 新色都是 HSL 色相 **82–91°**、饱和 **20–31%**、明度 **62–81%**，是一族不是拼盘；遮住 logo 仍是同一棵九圆叠出来的手绘树。

### 1.2 可选光影层（最多 2 层，零新资源、零 filter）

在 `<svg>` 开标签后、太阳 `<g>` 之前插入一段 `<defs>`；然后**只把两个已有元素的 fill 换成渐变引用**，路径一个不动：

```html
'<defs>' +
  '<linearGradient id="gCrown" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#C4DAAE"/>' +      /* = 顶部亮圆色 */
    '<stop offset="1" stop-color="#9FBB82"/>' +      /* = 底部暗圆色 */
  '</linearGradient>' +
  '<linearGradient id="gGrass" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#D6E4B4"/>' +
    '<stop offset="1" stop-color="#C7DCA0"/>' +
  '</linearGradient>' +
'</defs>' +
```

- 259 行基础大圆：`fill="#A6C38A"` → `fill="url(#gCrown)"`（树冠整体自上而下的受光）
- 251 行近草地：`fill="#C7DCA0"` → `fill="url(#gGrass)"`（草地进深）

为什么安全：`preserveAspectRatio="none"` 下渐变随画面一起拉伸，是软光不是条纹；`linearGradient` 是零滤镜开销；不支持时退回同色 solid 也完全成立。
**如果前端想省事，可直接跳过本节，只用 §1.1 的 solid 值——效果仍然合格。**

### 1.3 造型零改动清单（红线，写进 code review）

`treeSVG()` 里所有 `d="…"`、`cx/cy/r`、`transform="rotate(...)"`、`viewBox="0 0 1200 660"`、`preserveAspectRatio="none"`、`opacity`、`<text>` 内容与 `font-family="serif"`：**全部逐字符不动**。木牌里的 `cn`（班级名）是动态内容，也不动。

---

## 2. 花朵排布与拥挤（`ui.js:231–249` + `app.js:311–325`）

### 2.1 黄金角螺旋：不改

`GA=2.399963229728653`（137.5°）、`r = sqrt((i+0.55)/n)`、相位 `+0.7`、按 y 排序——**全部保留**。
理由：黄金角是等面积均匀分布的数学最优，22 点在椭圆里没有比它更均匀的规则排法。拥挤跟螺旋无关，跟"把 viewBox 间隙当屏幕像素用"有关（下条）。

### 2.2 拥挤的四个真实根因（按影响排序）

1. **`app.js:313` `sz = clamp(48, 96, lay.gap * 1.02)`**：`lay.gap` 是 **viewBox 单位**（1200 宽坐标系），`sz` 是 **CSS 像素**。舞台实际渲染宽度通常 ~1000px（教师端有侧栏），缩放 ≈0.83；22 人时 gap≈93–98 viewBox → 实际间距 ~78–82px，而 `sz` 却取到 96px，还乘了 **1.02（比最小间距还大）** → 花瓣必然互相压。这是主因。
2. **名牌宽度 `max-width: calc(var(--s)*2)`（`style.css:360`）**：96px 花 → 名牌最宽 192px，是实际间距的 2.3 倍 → 名牌横着撞成一片。
3. **dense 采样区没给信息牌让位**：22 人时顶部花 y≈103 viewBox（舞台高 620 时约 97px），而左上/右上的信息牌底部约 120–130px → 角上的花被牌子压住。
4. **窄屏 `.40` 与桌面无缩放两套逻辑并存**：`--szm` 只在 <720px 生效，中间宽度（720–1200）完全没有缩放。

### 2.3 精确改法

**改 `app.js:311–315` 的尺寸计算**（保留 `n<=10` 放大、`n>=34` 缩小的分档意图，改成三档 + 舞台宽度缩放）：

```js
var n = kids.length || 1;
var dense = n >= 22;                        // crowded 档
// crowded 时把采样椭圆收小并下移 22 单位，给上方两块信息牌让出安全区
var lay = U.layoutFlowers(
  n, CROWN.cx,
  dense ? CROWN.cy + 22 : CROWN.cy,
  CROWN.rx * (dense ? 0.80 : 0.84),
  CROWN.ry * (dense ? 0.76 : 0.80)
);
// 三档：sparse<=10 / normal 11-21 / crowded>=22
var k   = n <= 10 ? 0.92 : (dense ? 0.80 : 0.86);
var lo  = n <= 10 ? 60   : (dense ? 44   : 48);
var hi  = n <= 10 ? 136  : (dense ? 88   : 112);
var sz  = Math.max(lo, Math.min(hi, lay.gap * k));
// 舞台实测宽度缩放：只缩不放，放大交给 show-mode 断点
// scale = stage.clientWidth / 1200（见 2.5 落地方式）
sz = Math.round(Math.max(lo, Math.min(hi, sz * scale)));
```

三档数值总表：

| 档 | 人数 | k | 下限 | 上限 | 采样系数 |
|---|---|---|---|---|---|
| sparse | ≤10 | 0.92 | 60px | 136px | 0.84 / 0.80 |
| normal | 11–21 | 0.86 | 48px | 112px | 0.84 / 0.80 |
| crowded | ≥22 | **0.80** | **44px** | **88px** | **0.80 / 0.76，cy+22** |

为什么 k<1：`lay.gap` 只是最近邻中心距；花瓣是圆，直径必须**明显小于**中心距才有"各自开着"的呼吸感。0.80 留 20% 空气；原 1.02 是负空气。

### 2.4 名牌（`-s` 是花朵直径）与 22 人不重叠

在 `style.css` 增加一条（放在 `.dense` 相关规则附近）：

```css
.tree-stage.dense .flower .nm {
  max-width: calc(var(--s) * 1.2);      /* 原 2 倍 → 1.2 倍，不再横撞邻花 */
  top: calc(50% + var(--s) * .28);      /* 原 .31，略回收，减少向下侵占 */
  padding: 1px 5px;                     /* 4px 内边距：名牌紧凑例外 */
  gap: 3px;
}
```

- 字号**仍用 `var(--fs-1)`=12px**，不新造 11px；靠 `max-width` + 现有 `text-overflow:ellipsis` 控宽，名字过长只省略、不撑破。
- `.nm i`（朵数）保持 `tabular-nums` + `border-left`，它是最该保留的可读信息。
- `show-mode` / `kids-mode` 的大屏名牌规则（727–732、838–850、867–870）**优先级更高，照旧生效**；本条只作用于教师普通视图，不冲突。

### 2.5 尺寸上下限与缩放策略（整页不滚动）

- **内部尺寸统一由 `--sz` / `--szm` 两个自定义属性提供**，所有断点都从它派生（现状已如此，不重构断点）。
- **落地方式（推荐 A，一次测量）**：`root.innerHTML = …` 之后、`bind` 之前测一次 `var stageW = $('#stage').clientWidth; var scale = Math.min(1, stageW / 1200);`，按 2.3 算出最终 `sz`（像素），然后**在 `#stage` 上**设两个属性：
  ```js
  stage.style.setProperty('--sz',  sz + 'px');
  stage.style.setProperty('--szm', sz + 'px');   // 关键：覆盖窄屏 .40 的二次缩放
  ```
  同时把 `ui.js:279` 里逐花内联的 `--sz:…px` **删掉**（保留 `--c`）。自定义属性可继承，`.flower` 从 stage 取值即可；这样桌面、窄屏、show-mode、kids-mode 四处派生规则读到的是同一个已经按舞台宽度缩放过的值，不会再出现"两套缩放逻辑"。
- **为什么不放大**：`scale` 用 `Math.min(1, stageW/1200)` 封顶为 1。大屏放大由既有断点负责（`show-mode` ×1.5、`kids-mode` ×1.4、crowded 大屏 clamp 72–112），职责分离，避免叠乘。
- **整页不滚动**：`.tree-stage` 的 `min-height:620px` / `calc(100vh - …)` 全部保留；本方案**只改花朵像素尺寸与采样中心**，不改任何舞台高度、`aspect-ratio` 或 `overflow`，因此不会产生新的滚动条。
- **触控下限**：crowded 下限 44px 看似小于 44px 目标，但 `.flower` 按钮的可点区域含下方名牌（总高 ≈ 1.4×s ≥ 62px），且 `@media (pointer:coarse)` 下由既有规则兜底，实际点击区达标。

---

## 3. 信息牌精修（`style.css:318–331`）

问题：12px padding 配 12px 字、行间用散落 `margin`、数值没对齐、图例提示行是 JS 内联 `margin-top:4px`——都读着"挤"。按 8px 网格、Apple 克制风重排（实色 + `--elev-2`，不加 blur、不加描边，与上位契约 §3.2/§3.3 一致）：

```css
.tree-meta {
  position:absolute; left:16px; top:16px; z-index:3;
  background:var(--paper); border:0; border-radius:var(--radius-md);
  padding:16px; min-width:184px;
  box-shadow:var(--elev-2);
  display:flex; flex-direction:column; gap:8px;   /* 用统一 gap 代替散落 margin */
}
.tree-meta .t {
  font-family:var(--sans);                        /* 班级名是功能信息，不用卡通展示字 */
  font-size:var(--fs-3); line-height:var(--lh-3); font-weight:500; color:var(--ink);
  margin-bottom:0;                                /* 原 4px 删除，交回 gap */
}
.tree-meta .l {
  font-size:var(--fs-1); line-height:var(--lh-1); color:var(--ink2);
  display:flex; align-items:baseline; justify-content:space-between; gap:16px;
}
.tree-meta .l b {
  color:var(--ink); font-weight:500; font-variant-numeric:tabular-nums; /* 数字对齐、读感稳 */
}
.tree-legend {
  position:absolute; right:16px; top:16px; z-index:3;
  display:flex; flex-direction:column; gap:8px;
  background:var(--paper); border:0; border-radius:var(--radius-md);
  padding:16px; font-size:var(--fs-1); line-height:var(--lh-1);
  color:var(--ink2); box-shadow:var(--elev-2);
}
.tree-legend span { display:flex; align-items:center; gap:8px; }
.tree-legend i   { width:12px; height:12px; border-radius:50%; flex:none; }
.tree-legend span:last-child {
  color:var(--ink3); margin-top:8px;   /* 原 JS 内联 4px → CSS 8px，进 8px 网格 */
}
```

**配套一处极小 JS 改动**（不改业务）：`app.js:346` 的 `<span style="color:var(--ink3);margin-top:4px">` → 去掉 inline `style`，颜色与间距交上面 CSS 管（`.tree-legend span:last-child`）。否则内联 4px 会盖掉 CSS 的 8px。

**大字断点仍生效、无需改**：`show-mode` 的 `padding:16px 24px / min-width:248px`、`.t 24px`、`.l 17px/gap24px`（720–721 行）与 ≥1400 的 `.t 28px / .l 20px / legend 18px`（843–845 行）本来就合 8px 网格，继续覆盖基础值；窄屏 720 以下的紧凑规则（391–397、861–864）也保留。本方案只修**基础态**。

**图例色点对齐**（`app.js:343–345` 内联 fill，可选微改）：
- 正在攒花 `#E59597` → `#DD8484`（与 §4 暖花红同族）
- 整十该表扬 `#D9A441` 保持（品牌金，锁定）
- 今日请假 `#CDC6BC` 保持（语义灰，锁定）

---

## 4. 配色统一（整体色板 + 去灰暗不oversaturate）

### 4.1 统一后的插画色板（其他未列者 = 保持）

| 角色 | 统一值 | 来源 |
|---|---|---|
| 树冠·亮 | `#C4DAAE` / `#D5E7B6` | §1.1 E |
| 树冠·中 | `#B4CE9B` / `#BED4A0` | §1.1 E |
| 树冠·暗/外圈 | `#9FBB82` / `#A6C38A` | §1.1 E |
| 草地 | `#D6E4B4` / `#C7DCA0` | §1.1 C |
| 远山 | `#F0ECD6` / `#DDE6C4` | §1.1 B |
| 树干 | `#B58963` / `#A97D57` / `#9A6F52` | §1.1 D |
| 日光 | `#F9E3AB` / `#ECCB86` | §1.1 A |
| 花红（插画内容色） | `hsl(352 52% L%)`，L 56–72% | §4.2 |
| 舞台底（CSS） | `linear-gradient(180deg, #FEF9EE 0%, #FAF2E0 45%, #F3E9D4 100%)` | 下条 |
| 舞台底渐隐（CSS `::after`） | `linear-gradient(transparent, rgba(253,247,235,.6))` | 同上 |

`style.css:302` 的 `.tree-stage background` 从 `linear-gradient(180deg,#FDF9F1,#FBF6EC 42%,#F4F0E4)` 换成上表值：三档都降蓝、微微提黄（如末档 228→212），与暖远山/暖草地同色温。**只改树舞台这一处局部背景，全局 `--bg`/`--paper` 令牌一个不动**（上位契约 §7 锁定）。`style.css:315` 的 `::after rgba(250,247,243,.6)` → `rgba(253,247,235,.6)` 随底同步。

### 4.2 花的红：小幅提暖，不碰品牌令牌

`ui.js:252–259` 的 `warmRed()` 是**逐孩子**把自定义色映射成暖红（保留深浅差异）。现状 `hsl(354 46% L%)`，L=53–71%——最低 53% 的花偏暗偏灰，就是"灰暗感"在花上的来源。保守调整：

```js
var l = Math.round(64 + (lum - 0.5) * 16);   // 原 62 + *18 → 范围 53–71 变 56–72（抬高下限）
return 'hsl(352 52% ' + l + '%)';            // 原 354 46% → 色相 -2（少一点品红）、饱和 +6
```

- 52% 仍属低饱和暖红，不是大红；L 下限 56% 保证深花也"开得亮"。
- **逐孩子深浅差异保留**（lum 仍参与计算），"红花树"语义不变。
- `--red #C97C7E`、`--red-d #B23E42`、`--gold #D9A441` 三个品牌令牌**零改动**；`--red-art #D0575A` 也不动。

### 4.3 "更暖但不过饱和"的三条自检

1. 树冠所有新色 **sat ≤ 31%**：人眼读成"鲜活的新叶"，超过 45% 才会变塑料卡通。
2. 远山 sat 11–15% + L 83–88%：够暖但仍后退，不跟树冠抢前景。
3. 每屏 `--accent` 配额（上位契约 §6.1）**不因本方案增加**：树与花是内容色，不计 UI 强调色；UI 控件色一个没动。

---

## 5. 边界红线（绝对不能动；写进前端验收与 code review）

1. **树造型几何**：`treeSVG()` 的所有 `d`、`cx/cy/r`、`rotate`、`viewBox`、`preserveAspectRatio`、`opacity`、木牌 `<text>`——逐字符不动。遮住 logo 仍须认出这棵九圆叠压的手绘树。
2. **花的手绘感**：`#ic-petal5` / `PETALS` sprite、`flowerHTML()` 的 `.petals/.core/.nm` DOM 结构、`warmRed()` 的"逐孩子深浅"逻辑、点击/长按/批量 `sel` 交互——不动。花是 SVG 花瓣，不是 emoji，不是拟物照片。
3. **品牌红金与纸底**：`--red #C97C7E`、`--red-d #B23E42`、`--red-art #D0575A`、`--gold #D9A441`、`--bg #FAF7F3`、`--paper #FFFCF8`——全部锁定。木牌文字 `#7A6A55` 不动（它是插画内的对照色）。
4. **Apple 界面框线**：圆角六档、发丝 `--hairline`、`--elev-1/2/3`、字号五档、字重 ≤500、`--sans/--title` 字体栈、focus-visible、reduced-motion 三段降级——一律不动。本方案只在插画层与信息牌排版层工作。
5. **零新增**：不加依赖、不加图片文件、不加 emoji、不加紫→粉渐变、不加 `filter` 大开销（唯一新增是零滤镜的 `<linearGradient>`，且可跳过）、不改 `min-height`/`aspect-ratio`（整页不滚动）。
6. **信息牌文字对比度**：新排版仍用 `--ink`(13.33:1) / `--ink2`(5.46:1) / `--ink3`(4.76:1) on `--paper`，全部 ≥4.5:1；不把文字放到暖插画色上。
7. **业务逻辑**：积分、签到、请假、排序（`S.balance` 降序）、批量、大红花合成——零改动。

---

## 6. 验收探针（前端落地后自检，设计师复核）

```
[ ] treeSVG() 的 d / cx / cy / r / opacity / viewBox 与改前逐字符 diff = 0
[ ] 树冠实取色：基础圆 #A6C38A、高光 #D5E7B6；远山 #F0ECD6/#DDE6C4；草地 #D6E4B4/#C7DCA0
[ ] app.js:313 已无 "lay.gap * 1.02"，改为 gap*k 且乘 stageW/1200
[ ] 22 人场景：舞台 1000px 宽时花径 ≈ 60–68px、相邻花瓣间隙 > 0、名牌 max-width = 1.2×花径、无横撞
[ ] 22 人场景顶部花不被 .tree-meta / .tree-legend 覆盖（cy+22 安全区生效）
[ ] .tree-meta/.tree-legend：padding 16px、gap 8px、radius 12px、min-width 184px；提示行 margin-top 8px（内联 4px 已删）
[ ] 全局 --bg/--paper/--red/--gold 未变；stage 背景为新暖渐变
[ ] 1440 / 1024 / 768 / 390 四档截图：整页无滚动条，花不重叠、名牌不叠字、信息牌不压花
[ ] show-mode / kids-mode 大屏断点效果照旧（花放大、信息牌放大），无二次缩放
[ ] window.onerror = 0；prefers-reduced-motion 下花无 transform 动画（既有规则仍生效）
```

**去 AI 感终检**：遮住 logo，是否能认出"就是那棵手绘红花树、只是今天阳光更暖"？——能，则通过；若变成"一棵干净的通用绿树"，说明洗过头，回退 §1.1 到原色重来。

（本方案自查：命中签名特征 0 条；树色、花红、圆角、字体每处改动均在 §1/§4 写明理由；无 emoji、无紫粉渐变、无硬编码新刻度。）
