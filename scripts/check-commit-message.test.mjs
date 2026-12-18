import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-commit-message.mjs', import.meta.url));

test('check commit messages in a fresh repository after a history rewrite', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'commit-check-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', [
    '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args,
  ], { cwd, encoding: 'utf8' }).trim();
  git('init', '--quiet', '--object-format=sha1');
  const tree = git('write-tree');
  const commit = (message, parent) =>
    git('commit-tree', tree, '-m', message, ...(parent ? ['-p', parent] : []));
  const check = (base, head) =>
    spawnSync(process.execPath, [script, '--range', base, head], { cwd, encoding: 'utf8' });

  const old = commit('历史提交');
  const next = commit('docs: update guides', old);
  const rewritten = commit('docs: publish guides');
  const invalid = commit('fix: update links\n\n中文正文', rewritten);
  const tip = commit('docs: add examples', invalid);
  for (const [base, head] of [
    [old, next], [old, rewritten], ['0'.repeat(40), rewritten], ['f'.repeat(40), rewritten],
  ]) {
    const result = check(base, head);
    assert.equal(result.status, 0, result.stderr);
  }
  for (const base of [rewritten, 'f'.repeat(40)]) {
    const result = check(base, tip);
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(invalid.slice(0, 12) + ', line 3: use English'));
  }
  assert.notEqual(check(rewritten, 'f'.repeat(40)).status, 0);
});
