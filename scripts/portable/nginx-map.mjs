// 更新迁移 CSV，并生成 help.stationpc.com 专用的旧路径规则和验收清单。
// LEGACY_DOCS_ROOT=/path/to/stationpc_nas_help npm run legacy:map
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const DOCS = path.resolve(import.meta.dirname, '../..');
const OLD = process.env.LEGACY_DOCS_ROOT;
const CONTENT = path.join(DOCS, 'content/docs');
const REPORTS = path.join(DOCS, 'reports');

// 旧语言目录 → 新语言段（en 的源在 docs/pocketcloud，没有目录前缀）
const LOCALES = [
  { oldDir: '', newLocale: 'en', siteName: '/' },
  { oldDir: 'zh-CN', newLocale: 'zh', siteName: '/zh' },
  { oldDir: 'zh-TW', newLocale: 'zh-Hant', siteName: '/zh-Hant' },
  { oldDir: 'ja-JP', newLocale: 'ja', siteName: '/ja' },
  { oldDir: 'ko-KR', newLocale: 'ko', siteName: '/ko' },
  { oldDir: 'de-DE', newLocale: 'de', siteName: '/de' },
];

// 显式特例：这几页在新站换了位置或归宿
const OVERRIDES = {
  'contact/contact': { to: 'portable/contact', kind: 'product-contact' },
  search: { to: 'portable', kind: 'product-landing' }, // 旧全文搜索页取消
  'trouble_issue/connect_issue': { to: 'portable/troubleshooting/connect-issue', kind: 'merged' },
  'guides/users': { to: 'portable/guides/create-user', kind: 'merged' },
};
// 迁移时已决定删除的 Authing OSS 文档，见 docs/merge-plan.md §2.7。
const RETIRED = new Set([
  'guides/basics/console',
  'guides/basics/platform-guide/integrate-with-backend-app',
  'guides/basics/platform-guide/integrate-with-mobile-app',
  'guides/basics/platform-guide/integrate-with-regular-web-app',
  'guides/basics/platform-guide/integrate-with-spa',
]);
const RETIRE_REASON = 'Authing OSS 遗留功能已退役（合并计划 §2.7）';
// 旧站 `public/` 下的静态页：不走 VuePress 路由，语言段写在文件名里
// （`/policies/agreement_zh.html`）。只有实际存在的文件算旧链接，不生成
// 去后缀、加尾斜杠之类的别名——旧站对那些地址只回落首页。
// 键是去掉语言段的相对路径，值是新站 `portable/` 下的落点。
const STATIC_PAGES = {
  'policies/agreement': 'policies/user-agreement',
  'policies/privacy': 'policies/privacy-policy',
};
// 文件名里的语言段 → 新语言目录（旧站只发布过这六种语言）
const STATIC_FILE_LOCALES = { zh: 'zh', 'zh-TW': 'zh-Hant', en: 'en', 'ja-JP': 'ja', 'ko-KR': 'ko', 'de-DE': 'de' };
const SAFE_PATH = /^\/(?:[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*\/)*(?:[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*)?$/;

function walk(dir, base = '') {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (entry.name === 'images') continue; // 图片目录不产生 URL
      out.push(...walk(path.join(dir, entry.name), rel));
    } else if (entry.name.endsWith('.md')) {
      out.push(rel);
    }
  }
  return out;
}

function exists(p) {
  return existsSync(p);
}

function firstChild(portableDir, dirKey) {
  const metaPath = path.join(portableDir, dirKey, 'meta.json');
  if (!exists(metaPath)) {
    // 没有 meta.json：退而求其次，按目录里第一个 .mdx 当作落点
    const abs = path.join(portableDir, dirKey);
    if (!exists(abs)) return null;
    const files = readdirSync(abs).filter((f) => f.endsWith('.mdx')).sort();
    if (!files.length) return null;
    const childKey = `${dirKey}/${path.basename(files[0], '.mdx')}`;
    return resolvePage(childKey, portableDir);
  }
  const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
  const pages = Array.isArray(meta.pages) ? meta.pages : [];
  for (const candidate of pages) {
    if (typeof candidate !== 'string') continue;
    if (candidate === 'index' || candidate === '...') continue;
    const childKey = dirKey ? `${dirKey}/${candidate}` : candidate;
    const hit = resolvePage(childKey, portableDir);
    if (hit) return hit;
  }
  return null;
}

