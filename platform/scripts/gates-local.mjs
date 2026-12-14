#!/usr/bin/env node
/**
 * gates-local.mjs · 零依赖本地门禁（架构师基线）
 * 用法：node platform/scripts/gates-local.mjs --root <项目根>
 * 检查：结构完整性 / TS-JS 语法 / SVG 图标单一性 / 禁 emoji 与紫粉渐变 /
 *       8px 网格抽查 / core 零 I/O。
 * 每项输出 PASS|FAIL + 定位；退出码 0=全绿，1=有 FAIL。
 * 说明：本脚本只读源码，不安装依赖、不构建、不发布。
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
function argRoot() {
  const i = process.argv.indexOf('--root');
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  // 默认：脚本在 <root>/platform/scripts/ 下，向上两级即项目平台根
  return join(__dirname, '..');
}
const ARG_ROOT = argRoot();
// PROJECT_ROOT 含 SPEC.md/DECISIONS.md；PLATFORM 含 monorepo 骨架
const PROJECT_ROOT = ARG_ROOT.replace(/[\\/]platform[\\/]?$/, '');
const PLATFORM = join(PROJECT_ROOT, 'platform');

const results = [];
function record(id, name, owner, pass, detail) {
  results.push({ id, name, owner, pass, detail });
}

// ---------- 通用工具 ----------
function walk(dir, exts, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'dist' || name === '.output') continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, exts, out);
    else if (exts.length === 0 || exts.includes(extname(p).toLowerCase())) out.push(p);
  }
  return out;
}
const rel = (p) => relative(PLATFORM, p).replace(/\\/g, '/');

// ---------- C1 结构完整性（SPEC §5 目录清单） ----------
function checkStructure() {
  // base: R=项目根（SPEC/DECISIONS 冻结件）；P=platform monorepo 骨架根
  const R = [
    'SPEC.md', 'DECISIONS.md', 'PROJECT_STATE.md',
  ].map((p) => ['项目根', PROJECT_ROOT, p]);
  const P = [
    // docs（架构师本轮交付）
    'docs/ARCH.md', 'docs/API.md', 'docs/openapi.yaml', 'docs/BACKUP.md',
    'docs/decisions/ADR-001-monorepo-and-core.md',
    'docs/decisions/ADR-002-backend-cloudbase.md',
    'docs/decisions/ADR-003-dual-scope-auth.md',
    'docs/decisions/ADR-004-desktop-shell.md',
    'docs/decisions/ADR-005-tenant-boundary.md',
    'scripts/gates-local.mjs',
    // 根配置与共享包
    'package.json', 'pnpm-workspace.yaml', 'tsconfig.base.json', '.env.example',
    'packages/core/src/index.ts', 'packages/core/src/types.ts', 'packages/core/src/rules.ts',
    'packages/core/src/ledger.ts', 'packages/core/src/visibility.ts',
    'packages/adapters/src/', 'packages/ui/src/', 'packages/icons/',
    // 八端
    'apps/web-teacher/', 'apps/web-class/', 'apps/web-admin/', 'apps/web-parent/',
    'apps/miniapp/', 'apps/desktop/tauri/src-tauri/',
    // 服务端与迁移
    'server/functions/auth/index.ts', 'server/functions/ledger/index.ts',
    'server/functions/redeem/index.ts', 'server/functions/care/index.ts',
    'server/functions/visibility/index.ts', 'server/functions/parent/index.ts',
    'server/functions/sync/index.ts', 'server/functions/import/index.ts',
    'server/functions/_lib/context.ts', 'server/functions/_lib/repo.ts',
    'server/db/migrations/001_init.sql', 'server/db/migrations/002_parent_visibility.sql',
    // 测试与证据
    'tests/security/idor.spec.ts', 'tests/security/visibility.spec.ts', 'evidence/',
  ].map((p) => ['platform', PLATFORM, p]);
  const required = [...R, ...P];
  const missing = required.filter(([, base, p]) => !existsSync(join(base, p)));
  record('C1', '结构完整性（SPEC §5 清单）', '全员',
    missing.length === 0,
    missing.length === 0
      ? `${required.length}/${required.length} 项齐全`
      : `缺 ${missing.length}/${required.length} 项：${missing.map((m) => `${m[0]}:${m[2]}`).join('、')}`);
}

// ---------- C2 语法检查 ----------
function checkSyntax() {
  const files = walk(PLATFORM, ['.ts', '.js', '.mjs']);
  const fails = [];
  for (const f of files) {
    const ext = extname(f).toLowerCase();
    const args = ext === '.ts'
      ? ['--experimental-strip-types', '--check', f]
      : ['--check', f];
    try { execFileSync(process.execPath, args, { stdio: 'pipe' }); }
    catch {
      let msg = '';
      try { msg = execFileSync(process.execPath, args, { encoding: 'utf8', stdio: 'pipe' }).slice(0, 200); }
      catch (e) { msg = String(e.stderr || e.message).split('\n').slice(0, 2).join(' ').slice(0, 200); }
      fails.push(`${rel(f)} :: ${msg}`);
    }
  }
  record('C2', 'TS/JS 语法检查', '前端/后端',
    fails.length === 0,
    fails.length === 0 ? `${files.length} 个文件全部通过` : `${fails.length}/${files.length} 失败：\n    ${fails.join('\n    ')}`);
}

// ---------- C3 SVG 图标库单一性 ----------
function checkIcons() {
  const files = walk(join(PLATFORM, 'apps'), ['.ts', '.js', '.mjs', '.vue', '.css', '.html'])
    .concat(walk(join(PLATFORM, 'packages'), ['.ts', '.js', '.vue', '.css', '.html']));
  // 允许：Remix Icon（本地 sprite）。发现其它图标库或 CDN 即判混用。
  const banned = /iconfont|font-?awesome|material[- ]?icons|lucide|heroicons|ant-design-icons|@mdi\/|feather-icons|ionicons|cdn.*icon/i;
  const hits = [];
  for (const f of files) {
    const raw = readFileSync(f, 'utf8');
    const txt = raw.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '');
    txt.split('\n').forEach((line, i) => {
      if (banned.test(line)) hits.push(`${rel(f)}:${i + 1} :: ${line.trim().slice(0, 100)}`);
    });
  }
  record('C3', 'SVG 图标库单一性（锁定 Remix）', '前端',
    hits.length === 0,
    hits.length === 0 ? '未发现混用图标库' : `${hits.length} 处混用：\n    ${hits.join('\n    ')}`);
}

// ---------- C4 禁 emoji / 紫粉渐变 ----------
function checkNoEmojiNoGradient() {
  const files = walk(join(PLATFORM, 'apps'), ['.ts', '.js', '.mjs', '.vue', '.css', '.html'])
    .concat(walk(join(PLATFORM, 'packages'), ['.ts', '.js', '.mjs', '.vue', '.css', '.html']));
  // 保守 emoji 范围：杂项符号/图形、补充图形；排除箭头(2190-21FF)、几何(25A0)等设计常用符号
  const emoji = /[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F2FF}\u{2700}-\u{27BF}\u{FE0F}]/u;
  // 紫→粉渐变：同一 linear-gradient 内同时出现紫/粉系色值
  const purplePink = /linear-gradient\([^)]*(#(8|9|a|b|c|d|e)?[0-9a-f]*f[0-9a-f]*|purple|violet|magenta|rebeccapurple)[^)]*(pink|#f[0-9a-f]{2}c[0-9a-f]{2}|#ff[0-9a-f]c[0-9a-f])|linear-gradient\([^)]*(pink|#ff[0-9a-f]c[0-9a-f])[^)]*(purple|violet|magenta)/i;
  const hits = [];
  for (const f of files) {
    const raw = readFileSync(f, 'utf8');
    const txt = raw.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '');
    txt.split('\n').forEach((line, i) => {
      if (emoji.test(line)) hits.push(`${rel(f)}:${i + 1} :: emoji :: ${line.trim().slice(0, 90)}`);
      else if (purplePink.test(line)) hits.push(`${rel(f)}:${i + 1} :: 紫粉渐变 :: ${line.trim().slice(0, 90)}`);
    });
  }
  record('C4', '禁 emoji 功能图标 / 紫粉渐变', '前端',
    hits.length === 0,
    hits.length === 0 ? `${files.length} 文件无命中` : `${hits.length} 处：\n    ${hits.join('\n    ')}`);
}

// ---------- C5 8px 网格抽查 ----------
function checkGrid() {
  const files = walk(join(PLATFORM, 'apps'), ['.css', '.vue', '.html'])
    .concat(walk(join(PLATFORM, 'packages'), ['.css', '.vue', '.html']));
  const scale = new Set([0, 4, 8, 12, 16, 20, 24, 32, 48, 64]);
  const spaceProp = /(?:^|;|\{)\s*(padding|margin|gap|row-gap|column-gap|top|right|bottom|left)\s*:\s*(-?\d+)px/g;
  const hits = [];
  for (const f of files) {
    const txt = readFileSync(f, 'utf8');
    let m;
    while ((m = spaceProp.exec(txt)) !== null) {
      const n = Math.abs(Number(m[2]));
      if (!scale.has(n)) {
        const line = txt.slice(0, m.index).split('\n').length;
        hits.push(`${rel(f)}:${line} :: ${m[1]}:${m[2]}px`);
      }
    }
  }
  // 抽查为 advisory：不阻断骨架阶段，但如实列出
  record('C5', '8px 网格抽查（spacing）', '前端', hits.length === 0,
    hits.length === 0 ? `${files.length} 文件抽查通过`
      : `${hits.length} 处非刻度值（1px 边框/视效除外）：\n    ${hits.slice(0, 20).join('\n    ')}${hits.length > 20 ? '\n    …' : ''}`);
}

// ---------- C6 core 零 I/O ----------
function checkCoreNoIO() {
  const files = walk(join(PLATFORM, 'packages/core/src'), ['.ts'])
    .filter((f) => !f.endsWith('.test.ts'));
  // 真 I/O 边界：node 内置、网络、存储、云 SDK、动态 require。`new Date()` 允许（date.ts 可注入）。
  const io = /(?:from\s+['"]node:|require\s*\(|\bfetch\s*\(|localStorage|sessionStorage|\bwx\.|cloudbase|@cloudbase|import\s*\(\s*['"]node:|\bfs\.)/;
  const hits = [];
  for (const f of files) {
    const raw = readFileSync(f, 'utf8');
    // 去掉块注释与行注释，避免「不读写 localStorage」这类说明文字造成误报
    const txt = raw.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
                   .replace(/\/\/[^\n]*/g, '');
    txt.split('\n').forEach((line, i) => {
      if (io.test(line)) hits.push(`${rel(f)}:${i + 1} :: ${line.trim().slice(0, 100)}`);
    });
  }
  record('C6', 'core 零 I/O（纯函数）', '后端', hits.length === 0,
    hits.length === 0 ? `${files.length} 个源文件无 I/O 边界`
      : `${hits.length} 处疑似 I/O：\n    ${hits.join('\n    ')}`);
}

