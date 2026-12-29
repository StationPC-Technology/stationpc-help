// Run after npm run build. This test starts a loopback-only standalone server
// with a synthetic credential and replaces fetch inside that child, never in the app.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

function startOfflineServer() {
  const assert = require('node:assert/strict');
  process.env.DEEPSEEK_API_KEY = require('node:crypto').randomUUID();
  global.fetch = async (url, init) => {
    assert.equal(String(url), 'https://api.deepseek.com/chat/completions');
    assert.equal(init.headers.Authorization, 'Bearer ' + process.env.DEEPSEEK_API_KEY);
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'deepseek-flash');
    assert.equal(body.thinking.type, 'disabled');
    assert.equal(body.stream, true);
    assert.deepEqual(body.messages.map((m) => m.role), ['system', 'user']);
    const { documents, history, question } = JSON.parse(body.messages[1].content);
    assert.ok(documents.length > 0 && documents.length <= 4);
    const first = documents[0];
    const scope = first.url.match(/^\/(?:[^/]+\/)?(?:desktop|portable)\//)?.[0];
    assert.ok(scope);
    for (const doc of documents) {
      assert.ok(doc.url.startsWith(scope));
      assert.ok(doc.text.length <= 4500);
    }
    if (question === 'fail') return new Response('do not expose provider details', { status: 500 });
    let content = 'Test only [1]';
    if (question === 'Come faccio il backup dei file?') {
      assert.match(body.messages[0].content, /in Italiano\./);
      assert.equal(scope, '/it/desktop/');
      assert.ok(documents.some((doc) => doc.url === '/it/desktop/app-guide/backup'));
      content = 'Consulta la guida [1]';
    }
    if (question === 'unknown') content = 'NO_EVIDENCE';
    if (question === 'unverified') content = 'Test only [999]';
    if (question === 'follow up') {
      assert.deepEqual(history, ['如何备份文件？']);
      assert.ok(documents.some((doc) => doc.url.endsWith('/app-guide/backup')));
    }
    if (question === 'Summarize this page') {
      assert.equal(first.current, true);
      assert.match(first.text, /SD card/i);
    }
    const delta = JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }] });
    return new Response('data: ' + delta + '\r\n\r\ndata: [DONE]\r\n\r\n');
  };
  require('./.next/standalone/server.js');
}

async function chatFixture(t) {
  assert.ok(existsSync('.next/standalone/server.js'), 'Run npm run build first');
  const listener = createServer().listen(0, 'localhost');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  const child = spawn(process.execPath, ['-e', '(' + startOfflineServer.toString() + ')()'], {
    env: { HOSTNAME: 'localhost', PORT: String(port), NODE_ENV: 'production' },
    stdio: 'ignore',
  });
  t.after(() => child.kill());
  const origin = 'http://localhost:' + port;
  const url = origin + '/api/chat';
  for (let i = 0; i < 100; i++) {
    if ((await fetch(url, { method: 'HEAD' }).catch(() => null))?.ok) break;
    assert.equal(child.exitCode, null, 'standalone server exited');
    await delay(100);
  }
  const post = (data, source = origin) => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: source },
    body: JSON.stringify({ locale: 'zh', path: '/zh/desktop', history: [], ...data }),
  });
  const events = async (input) => {
    const response = await post(input);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    return (await response.text()).trim().split('\n').map((line) => JSON.parse(line));
  };

  return { events, post };
}

test('Italian Ask AI retrieves Italian guides, requests Italian answers and cites local pages', async (t) => {
  const { events } = await chatFixture(t);
  const italian = await events({ locale: 'it', path: '/it/desktop', question: 'Come faccio il backup dei file?' });
  assert.deepEqual(italian[0], { type: 'text', text: 'Consulta la guida [1]' });
  assert.match(italian.at(-1).sources[0].url, /^\/it\/desktop\//);
});

test('standalone chat scopes real documents and never returns arbitrary links or provider errors', async (t) => {
  const { events, post } = await chatFixture(t);
  const question = '如何备份文件？';
  assert.equal((await post({ question }, 'https://invalid.example')).status, 403);
  assert.equal((await post({ question, path: '/portable' })).status, 400);
  assert.equal((await post({ question, path: '/zh/desktop/does-not-exist' })).status, 400);
  const result = await events({ question });
  assert.equal(result[0].type, 'text');
  assert.deepEqual(result.at(-1).sources, [{ id: 1, title: '备份', url: '/zh/desktop/app-guide/backup' }]);
  assert.equal((await events({ question: 'follow up', history: [question] })).at(-1).type, 'done');
  const path = '/portable/backup/sd-backup';
  const english = await events({ question: 'Summarize this page', path, locale: 'en' });
  assert.equal(english.at(-1).sources[0].url, path);
  assert.deepEqual(await events({ question: 'unknown' }), [{ type: 'missing' }]);
  assert.deepEqual((await events({ question: 'unverified', path: '/zh/desktop/app-guide/backup' })).at(-1), { type: 'missing' });
  assert.deepEqual(await events({ question: 'fail', path: '/zh/desktop/app-guide/backup' }), [{ type: 'error' }]);
});
