#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const legacy = readJson(resolve(root, 'reports/help-legacy-routes.json'));
const locales = readJson(resolve(root, 'locales.json'));
const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const markdownHeaders = { accept: 'text/markdown' };
const searchTerms = { en: 'backup', zh: '备份', 'zh-Hant': '備份', ja: 'バックアップ', ko: '백업', de: 'Backup', fr: 'sauvegarde', es: 'copia', it: 'archiviazione' };
const queries = '?from=qr&from=manual&ref=%E6%B5%8B%E8%AF%95%2F%2B';
const agents = { 'http:': new http.Agent({ keepAlive: true }), 'https:': new https.Agent({ keepAlive: true }) };

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function save(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

function hash(body) {
  return createHash('sha256').update(body).digest('hex');
}

function sets(path) {
  return [...new Set(path)];
}

function title(body) {
  return body.toString().match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? '';
}

function metadata(body, origin) {
  const text = body.toString();
  const links = [...text.matchAll(/<link\b[^>]*\brel="(?:canonical|alternate)"[^>]*>/g)].map(([tag]) => [
    tag.match(/\brel="([^"]+)"/)?.[1],
    tag.match(/\bhrefLang="([^"]+)"/i)?.[1],
    tag.match(/\bhref="([^"]+)"/)?.[1],
  ]);
  const canonical = links.find(([rel]) => rel === 'canonical')?.[2] ?? '';
  const alternate = Object.fromEntries(links.filter(([, lang, href]) => lang && href).map(([, lang, href]) => [lang, href]));
  const image = text.match(/<meta\b[^>]*\bproperty="og:image"[^>]*\bcontent="([^"]+)"/)?.[1] ?? '';
  const normalize = (url) => {
    if (!url) return '';
    const parsed = new URL(url);
    return parsed.origin === origin ? parsed.pathname + parsed.search : parsed.href;
  };
  return {
    canonical: normalize(canonical),
    alternate: Object.fromEntries(Object.entries(alternate).sort().map(([lang, href]) => [lang, normalize(href)])),
    image: normalize(image),
  };
}

function fetchOnce(url, headers, pin) {
  const transport = url.protocol === 'https:' ? https : http;
  return new Promise((accept, reject) => {
    const request = transport.get(url, {
      headers,
      agent: agents[url.protocol],
      lookup: pin ? (hostname, options, callback) => {
        const family = isIP(pin);
        if (options.all) callback(null, [{ address: pin, family }]);
        else callback(null, pin, family);
      } : undefined,
      signal: AbortSignal.timeout(20000),
    }, (response) => {
      const ip = response.socket.remoteAddress;
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => accept({
        ip, status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks),
      }));
    });
    request.on('error', reject);
  });
}

async function request(url, headers, pin) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetchOnce(url, headers, pin);
    } catch (error) {
      if (attempt === 3) throw error;
    }
  }
}

async function trace(check, target, pin) {
  const hops = [];
  let url = new URL(check.path, target);
  const visited = new Set();
  for (let i = 0; i < 7; i++) {
    if (url.origin !== target.origin) throw new Error(`请求跨域：${url.href}`);
    if (visited.has(url.href)) throw new Error(`重定向循环：${url.href}`);
    visited.add(url.href);
    const response = await request(url, check.headers, pin);
    const location = response.headers.location ?? '';
    hops.push({ status: response.status, location, ip: response.ip });
    if (!redirectStatuses.has(response.status) || !location) {
      return { ...response, path: url.pathname + url.search, hops };
    }
    url = new URL(location, url);
  }
  throw new Error('重定向超过 6 跳');
}

async function batch(items, concurrency, operation) {
  let index = 0;
  let complete = 0;
  const results = new Array(items.length);
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await operation(items[current]);
      complete++;
      if (complete % 1000 === 0) console.log(`已检查 ${complete}/${items.length}`);
    }
  }));
  return results;
}