// ---------- C7 OpenAPI 契约结构（轻量校验，零依赖） ----------
function checkOpenApi() {
  const f = join(PLATFORM, 'docs/openapi.yaml');
  if (!existsSync(f)) {
    record('C7', 'OpenAPI 契约结构', '架构师', false, 'docs/openapi.yaml 不存在');
    return;
  }
  const txt = readFileSync(f, 'utf8');
  const errs = [];
  if (!/^openapi:\s*3\.0\.\d/m.test(txt)) errs.push('缺少 openapi: 3.0.x');
  // path 行（2 空格缩进下的路径键）
  const paths = [...txt.matchAll(/^  (\/api\/v1\/[^\s:]+):\s*$/gm)].map((m) => m[1]);
  if (paths.length < 20) errs.push(`path 数偏少（${paths.length}）`);
  // $ref 目标存在性
  const comps = new Set();
  for (const m of txt.matchAll(/^    (\w+):\s*$/gm)) comps.add(m[1]);
  // 按段落粗校验：所有 #/components/xxx/yyy 的 yyy 是否在文件中作为 4 空格键出现
  const refs = [...txt.matchAll(/#\/components\/\w+\/(\w+)/g)].map((m) => m[1]);
  const defined = new Set([...txt.matchAll(/^    ([A-Za-z][\w]*):\s*$/gm)].map((m) => m[1]));
  const dangling = [...new Set(refs.filter((r) => !defined.has(r)))];
  if (dangling.length) errs.push(`悬空 \$ref：${dangling.join('、')}`);
  const mustPaths = [
    '/api/v1/ledger/entries', '/api/v1/ledger/entries/on-behalf',
    '/api/v1/visibility', '/api/v1/parent/scope',
  ];
  const missingPaths = mustPaths.filter((p) => !paths.includes(p));
  if (missingPaths.length) errs.push(`缺关键端点：${missingPaths.join('、')}`);
  record('C7', 'OpenAPI 契约结构', '架构师', errs.length === 0,
    errs.length === 0 ? `openapi 3.0 / ${paths.length} paths / ${refs.length} refs 全部解析`
      : errs.join('；'));
}

// ---------- 运行 ----------
checkStructure();
checkSyntax();
checkIcons();
checkNoEmojiNoGradient();
checkGrid();
checkCoreNoIO();
checkOpenApi();

let w = 0;
for (const r of results) w = Math.max(w, r.name.length);
console.log(`\n== gates-local 基线 | PLATFORM=${PLATFORM} ==`);
for (const r of results) {
  const tag = r.pass ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${r.id} ${r.name.padEnd(w)} (${r.owner})\n       ${r.detail}`);
}
const pass = results.filter((r) => r.pass).length;
const fail = results.length - pass;
console.log(`\n总计：${results.length} 项 | PASS ${pass} | FAIL ${fail}`);
console.log(fail === 0 ? '门禁结论：全绿（exit 0）' : '门禁结论：存在 FAIL（exit 1）——按 owner 指派修复');
process.exit(fail === 0 ? 0 : 1);
