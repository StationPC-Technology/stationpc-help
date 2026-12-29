import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  DiscordGlyph,
  DiscordIcon,
  FacebookGlyph,
  FacebookIcon,
  InstagramGlyph,
  InstagramIcon,
  TikTokGlyph,
  TikTokIcon,
  YouTubeGlyph,
  YouTubeIcon,
} from '@/components/brand-icons';
import { HeroSearch } from '@/components/hero-search';
import { HomeFooterLinks } from '@/components/home-footer-links';
import { HomeFaqAccordion, type HomeFaqEntry } from '@/components/home-faq-accordion';
import { HomeProductTabs, type HomeProductTab } from '@/components/home-product-tabs';
import { source } from '@/lib/source';
import { languages, localeConfigs } from '@/lib/i18n';
import { homeUrl } from '@/lib/layout.shared';
import { getHomeStrings } from '@/lib/home-copy';
import { HOME_FAQ } from '@/lib/home-faq';
import { getHomeModules } from '@/lib/home-modules';
import { products, productUrl, type Product } from '@/lib/products';
import { getProductLabels } from '@/lib/product-labels';
import { getContactStrings } from '@/lib/contact-copy';
import { appName, socialLinks } from '@/lib/shared';

const SUPPORT_EMAIL = 'support@stationpc.com';

export async function generateMetadata({ params }: PageProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  return {
    alternates: {
      canonical: homeUrl(lang),
      languages: Object.fromEntries([
        ...localeConfigs.map(({ id, tag }) => [tag, homeUrl(id)]),
        ['x-default', '/'],
      ]),
    },
    title: `${getProductLabels(lang).hub.title} | ${getHomeStrings(lang).metaTitleSuffix}`,
  };
}

/** 底栏法务入口：标题取本地页面树（各语言已翻译），链接指向主站正式条款页 */
const FOOTER_LEGAL_LINKS: { slug: string; href: string }[] = [
  { slug: 'privacy-policy', href: 'https://www.stationpc.com/policies/privacy-policy' },
  { slug: 'user-agreement', href: 'https://www.stationpc.com/policies/terms-of-service' },
];

/** 型号渲染图（Figma 设计稿切图）；新型号发布时在此补一行 */
const PRODUCT_IMAGES: Record<string, string> = {
  DA400: '/images/home/products/da400.jpg',
  'DA400 Air': '/images/home/products/da400-air.jpg',
  PA100: '/images/home/products/pa100.jpg',
  'PA100 Pro': '/images/home/products/pa100-pro.jpg',
};

/** 键盘焦点环全页统一用品牌蓝，不用浏览器默认环 */
const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

/**
 * 从 processed markdown 里提取正文第一个可读段落，作 FAQ 手风琴的摘要。
 * 标题、表格、图片、代码块、JSX 行都跳过；找不到就不给摘要（面板只剩全文链接）。
 */
