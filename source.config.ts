import { defineConfig } from 'fumadocs-mdx/config';
import type { Program } from 'estree';

// 显式导入 ImageZoom 的 MDX 会跳过全局组件映射。
// 仅在编译正文时替换该导入，避免一张图片同时绑定两个查看器。
function useDocImageZoom() {
  return (tree: Program) => {
    for (const node of tree.body) {
      if (
        node.type === 'ImportDeclaration' &&
        node.source.value === 'fumadocs-ui/components/image-zoom' &&
        node.specifiers.every((item) =>
          item.type === 'ImportSpecifier' && item.imported.type === 'Identifier' && item.imported.name === 'ImageZoom'
        )
      ) {
        node.source = { type: 'Literal', value: '@/components/mdx' };
      }
    }
  };
}

export default defineConfig({
  mdxOptions: {
    // 图片按语言引用 /images/<语言>/...（默认语言 en 用 /images/en/...）。
    // 语言目录下缺图时由 next.config 的 afterFiles rewrite 回退到 /images/common/，
    // 因此构建期不能要求语言专属文件存在（useImport:false + onError:'ignore'）。
    // 文件存在时仍会附带 width/height，减少布局偏移。
    recmaPlugins: [useDocImageZoom],
    remarkImageOptions: { useImport: false, onError: 'ignore' },
  },
});
