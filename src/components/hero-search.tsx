'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, CornerDownLeft, Search, X } from 'lucide-react';
import { useDocsSearch } from 'fumadocs-core/search/client';

interface HeroSearchProps {
  /** 当前语言，搜索接口按它过滤索引 */
  locale: string;
  placeholder: string;
  /** 搜索按钮文案 */
  searchButton: string;
  noResults: string;
  clear: string;
  searchMore: string;
}

/** 结果里的 `<mark>` 由 fumadocs 混排在正文里，这里按纯文本显示，只去掉标记本身 */
const plain = (content: string) => content.replace(/<\/?mark>/g, '');

/**
 * 更新日志按日期累积，命中关键词时数量最多，却几乎不是用户此刻要找的东西。
 * 排序时把它们压到操作指南后面，面板里先出现能照着做的页面。
 */
const isChangelog = (url: string) => url.split('/').includes('changelog');

/**
 * 站首页的大搜索框：直接在框里输入，结果就地展开，不再弹对话框。
 *
 * 视觉按首页改版设计稿：白色胶囊 + 右侧蓝色提交按钮，整块固定浅色
 * （首页在暗色主题下也保持浅色外观）。
 * 搜索请求复用 fumadocs 的 `useDocsSearch`（同一套分词与 /api/search），
 * 键盘沿用对话框的习惯：↑↓ 选、Enter 进入、Esc 收起；提交按钮等同 Enter。
 */
