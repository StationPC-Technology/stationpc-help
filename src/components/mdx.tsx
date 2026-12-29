import { Image as FrameworkImage } from 'fumadocs-core/framework';
import type { ImageZoomProps } from 'fumadocs-ui/components/image-zoom';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import { Tab as FumadocsTab, Tabs as FumadocsTabs } from 'fumadocs-ui/components/tabs';
import { Steps, Step } from 'fumadocs-ui/components/steps';
import type { MDXComponents } from 'mdx/types';
import type { ComponentProps, ImgHTMLAttributes } from 'react';
import { VideoEmbed } from './video-embed';
import { ContactInfo } from './contact-info';

function DocImage(props: ImgHTMLAttributes<HTMLImageElement>) {
  // 译文图片未本地化时 remark 编译期拿不到尺寸（onError: 'ignore'），
  // next/image 缺 width 会抛错导致整页 500，此处退化为普通 img
  // （HTTP 层由 next.config rewrite 回退到 /images/common/）
  if (!props.width || !props.height) {
    return <img {...props} />;
  }
  const Image = defaultMdxComponents.img;
  return <Image {...(props as ComponentProps<typeof Image>)} data-original-src={props.src} />;
}

export function ImageZoom({ zoomInProps, caption, children, ...props }: ImageZoomProps) {
  const src = zoomInProps?.src ?? props.src;
  return children ?? (
    <FrameworkImage {...props} data-original-src={typeof src === 'string' ? src : undefined} />
  );
}

function Tab(props: ComponentProps<typeof FumadocsTab>) {
  return <FumadocsTab keepMounted {...props} />;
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
    img: DocImage,
    // 旧站 VuePress 用到的组件，在新站全局可用（不必逐页 import）
    VideoEmbed,
    ContactInfo,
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
