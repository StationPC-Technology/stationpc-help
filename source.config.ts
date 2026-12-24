import { defineConfig } from 'fumadocs-mdx/config';

export default defineConfig({
  mdxOptions: {
    // 图片按语言引用 /images/<语言>/...（默认语言 en 用 /images/en/...）。
    // 语言目录下缺图时由 next.config 的 afterFiles rewrite 回退到 /images/common/，
    // 因此构建期不能要求语言专属文件存在（useImport:false + onError:'ignore'）。
    // 文件存在时仍会附带 width/height，减少布局偏移。
    remarkImageOptions: { useImport: false, onError: 'ignore' },
  },
});
