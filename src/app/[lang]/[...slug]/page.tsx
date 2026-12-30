import { getPageImage, getPageMarkdownUrl, source } from '@/lib/source';
import { StationDocsLayout } from '@/components/spacious-layout';
import { TOC, TOCDropdown, TOCPopover } from 'fumadocs-ui/layouts/spacious/page/slots/toc';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  PageLastUpdate,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/spacious/page';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { HardDrive, Server } from 'lucide-react';
import { DocImageViewer } from '@/components/doc-image-viewer';
import { getMDXComponents } from '@/components/mdx';
import { TabAwareTOCProvider } from '@/components/tab-aware-toc';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { gitConfig } from '@/lib/shared';
import { localeConfigs } from '@/lib/i18n';
import { baseOptions, homeUrl as getHomeUrl } from '@/lib/layout.shared';
import { Feedback } from '@/components/feedback-adapter';
import { MarkdownCopyButton } from '@/components/markdown-copy-button';
import { ProductLanding } from '@/components/product-nav';
import { ChangelogTimeline } from '@/components/changelog-timeline';
import { RoadmapBoard } from '@/components/roadmap-board';
import {
  isProductSlug,
  productName,
  productUrl,
  products,
} from '@/lib/products';
import { getProductLabels } from '@/lib/product-labels';
import { getMarkdownCopyLabels } from '@/lib/markdown-copy';
import { countProductDocs, getProductScopedTree } from '@/lib/product-tree';

/**
 * 侧栏只展示当前产品的子树；站级页面（/policies、/contact）使用全站导航。
 */
function scopedTree(lang: string, slug: string[]) {
  const root = slug[0];
  if (!isProductSlug(root)) return source.getPageTree(lang);
  return getProductScopedTree(lang, root);
}

// Keep source URLs intact in MDX. Legacy links omit the language or assume
// an index page URL ends in a slash, unlike the public canonical URL.
function italianHref(href: string, page: (typeof source)['$inferPage']) {
  if (href === 'myaccount.google.com' || href === 'appleid.apple.com') return 'https://' + href;
  let candidate: string;
  if (href.startsWith('/')) candidate = '/it' + href;
  else if (href.startsWith('./') && page.path.endsWith('/index.mdx')) candidate = page.url + href.slice(1);
  else return href;
  return source.getPageByHref(candidate, { language: 'it' }) ? candidate : href;
}

export default async function Page(props: PageProps<'/[lang]/[...slug]'>) {
  const params = await props.params;
  const slug = params.slug;
  const page = source.getPage(slug, params.lang);
  if (!page) notFound();

  const MDX = page.data.body;
  const markdownUrl = getPageMarkdownUrl(page).url;
  const labels = getProductLabels(params.lang);
  const RelativeLink = createRelativeLink(source, page);
  const copyLabels = getMarkdownCopyLabels(params.lang);
  const homeUrl = getHomeUrl(params.lang);
  const productSlug = isProductSlug(slug[0]) ? slug[0] : undefined;
  // 产品根路径（/desktop、/portable）渲染代码生成的落地页；其余走 MDX
  const isLanding = !!productSlug && slug.length === 1;
  const standalone = !productSlug;
  const hasToc = !isLanding && page.data.toc.length > 0;
  const tabs = standalone
    ? false
    : products.map((product) => ({
        title: labels.line[product.slug],
        icon: product.slug === 'desktop' ? <Server /> : <HardDrive />,
        // 只保留「产品名 + 篇数」，型号已在首页卡片与落地页出现，这里再列一遍会显得杂乱
        description: `${productName(product)} · ${labels.docsCount(
          countProductDocs(params.lang, product.slug),
        )}`,
        url: productUrl(product.slug, params.lang),
      }));

  return (
    <StationDocsLayout {...baseOptions(params.lang)} tree={scopedTree(params.lang, slug)} tabs={tabs}>
      <DocsPage
        toc={page.data.toc}
        breadcrumb={{ enabled: !page.data.hideBreadcrumb }}
        // TOC 跟随当前 Tab：过滤掉未激活 Tab 面板内的标题
        slots={{
          toc: {
            provider: TabAwareTOCProvider,
            main: TOC,
            dropdown: TOCDropdown,
            popover: TOCPopover,
          },
        }}
        full={!hasToc && (standalone || page.data.full || isLanding)}
        tableOfContent={{ enabled: hasToc, single: true }}
        tableOfContentPopover={{ enabled: hasToc, trigger: { className: 'station-toc-trigger' } }}
        footer={standalone || isLanding ? { enabled: false } : undefined}
      >
        {standalone && (
          <Link
            href={homeUrl}
            className="mb-2 self-start text-sm font-medium text-fd-muted-foreground transition-colors hover:text-fd-foreground"
          >
            ← {labels.hub.title}
          </Link>
        )}
        <DocsTitle>{page.data.title}</DocsTitle>
        <DocsDescription className="mb-0 whitespace-pre-line">
          {page.data.description}
        </DocsDescription>
        {!isLanding && (
          <div className="flex flex-wrap gap-2 items-center border-b pb-6">
            <MarkdownCopyButton markdownUrl={markdownUrl} {...copyLabels} />
            <ViewOptionsPopover
              markdownUrl={markdownUrl}
              githubUrl={`https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/content/docs/${page.path}`}
            />
          </div>
        )}
        <DocsBody>
          {isLanding && productSlug ? (
            <ProductLanding locale={params.lang} slug={productSlug} />
          ) : (
            <MDX
              components={getMDXComponents({
                a: ({ href, ...props }) => (
                  <RelativeLink {...props} href={params.lang === 'it' && href ? italianHref(href, page) : href} />
                ),
                // 更新日志索引页用时间轴组件聚合各版本说明，locale 由页面注入
                ChangelogTimeline: () => <ChangelogTimeline locale={params.lang} />,
                // 路线图索引页用看板组件聚合下个版本与季度条目
                RoadmapBoard: () => <RoadmapBoard locale={params.lang} />,
              })}
            />
          )}
          {!isLanding && <DocImageViewer key={page.url} locale={params.lang} />}
        </DocsBody>
        {!isLanding && (
          <>
            <Feedback locale={params.lang} path={page.url} title={page.data.title} />
            {page.data.lastModified && (
              <PageLastUpdate date={page.data.lastModified} />
            )}
          </>
        )}
      </DocsPage>
    </StationDocsLayout>
  );
}

export async function generateStaticParams() {
  // 只预渲染真实存在的页面：语言之间暂时不齐平时（例如新增产品域还没翻译完），
  // source.generateParams() 可能吐出该语言下并不存在的 slug，交给动态渲染走 404 更安全。
  return source.generateParams().filter((params) => {
    const lang = (params as { lang?: string }).lang;
    const slug = (params as { slug?: string[] }).slug ?? [];
    return !!source.getPage(slug, lang);
  });
}

export async function generateMetadata(
  props: PageProps<'/[lang]/[...slug]'>,
): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug, params.lang);
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
    alternates: {
      canonical: page.url,
      languages: Object.fromEntries([
        ...localeConfigs.flatMap((locale) => {
          const localizedPage = source.getPage(params.slug, locale.id);
          if (!localizedPage) return [];
          return [[locale.tag, localizedPage.url] as const];
        }),
        ['x-default', source.getPage(params.slug, 'en')?.url ?? page.url],
      ]),
    },
    openGraph: {
      images: getPageImage(page).url,
    },
  };
}