function appChecks(manifest) {
  const checks = [];
  const add = (path, kind, headers) => checks.push({ path, kind, ...(headers && { headers }) });
  const addHistory = (path) => add(path, 'history');
  for (const route of Object.keys(manifest.routes)) {
    const [, lang, ...segments] = route.split('/');
    if (!locales.languages.includes(lang)) continue;
    const slug = segments.join('/');
    const prefix = lang === locales.default ? '' : '/' + lang;
    const publicPath = slug ? `${prefix}/${slug}` : prefix || '/';
    if (slug.startsWith('og/')) {
      if (prefix) add(route, 'image');
      else add('/' + slug, 'image');
    } else if (slug.startsWith('llms.mdx/')) {
      add(route, 'markdown');
    } else if (!slug) {
      add(publicPath, 'home');
      addHistory(`${prefix}/docs`);
      if (!prefix) addHistory('/en/docs');
    } else {
      add(publicPath, 'page');
      add(publicPath + '/', 'page');
      if (!prefix) add(route, 'page');
      add(publicPath + '.md', 'markdown');
      add(publicPath, 'markdown', markdownHeaders);
      const historical = slug.startsWith('desktop/') ? slug.slice('desktop/'.length) : slug;
      if (historical !== slug || slug === 'desktop' || slug === 'contact' || slug.startsWith('policies/')) {
        const suffix = slug === 'desktop' ? '' : '/' + historical;
        for (const base of prefix ? [prefix] : ['', '/en']) {
          addHistory(`${base}/docs${suffix}`);
          if (suffix && historical !== slug) addHistory(`${base}/docs${suffix}.md`);
        }
      }
    }
  }
  add('/llms.txt', 'text');
  add('/llms-full.txt', 'text');
  for (const locale of locales.languages) {
    assert(searchTerms[locale], `缺少 ${locale} 搜索测试词`);
    add(`/api/search?locale=${locale}&query=${encodeURIComponent(searchTerms[locale])}`, 'search');
  }
  return [...new Map(checks.map((check) => [id(check), check])).values()];
}

function legacyChecks() {
  const checks = legacy.rules.map((rule) => ({ path: rule.from, kind: 'legacy', rule }));
  const example = legacy.rules.find(({ from }) => from === '/pocketcloud/video_tutorial/installation/pocketcloud.html');
  checks.push({ path: example.from + queries, kind: 'legacy', rule: example });
  checks.push({ path: '/pocketcloud/__cutover_probe_unknown__', kind: 'missing' });
  return checks;
}

function id(check) {
  return `${check.kind} ${check.path}`;
}

