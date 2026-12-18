import defaultMdxComponents from 'fumadocs-ui/mdx';
import { ImageZoom } from 'fumadocs-ui/components/image-zoom';
import { Tab, Tabs as FumadocsTabs } from 'fumadocs-ui/components/tabs';
import { Steps, Step } from 'fumadocs-ui/components/steps';
import type { MDXComponents } from 'mdx/types';
import type { ComponentProps, ImgHTMLAttributes } from 'react';
import { VideoEmbed } from './video-embed';
import { ContactInfo } from './contact-info';
import { ChangelogTimeline } from './changelog-timeline';
import { RoadmapBoard } from './roadmap-board';

function ZoomedImage(props: ImgHTMLAttributes<HTMLImageElement>) {
  // 译文图片未本地化时 remark 编译期拿不到尺寸（onError: 'ignore'），
  // next/image 缺 width 会抛错导致整页 500，此处退化为普通 img
  // （HTTP 层由 next.config rewrite 回退到 /images/common/）
  if (!props.width || !props.height) {
    return <img {...props} />;
  }
  return <ImageZoom {...(props as Parameters<typeof ImageZoom>[0])} />;
}

type TabsProps = ComponentProps<typeof FumadocsTabs> & {
  /** card = 局部内容板块（默认）；line = 整页内容，通栏下划线、无外框 */
  variant?: 'card' | 'line';
};

function Tabs({ variant = 'card', className, ...props }: TabsProps) {
  return (
    <FumadocsTabs
      className={[variant === 'line' ? 'tabs-line' : null, className]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
}

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    img: ZoomedImage,
    // 旧站 VuePress 用到的组件，在新站全局可用（不必逐页 import）
    VideoEmbed,
    ContactInfo,
    ChangelogTimeline,
    RoadmapBoard,
    Tabs,
    Tab,
    Steps,
    Step,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
