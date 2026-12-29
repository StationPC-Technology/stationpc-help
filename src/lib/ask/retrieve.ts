import { getSearchAPI } from '@/lib/search-api';
import { getLLMText, source } from '@/lib/source';
import { isProductSlug } from '@/lib/products';

type Page = (typeof source)['$inferPage'];

const filler = new Set(
  'the and for what how can you your do does is are to my this that in an of with from please about page it on i a de le la des les der die das ich wie und el los que en 如何 怎么 怎样 可以 什么 我 的 了 吗 在 要 是 有 这 个 一个 这个 请 问 一下 什么样 哪些 该 需要 进行 到 和'.split(' '),
);

const italianFiller = new Set(
  'come posso faccio per il lo la gli le un una uno di del della dei delle da al alla e o su sul sulla con che cosa è si mi mio mia miei'.split(' '),
);

function keywords(value: string, locale: string) {
  const words = new Intl.Segmenter(locale, { granularity: 'word' }).segment(value.normalize('NFKC').toLowerCase());
  const terms = new Set<string>();
  for (const { segment, isWordLike } of words) {
    if (locale === 'it' && italianFiller.has(segment)) continue;
    if (isWordLike && !filler.has(segment) && segment.length <= 48) terms.add(segment);
    if (terms.size >= 12) break;
  }
  return [...terms];
}

// Only resolve public, canonical pages from our loader. No URL fetching, even for
// a caller-supplied path or a search hit. A product landing page scopes the search.
export function findPage(locale: string, path: string) {
  return source.getPages(locale).find((page) => page.url === path);
}

function excerpt(text: string, terms: string[], size: number) {
  const clean = text
    .replace(/ \[#[^\]\n]*\]/g, '')
    .replace(/!\[[^\]\n]*\]\([^)\n]*\)|<[^>\n]+>/g, '')
    .replace(/\[([^\]\n]+)\]\([^)\n]*\)/g, '$1')
    .replace(/\n{3,}/g, '\n\n');
  if (clean.length <= size) return clean;

  const lower = clean.toLowerCase();
  let best = 0;
  let score = 0;
  for (let start = 0; start < lower.length; start += Math.floor(size / 2)) {
    const part = lower.slice(start, start + size);
    const matches = terms.filter((term) => part.includes(term)).length;
    if (matches > score) {
      score = matches;
      best = start;
    }
  }
  return clean.slice(best, best + size);
}

export async function retrieve(page: Page, question: string, history: string[]) {
  const locale = page.locale!;
  const root = page.slugs[0];
  const product = isProductSlug(root) ? root : undefined;
  const article = !product || page.slugs.length > 1;
  const pages = new Map(
    source.getPages(locale)
      .filter((p) => product
        ? p.slugs[0] === product && p.slugs.length > 1
        : !isProductSlug(p.slugs[0]))
      .map((p) => [p.url, p]),
  );

  const terms = keywords(question, locale);
  const previous = keywords(history.slice(-2).reverse().join(' '), locale);
  const ranked = new Map<Page, number>();
  const search = getSearchAPI(locale);
  async function collect(words: string[], weight: number) {
    if (!words.length) return;
    const results = await search.search(words.join(' '), { tag: product });
    const seen = new Set<Page>();
    for (const hit of results) {
      const candidate = pages.get(hit.url.split('#')[0]!);
      if (!candidate || seen.has(candidate)) continue;
      seen.add(candidate);
      const title = candidate.data.title.toLowerCase();
      const titleScore = words.filter((term) => title.includes(term)).length;
      const penalty = candidate.slugs.includes('changelog') ? 0.3 : 1;
      const score = weight * penalty * (1 / seen.size + titleScore);
      ranked.set(candidate, (ranked.get(candidate) ?? 0) + score);
    }
  }
  await collect(terms, 1);
  await collect(previous, 0.45);
  if (article) ranked.set(page, Infinity);

  const candidates = [...ranked].sort((a, b) => b[1] - a[1]).slice(0, 4);
  return Promise.all(candidates.map(async ([doc], i) => ({
    id: i + 1,
    title: doc.data.title,
    url: doc.url,
    current: doc === page,
    text: excerpt(await getLLMText(doc), [...terms, ...previous], doc === page ? 4500 : 2300),
  })));
}
