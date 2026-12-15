'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { useHomeLine } from '@/components/home-line-context';
import type { Product } from '@/lib/products';

interface HomeTabProduct {
  name: string;
  image: string;
}

interface HomeTabModule {
  title: string;
  icon?: string;
  docs: { title: string; url: string }[];
}

export interface HomeProductTab {
  /** 产品线 slug */
  slug: Product['slug'];
  /** 产品线名（桌面式 NAS / Portable NAS） */
  label: string;
  /** 「进入文档」链接与文案 */
  docsHref: string;
  docsLabel: string;
  products: HomeTabProduct[];
  modules: HomeTabModule[];
}

interface HomeProductTabsProps {
  tabs: HomeProductTab[];
}

const moduleIcons = {
  ClipboardCheck: { desktop: 'quick-start.svg', mobile: 'clipboard-check.png' },
  RefreshCw: { mobile: 'refresh-cw.png', desktopImageSize: 58 },
  Wrench: { mobile: 'wrench.png', desktopImageSize: 58 },
  Folder: { mobile: 'folder.png', desktopImageSize: 59 },
  Monitor: { mobile: 'monitor.png', desktopImageSize: 55 },
  TriangleAlert: { mobile: 'triangle-alert.png', desktopImageSize: 58 },
  LayoutGrid: { desktop: 'app-guide.svg', mobile: 'layout-grid.png' },
  Settings: { desktop: 'settings.svg', mobile: 'settings.png' },
  Compass: { desktop: 'explore.svg', mobile: 'compass.png' },
  Copy: { desktop: 'compatibility.svg', mobile: 'copy.png' },
  FileText: { desktop: 'changelog.svg', mobile: 'file-text.png' },
} satisfies Record<string, { desktop?: string; mobile: string; desktopImageSize?: number }>;

const desktopAssets = '/images/home/desktop-modules';

const mobileModuleOrder = {
  desktop: [0, 1, 2, 3, 4, 5],
  portable: [0, 2, 4, 1, 3, 5],
} satisfies Record<Product['slug'], number[]>;

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

/**
 * 产品线切换区（首页改版设计稿）：左侧两张产品线卡片是切换按钮，
 * 点击后右侧产品卡与下方模块卡整体切换到对应产品线。
 *
 * 数据由服务端组装好传入（标题与文档链接取自页面树），这里只负责切换交互。
 * 左列与右区在桌面端并排（左 300px），窄屏时变成上下两块、产品卡两列。
 */
