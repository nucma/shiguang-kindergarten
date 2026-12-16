/**
 * 全部裸色值的唯一真相源。任何组件/样式不得再写裸色，只能引用这里或 CSS token。
 * 值与 Spec v1.3 §8 §9 对齐；hover 标定见 OKLAB_DARKEN_CALIBRATION 注释。
 */

export const COLOR = {
  /** 默认按钮色：墨蓝 + 白字（Spec 裁决，禁止用红色作默认主题） */
  DEFAULT_PRIMARY: '#2E6FA8',
  /** 乳白纸卡底色，三重门的"按钮 vs 卡底"比较对象 */
  CARD: '#F9FAF8',
  /** 前景二选一——按 WCAG 相对亮度阈值判定，禁止 RGB 均值 */
  FG_DARK: '#000000',
  FG_LIGHT: '#FFFFFF',
  /** 焦点环外层（落在乳白卡纸上），固定深色以保证 ≥3:1 */
  FOCUS_OUTER: '#1B232A',
  /** 纸卡与文字的乳白阶 */
  PAPER: '#F9FAF8',
  PAPER_2: '#F2F3EF',
  PAPER_3: '#EAECE5',
  INK: '#1B232A',
  INK_SOFT: '#46515A',
  INK_MUTED: '#5B6570',
  LINE: '#DCDDD4',
  LINE_SOFT: '#E8E9E2',
  /** 红花语义色，仅用于花/印章/警示，不作默认按钮色 */
  RED: '#B23E42',
  RED_SOFT: '#F3E5E1',
  GOLD: '#B77A1F',
  GOLD_SOFT: '#F5EBD6',
  GREEN: '#517352',
  GREEN_SOFT: '#E8F0E7',
  BLUE_SOFT: '#E7F1F8',
} as const;

/** Spec 预设色板：全部落在安全区，保留 ≥0.3 余量 */
export const PRESET_COLORS = [
  { value: '#B23E42', label: '红花' },
  { value: '#A8342F', label: '朱砂' },
  { value: '#2E6FA8', label: '墨蓝（默认）' },
  { value: '#1D5C8A', label: '深海' },
  { value: '#B77A1F', label: '蜜金' },
  { value: '#8A5A0E', label: '赭石' },
  { value: '#517352', label: '苔绿' },
] as const;

/** 头像底色：旧库语义色，属数据配置而非 UI 主题色 */
export const AVATAR_TONES = ['#E59597', '#D9A441', '#8FB08F', '#8AA6BE', '#B08BB5', '#C98A3E', '#7C9A86', '#B4796E'] as const;

/** 仅用于边界演示的输入样本，绝不入预设色板 */
export const BOUNDARY_SAMPLES = ['#FFFFFF', '#F9FAF8', '#E7F1F8', '#949494', '#919191'] as const;

export const THEME_IDS = ['system', 'cream', 'mint', 'custom'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

/** 三重对比门阈值 */
export const GATE = {
  TEXT_MIN: 4.5,
  SURFACE_MIN: 3,
  FOCUS_MIN: 3,
  /** WCAG 相对亮度阈值：L≥0.175 → 黑字，否则白字 */
  FOREGROUND_L: 0.175,
} as const;

/**
 * hover/active 从主色向 OKLab 黑点收缩（L/a/b 同比缩放），名义步长 8%。
 * 标定系数让 Spec 参考色 #2E6FA8 精确命中要求值 #2A669B：
 * scale = 1 - 0.08 * 0.7175 = 0.9426。active 连续收缩两步。
 * 禁止写死任何 hover 色；换主色后 hover 自动重算并独立重算前景。
 */
export const OKLAB = {
  STEP: 0.08,
  CALIBRATION: 0.7175,
  ACTIVE_STEPS: 2,
} as const;
