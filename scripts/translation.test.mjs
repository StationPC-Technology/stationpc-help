import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import locales from '../locales.json' with { type: 'json' };

const root = resolve(import.meta.dirname, '..');

test('Italian navigation follows the complete source tree in order', () => {
  const docs = join(root, 'content/docs');
  const navigation = (lang) => readdirSync(join(docs, lang), { recursive: true })
    .filter((path) => path.endsWith('meta.json')).sort();
  const files = navigation(locales.source);
  assert.deepEqual(navigation('it'), files);
  for (const path of files) {
    const read = (lang) => JSON.parse(readFileSync(join(docs, lang, path), 'utf8'));
    const italian = read('it');
    assert.ok(italian.title, path);
    assert.deepEqual(italian.pages, read(locales.source).pages, path);
  }
});

test('default sync includes Italian and content checks detect stale translations and broken JSX images', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'stationpc-translations-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'scripts'));
  for (const file of ['locales.json', 'scripts/check-content.mjs', 'scripts/update-sourcehash.mjs']) {
    copyFileSync(join(root, file), join(dir, file));
  }
  const run = (script, ...args) => spawnSync(process.execPath, [join(dir, 'scripts', script), ...args], { encoding: 'utf8' });
  const page = (lang) => join(dir, 'content/docs', lang, 'guide.mdx');
  for (const lang of locales.languages) {
    mkdirSync(join(dir, 'content/docs', lang), { recursive: true });
    writeFileSync(page(lang), '---\ntitle: NAS\n---\n');
  }
  const image = join(dir, 'public/images/en');
  mkdirSync(image, { recursive: true });
  writeFileSync(join(image, 'settings.png'), '');
  writeFileSync(page('it'), '---\ntitle: Guida\n---\n<ImageZoom src="/images/it/settings.png" />');
  assert.equal(run('update-sourcehash.mjs').status, 0);
  assert.match(readFileSync(page('it'), 'utf8'), /sourceHash: [a-f0-9]{12}/);
  assert.equal(run('check-content.mjs').status, 0);
  writeFileSync(page(locales.source), '---\ntitle: NAS 2\n---\n');
  rmSync(join(image, 'settings.png'));
  const stale = run('check-content.mjs');
  assert.equal(stale.status, 1);
  assert.match(stale.stdout, /it\/guide.mdx 已过期/);
  assert.match(stale.stdout, /it\/guide.mdx 死图/);
});
