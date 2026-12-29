'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Check, ChevronDown } from 'lucide-react';
import { defaultLanguage, languages, localeConfigs } from '@/lib/i18n';
import { uiStrings } from '@/lib/ui-translations';
import { getProductLabels } from '@/lib/product-labels';
import { productUrl } from '@/lib/products';
import type { Product } from '@/lib/products';
import { gitConfig } from '@/lib/shared';
import { AskButton } from './ask-ai';

/**
 * 语言切换的地球图标（首页改版设计稿切图，16×16 实心大陆风格）。
 * Lucide 的 Globe 是经纬线风格，与设计稿不同，所以按原 SVG 单独放这里。
 */
function GlobeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden focusable="false" className={className}>
      <path d="M3.38787 3.56248C1.28554 5.7445 1.00148 9.10168 2.70725 11.606C4.41303 14.1102 7.64129 15.0749 10.4414 13.9176C10.5335 13.3176 10.3317 12.7415 10.2494 12.5399C10.0654 12.0921 9.4591 11.3264 8.44707 10.2649C8.1766 9.98081 8.19441 9.76331 8.29098 9.11527L8.30152 9.04238C8.36715 8.59918 8.47754 8.33668 9.96956 8.09996C10.728 7.97996 10.9272 8.2823 11.2031 8.7023L11.2959 8.83988C11.5584 9.22402 11.7527 9.31191 12.0463 9.44456C12.1783 9.50456 12.3424 9.58074 12.5624 9.70448C13.0839 10.0028 13.0839 10.3396 13.0839 11.0772V11.1611C13.0839 11.474 13.0535 11.7492 13.0056 11.9885C14.2499 10.4266 14.6943 8.37371 14.207 6.43731C13.7198 4.50092 12.3569 2.90249 10.5215 2.11569C10.079 2.41405 9.47175 2.83733 9.25988 3.12772C9.15183 3.27584 8.99832 4.03334 8.4998 4.09568C8.37019 4.11162 8.19488 4.10061 8.00926 4.08865C7.51168 4.05654 6.83176 4.01248 6.61403 4.60381C6.47552 4.9781 6.45161 5.99575 6.89879 6.5238C6.97075 6.60794 6.98434 6.7638 6.93559 6.93911C6.87161 7.16856 6.7427 7.30871 6.70192 7.33754C6.62505 7.29278 6.47153 7.11442 6.36677 6.99348C6.11645 6.70075 5.80263 6.33747 5.39786 6.22544C5.25068 6.18466 5.08896 6.15114 4.93146 6.11763C4.49224 6.02552 3.99537 5.92075 3.87936 5.67443C3.79451 5.49372 3.79522 5.24482 3.79522 4.98232C3.79522 4.64881 3.79522 4.27193 3.63209 3.90631C3.57537 3.77576 3.49194 3.65858 3.38717 3.56225L3.38787 3.56248ZM7.99988 16C3.5817 16 0 12.4183 0 7.99988C0 3.58147 3.5817 0 7.99988 0C12.4181 0 16 3.5817 16 7.99988C16 12.4181 12.4183 16 7.99988 16Z" />
    </svg>
  );
}

/** 站内任意路径换语言前缀；默认语言（en）不带前缀 */
function localeHref(pathname: string, lang: string): string {
  const segments = pathname.split('/').filter(Boolean);
  if (languages.includes(segments[0] ?? '')) segments.shift();
  const rest = segments.join('/');
  if (lang === defaultLanguage) return rest ? `/${rest}` : '/';
  return rest ? `/${lang}/${rest}` : `/${lang}`;
}

/**
 * 首页顶栏（首页改版设计稿）：StationPC logo + 两条产品线导航 + 语言切换。
 * 仅首页使用；文档页仍走 Fumadocs 默认顶栏。
 *
 * 桌面端：导航紧跟 logo，语言切换（地球 + 语言名 + 下拉）靠右。
 * 移动端（设计稿 8176-12 / 8176-204）：第一行 logo + 折叠箭头 + 地球图标，
 * 第二行是可折叠的产品线导航条（两项都显示）。
 * 导航两项是产品线落地页链接（/portable、/desktop），文案走各语言翻译。
 */
