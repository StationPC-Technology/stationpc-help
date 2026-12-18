'use client';

import {
  TOCProvider as FumadocsTOCProvider,
  type TOCProviderProps,
} from 'fumadocs-ui/layouts/docs/page/slots/toc';
import type { TOCItemType } from 'fumadocs-core/toc';
import { useEffect, useState } from 'react';

/**
 * 右侧「On this page」默认取自编译期静态 TOC，会把每个 Tab 内的标题都收集进来：
 * 例如 Force Factory Reset 的两个 Tab 各有一个 `## Video Tutorial`，于是出现两个重复项。
 *
 * 这里在客户端按当前可见的 Tab 面板过滤：未激活面板带 `data-state="inactive"`，
 * 隐藏其中的标题，使 TOC 只显示当前 Tab 对应的目录，并在切换 Tab 时同步更新。
 */
export function TabAwareTOCProvider({ toc, children, ...props }: TOCProviderProps) {
  const [visibleToc, setVisibleToc] = useState<TOCItemType[]>(toc);

  useEffect(() => {
    const update = () => {
      const next = toc.filter((item) => {
        if (!item.url?.startsWith('#')) return true;
        const heading = document.getElementById(item.url.slice(1));
        // 找不到对应标题时保守保留，避免误隐藏正常目录项
        if (!heading) return true;
        return !heading.closest('[role="tabpanel"][data-state="inactive"]');
      });
      setVisibleToc((prev) =>
        prev.length === next.length && prev.every((item, i) => item.url === next[i].url)
          ? prev
          : next,
      );
    };

    update();

    // Radix Tabs 切换时会更新 tabpanel 的 data-state，据此重新计算可见目录
    const observer = new MutationObserver((mutations) => {
      const tabChanged = mutations.some(
        (m) =>
          m.type === 'attributes' &&
          m.target instanceof Element &&
          m.target.getAttribute('role') === 'tabpanel' &&
          m.attributeName === 'data-state',
      );
      if (tabChanged) update();
    });
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-state'],
    });
    return () => observer.disconnect();
  }, [toc]);

  return (
    <FumadocsTOCProvider {...props} toc={visibleToc}>
      {children}
    </FumadocsTOCProvider>
  );
}
