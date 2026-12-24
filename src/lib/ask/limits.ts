import { isIP } from 'node:net';
import { z } from 'zod';

const question = z.string().trim().min(1).max(600);
const schema = z.strictObject({
  locale: z.string().max(16),
  path: z.string().max(512).regex(/^\/(?!\/)[^?#\\\s]+$/),
  question,
  history: z.array(question).max(3),
});

export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  return !!host && (origin === 'https://' + host || origin === 'http://' + host)
    && (request.headers.get('sec-fetch-site') ?? 'same-origin') === 'same-origin';
}

export async function readInput(request: Request) {
  const max = 12 * 1024;
  if (Number(request.headers.get('content-length')) > max || !request.body) return;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(max);
  let size = 0;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 8000);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.byteLength > max) return;
      bytes.set(value, size);
      size += value.length;
    }
    if (timedOut) return;
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size));
    return schema.safeParse(JSON.parse(text)).data;
  } catch {
    return;
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

// A bounded per-process budget also protects previews without a trusted proxy.
// nginx overwrites X-Real-IP. Never trust a client-selected X-Forwarded-For prefix.
export function createBudget() {
  let expires = 0;
  let total = 0;
  let running = 0;
  const counts = new Map<string, number>();
  return (headers: Headers, now = Date.now()) => {
    if (now >= expires) {
      counts.clear();
      expires = now + 60_000;
      total = 0;
    }
    const ip = headers.get('x-real-ip') ?? '';
    const client = isIP(ip) ? ip : 'direct';
    const count = counts.get(client) ?? 0;
    if (count >= 10 || total >= 60 || running >= 8) return;
    counts.set(client, count + 1);
    total++;
    running++;
    let released = false;
    return () => {
      if (!released) running--;
      released = true;
    };
  };
}
