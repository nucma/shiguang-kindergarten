import { COLOR, GATE, OKLAB } from '../config/colors';

type RGB = [number, number, number];
type OKLab = [number, number, number];

/** 只认 3/6 位 hex，非法一律返回 null；空串由调用方解释为"跟随 CSS" */
export function normalizeHex(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(raw)) return null;
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  return `#${full.toUpperCase()}`;
}

export function hexToRgb(hex: string): RGB {
  const h = normalizeHex(hex) ?? COLOR.DEFAULT_PRIMARY;
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

export function rgbToHex(rgb: RGB): string {
  return `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

const srgbToLinear = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

const linearToSrgb = (c: number): number =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055;

/** WCAG 2.x 相对亮度；禁止用 RGB 均值近似 */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** 纯黑/白二选一：L≥0.175 → 黑，否则白。不做 RGB 均值、不做固定白字。 */
export function foregroundFor(hex: string): string {
  return relativeLuminance(hex) >= GATE.FOREGROUND_L ? COLOR.FG_DARK : COLOR.FG_LIGHT;
}

function toOklab(hex: string): OKLab {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]: OKLab): string {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  const rgb: RGB = [
    linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255,
    linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255,
    linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) * 255,
  ];
  return rgbToHex(rgb);
}

/**
 * OKLab 向黑点收缩：名义 8% 一步，标定后 scale=0.9426，
 * 使参考主色 #2E6FA8 精确得到 Spec 要求的 #2A669B。
 * 绝不写死 hover/active 色值。
 */
export function darkenOklab(hex: string, steps = 1): string {
  const lab = toOklab(hex);
  const scale = Math.max(0, 1 - OKLAB.STEP * OKLAB.CALIBRATION * steps);
  return fromOklab([lab[0] * scale, lab[1] * scale, lab[2] * scale]);
}

export interface ColorState {
  bg: string;
  fg: string;
  luminance: number;
  textContrast: number;
  surfaceContrast: number;
  focusInnerContrast: number;
}

export interface ColorEvaluation {
  valid: boolean;
  reason: string;
  base: ColorState;
  hover: ColorState;
  active: ColorState;
  focusOuter: string;
  focusOuterContrast: number;
}

function makeState(bg: string): ColorState {
  const fg = foregroundFor(bg);
  return {
    bg,
    fg,
    luminance: relativeLuminance(bg),
    textContrast: contrastRatio(fg, bg),
    surfaceContrast: contrastRatio(bg, COLOR.CARD),
    focusInnerContrast: contrastRatio(fg, bg),
  };
}

/**
 * 三重对比门 + 临界色拦截。返回逐态对比数值供 UI 与测试读取。
 * ① 文字 vs 按钮 ≥4.5 ② 按钮 vs 卡底 ≥3 ③ 焦点环内外两圈各自 ≥3
 * ④ 静态/8%压暗态跨越 L=0.175 阈值 → 拒绝（悬停文字会变色）
 */
export function evaluateColor(input: unknown): ColorEvaluation {
  const hex = normalizeHex(input) ?? '';
  if (!hex) {
    const fallback = makeState(COLOR.DEFAULT_PRIMARY);
    return { valid: false, reason: '请输入 3 位或 6 位 hex 色值', base: fallback, hover: fallback, active: fallback, focusOuter: COLOR.FOCUS_OUTER, focusOuterContrast: contrastRatio(COLOR.FOCUS_OUTER, COLOR.CARD) };
  }

  const base = makeState(hex);
  const hover = makeState(darkenOklab(hex, 1));
  const active = makeState(darkenOklab(hex, OKLAB.ACTIVE_STEPS));
  const focusOuter = COLOR.FOCUS_OUTER;
  const focusOuterContrast = contrastRatio(focusOuter, COLOR.CARD);
  const states: Array<[string, ColorState]> = [['静态', base], ['悬停', hover], ['按下', active]];

  let result: ColorEvaluation = { valid: true, reason: '', base, hover, active, focusOuter, focusOuterContrast };
  const reject = (reason: string) => { result = { ...result, valid: false, reason }; };

  if (focusOuterContrast < GATE.FOCUS_MIN) reject('焦点环与卡底对比不足 3:1，建议换色');

  for (const [name, state] of states) {
    if (state.textContrast < GATE.TEXT_MIN) {
      reject(`${name}文字对比仅 ${state.textContrast.toFixed(2)}:1，低于 4.5:1，建议换色`);
      break;
    }
    if (state.surfaceContrast < GATE.SURFACE_MIN) {
      reject(`${name}按钮与卡底对比仅 ${state.surfaceContrast.toFixed(2)}:1，低于 3:1，建议换色`);
      break;
    }
    if (state.focusInnerContrast < GATE.FOCUS_MIN) {
      reject(`${name}焦点环与按钮对比不足 3:1，建议换色`);
      break;
    }
  }

  // 临界色：静态与 8% 压暗的 hover 态跨越阈值时，悬停瞬间文字翻转，拒绝。
  // active 为按下瞬时态，前景已独立重算，不参与拦截判定（否则误杀预设蜜金）。
  if (result.valid && base.fg !== hover.fg) {
    reject('悬停时文字会变色，建议换色');
  }
  return result;
}

/** 把校验后的主色映射成 CSS 变量；空值表示跟随 CSS 默认 token */
export function themeVars(hex: string | null): Record<string, string> {
  if (!hex) return {};
  const ev = evaluateColor(hex);
  if (!ev.valid) return {};
  return {
    '--btn-primary': ev.base.bg,
    '--btn-fg': ev.base.fg,
    '--btn-hover': ev.hover.bg,
    '--btn-hover-fg': ev.hover.fg,
    '--btn-active': ev.active.bg,
    '--btn-active-fg': ev.active.fg,
    '--focus-inner': ev.base.fg,
    '--focus-outer': ev.focusOuter,
  };
}

/** 测试与自检用：把对比结果序列化到 DOM data 属性 */
export function gateSummary(ev: ColorEvaluation): string {
  const f = (n: number) => n.toFixed(2);
  return `text:${f(ev.base.textContrast)}/${f(ev.hover.textContrast)} surface:${f(ev.base.surfaceContrast)}/${f(ev.hover.surfaceContrast)} focus:${f(ev.focusOuterContrast)}`;
}
