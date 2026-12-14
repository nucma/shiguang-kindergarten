/**
 * @hhf/icons · 全端唯一图标出口
 *
 * 单一 SVG sprite（Remix Icon 4.5，Apache-2.0），生成自 app/assets/icons-remix.js。
 * 硬约束（P0）：
 *   - 全项目只此一套图标，禁 emoji 当功能图标、禁混用 iconfont / 其它图标库；
 *   - 使用者通过 <svg><use href="#ic-xxx" /></svg> 引用，尺寸只用 16 / 20 / 24 三档；
 *   - 需要新增字形时改 app/assets/icons-remix.js 后重跑 generate，禁止手写 SVG path。
 */
import { SPRITE_SVG } from './sprite';

export { SPRITE_SVG, ICON_IDS } from './sprite';
export type { IconId } from './sprite';

/** 引用某个 symbol：返回 <use> 的 href。传入未登记 id 时返回空串，调用方应显示文字兜底。 */
export function iconHref(id: string): string {
  return /^ic-[a-z0-9-]+$/.test(id) ? `#${id}` : '';
}

/**
 * 把 sprite 注入 document.body（幂等）。
 * Web / 桌面壳端在应用挂载前调用一次；小程序端不支持外链 sprite <use>，
 * 由各分包用文字 + 本地组件兜底，不引第二套图标库。
 */
export function mountSprite(doc: Document = document): boolean {
  if (doc.getElementById('hhf-icon-sprite')) return false;
  const host = doc.createElement('div');
  host.id = 'hhf-icon-sprite';
  host.style.position = 'absolute';
  host.style.width = '0';
  host.style.height = '0';
  host.style.overflow = 'hidden';
  host.setAttribute('aria-hidden', 'true');
  host.innerHTML = SPRITE_SVG;
  doc.body.insertBefore(host, doc.body.firstChild);
  return true;
}
