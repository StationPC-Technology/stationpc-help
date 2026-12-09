'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';

export interface HomeFaqEntry {
  question: string;
  href: string;
  /** 文档正文第一段摘要；提取不到时展开区只有「阅读全文」链接 */
  excerpt?: string;
}

interface HomeFaqAccordionProps {
  items: HomeFaqEntry[];
  /** 「阅读全文」链接文案 */
  readMore: string;
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

/**
 * FAQ 手风琴（首页改版设计稿）：每条右侧 + 号，展开显示文档第一段摘要与全文链接。
 * 多条可同时展开；展开/收起用 grid 行高过渡，弱动效偏好下直接切换。
 */
export function HomeFaqAccordion({ items, readMore }: HomeFaqAccordionProps) {
  const [open, setOpen] = useState<boolean[]>(() => items.map(() => false));

  return (
    <div className="border-t border-neutral-200 lg:space-y-[29px] lg:border-t-0">
      {items.map((item, index) => {
        const expanded = open[index] ?? false;
        return (
          <div key={item.href} className="border-b border-neutral-200">
            <h3>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`home-faq-panel-${index}`}
                id={`home-faq-button-${index}`}
                onClick={() =>
                  setOpen((state) => {
                    const next = [...state];
                    next[index] = !next[index];
                    return next;
                  })
                }
                className={`group flex w-full items-center justify-between gap-6 px-0 py-6 lg:py-5 text-left lg:items-start lg:pt-0 lg:pb-[27px] ${focusRing}`}
              >
                <span className="line-clamp-3 text-[16px] leading-[22px] font-bold text-[#282828] lg:text-[20px] lg:leading-[27px]">
                  {item.question}
                </span>
                <Plus
                  aria-hidden
                  strokeWidth={1.8}
                  className={`mr-1 size-4 shrink-0 lg:mr-0 lg:mt-[5px] lg:size-4 text-[#282828] transition-transform duration-200 ease-out motion-reduce:transition-none ${
                    expanded ? 'rotate-45' : ''
                  }`}
                />
              </button>
            </h3>
            <div
              id={`home-faq-panel-${index}`}
              role="region"
              aria-labelledby={`home-faq-button-${index}`}
              className={`grid transition-[grid-template-rows,visibility] duration-200 ease-out motion-reduce:transition-none ${
                expanded ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'
              }`}
            >
              <div className="overflow-hidden">
                <div className="flex flex-col gap-3 pb-5 pr-8">
                  {item.excerpt && (
                    <p className="text-[14px] leading-relaxed text-[#626262]">{item.excerpt}</p>
                  )}
                  <Link
                    href={item.href}
                    className={`inline-flex w-fit items-center gap-1 text-[14px] font-semibold text-[#309af4] no-underline transition-colors hover:text-[#2a8adb] motion-reduce:transition-none ${focusRing}`}
                  >
                    {readMore}
                    <ChevronRight aria-hidden className="size-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
