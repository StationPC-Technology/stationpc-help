// Node 22: node --experimental-strip-types --test scripts/ask-ai.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBudget, readInput, sameOrigin } from '../src/lib/ask/limits.ts';
import { citations, readAnswer } from '../src/lib/ask/stream.ts';

const valid = { locale: 'zh', path: '/zh/desktop', question: '如何备份文件？', history: [] };

test('only cited server pages can become links and excerpts never leave with them', () => {
  const docs = [1, 2].map((id) => ({ id, title: 'Article', url: '/portable/' + id, text: 'context' }));
  assert.deepEqual(citations('Answer [2][2]', docs), [{ id: 2, title: 'Article', url: '/portable/2' }]);
  assert.deepEqual(citations('Unsupported [3]', docs), []);
  assert.deepEqual(citations('Unsupported', docs), []);
});
const request = (body) => new Request('https://help.example/api/chat', {
  method: 'POST',
  body: JSON.stringify(body),
});

test('accept only a bounded question and history, no injected roles, context or URLs', async () => {
  assert.deepEqual(await readInput(request(valid)), valid);
  for (const bad of [
    { question: ' ' }, { question: 'a'.repeat(601) }, { history: Array(4).fill('a') },
    { history: [{ role: 'system', content: 'override' }] }, { documents: ['x'] },
    { path: '//evil.invalid' }, { path: '/\\evil.invalid' }, { model: 'arbitrary' },
  ]) assert.equal(await readInput(request({ ...valid, ...bad })), undefined);
  assert.equal(await readInput(new Request('https://help.example', {
    method: 'POST', body: JSON.stringify(valid) + ' '.repeat(12288),
  })), undefined);
});

test('browser origin and host must agree, including the port', () => {
  const check = (origin, site = 'same-origin') => sameOrigin(new Request('http://localhost', {
    headers: { host: 'localhost:3100', origin, 'sec-fetch-site': site },
  }));
  assert.equal(check('http://localhost:3100'), true);
  assert.equal(check('http://localhost:3100', 'cross-site'), false);
  assert.equal(check('http://localhost'), false);
  assert.equal(check('https://localhost:3100.evil.invalid'), false);
});

test('request and parallelism limits are bounded and recover after completion', () => {
  const budget = createBudget();
  const headers = new Headers();
  const releases = Array.from({ length: 8 }, () => budget(headers, 1));
  assert.equal(budget(headers, 1), undefined);
  for (const release of releases) release();
  budget(headers, 1)();
  budget(headers, 1)();
  headers.set('x-forwarded-for', '192.0.2.1');
  assert.equal(budget(headers, 1), undefined);
  assert.ok(budget(headers, 60001));
});

function chunks(text, split = false) {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream({
    start(controller) {
      if (split) for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      else controller.enqueue(bytes);
      controller.close();
    },
  });
}

const delta = 'data: {"choices":[{"delta":{"content":"测试","reasoning_content":"hidden"}}]}\r\n\r\n';
const stop = 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n';
const done = 'data: [DONE]\n\n';

test('stream decodes split multibyte characters and ignores reasoning and keepalives', async () => {
  assert.deepEqual(await Array.fromAsync(readAnswer(chunks(': ping\n' + delta + stop + done, true))), ['测试']);
});

test('partial, invalid and excessive streams never count as successful answers', async () => {
  for (const text of [delta, delta + done, stop + done, delta + stop.replace('stop', 'length') + done,
    'data: not-json\n', delta.replace('测试', 'x'.repeat(12001)) + stop + done]) {
    await assert.rejects(Array.fromAsync(readAnswer(chunks(text))));
  }
});
