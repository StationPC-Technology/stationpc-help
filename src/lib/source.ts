import { loader } from 'fumadocs-core/source';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { defineDocs } from 'fumadocs-mdx/macro';
import { z } from 'zod';
import { defaultLanguage, i18n, sourceLanguage } from './i18n';
import { docsContentRoute, docsImageRoute, docsRoute } from './shared';

// sidebarTitle 仅替换导航中的名称，正文、搜索和页面元数据仍使用 title。
// Roadmap 卡片页的额外 frontmatter 字段。
// - version: 下个版本（nextVer.mdx）的版本号与交付窗口说明
// - quarter: 季度分组键（如 2026-Q4 / 2027-H1），季度页按此归类
// - visibility: hidden/archived 不对外展示（无需删文件）
const roadmapPageSchema = pageSchema.extend({
  sidebarTitle: z.string().optional(),
  hideBreadcrumb: z.boolean().optional(),
  version: z.string().optional(),
  quarter: z.string().optional(),
  visibility: z.enum(['public', 'hidden', 'archived']).optional(),
});

// You can customize Zod schemas for frontmatter and `meta.json` here
// see https://fumadocs.dev/docs/mdx/collections
const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: roadmapPageSchema,
    async: false,
    lastModified: true,
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
  meta: {
    schema: metaSchema,
  },
});

export const source = loader(docs.toFumadocsSource(), {
  baseUrl: docsRoute,
  i18n,
  plugins: [lucideIconsPlugin()],
  pageTree: {
    // Shared meta.json entries can contain an explicit source-language link.
    // Resolve these aliases from the translated page without changing pages order.
    transformers: [{
      file(node, filePath) {
        if (filePath) {
          const file = this.storage.read(filePath);
          const label = file?.format === 'page' && file.data.sidebarTitle;
          return label ? { ...node, name: label } : node;
        }
        const prefix = `/${sourceLanguage}/`;
        if (this.locale === sourceLanguage || !node.url.startsWith(prefix)) return node;
        const target = this.storage.read(node.url.slice(prefix.length) + '.mdx');
        if (target?.format !== 'page') return node;
        return {
          ...node,
          name: target.data.sidebarTitle ?? target.data.title ?? node.name,
          url: this.options.url(target.slugs, this.locale),
        };
      },
    }],
  },
});

export function getPageImage(page: (typeof source)['$inferPage']) {
  const segments = [...page.slugs, 'image.png'];
  const prefix = page.locale && page.locale !== defaultLanguage ? `/${page.locale}` : '';

  return {
    segments,
    url: `${prefix}${docsImageRoute}/${segments.join('/')}`,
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