export function HeroSearch({
  locale,
  placeholder,
  searchButton,
  noResults,
  clear,
  searchMore,
}: HeroSearchProps) {
  const router = useRouter();
  // 不带 locale 的话接口会按默认语言（en）查索引，中文关键词会全部落空
  const { search, setSearch, query } = useDocsSearch({ type: 'fetch', api: '/api/search', locale });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // 输入法组字期间不展示结果、也不响应回车：中文按回车是「选字」，不能当成跳转
  const [composing, setComposing] = useState(false);
  // 首屏优先展示标题匹配，展开后保留全文搜索结果
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // 展开全部结果时指针会正好落在新出现的那一行上，
  // 这里短暂忽略 hover，避免选中项被光标抢走
  const hoverLockRef = useRef(0);

  // 同一个页面会同时命中标题和若干正文片段（带 #锚点），按文档合并，标题优先用整页那条
  const results = useMemo(() => {
    if (!query.data || query.data === 'empty') return [];
    const merged = new Map<string, { url: string; title: string; crumbs: string[]; isPage: boolean }>();
    for (const item of query.data) {
      const key = item.url.split('#')[0]!;
      // 面包屑首段是站点名「帮助中心」，对判断位置没有帮助，去掉
      const crumbs = (item.breadcrumbs ?? []).slice(1);
      const existing = merged.get(key);
      if (!existing) {
        merged.set(key, { url: item.url, title: plain(item.content), crumbs, isPage: item.type === 'page' });
      } else if (item.type === 'page' && !existing.isPage) {
        merged.set(key, { url: key, title: plain(item.content), crumbs, isPage: true });
      }
    }
    const list = [...merged.values()].sort(
      (a, b) => Number(isChangelog(a.url)) - Number(isChangelog(b.url)),
    );
    // 有的页面只有正文命中、没有面包屑，标题又和别的页面重名；这类条目去掉，
    // 免得面板里出现两条同名却分不出来的结果
    const titled = new Set(list.filter((item) => item.crumbs.length > 0).map((item) => item.title));
    return list.filter((item) => item.crumbs.length > 0 || !titled.has(item.title));
  }, [query.data]);

  const hasQuery = search.trim().length > 0;
  const showPanel = open && hasQuery && !composing;
  const keyword = search.trim().toLocaleLowerCase(locale);
  const titleMatches = results.filter(
    (item) => item.isPage && item.title.toLocaleLowerCase(locale).includes(keyword),
  );
  const visible = expanded
    ? [...titleMatches, ...results.filter((item) => !titleMatches.includes(item))]
    : (titleMatches.length ? titleMatches : results).slice(0, 6);

  useEffect(() => {
    setActive(0);
    setExpanded(false);
  }, [search]);

  // 点页面其他地方收起结果
  useEffect(() => {
    if (!showPanel) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [showPanel]);

  // 软键盘会缩小可视区域，但布局视口的高度可能保持不变。
  useEffect(() => {
    const panel = panelRef.current;
    if (!showPanel || !panel) return;
    const viewport = window.visualViewport;
    function updateHeight() {
      if (!panel) return;
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const available = bottom - panel.getBoundingClientRect().top - 8;
      panel.style.maxHeight = `${Math.max(104, available)}px`;
    }
    updateHeight();
    viewport?.addEventListener('resize', updateHeight);
    viewport?.addEventListener('scroll', updateHeight);
    window.addEventListener('scroll', updateHeight);
    window.addEventListener('resize', updateHeight);
    return () => {
      viewport?.removeEventListener('resize', updateHeight);
      viewport?.removeEventListener('scroll', updateHeight);
      window.removeEventListener('scroll', updateHeight);
      window.removeEventListener('resize', updateHeight);
    };
  }, [showPanel]);

  useEffect(() => {
    if (!showPanel) return;
    document.getElementById(`hero-search-option-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, expanded, showPanel]);

  // 服务端是「首次查询才建索引」，冷启动要一秒多。首页空闲时先把当前语言的
  // 索引焐热，用户真正输入时就不用等；同一会话只发一次。
  useEffect(() => {
    const key = `hero-search-warm:${locale}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
    } catch {
      // 隐私模式下 sessionStorage 可能不可用：照常预热，只是每次都发
    }

    const controller = new AbortController();
    const warm = () => {
      fetch(`/api/search?query=a&locale=${encodeURIComponent(locale)}&warm=1`, {
        signal: controller.signal,
      })
        .then(() => {
          try {
            window.sessionStorage.setItem(key, '1');
          } catch {
            // 存不下就下次再预热
          }
        })
        .catch(() => {
          // 预热失败不影响搜索本身，忽略
        });
    };

    const idle = window.requestIdleCallback?.(warm, { timeout: 500 });
    const timer = idle === undefined ? window.setTimeout(warm, 150) : undefined;

    return () => {
      controller.abort();
      if (idle !== undefined) window.cancelIdleCallback?.(idle);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [locale]);

  const go = (url: string) => {
    setOpen(false);
    inputRef.current?.blur();
    router.push(url);
  };

  /** 搜索按钮 = 回车：进第一条命中；结果还在路上时不动，避免拿上一次的查询跳转 */
  const submit = () => {
    if (!hasQuery || composing || query.isLoading) return;
    const target = visible[Math.min(active, visible.length - 1)];
    if (target) go(target.url);
  };

  // 展开后在原位继续看全部命中，query 与键盘选择都保留
  const expand = () => {
    hoverLockRef.current = Date.now() + 300;
    setActive(0);
    setExpanded(true);
    // 焦点留在输入框，展开后 ↑↓ 和 Esc 仍然能被输入框接住
    inputRef.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // 组字期间的回车属于输入法（选字/上屏），不能当成打开结果
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    if (event.key === 'Escape') {
      if (hasQuery) {
        setSearch('');
        setOpen(false);
      } else {
        inputRef.current?.blur();
      }
      return;
    }
    if (!showPanel || visible.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => (index + 1) % visible.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => (index - 1 + visible.length) % visible.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (query.isLoading) return;
      go(visible[Math.min(active, visible.length - 1)]!.url);
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative w-full max-w-[600px]"
      onKeyDown={(event) => {
        // 焦点在「查看全部结果」等按钮上时，Esc 也要能收起面板
        if (event.key !== 'Escape' || !showPanel || event.target === inputRef.current) return;
        event.preventDefault();
        setSearch('');
        setOpen(false);
      }}
    >
      <div className="flex h-10 w-full overflow-hidden rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)]">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-neutral-400"
        />
        <input
          ref={inputRef}
          type="text"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(event) => {
            setComposing(false);
            setSearch(event.currentTarget.value);
            setOpen(true);
          }}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={placeholder}
          aria-label={placeholder}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="hero-search-results"
          aria-autocomplete="list"
          aria-activedescendant={showPanel && visible[active] ? `hero-search-option-${active}` : undefined}
          className="h-full min-w-0 flex-1 bg-transparent pr-11 pl-10 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-blue-600"
        />
        {hasQuery && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setOpen(false);
              inputRef.current?.focus();
            }}
            aria-label={clear}
            className="absolute top-1/2 right-[98px] my-auto flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 motion-reduce:transition-none"
          >
            <X className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={submit}
          className="h-full w-[90px] shrink-0 rounded-r-full bg-[#309af4] text-sm font-bold text-white transition-colors hover:bg-[#2a8adb] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700 motion-reduce:transition-none"
        >
          {searchButton}
        </button>
      </div>

      {showPanel && (
        <div
          ref={panelRef}
          className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-30 flex flex-col overflow-hidden rounded-[20px] border border-neutral-200 bg-white text-left text-neutral-900 shadow-xl"
        >
          <div
            id="hero-search-results"
            role="listbox"
            className="max-h-[min(70vh,560px)] overflow-y-auto overscroll-contain py-1.5"
          >
            {visible.length > 0 ? (
              visible.map((result, index) => (
                <Link
                  key={result.url}
                  id={`hero-search-option-${index}`}
                  role="option"
                  aria-selected={index === active}
                  href={result.url}
                  onClick={() => setOpen(false)}
                  onMouseEnter={() => {
                    if (Date.now() < hoverLockRef.current) return;
                    setActive(index);
                  }}
                  className={`flex min-h-[52px] items-center gap-3 px-4 py-2 no-underline transition-colors motion-reduce:transition-none ${
                    index === active ? 'bg-neutral-100' : ''
                  }`}
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm text-neutral-800">{result.title}</span>
                    {result.crumbs.length > 0 && (
                      <span className="truncate text-[11.5px] text-neutral-500">
                        {result.crumbs.join(' › ')}
                      </span>
                    )}
                  </span>
                  <CornerDownLeft
                    aria-hidden
                    className={`ml-auto size-3.5 shrink-0 text-neutral-400 ${index === active ? 'opacity-100' : 'opacity-0'}`}
                  />
                </Link>
              ))
            ) : query.isLoading ? (
              // 冷启动那一下用骨架屏代替一个省略号，至少看得出在加载
              <div aria-hidden className="flex flex-col gap-2.5 px-4 py-3">
                {[100, 82, 64].map((width) => (
                  <div
                    key={width}
                    className="h-3.5 animate-pulse rounded-full bg-neutral-200"
                    style={{ width: `${width}%` }}
                  />
                ))}
              </div>
            ) : (
              <p className="px-4 py-3 text-sm text-neutral-500">{noResults}</p>
            )}
          </div>
          {visible.length < results.length && (
            <button
              type="button"
              onClick={expand}
              className="flex w-full items-center justify-between gap-3 border-t border-neutral-200 bg-neutral-50 px-4 py-2.5 text-[12.5px] text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 motion-reduce:transition-none"
            >
              <span>{searchMore}</span>
              <ChevronDown aria-hidden className="size-4 shrink-0" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
