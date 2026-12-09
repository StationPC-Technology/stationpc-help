'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface HomeFooterLink {
  label: string;
  href: string;
  external?: boolean;
}

/**
 * 移动端底栏链接行（设计稿 8176-374）：链接之间用竖线分隔，折行处不出现竖线——
 * 第一行行尾与第二行行首都保持干净（如稿中 Privacy Policy 后无竖线）。
 *
 * CSS 无法感知 flex 折行点，这里在布局后测量各条目的 top：换行的位置即上一行的
 * 末项，其后的竖线设为 invisible（保留占位，避免 ResizeObserver 反复重排）。
 */
export function HomeFooterLinks({ links }: { links: HomeFooterLink[] }) {
  const listRef = useRef<HTMLUListElement>(null);
  // 每一行末项的下标；其后竖线隐藏
  const [rowEnds, setRowEnds] = useState<ReadonlySet<number>>(() => new Set([links.length - 1]));

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const items = Array.from(list.children) as HTMLElement[];
    const ends = new Set<number>();
    let prevTop: number | null = null;
    items.forEach((el, index) => {
      if (prevTop !== null && el.offsetTop !== prevTop) ends.add(index - 1);
      prevTop = el.offsetTop;
    });
    ends.add(items.length - 1);
    setRowEnds(ends);
  }, []);

  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (listRef.current) observer.observe(listRef.current);
    return () => observer.disconnect();
  }, [measure]);

  const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

  return (
    <ul
      ref={listRef}
      className="mx-auto mt-5 flex max-w-[315px] flex-wrap items-center justify-center gap-x-5 gap-y-2.5 text-[13px] leading-[18px]"
    >
      {links.map((item, index) => {
        const rowEnd = rowEnds.has(index);
        return (
          <li key={item.href} className="flex items-center">
            <a
              href={item.href}
              {...(item.external ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
              className={`text-[#1a1a1a] underline decoration-neutral-300 underline-offset-[3px] transition-colors hover:decoration-[#1a1a1a] motion-reduce:transition-none ${focusRing}`}
            >
              {item.label}
            </a>
            {index < links.length - 1 && (
              <span
                aria-hidden
                className={`ml-5 text-neutral-400 ${rowEnd ? 'invisible' : ''}`}
              >
                |
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