// 判断某个 slug 在目标语言里是否真的存在（`a/b` 可能是 a/b.mdx 或 a/b/index.mdx）
function resolvePage(slug, portableDir = path.join(CONTENT, 'zh/portable')) {
  if (slug === '') {
    return exists(path.join(portableDir, 'index.mdx')) ? 'portable' : null;
  }
  const file = path.join(portableDir, `${slug}.mdx`);
  const index = path.join(portableDir, slug, 'index.mdx');
  if (exists(file)) return `portable/${slug}`;
  if (exists(index)) return `portable/${slug}`;
  return null;
}

// 目标不存在时逐级上溯，最后兜底到产品落地页
function fallback(slug, portableDir) {
  let cur = slug;
  while (cur.includes('/')) {
    cur = cur.slice(0, cur.lastIndexOf('/'));
    const hit = resolvePage(cur, portableDir);
    if (hit) return hit;
  }
  return 'portable';
}

function targetFor(oldRelPath, portableDir) {
  const isIndex = path.basename(oldRelPath) === 'README.md';
  const relNoExt = isIndex
    ? path.dirname(oldRelPath) // README 代表它所在目录
    : oldRelPath.replace(/\.md$/, '');
  const key = relNoExt === '.' ? '' : relNoExt;

  const special = Object.hasOwn(OVERRIDES, key) ? OVERRIDES[key] : null;
  if (special) {
    if (!resolvePage(special.to.slice('portable'.length + 1), portableDir)) {
      throw new Error(`特例落点不存在：${portableDir} / ${special.to}`);
    }
    return special;
  }
  if (RETIRED.has(key)) return { to: '', kind: 'retired' };

  if (isIndex) {
    // 目录页：先看目录自己有没有 index，没有就落到第一个子页
    const own = resolvePage(key, portableDir);
    if (own) return { to: own, kind: 'page' };
    const child = firstChild(portableDir, key);
    if (child) return { to: child, kind: 'folder-first-child' };
    return { to: fallback(key, portableDir), kind: 'fallback' };
  }

  const hit = resolvePage(key, portableDir);
  if (hit) return { to: hit, kind: 'page' };
  return { to: fallback(key, portableDir), kind: 'fallback' };
}

function addRule(rules, from, rule) {
  if (!SAFE_PATH.test(from) || (rule.to && !SAFE_PATH.test(rule.to))) {
    throw new Error(`无效的 Nginx 路径：${from} → ${rule.to}`);
  }
  const prior = rules.get(from);
  if (prior && prior.to !== rule.to) {
    throw new Error(`旧路径落点冲突：${from}（${prior.source} / ${rule.source}）`);
  }
  if (!prior) rules.set(from, rule);
}

function buildHelpRules(rows) {
  const rules = new Map();
  const aliases = [];
  addRule(rules, '/', { to: '/', kind: 'home', source: 'docs/README.md' });
  addRule(rules, '/index.html', { to: '/', kind: 'home-alias', source: 'docs/README.md' });

  // 先保留实际发布的文件形态，再填充没有真实文件占用的别名。
  for (const row of rows.filter((entry) => entry.locale === 'en' && entry.kind !== 'static')) {
    const { from, to, kind, source } = row;
    if (kind === 'fallback') throw new Error(`请明确旧页面的落点或退役原因：${from}`);
    const rule = { to, kind, source, ...(kind === 'retired' ? { reason: RETIRE_REASON } : {}) };
    const bare = from.replace(/\/$/, '');
    const variants = [bare, `${bare}/`, `${bare}.html`, `${bare}/index.html`];
    const published = from.endsWith('/') ? [from, `${from}index.html`] : [`${from}.html`];
    for (const route of published) addRule(rules, route, rule);
    aliases.push({ variants, rule });
  }
  const published = new Set(rules.keys());
  for (const { variants, rule } of aliases) {
    for (const from of variants) {
      if (!published.has(from)) addRule(rules, from, rule);
    }
  }
  for (const { from, to, kind, source } of rows.filter((entry) => entry.kind === 'static')) {
    addRule(rules, from, { to, kind, source });
  }
  return [...rules].sort(([a], [b]) => a.localeCompare(b)).map(([from, rule]) => ({ from, ...rule }));
}