export function HomeHeader({ lang }: { lang: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const current = localeConfigs.find((item) => item.id === lang) ?? localeConfigs[0]!;
  const labels = getProductLabels(lang);
  const navItems: { slug: Product['slug']; label: string; href: string }[] = [
    { slug: 'portable', label: labels.line.portable, href: productUrl('portable', lang) },
    { slug: 'desktop', label: labels.line.desktop, href: productUrl('desktop', lang) },
  ];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

  const githubUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;

  return (
    <header className="sticky top-0 z-40 bg-white">
      <div className="mx-auto flex h-[50px] w-full max-w-[1400px] items-center px-4 lg:h-[60px] lg:px-6 2xl:px-0">
        <Link
          href={localeHref(pathname, lang)}
          aria-label="StationPC"
          className={`flex shrink-0 items-center ${focusRing}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/home/stationpc-logo.png"
            alt=""
            width={126}
            height={29}
            className="h-[27px] w-auto lg:h-[28px]"
          />
        </Link>

        <nav
          aria-label={labels.hub.title}
          className="ml-12 hidden items-center gap-8 lg:flex lg:ml-[74px] lg:gap-[50px]"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`text-[16px] font-semibold text-[#060606] no-underline transition-colors hover:text-[#309af4] ${focusRing}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <AskButton />
          {/* GitHub 入口（桌面设计稿）：距语言切换的地球图标 40px，
              由 mr-8 + 容器 gap-1 + 语言按钮 px-1 组成 */}
          <a
            href={githubUrl}
            target="_blank"
            rel="noreferrer"
            className={`mr-8 hidden text-[16px] font-semibold text-[#060606] no-underline transition-colors hover:text-[#309af4] motion-reduce:transition-none lg:inline ${focusRing}`}
          >
            Github
          </a>

          {/* 移动端产品线导航的折叠箭头（设计稿 8176-12/204：收起 ∨，展开 ∧） */}
          <button
            type="button"
            onClick={() => setNavOpen((value) => !value)}
            aria-expanded={navOpen}
            aria-controls="home-mobile-nav"
            aria-label={uiStrings[lang]?.['Toggle Menu(home layout header)(aria-label)'] ?? 'Toggle menu'}
            className={`hidden h-9 w-9 items-center justify-center rounded-md text-[#282828] transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 motion-reduce:transition-none max-lg:flex ${focusRing}`}
          >
            <ChevronDown
              aria-hidden
              className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${navOpen ? '' : 'rotate-180'}`}
            />
          </button>

          <div ref={rootRef} className="relative">
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-label={current.displayName}
              className={`flex items-center gap-1.5 rounded-md px-1 py-1.5 text-[15px] font-semibold text-[#282828] transition-colors hover:text-[#309af4] sm:text-[16px] ${focusRing}`}
            >
              <GlobeIcon className="size-4 text-[#282828]" />
              <span className="hidden max-w-[110px] truncate lg:inline">{current.displayName}</span>
              <ChevronDown
                aria-hidden
                className={`hidden size-3.5 text-[#282828] transition-transform duration-200 motion-reduce:transition-none lg:inline ${open ? 'rotate-180' : ''}`}
              />
            </button>

            {open && (
              <ul
                role="listbox"
                aria-label={current.displayName}
                className="absolute top-[calc(100%+0.5rem)] right-0 z-50 max-h-[70vh] min-w-[160px] overflow-y-auto rounded-2xl border border-neutral-200 bg-white py-1.5 shadow-xl"
              >
                {localeConfigs.map((item) => {
                  const selected = item.id === lang;
                  return (
                    <li key={item.id} role="option" aria-selected={selected}>
                      <Link
                        href={localeHref(pathname, item.id)}
                        hrefLang={item.tag}
                        onClick={() => setOpen(false)}
                        className={`flex items-center gap-2 px-4 py-2 text-sm no-underline transition-colors hover:bg-neutral-100 motion-reduce:transition-none ${
                          selected ? 'font-semibold text-[#309af4]' : 'text-neutral-800'
                        } ${focusRing}`}
                      >
                        <span className="min-w-0 flex-1 truncate">{item.displayName}</span>
                        {selected && <Check aria-hidden className="size-3.5 shrink-0" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* 移动端产品线导航条 */}
      {navOpen && (
        <nav
          id="home-mobile-nav"
          aria-label={labels.hub.title}
          className="absolute inset-x-0 top-[46px] flex min-h-[50px] items-center justify-end gap-x-4 rounded-b-[10px] border-t border-neutral-200 bg-white px-4 py-2 shadow-md min-[380px]:gap-x-[30px] min-[380px]:pr-[52px] lg:hidden"
        >
          {navItems.map((item) => (
            <Link
              key={item.slug}
              href={item.href}
              className={`text-[15px] font-medium text-[#282828] no-underline transition-colors hover:text-[#060606] motion-reduce:transition-none ${focusRing}`}
            >
              {item.label}
            </Link>
          ))}
          <a
            href={githubUrl}
            target="_blank"
            rel="noreferrer"
            className={`text-[15px] font-medium text-[#282828] no-underline transition-colors hover:text-[#060606] motion-reduce:transition-none ${focusRing}`}
          >
            Github
          </a>
        </nav>
      )}
    </header>
  );
}