export function HomeProductTabs({ tabs }: HomeProductTabsProps) {
  const { activeSlug, setActiveSlug } = useHomeLine();
  const tab = tabs.find((item) => item.slug === activeSlug) ?? tabs[0]!;
  // 模块卡固定两行三列，中间一条分隔线（窄屏自动降列，分隔线保留——移动版设计稿同样有）
  const rows = [tab.modules.slice(0, 3), tab.modules.slice(3, 6)];

  return (
    <div>
      <div className="lg:flex lg:items-stretch lg:gap-5">
        <div
          role="tablist"
          className="flex items-center justify-center gap-x-[clamp(16px,11vw,50px)] border-b border-neutral-300 lg:w-[300px] lg:shrink-0 lg:flex-col lg:items-stretch lg:gap-5 lg:border-0"
        >
          {tabs.map((item) => {
            const selected = item.slug === activeSlug;
            return (
              <button
                key={item.label}
                type="button"
                role="tab"
                id={`home-product-tab-${item.slug}`}
                aria-selected={selected}
                aria-controls="home-product-panel"
                onClick={() => setActiveSlug(item.slug)}
                className={`-mb-px flex min-h-[29px] cursor-pointer items-start justify-center gap-2 border-b text-center text-[14px] leading-[19px] lg:mb-0 lg:flex-1 lg:items-center no-underline transition-colors duration-200 ease-out motion-reduce:transition-none lg:min-h-[125px] lg:justify-between lg:gap-2 lg:rounded-[20px] lg:border-b-0 lg:px-[50px] lg:text-left lg:text-[22px] lg:leading-[30px] ${focusRing} ${
                  selected
                    ? 'border-[#282828] font-bold text-[#282828] lg:border-b-0 lg:bg-white'
                    : 'border-transparent font-medium text-[#626262] lg:bg-white lg:hover:bg-white/60 lg:hover:text-[#282828]'
                }`}
              >
                <span className="line-clamp-2">{item.label}</span>
                <img
                  src={`${desktopAssets}/${selected ? 'selected-arrow' : 'unselected-arrow'}.svg`}
                  alt=""
                  className={`hidden shrink-0 lg:block ${selected ? '-scale-y-100' : '-scale-x-100'}`}
                />
              </button>
            );
          })}
        </div>

        <div
          id="home-product-panel"
          role="tabpanel"
          aria-labelledby={`home-product-tab-${activeSlug}`}
          className="mt-5 grid grid-cols-2 gap-2.5 lg:mt-0 lg:gap-5 lg:min-w-0 lg:flex-1"
        >
          {tab.products.map((product) => (
            <Link
              key={product.name}
              href={tab.docsHref}
              aria-label={product.name}
              className={`flex h-full min-h-[140px] min-w-0 flex-col items-center justify-center gap-[17px] rounded-[10px] bg-white px-2 py-3 lg:rounded-[20px] lg:px-4 no-underline transition-shadow duration-200 ease-out hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)] motion-reduce:transition-none lg:min-h-[270px] lg:justify-start lg:gap-[30px] lg:pt-[30px] lg:pb-0 ${focusRing}`}
            >
              <Image
                src={product.image}
                alt=""
                width={280}
                height={300}
                sizes="(min-width: 1024px) 140px, 75px"
                className="h-20 w-auto lg:h-[150px]"
              />
              <span className="text-center text-[14px] leading-[19px] font-bold text-[#282828] lg:text-[20px] lg:leading-[29px]">
                {product.name}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* 模块卡：两行各三个模块，中间一条分隔线 */}
      <div className="relative mt-2.5 flex flex-col rounded-[10px] bg-white px-3.5 py-[50px] lg:mt-5 lg:block lg:min-h-[500px] lg:rounded-[20px] lg:p-[35px]">
        <div aria-hidden className="pointer-events-none absolute inset-y-[35px] right-1/3 left-1/3 hidden border-x border-[#d3d3d3] lg:block" />
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="contents lg:block">
            {rowIndex > 0 && (
              <div aria-hidden className="mx-[9px] hidden h-px bg-[#d3d3d3] lg:mb-10 lg:block" />
            )}
            <div className={`contents lg:grid lg:grid-cols-3 lg:gap-x-[70px] ${rowIndex === 0 ? 'lg:min-h-[215px] lg:pb-8' : ''}`}>
              {row.map((module, index) => (
                <HomeModule
                  key={module.title}
                  module={module}
                  mobileOrder={mobileModuleOrder[tab.slug][rowIndex * 3 + index]!}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 进入文档：白卡外右下角 */}
      <div className="mt-3 flex justify-end lg:mt-6">
        <Link
          href={tab.docsHref}
          className={`group flex items-center gap-3 rounded-md text-[16px] leading-[22px] font-semibold text-[#626262] no-underline transition-colors hover:text-[#282828] motion-reduce:transition-none ${focusRing}`}
        >
          {tab.docsLabel}
          <img
            src={`${desktopAssets}/docs-arrow.svg`}
            alt=""
            className="-scale-y-100 transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        </Link>
      </div>
    </div>
  );
}

/** 模块块：标题 + 右侧大号细线图标 + 最多三条热门文档 */
function HomeModule({ module, mobileOrder }: { module: HomeTabModule; mobileOrder: number }) {
  const icon: { desktop?: string; mobile: string; desktopImageSize?: number } | undefined =
    module.icon ? moduleIcons[module.icon as keyof typeof moduleIcons] : undefined;
  const desktopIcon = icon?.desktop;

  return (
    <section
      className="min-w-0 max-lg:order-(--module-order) max-lg:border-b max-lg:border-neutral-200 max-lg:pt-10 max-lg:pb-10 max-lg:data-[first=true]:pt-0 max-lg:data-[last=true]:border-b-0 max-lg:data-[last=true]:pb-0"
      style={{ '--module-order': mobileOrder } as CSSProperties}
      data-first={mobileOrder === 0}
      data-last={mobileOrder === 5}
    >
      <div className="relative flex min-h-[50px] items-end justify-between gap-4 lg:min-h-[68px] lg:pr-[70px]">
        <h3 className="min-w-0 ps-5 text-[18px] leading-[25px] font-bold text-[#282828]">
          <span className="line-clamp-2">{module.title}</span>
        </h3>
        {icon && (
          <span className="grid size-[50px] shrink-0 place-items-center lg:absolute lg:top-0 lg:right-0 lg:size-[70px]">
            <Image
              src={`/images/home/mobile-modules/${icon.mobile}`}
              alt=""
              width={50}
              height={50}
              className={`size-[50px] object-contain ${desktopIcon ? 'lg:hidden' : 'lg:size-(--desktop-icon-size)'}`}
              style={{ '--desktop-icon-size': `${icon.desktopImageSize ?? 50}px` } as CSSProperties}
            />
            {desktopIcon && (
              <img src={`${desktopAssets}/${desktopIcon}`} alt="" className="hidden w-[46px] lg:block" />
            )}
          </span>
        )}
      </div>
      <ul className="mt-2 list-disc space-y-0 ps-5 lg:mt-5 lg:ps-[21px]">
        {module.docs.map((doc) => (
          <li key={doc.url} className="text-[14px] leading-[30px] marker:text-[11px] marker:text-[#626262]/70">
            <Link
              href={doc.url}
              className={`text-[#626262] no-underline transition-colors hover:text-[#282828] motion-reduce:transition-none ${focusRing}`}
            >
              <span className="lg:line-clamp-1">{doc.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
