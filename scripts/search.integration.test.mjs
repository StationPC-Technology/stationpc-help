// Run after npm run build with Node 22: node --experimental-strip-types --test scripts/search.integration.test.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import locales from '../locales.json' with { type: 'json' };
import { getProductLabels } from '../src/lib/product-labels.ts';

test('search breadcrumbs follow each result’s product and locale', async (t) => {
  const host = '127.0.0.1';
  const listener = createServer().listen(0, host);
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  const server = spawn(process.execPath, ['.next/standalone/server.js'], {
    env: { HOSTNAME: host, PORT: String(port), NODE_ENV: 'production' },
    stdio: 'ignore',
  });
  t.after(() => server.kill());
  const endpoint = `http://${host}:${port}/api/search`;
  for (let i = 0; i < 100; i++) {
    if ((await fetch(endpoint).catch(() => null))?.ok) break;
    assert.equal(server.exitCode, null, 'Run npm run build first');
    await delay(100);
  }

  async function search(locale, query, scope = '') {
    const params = new URLSearchParams({ locale, query });
    if (scope) params.set('scope', scope);
    const response = await fetch(endpoint + '?' + params);
    assert.equal(response.status, 200);
    return response.json();
  }

  const ai = await search('zh', 'ai', 'desktop');
  const release = ai.find((item) => item.url === '/zh/desktop/changelog/2026.08.26');
  assert.deepEqual(release.breadcrumbs, ['帮助中心', '桌面 NAS', '版本记录']);
  assert.ok(ai.some((item) => item.type === 'heading' && item.url === release.url + '#ai-助手'));
  const models = ai.find((item) => item.url === '/zh/desktop/settings/ai-models');
  assert.deepEqual(models.breadcrumbs, ['帮助中心', '桌面 NAS', '系统设置']);
  assert.equal(models.content, 'AI 模型');
  const shared = await search('zh', '保修');
  assert.deepEqual(shared.find((item) => item.url === '/zh/policies/privacy-policy').breadcrumbs,
    ['帮助中心', '法务与隐私']);

  const italian = await search('it', 'compatibilità', 'desktop');
  assert.ok(italian.some((item) => item.url.startsWith('/it/desktop/compatible/')));
  assert.ok(italian.every((item) => item.url.startsWith('/it/desktop')));

  for (const locale of locales.languages) {
    const prefix = locale === locales.default ? '' : '/' + locale;
    const expected = locale === 'zh'
      ? { desktop: '桌面 NAS', portable: '便携式 NAS' }
      : getProductLabels(locale).line;
    const home = await search(locale, 'NAS');
    for (const [scope, brand] of [['desktop', 'StationOS Pro'], ['portable', 'PocketCloud']]) {
      const path = prefix + '/' + scope;
      const belongs = (item) => item.url === path || item.url.startsWith(path + '/') || item.url.startsWith(path + '#');
      const scoped = await search(locale, brand, scope);
      assert.ok(scoped.every(belongs), path);
      assert.ok(scoped.some((item) => item.content.includes(brand)), path);
      for (const results of [home.filter(belongs), scoped]) {
        const pages = results.filter((item) => item.type === 'page' && item.breadcrumbs);
        assert.ok(pages.length, path);
        for (const page of pages) assert.equal(page.breadcrumbs[1], expected[scope], page.url);
      }
    }
  }
});