function fixedEnglishMarkdown(check, previous) {
  return check.kind === 'markdown'
    && check.path.startsWith('/en/llms.mdx/')
    && previous?.status === 404
    && previous.path === check.path.slice('/en'.length)
    && previous.hops.length === 2
    && previous.hops[0].status === 307;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function summarize(check, response, origin) {
  const media = response.headers['content-type']?.split(';')[0] ?? '';
  const { status, path, body, hops } = response;
  const result = { status, path, media, hops };
  if (media === 'text/html') result.title = title(body);
  if (check.kind === 'page' || check.kind === 'legacy') {
    result.metadata = metadata(body, origin);
  }
  if (['markdown', 'text'].includes(check.kind)) result.hash = hash(body);
  if (check.kind === 'search') {
    const records = JSON.parse(body);
    assert(Array.isArray(records) && records.some((item) => typeof item.url === 'string'), '搜索没有返回有效文档');
  }
  return result;
}

function validate(check, result, historyBaseline) {
  const { kind, rule } = check;
  const { status, path, media, hops } = result;
  if (kind === 'missing') return assert(status === 404, `未知旧路径应返回 404，实际 ${status}`);
  if (kind === 'history') {
    if (!historyBaseline || historyBaseline.status !== 200) return;
    assert(status === 200 && path === historyBaseline.path && media === historyBaseline.media, '已有效的历史路径回归');
    return;
  }
  if (kind === 'legacy') {
    if (rule.kind === 'retired') return assert(status === 410 && hops.length === 1, '退役页面应直接返回 410');
    const search = new URL(check.path, 'https://help.stationpc.com').search;
    const expectedHops = rule.kind === 'home' ? 1 : 2;
    assert(hops.length === expectedHops, `期望 ${expectedHops - 1} 次跳转，实际 ${hops.length - 1} 次`);
    assert(status === 200 && media === 'text/html' && path === rule.to + search, `旧站落点错误：${status} ${path}`);
    if (expectedHops === 2) assert(hops[0].status === legacy.status, `应返回 ${legacy.status}`);
    if (rule.to !== '/') assert(result.title && result.metadata.canonical === rule.to, '落点未返回对应文章');
    return;
  }
  assert(status === 200, `期望 200，实际 ${status} ${path}`);
  if (kind === 'image') assert(media === 'image/png', `图像类型错误：${media}`);
  if (kind === 'markdown') assert(media === 'text/markdown', `Markdown 类型错误：${media}`);
  if (kind === 'text') assert(media === 'text/plain', `文本类型错误：${media}`);
  if (kind === 'search') assert(media === 'application/json', `搜索响应类型错误：${media}`);
  if (kind === 'home') assert(media === 'text/html', `首页类型错误：${media}`);
  if (kind === 'page') {
    const { canonical, alternate, image } = result.metadata;
    assert(media === 'text/html' && result.title && canonical === path, '文章标题或 canonical 不匹配');
    assert(Object.keys(alternate).length > 0 && Object.values(alternate).every((href) => href.startsWith('/')), 'hreflang 指向错误域名');
    assert(image.startsWith('/'), 'OG 图片指向错误域名');
  }
}

function compare(before, after, allowContentChange) {
  const pick = ({ hops, hash, ...result }) => ({
    ...result,
    statuses: hops.map(({ status }) => status),
    ...(hash && !allowContentChange && { hash }),
  });
  return JSON.stringify(pick(before)) === JSON.stringify(pick(after));
}

function discover(text, target) {
  const paths = [...text.matchAll(/(?:https?:\/\/help\.stationpc\.com)?\/pocketcloud(?:\/[a-zA-Z0-9_.-]+)*\/?/g)]
    .map(([value]) => new URL(value, target).pathname);
  return sets(paths.filter((path) => path === '/pocketcloud' || path.startsWith('/pocketcloud/')));
}

async function snapshot(target, options, concurrency) {
  const homepage = await trace({ path: '/' }, target, options.resolve);
  assert(homepage.status === 200 && homepage.body.length, '旧站首页不可用');
  const rootHash = hash(homepage.body);
  const known = new Set(legacy.rules.map(({ from }) => from));
  const extra = options.extra ? readFileSync(options.extra, 'utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean) : [];
  const seen = new Set();
  const results = [];
  const scripts = [...homepage.body.toString().matchAll(/<script\b[^>]*\bsrc="([^"]*\/app\.[^"]+\.js)"/g)]
    .map(([, url]) => new URL(url, target)).filter((url) => url.origin === target.origin);
  const resources = await batch(scripts, concurrency, async (url) => (await request(url, {}, options.resolve)).body.toString());
  let next = sets([...known, ...extra.flatMap((line) => discover(line, target)), ...resources.flatMap((text) => discover(text, target))]);
  while (next.length) {
    next.forEach((path) => seen.add(path));
    const entries = await batch(next, concurrency, async (path) => {
      try {
        const response = await trace({ path }, target, options.resolve);
        const body = response.body;
        const pageTitle = title(body);
        const real = response.status === 200 && !!pageTitle && (
          path === '/' || path === '/index.html' || (hash(body) !== rootHash && pageTitle !== title(homepage.body))
        );
        return {
          path, real, title: pageTitle, status: response.status, final: response.path, hops: response.hops,
          ...(real && { links: discover(body.toString(), target) }),
        };
      } catch (error) {
        return { path, error: error.message };
      }
    });
    results.push(...entries.map(({ links, ...entry }) => entry));
    next = sets(entries.flatMap((entry) => entry.links ?? [])).filter((path) => !seen.has(path));
  }
  const uncovered = results.filter(({ path, real }) => real && !known.has(path));
  const errors = results.filter(({ error, status }) => error || status >= 500);
  return { results, uncovered, errors };
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(['target', 'origin', 'out', 'manifest', 'baseline', 'allow', 'resolve', 'concurrency', 'extra', 'digest'].map((name) => [name, { type: 'string' }])),
  });
  const [mode] = positionals;
  assert(positionals.length === 1 && ['snapshot', 'record', 'verify'].includes(mode), '命令须为 snapshot、record 或 verify');
  assert(mode !== 'verify' || values.baseline, 'verify 需要 --baseline');
  assert(mode === 'snapshot' || values.target, '请用 --target 指定验收站点');
  assert(!values.resolve || isIP(values.resolve), '--resolve 须为 IP 地址');
  const concurrency = Number(values.concurrency ?? 6);
  assert(Number.isInteger(concurrency) && concurrency > 0, '--concurrency 须为正整数');
  const target = new URL(values.target ?? 'https://help.stationpc.com');
  const origin = new URL(values.origin ?? target).origin;
  const out = values.out ?? `reports/url-verify/${mode}.json`;
  if (mode === 'snapshot') {
    const result = await snapshot(target, values, concurrency);
    save(out, { target: target.origin, time: new Date().toISOString(), ...result });
    console.log(`采集 ${result.results.length} 个旧地址，真实页面 ${result.results.filter((entry) => entry.real).length} 个，未覆盖 ${result.uncovered.length} 个，采集失败 ${result.errors.length} 个。报告：${out}`);
    process.exitCode = Number(result.uncovered.length + result.errors.length > 0);
    return;
  }

  const manifest = readJson(values.manifest ?? resolve(root, '.next/prerender-manifest.json'));
  const checks = appChecks(manifest);
  const baseline = values.baseline && readJson(values.baseline);
  if (baseline) {
    const failed = baseline.results.filter(({ check, result, error }) => error && !fixedEnglishMarkdown(check, result));
    assert(failed.length === 0, `基线仍有 ${failed.length} 个未解决的错误，请先修正或重新采集`);
  }
  const before = new Map((baseline?.results ?? []).map((entry) => [id(entry.check), entry.result]));
  const allowed = new Set(values.allow ? readJson(values.allow) : []);
  if (mode === 'verify') {
    const active = new Set(checks.map(id));
    for (const entry of baseline.results) {
      if (!active.has(id(entry.check))) checks.push(entry.check);
    }
    checks.push(...legacyChecks());
  }
  const results = await batch(checks, concurrency, async (check) => {
    let result;
    try {
      result = summarize(check, await trace(check, target, values.resolve), origin);
      const previous = before.get(id(check));
      if (mode === 'record' && fixedEnglishMarkdown(check, result)) {
        return { check, result, knownIssue: '英文 Markdown 直链已知 307 → 404' };
      }
      validate(check, result, previous);
      if (mode === 'verify' && !['legacy', 'missing', 'history'].includes(check.kind)) {
        const expected = allowed.has(check.path);
        assert(previous || expected, '新地址不在预期差异清单');
        if (fixedEnglishMarkdown(check, previous)) {
          const alias = check.path.replace(/^\/en\/llms\.mdx(.*)\/content\.md$/, '$1.md');
          const expectedBody = before.get(`markdown ${alias}`);
          assert(result.path === check.path && result.hops.length === 1, '英文 Markdown 直链应直接返回 200');
          assert(expected || (expectedBody?.status === 200 && expectedBody.hash === result.hash), '英文 Markdown 与原有 .md 内容不符');
        } else if (previous) {
          assert(compare(previous, result, expected), '响应与生产基线不符');
        }
      }
      return { check, result };
    } catch (error) {
      return { check, result, error: error.message };
    }
  });
  const failed = results.filter(({ error }) => error);
  const knownIssues = results.filter(({ knownIssue }) => knownIssue).length;
  save(out, {
    target: target.origin, origin, digest: values.digest, pinnedIp: values.resolve, time: new Date().toISOString(),
    passed: results.length - failed.length - knownIssues, failed: failed.length, knownIssues, results,
  });
  for (const item of failed.slice(0, 20)) console.error(id(item.check), item.error);
  console.log(`通过 ${results.length - failed.length - knownIssues}/${results.length}，已知问题 ${knownIssues}，失败 ${failed.length}。报告：${out}`);
  process.exitCode = Number(failed.length > 0);
}
try {
  await main();
} finally {
  for (const agent of Object.values(agents)) agent.destroy();
}
