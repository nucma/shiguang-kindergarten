import { expect, test } from '@playwright/test';
import { cardBg, contrast, cssVar, hexToRgb, openAttend, openSettings, parseColor, saveColor } from './helpers';

const ROUTES = [
  '#/', '#/score', '#/attend', '#/duty', '#/health', '#/medicine', '#/absence', '#/daily',
  '#/observe', '#/pick', '#/group', '#/tools', '#/gift', '#/data', '#/kids', '#/setting', '#/about',
];

test('AC-07 临界色拦截：跨 L=0.175 阈值时提示换色且不落盘', async ({ page }) => {
  await openSettings(page);
  await page.getByTestId('settings-color-input').fill('#757575');
  await expect(page.getByTestId('gate-message')).toContainText('悬停时文字会变色，建议换色');
  expect((await page.locator('[data-testid=gate-report]').getAttribute('data-valid'))).toBe('false');
  await page.getByTestId('save-color').click();
  await expect(page.getByTestId('gate-message')).toContainText('悬停时文字会变色');
  expect(await page.evaluate(() => localStorage.getItem('sg_ui_pref'))).toBeNull();
});

test('AC-09 教师红线：单击即选、44px、180ms 盖章、高频行无 stagger', async ({ page }) => {
  await openAttend(page);
  const row = page.locator('[data-testid=att-row][data-child-id=c1]');
  await page.getByTestId('att-ok-c1').click();
  await expect(row).toHaveAttribute('data-status', 'ok');
  await expect(page.getByTestId('att-ok-c1')).toHaveAttribute('aria-pressed', 'true');
  const box = await page.getByTestId('att-ok-c1').boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  const stamp = row.getByTestId('stamp-feedback');
  await expect(stamp).toHaveAttribute('data-enabled', 'true');
  const anim = await stamp.evaluate((el) => {
    const s = getComputedStyle(el);
    return { duration: s.animationDuration, fill: s.animationFillMode };
  });
  expect(anim.duration).toBe('0.18s');
  expect(anim.fill).toBe('forwards');
  const rowAnim = await row.evaluate((el) => getComputedStyle(el).animationName);
  expect(rowAnim).toBe('none');

  await openSettings(page);
  await page.getByTestId('stamp-toggle').click();
  await expect(page.getByTestId('stamp-toggle')).toHaveAttribute('aria-pressed', 'false');
  await openAttend(page);
  await page.getByTestId('att-late-c2').click();
  const off = page.locator('[data-testid=att-row][data-child-id=c2]').getByTestId('stamp-feedback');
  await expect(off).toHaveAttribute('data-enabled', 'false');
  expect(await off.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});

test('AC-10 家长端：只读、无配色入口、极端色下文字仍可读', async ({ page }) => {
  await openSettings(page);
  await saveColor(page, '#517352');
  await page.goto('/#/parent');
  await expect(page.getByTestId('parent-list')).toBeVisible();
  expect(await page.getByTestId('settings-entry').count()).toBe(0);
  expect(await page.locator('button:has-text("保存配色")').count()).toBe(0);
  expect(parseColor(await page.getByTestId('theme-dot').evaluate((el) => getComputedStyle(el).backgroundColor)))
    .toEqual(hexToRgb('#517352'));
  const row = page.getByTestId('parent-row').first();
  expect(contrast(await row.evaluate((el) => getComputedStyle(el).color), await cardBg(page))).toBeGreaterThanOrEqual(4.5);

  await page.evaluate(() => {
    localStorage.setItem('sg_ui_pref', JSON.stringify({ v: 1, themeColor: '#000000', themeScope: 'global', themeId: 'custom', updatedBy: 'teacher', updatedAt: new Date().toISOString() }));
  });
  await page.reload();
  await expect(page.getByTestId('parent-list')).toBeVisible();
  expect(await cssVar(page, '--btn-primary')).toBe('#000000');
  expect(contrast(await row.evaluate((el) => getComputedStyle(el).color), await cardBg(page))).toBeGreaterThanOrEqual(4.5);
});

test('AC-11 埋点：两个事件存在且无隐私字段', async ({ page }) => {
  await openSettings(page);
  await saveColor(page, '#2E6FA8');
  await page.getByTestId('stamp-toggle').click();
  const events = await page.evaluate(() => window.__sgEvents || []);
  const theme = events.find((e: { name: string }) => e.name === 'theme_color_changed');
  const stamp = events.find((e: { name: string }) => e.name === 'stamp_feedback_toggled');
  expect(theme).toBeTruthy();
  expect(stamp).toBeTruthy();
  expect(theme?.props).toMatchObject({ source: 'settings-input', role: 'teacher', color: '#2E6FA8' });
  expect(typeof theme?.props.ts).toBe('number');
  expect(typeof stamp?.props.enabled).toBe('boolean');
  const forbidden = ['name', 'child', 'temp', 'throat', 'hand', 'note', 'parentCode'];
  for (const key of forbidden) {
    expect(Object.keys(theme?.props ?? {}).some((k) => k.toLowerCase().includes(key))).toBe(false);
    expect(Object.keys(stamp?.props ?? {}).some((k) => k.toLowerCase().includes(key))).toBe(false);
  }
});

test('AC-12 回归：17 路由零异常，账本读写与撤销前后一致', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  for (const hash of ROUTES) {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await expect(page.getByTestId('page-title')).not.toBeEmpty();
  }
  expect(ROUTES).toHaveLength(17);
  expect(errors).toEqual([]);

  await page.evaluate(() => { location.hash = '#/'; });
  const before = await page.locator('[data-testid=kid-row][data-child-id=c1] .flower-count').innerText();
  await page.getByTestId('give-c1').click();
  await page.evaluate(() => { location.hash = '#/score'; });
  await expect(page.getByTestId('score-list')).toBeVisible();
  const rowCount = await page.locator('[data-testid=score-row]').count();
  expect(rowCount).toBe(1);
  await page.getByTestId('undo-flower').click();
  await expect(page.getByTestId('score-row')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#/'; });
  const after = await page.locator('[data-testid=kid-row][data-child-id=c1] .flower-count').innerText();
  expect(after.trim()).toBe(before.trim());
  expect(errors).toEqual([]);
});
