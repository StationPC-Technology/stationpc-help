import { defineConfig, defineDocs } from 'fumadocs-mdx/config';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import lastModified from 'fumadocs-mdx/plugins/last-modified';
import { z } from 'zod';

// Roadmap 卡片页的额外 frontmatter 字段。
// - version: 下个版本（nextVer.mdx）的版本号与交付窗口说明
// - quarter: 季度分组键（如 2026-Q4 / 2027-H1），季度页按此归类
// - visibility: hidden/archived 不对外展示（无需删文件）
const roadmapPageSchema = pageSchema.extend({
  version: z.string().optional(),
  quarter: z.string().optional(),
  visibility: z.enum(['public', 'hidden', 'archived']).optional(),
});

// You can customize Zod schemas for frontmatter and `meta.json` here
// see https://fumadocs.dev/docs/mdx/collections
export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: roadmapPageSchema,
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
  meta: {
    schema: metaSchema,
  },
});

export default defineConfig({
  plugins: [lastModified()],
  mdxOptions: {
    // 图片按语言引用 /images/<语言>/...（默认语言 en 用 /images/en/...）。
    // 语言目录下缺图时由 next.config 的 afterFiles rewrite 回退到 /images/common/，
    // 因此构建期不能要求语言专属文件存在（useImport:false + onError:'ignore'）。
    // 文件存在时仍会附带 width/height，减少布局偏移。
    remarkImageOptions: { useImport: false, onError: 'ignore' },
  },
});