async function firstParagraph(page: (typeof source)['$inferPage']): Promise<string | undefined> {
  const markdown = await page.data.getText('processed');
  for (const block of markdown.split(/\n\s*\n/)) {
    const raw = block.trim();
    if (!raw) continue;
    if (/^(#|!\[|\||<|```|import\s)/.test(raw)) continue;

    const plain = raw
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]*>/g, '')
      .replace(/[*_`~]/g, '')
      .trim();
    if (!plain) continue;

    return plain.length > 200 ? `${plain.slice(0, 200).trimEnd()}…` : plain;
  }
  return undefined;
}

/**
 * 站首页：唯一入口页（首页改版设计稿）。
 *
 * 结构：照片 Hero（大标题 + 胶囊搜索 + 热门搜索）→ 产品线切换区
 * （左列两张切换卡，右侧型号卡与模块卡随切换整体翻动）→ FAQ 手风琴
 * → 底栏（联系横幅 + 社交图标条 + 链接行/版权）。
 *
 * 首页按设计稿固定浅色外观（暗色主题不影响首页）；标题、模块与热门文档
 * 均取自页面树（各语言已翻译），不在这里写死文案。
 */
export default async function HomePage({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params;
  const labels = getProductLabels(lang);
  const copy = getHomeStrings(lang);
  const contactStrings = getContactStrings(lang);

  const contactPage = source.getPage(['contact'], lang);

  /** 搜索框下的热门搜索：直达几条被问得最多的页面 */
  const pages = source.getPages(lang);
  const resolve = (slugs: string[]): string => {
    const direct = source.getPage(slugs, lang);
    if (direct) return direct.url;
    const prefixed = pages.find((page) => slugs.every((seg, i) => page.slugs[i] === seg));
    if (prefixed) return prefixed.url;
    return productUrl((slugs[0] as Product['slug']) ?? 'portable', lang);
  };
  const hot = labels.hot.map((item) => ({ label: item.label, href: resolve(item.slug) }));

  /** 产品线切换区：每条线一张切换卡，点击整体切换型号卡与模块卡 */
  const tabs: HomeProductTab[] = products.flatMap((product) => {
    const modules = getHomeModules(lang, product.slug);
    if (modules.length === 0) return [];

    const lineProducts = product.models.flatMap((model) => {
      const image = PRODUCT_IMAGES[model];
      return image ? [{ name: model, image }] : [];
    });
    if (lineProducts.length === 0) return [];

    return [
      {
        slug: product.slug,
        label: labels.line[product.slug],
        docsHref: productUrl(product.slug, lang),
        docsLabel: labels.enter,
        products: lineProducts,
        modules,
      },
    ];
  });

  /** FAQ 手风琴：条目选在 `home-faq.ts`（语言无关 slug），标题与摘要取自页面树 */
  const faqItems: HomeFaqEntry[] = (
    await Promise.all(
      HOME_FAQ.map(async (item): Promise<HomeFaqEntry | undefined> => {
        const page = source.getPage(item.slug, lang);
        if (!page) return undefined;
        return { question: page.data.title, href: page.url, excerpt: await firstParagraph(page) };
      }),
    )
  ).filter((item): item is HomeFaqEntry => item !== undefined);

  /**
   * 桌面社交图标条（设计稿 8176-761）：五渠道设计稿切图图形（*Glyph，70×70），
   * 顺序同稿；稿中无邮箱圆钮（邮箱入口在上方联系横幅）。
   */
  const desktopSocialChannels = [
    { label: 'Facebook', href: socialLinks.facebook, Icon: FacebookGlyph },
    { label: 'TikTok', href: socialLinks.tiktok, Icon: TikTokGlyph },
    { label: 'Instagram', href: socialLinks.instagram, Icon: InstagramGlyph },
    { label: 'YouTube', href: socialLinks.youtube, Icon: YouTubeGlyph },
    { label: 'Discord', href: socialLinks.discord, Icon: DiscordGlyph },
  ];

  /** 移动端社交条（设计稿 8176-359）：五渠道无边框纯黑图标，顺序同稿 */
  const mobileSocialChannels = [
    { label: 'Facebook', href: socialLinks.facebook, Icon: FacebookIcon },
    { label: 'TikTok', href: socialLinks.tiktok, Icon: TikTokIcon },
    { label: 'Instagram', href: socialLinks.instagram, Icon: InstagramIcon },
    { label: 'YouTube', href: socialLinks.youtube, Icon: YouTubeIcon },
    { label: 'Discord', href: socialLinks.discord, Icon: DiscordIcon },
  ];

  /** 底栏链接行：主站、社区在前，法务页与联系我们在后；标题全部来自既有文案或页面树 */
  const footerLinks = [
    ...[contactStrings.items[0], contactStrings.items[2]].flatMap((item) =>
      item.href ? [{ label: item.label, href: item.href, external: true }] : [],
    ),
    ...FOOTER_LEGAL_LINKS.flatMap(({ slug, href }) => {
      const page = source.getPage(['policies', slug], lang);
      return page ? [{ label: page.data.title, href, external: true }] : [];
    }),
    ...(contactPage
      ? [{ label: contactPage.data.title, href: contactPage.url, external: false }]
      : []),
  ];

  const year = new Date().getFullYear();

  return (
    <div className="flex flex-1 flex-col">
      {/* Hero：照片背景 + 标题、搜索与热门搜索（移动端居中，桌面端左对齐） */}
      <section className="relative bg-[#85848d]">
        <Image
          src="/images/home/hero-bg-desktop.jpg"
          alt=""
          fill
          priority
          unoptimized
          className="hidden object-cover object-[72%_center] lg:block"
        />
        <Image
          src="/images/home/hero-bg-mobile.webp"
          alt=""
          fill
          priority
          unoptimized
          className="object-cover lg:hidden"
        />
        <div className="relative mx-auto w-full max-w-[1200px] min-h-[min(100vw,440px)] px-4 pt-[29px] pb-8 lg:min-h-[450px] lg:px-6 lg:pt-[161px] lg:pb-[102px] xl:px-0">
          <div className="mx-auto flex max-w-[380px] flex-col items-center gap-3 lg:max-w-[600px] text-center lg:mx-0 lg:items-start lg:gap-0 lg:text-left">
            <h1 className="text-[26px] leading-9 font-extrabold text-white lg:mb-[26px] lg:text-[40px] lg:leading-[55px]">
              {copy.heroTitle}
            </h1>
            <HeroSearch
              locale={lang}
              placeholder={copy.searchPlaceholder}
              searchButton={copy.searchButton}
              noResults={copy.noResults}
              clear={copy.clear}
              searchMore={copy.searchMore}
            />
            <div className="flex w-full flex-col items-center gap-3 text-white lg:mt-[14px] lg:items-start lg:gap-2">
              <span className="text-[16px] leading-[22px] font-bold">{copy.hotSearch}</span>
              <div className="grid w-full max-w-[330px] grid-cols-2 gap-2.5 lg:flex lg:w-auto lg:max-w-none lg:flex-wrap lg:justify-start lg:gap-x-5 lg:text-left">
                {hot.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`flex min-h-6 items-center justify-center rounded-full bg-black/30 px-2 text-center text-[14px] leading-[18px] text-white no-underline transition-colors hover:bg-black/40 motion-reduce:transition-none lg:justify-start lg:rounded-none lg:bg-transparent lg:p-0 lg:text-left lg:text-[16px] lg:leading-[22px] lg:text-white/90 lg:underline lg:decoration-white/70 lg:decoration-from-font lg:underline-offset-[3px] lg:hover:bg-transparent lg:hover:decoration-white ${focusRing}`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 产品线切换区 */}
      <section className="bg-[#f7f7f7] lg:mt-0.5">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-10 lg:px-6 lg:pt-[100px] lg:pb-[59px] xl:px-0">
          {tabs.length > 0 && <HomeProductTabs tabs={tabs} />}
        </div>
      </section>

      {/* FAQ 手风琴 */}
      {faqItems.length > 0 && (
        <section className="bg-white">
          <div className="mx-auto w-full max-w-[1200px] px-5 py-10 lg:px-6 lg:py-[100px] xl:translate-x-[19px] xl:px-0">
            <h2 className="text-center text-[40px] leading-[55px] font-extrabold text-[#282828]">
              {copy.faq}
            </h2>
            <div className="mt-[30px] lg:mt-[50px]">
              <HomeFaqAccordion items={faqItems} readMore={copy.readMore} />
            </div>
          </div>
        </section>
      )}

      {/* 底栏：桌面按设计稿 8176-761/776（社交图标条 + 链接行/版权）；移动端按设计稿 8176-359/374 */}
      <footer className="bg-white print:hidden">
        {/* 桌面端：联系横幅（8143 桌面稿） */}
        <div className="mx-auto hidden w-full max-w-[1200px] flex-col items-center px-6 text-center lg:flex xl:px-0">
          {/* 联系横幅（8143 桌面稿）：照片背景，内容靠右；邮箱入口与「了解更多」指向联系页 */}
          {contactPage && (
            <div className="relative mb-5 w-full overflow-hidden rounded-[20px] bg-[#8b8b90]">
              <div className="absolute inset-0">
                <Image
                  src="/images/home/contact-bg.jpg"
                  alt=""
                  fill
                  unoptimized
                  className="object-fill"
                />
              </div>
              <div className="relative flex min-h-[250px] items-center justify-end pr-[20.8333%]">
                <div className="flex w-fit min-w-[226px] flex-col items-center gap-2.5 text-center">
                  <p className="text-[28px] leading-[30px] font-bold text-white">
                    {labels.hub.contact}
                  </p>
                  <p className="text-[16px] leading-[22px] font-medium text-white">
                    {copy.emailLabel}:{' '}
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className={`text-white no-underline hover:underline ${focusRing}`}
                    >
                      {SUPPORT_EMAIL}
                    </a>
                  </p>
                  <a
                    href={contactPage.url}
                    className={`flex h-10 min-w-[136px] items-center justify-center rounded-full border-2 border-white/30 bg-[#545454]/50 px-6 text-[15px] font-bold text-white no-underline transition-colors hover:border-white/50 hover:bg-[#545454]/70 motion-reduce:transition-none ${focusRing}`}
                  >
                    {copy.learnMore}
                  </a>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* 桌面社交图标条 + 底部行（设计稿 8176-761/776） */}
        <div className="mx-auto hidden w-full max-w-[1200px] flex-col px-6 pb-[50px] lg:flex xl:px-0">
          {/* 社交图标条（8176-761）：118px 高的 #f7f7f7 圆角条，5 个 70px 切图位、间距 80px */}
          <ul className="flex h-[118px] items-center justify-center gap-x-[80px] rounded-[20px] bg-[#f7f7f7]">
            {desktopSocialChannels.map(({ label, href, Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  aria-label={label}
                  title={label}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={`flex size-[70px] items-center justify-center text-[#282828] no-underline transition-colors hover:text-[#309af4] motion-reduce:transition-none ${focusRing}`}
                >
                  <Icon className="size-[70px]" />
                </a>
              </li>
            ))}
          </ul>

          {/* 底部行（8176-776）：链接居左、12px 竖线分隔，版权靠右；16px medium #626262。
              桌面宽度下五条链接占不满一行，不会出现竖线落到行首的折行问题 */}
          <div className="mx-auto mt-10 flex w-full max-w-[1000px] flex-wrap items-center justify-between gap-y-3 text-[16px] leading-[22px] font-medium text-[#626262]">
            <ul className="flex flex-wrap items-center gap-y-2">
              {footerLinks.map((item, index) => (
                <li key={item.href} className="flex items-center">
                  {index > 0 && <span aria-hidden className="mx-6 h-3 w-px bg-[#626262]" />}
                  <a
                    href={item.href}
                    {...(item.external ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
                    className={`underline transition-colors hover:text-[#282828] motion-reduce:transition-none ${focusRing}`}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>

            <p>© {year} {appName}</p>
          </div>
        </div>

        {/* 移动端：联系横幅（8176-352）+ 社交图标条（8176-359）+ 链接行 + 版权条（8176-374） */}
        <div className="px-4 pb-[29px] lg:hidden">
          {contactPage && (
            <div className="@container relative mb-2.5 overflow-hidden rounded-[10px] bg-[#73767b]">
              <Image
                src="/images/home/contact-bg-mobile.webp"
                alt=""
                fill
                unoptimized
                className="object-fill"
              />
              <div className="relative flex aspect-[409/180] items-center justify-end py-3">
                <div className="flex w-[49%] flex-col items-center gap-[min(8px,2cqw)] px-0.5 text-center">
                  <p className="text-[min(24px,5.87cqw)] leading-[1.25] font-bold text-white">
                    {labels.hub.contact}
                  </p>
                  <p className="text-[clamp(11px,3.43cqw,14px)] leading-[1.365] font-medium text-white">
                    {copy.emailLabel}:<br />
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className={`[overflow-wrap:anywhere] text-white no-underline hover:underline ${focusRing}`}
                    >
                      {SUPPORT_EMAIL}
                    </a>
                  </p>
                  <a
                    href={contactPage.url}
                    className={`flex min-h-[clamp(32px,9.78cqw,40px)] w-fit min-w-[min(136px,33.25cqw)] max-w-full items-center justify-center rounded-full border-[1.2px] border-white/30 bg-[#545454]/50 px-2 text-[clamp(12px,3.91cqw,16px)] leading-snug font-bold text-white no-underline transition-colors hover:border-white/50 hover:bg-[#545454]/70 motion-reduce:transition-none ${focusRing}`}
                  >
                    {copy.learnMore}
                  </a>
                </div>
              </div>
            </div>
          )}

          <ul className="grid h-[50px] grid-cols-5 place-items-center rounded-[10px] bg-[#f7f7f7] px-2 sm:px-4">
            {mobileSocialChannels.map(({ label, href, Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  aria-label={label}
                  title={label}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={`flex size-11 items-center justify-center rounded-md text-[#1a1a1a] no-underline transition-colors hover:text-[#309af4] motion-reduce:transition-none ${focusRing}`}
                >
                  <Icon className="size-5" />
                </a>
              </li>
            ))}
          </ul>

          <HomeFooterLinks links={footerLinks} />
        </div>

        <div className="grid min-h-[50px] place-items-center bg-[#f7f7f7] text-center text-[14px] font-medium text-[#1a1a1a] lg:hidden">
          © {year} {appName}
        </div>
      </footer>
    </div>
  );
}

export function generateStaticParams() {
  return languages.map((lang) => ({ lang }));
}
