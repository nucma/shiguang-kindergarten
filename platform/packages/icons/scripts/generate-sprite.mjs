/**
 * @hhf/icons · sprite 生成器（零依赖）
 *
 * 职责：从单机版 app/assets/icons-remix.js 抽取已内置的 Remix Icon 4.5 sprite 字符串，
 *       原样生成单一 SVG sprite 与 TS 导出。禁止手写 SVG 路径、禁止 emoji、禁止混用图标库。
 *
 * 来源：app/assets/icons-remix.js（由 app/tools/make_icons.py 生成，Remix Icon v4.5.0, Apache-2.0）
 * 运行：node packages/icons/scripts/generate-sprite.mjs   （在 platform/ 下执行亦可，路径由 import.meta.url 解析）
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
/** package root = <here>/.. ; project root = <here>/../../../../ */
const pkgRoot = resolve(here, '..');
const projectRoot = resolve(here, '../../../..');
const source = resolve(projectRoot, 'app/assets/icons-remix.js');

const raw = readFileSync(source, 'utf8');

// app/assets/icons-remix.js 形如：var SPRITE = '<svg...>' + "<symbol...>" + ... + '</svg>';
// 只取从 `var SPRITE =` 到收尾 `'</svg>';` 的纯字符串拼接表达式，在隔离沙箱里求值，
// 不执行 IIFE 里的 document 注入逻辑（避免 DOM 依赖）。
const start = raw.indexOf('var SPRITE');
const endMarker = "</svg>';";
const end = raw.indexOf(endMarker, start);
if (start < 0 || end < 0) {
  throw new Error('无法在 app/assets/icons-remix.js 中定位 SPRITE 定义，生成器已中止');
}
const expression = raw.slice(start, end + endMarker.length).replace(/^var\s+SPRITE\s*=\s*/, '').replace(/;\s*$/, '');
const SPRITE_SVG = vm.runInNewContext(`(${expression})`);

if (typeof SPRITE_SVG !== 'string' || !SPRITE_SVG.includes('<svg') || !SPRITE_SVG.includes('<symbol')) {
  throw new Error('SPRITE 求值结果不是合法的 SVG sprite，生成器已中止');
}

// 抽取 symbol id（ic-xxx），作为对外可引用的图标白名单。
const ids = [...SPRITE_SVG.matchAll(/<symbol\s+id="(ic-[a-z0-9-]+)"/g)].map((m) => m[1]);
if (!ids.length) throw new Error('未在 sprite 中找到任何 <symbol id="ic-*">');

const outDir = resolve(pkgRoot, 'src');
mkdirSync(outDir, { recursive: true });

const spriteTs = `/**
 * @hhf/icons · 单一 SVG sprite（自动生成，请勿手改）
 * 来源：app/assets/icons-remix.js（Remix Icon v4.5.0, Apache-2.0）
 * 生成：node packages/icons/scripts/generate-sprite.mjs
 * 共 ${ids.length} 个 symbol；全项目唯一图标源，禁 emoji、禁混用其它图标库。
 */
export const SPRITE_SVG: string = ${JSON.stringify(SPRITE_SVG)};

export const ICON_IDS = ${JSON.stringify(ids, null, 2)} as const;
export type IconId = (typeof ICON_IDS)[number];
`;
writeFileSync(resolve(outDir, 'sprite.ts'), spriteTs, 'utf8');
writeFileSync(resolve(outDir, 'sprite.svg'), SPRITE_SVG, 'utf8');

console.log(`[icons] 生成完成：${ids.length} 个 symbol -> src/sprite.ts, src/sprite.svg`);
