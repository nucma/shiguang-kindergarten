import { expect, test } from '@playwright/test';
import { cardBg, contrast, cssVar, gate, hexToRgb, openAttend, openSettings, parseColor, saveColor } from './helpers';

const PRESETS = ['#B23E42', '#A8342F', '#2E6FA8', '#1D5C8A', '#B77A1F', '#8A5A0E', '#517352'];

test('AC-01 默认按钮：墨蓝白字、三重对比门全部通过', async ({ page }) => {
  await openSettings(page);
  const g = await gate(page);
  expect(g.base).toBe('#2E6FA8');
  expect(g.baseFg).toBe('#FFFFFF');
  expect(g.hover).toBe('#2A669B');
  const card = await cardBg(page);
  expect(contrast(hexToRgb(g.baseFg!), hexToRgb(g.base!))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(g.base!, card)).toBeGreaterThanOrEqual(3);
  const focus = await cssVar(page, '--focus-outer');
  expect(contrast(focus, card)).toBeGreaterThanOrEqual(3);
  const btnBg = await page.getByTestId('preview-btn').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(parseColor(btnBg)).toEqual(hexToRgb('#2E6FA8'));
});

test('AC-02 配色持久化：当前页 / reload / 切路由 / sg_ui_pref 一致', async ({ page }) => {
  await openSettings(page);
  await page.getByTestId('swatch-#517352').click();
  await page.getByTestId('save-color').click();
  expect((await gate(page)).current).toBe('#517352');
  expect(await cssVar(page, '--btn-primary')).toBe('#517352');
  const pref = await page.evaluate(() => JSON.parse(localStorage.getItem('sg_ui_pref') || '{}'));
  expect(pref).toMatchObject({ v: 1, themeColor: '#517352', themeScope: 'global', themeId: 'custom', updatedBy: 'teacher' });
  expect(typeof pref.updatedAt).toBe('string');

  await page.reload();
  await page.getByTestId('settings-panel').waitFor();
  expect(await cssVar(page, '--btn-primary')).toBe('#517352');
  await page.evaluate(() => { location.hash = '#/attend'; });
  await page.getByTestId('attendance-list').waitFor();
  expect(await cssVar(page, '--btn-primary')).toBe('#517352');
  const saveBg = await page.getByTestId('att-save').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(parseColor(saveBg)).toEqual(hexToRgb('#517352'));
});

test('AC-03 非法色：脏值拒绝、回落、不白屏、不写盘', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openSettings(page);
  for (const bad of ['#GGG', '#1234567890', '不是颜色', '#FFFFFF', '#F9FAF8', '#949494']) {
    await saveColor(page, bad);
    await expect(page.getByTestId('gate-message')).toHaveAttribute('role', 'status');
    expect(await page.evaluate(() => localStorage.getItem('sg_ui_pref'))).toBeNull();
    await expect(page.getByTestId('settings-panel')).toBeVisible();
  }
  expect(errors).toEqual([]);
  await saveColor(page, '');
  expect(await cssVar(page, '--btn-primary')).toBe('#2E6FA8');
});

test('AC-03b 存储脏值：损坏 JSON / 非法字段一律回落且不白屏', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  for (const dirty of ['{broken', JSON.stringify({ v: 1, themeColor: '#GGG', themeScope: 'global' }), JSON.stringify({ v: 9, themeColor: '#2E6FA8' })]) {
    await page.evaluate((value) => { localStorage.setItem('sg_ui_pref', value); }, dirty);
    await page.reload();
    await expect(page.getByTestId('page-title')).toBeVisible();
    expect(await cssVar(page, '--btn-primary')).toBe('#2E6FA8');
  }
  expect(errors).toEqual([]);
});

test('AC-04 三重门：全部预设色静态与 hover 均达标', async ({ page }) => {
  await openSettings(page);
  for (const color of PRESETS) {
    await page.getByTestId('settings-color-input').fill(color);
    const g = await gate(page);
    expect(g.valid).toBe('true');
    const card = await cardBg(page);
    expect(contrast(hexToRgb(g.baseFg!), hexToRgb(g.base!))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hexToRgb(g.hoverFg!), hexToRgb(g.hover!))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(g.base!, card)).toBeGreaterThanOrEqual(3);
    expect(contrast(g.hover!, card)).toBeGreaterThanOrEqual(3);
    expect(contrast(await cssVar(page, '--focus-outer'), card)).toBeGreaterThanOrEqual(3);
  }
});

test('AC-05 前景算法：按 WCAG 亮度阈值二选一，禁 RGB 均值', async ({ page }) => {
  await openSettings(page);
  await page.getByTestId('settings-color-input').fill('#757575');
  expect((await gate(page)).baseFg).toBe('#000000');
  await page.getByTestId('settings-color-input').fill('#949494');
  expect((await gate(page)).baseFg).toBe('#000000');
  await page.getByTestId('settings-color-input').fill('#1D5C8A');
  expect((await gate(page)).baseFg).toBe('#FFFFFF');
  await page.getByTestId('settings-color-input').fill('#B77A1F');
  expect((await gate(page)).baseFg).toBe('#000000');
});

test('AC-06 hover 派生：oklab 压暗 8% 精确命中 #2A669B，无写死色', async ({ page }) => {
  await openSettings(page);
  let g = await gate(page);
  expect(g.hover).toBe('#2A669B');
  expect(g.active).not.toBe(g.base);
  await page.getByTestId('preview-btn').hover();
  await page.waitForTimeout(220);
  const hoverBg = await page.getByTestId('preview-btn').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(parseColor(hoverBg)).toEqual(hexToRgb('#2A669B'));

  await saveColor(page, '#517352');
  g = await gate(page);
  expect(g.hover).not.toBe('#2A669B');
  expect(g.hoverFg).toBe(g.baseFg);
  const css = await page.evaluate(async () => {
    const links = [...document.querySelectorAll('link[rel=stylesheet]')];
    const texts = await Promise.all(links.map((l) => fetch((l as HTMLLinkElement).href).then((r) => r.text())));
    return texts.join('\n');
  });
  expect(css).not.toContain('#2A669B');
});

test('AC-08 自绘下拉：无原生 select/option、ARIA 与键盘可达、无系统蓝', async ({ page }) => {
  await openAttend(page);
  expect(await page.locator('select').count()).toBe(0);
  expect(await page.locator('option').count()).toBe(0);
  const box = page.getByTestId('throat-c1');
  const trigger = box.locator('button[aria-haspopup=listbox]');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const list = box.getByRole('listbox');
  await expect(list).toBeVisible();
  await expect(list.getByRole('option')).toHaveCount(4);
  expect(await list.getByRole('option', { name: '正常' }).getAttribute('aria-selected')).toBe('true');
  const bg = await list.getByRole('option').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe('rgb(0, 120, 215)');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(trigger).toContainText('咽红');
  await trigger.click();
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();
});
