export interface Citation {
  id: number;
  title: string;
  url: string;
}

export function citations(answer: string, docs: Citation[]): Citation[] {
  const used = new Set(Array.from(answer.matchAll(/\[(\d+)\]/g), (match) => Number(match[1])));
  if (!used.size || [...used].some((id) => !docs.some((doc) => doc.id === id))) return [];
  return docs.filter(({ id }) => used.has(id)).map(({ id, title, url }) => ({ id, title, url }));
}

export type ChatEvent =
  | { type: 'text'; text: string }
  | { type: 'done'; sources: Citation[] }
  | { type: 'missing' | 'error' };

// Both DeepSeek SSE and the browser's NDJSON response can split UTF-8 and lines.
export async function* lines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let rest = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const parts = (rest + decoder.decode(value, { stream: true })).split('\n');
      rest = parts.pop()!;
      if (rest.length > 65536) throw new Error('Oversized frame');
      for (const part of parts) yield part.trim();
    }
    rest += decoder.decode();
    if (rest) yield rest.trim();
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function* readAnswer(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  let length = 0;
  let complete = false;
  for await (const line of lines(body)) {
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (data === '[DONE]') {
      if (!complete || !length) break;
      return;
    }
    const chunk = JSON.parse(data);
    if (chunk.error) break;
    const choice = chunk.choices?.[0];
    const text = choice?.delta?.content;
    if (typeof text === 'string' && text) {
      length += text.length;
      if (length > 12000) break;
      yield text;
    }
    if (choice?.finish_reason) {
      if (choice.finish_reason !== 'stop') break;
      complete = true;
    }
  }
  throw new Error('Incomplete answer');
}