function main() {
  const { values } = parseArgs({ options: { status: { type: 'string', default: '307' } } });
  const status = Number(values.status);
  if (status !== 307 && status !== 308) throw new Error('--status 必须是 307 或 308');
  if (!OLD) throw new Error('请用 LEGACY_DOCS_ROOT 指定旧仓库根目录');
  const rows = [];
  const seen = new Set();

  for (const { oldDir, newLocale, siteName } of LOCALES) {
    const root = oldDir
      ? path.join(OLD, 'docs', oldDir, 'pocketcloud')
      : path.join(OLD, 'docs', 'pocketcloud');
    if (!exists(root)) throw new Error(`找不到旧站目录：${root}`);

    const portableDir = path.join(CONTENT, newLocale, 'portable');
    const files = walk(root).sort();

    for (const rel of files) {
      const fromPath = rel.endsWith('README.md')
        ? rel.slice(0, -'README.md'.length)
        : rel.replace(/\.md$/, '');
      const oldUrl = `${oldDir ? `/${oldDir}` : ''}/pocketcloud/${fromPath}`;
      if (seen.has(oldUrl)) throw new Error(`重复的旧 URL：${oldUrl}`);
      seen.add(oldUrl);
      const { to, kind } = targetFor(rel, portableDir);
      const newUrl = to ? `${siteName === '/' ? '' : siteName}/${to}` : '';

      rows.push({
        locale: newLocale,
        from: oldUrl,
        to: newUrl,
        kind,
        source: path.posix.join('docs', oldDir, 'pocketcloud', rel),
      });
    }
  }

  for (const [name, slug] of Object.entries(STATIC_PAGES)) {
    for (const [fileLocale, newLocale] of Object.entries(STATIC_FILE_LOCALES)) {
      const rel = `${name}_${fileLocale}.html`;
      const source = path.posix.join('docs/.vuepress/public', rel);
      if (!exists(path.join(OLD, source))) throw new Error(`找不到旧站静态页：${source}`);
      const target = resolvePage(slug, path.join(CONTENT, newLocale, 'portable'));
      if (!target) throw new Error(`静态页落点不存在：${newLocale}/portable/${slug}`);
      const prefix = LOCALES.find(({ newLocale: l }) => l === newLocale).siteName;
      rows.push({
        locale: newLocale,
        from: `/${rel}`,
        to: `${prefix === '/' ? '' : prefix}/${target}`,
        kind: 'static',
        source,
      });
    }
  }

  const rules = buildHelpRules(rows);
  const nginx = [
    '# 由 npm run legacy:map 生成，加载到 help.stationpc.com 的 HTTPS server 块。',
    '',
    ...rules.filter(({ kind }) => kind !== 'home').map(({ from, to, kind }) => (
      kind === 'retired'
        ? `location = ${from} { return 410; }`
        : `location = ${from} { return ${status} ${to}$is_args$args; }`
    )),
  ];
  const csv = ['locale,from,to,kind', ...rows.map((r) => `${r.locale},${r.from},${r.to},${r.kind}`)].join('\n');
  writeFileSync(path.join(REPORTS, 'url-map-full.csv'), `${csv}\n`);
  writeFileSync(path.join(DOCS, 'docs/deployment/nginx-help-legacy-redirects.conf'), `${nginx.join('\n')}\n`);
  const entries = rules.map((rule) => `    ${JSON.stringify(rule)}`).join(',\n');
  writeFileSync(path.join(REPORTS, 'help-legacy-routes.json'), `{\n  "status": ${status},\n  "rules": [\n${entries}\n  ]\n}\n`);
  console.log(`迁移记录 ${rows.length} 条，help 验收地址 ${rules.length} 个。`);
}

main();
