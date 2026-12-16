import type { Page } from '@playwright/test';

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

export function parseColor(value: string): [number, number, number] {
  const nums = value.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 3) return [0, 0, 0];
  return [Number(nums[0]), Number(nums[1]), Number(nums[2])];
}

function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string | [number, number, number], b: string | [number, number, number]): number {
  const la = luminance(typeof a === 'string' ? parseColor(a) : a);
  const lb = luminance(typeof b === 'string' ? parseColor(b) : b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export async function cssVar(page: Page, name: string): Promise<string> {
  const value = await page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
  return value.startsWith('#') ? value.toUpperCase() : value;
}

export async function cardBg(page: Page): Promise<string> {
  return page.locator('.paper-card').first().evaluate((el) => getComputedStyle(el).backgroundColor);
}

export async function gate(page: Page) {
  const report = page.getByTestId('gate-report');
  return {
    base: await report.getAttribute('data-base'),
    baseFg: await report.getAttribute('data-base-fg'),
    hover: await report.getAttribute('data-hover'),
    hoverFg: await report.getAttribute('data-hover-fg'),
    active: await report.getAttribute('data-active'),
    activeFg: await report.getAttribute('data-active-fg'),
    current: await report.getAttribute('data-current'),
    valid: await report.getAttribute('data-valid'),
  };
}

export async function openSettings(page: Page): Promise<void> {
  await page.goto('/#/settings');
  await page.getByTestId('settings-panel').waitFor();
}

export async function openAttend(page: Page): Promise<void> {
  await page.goto('/#/attend');
  await page.getByTestId('attendance-list').waitFor();
}

export async function saveColor(page: Page, color: string): Promise<void> {
  await page.getByTestId('settings-color-input').fill(color);
  await page.getByTestId('save-color').click();
}
