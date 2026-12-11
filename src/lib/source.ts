import { docs } from 'collections/server';
import { loader } from 'fumadocs-core/source';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { i18n } from './i18n';
import { docsContentRoute, docsImageRoute, docsRoute } from './shared';

// See https://fumadocs.dev/docs/headless/source-api for more info
export const source = loader({
  baseUrl: docsRoute,
  source: docs.toFumadocsSource(),
  i18n,
  plugins: [lucideIconsPlugin()],
});

export function getPageImage(page: (typeof source)['$inferPage']) {
  const segments = [...page.slugs, 'image.png'];

  return {
    segments,
    url: `${docsImageRoute}/${segments.join('/')}`,
  };
}

export function getPageMarkdownUrl(page: (typeof source)['$inferPage']) {
  const segments = [...page.slugs, 'content.md'];

  return {
    segments,
    url: `/${page.locale}${docsContentRoute}/${segments.join('/')}`,
  };
}

export async function getLLMText(page: (typeof source)['$inferPage']) {
  const processed = (await page.data.getText('processed')).trim();

  // 聚合页（正文只有一个组件，如 <ChangelogTimeline />）自身没有正文，
  // 直接导出只会得到一行组件标签。把同前缀的子页面正文拼进来，
  // 让 View as markdown / LLM 爬虫拿到实际内容。
  if (/^<[A-Z][^>]*\/>$/s.test(processed)) {
    const children = source
      .getPages(page.locale)
      .filter(
        (child) =>
          child.slugs.length > page.slugs.length &&
          page.slugs.every((seg, i) => child.slugs[i] === seg),
      )
      .sort((a, b) =>
        b.slugs[page.slugs.length].localeCompare(a.slugs[page.slugs.length]),
      );

    if (children.length > 0) {
      const sections = await Promise.all(
        children.map(async (child) => {
          const body = (await child.data.getText('processed')).trim();
          return `## ${child.data.title} (${child.url})\n\n${body}`;
        }),
      );
      return `# ${page.data.title} (${page.url})\n\n${sections.join('\n\n')}`;
    }
  }

  return `# ${page.data.title} (${page.url})

${processed}`;
}
