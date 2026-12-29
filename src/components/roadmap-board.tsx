import { getMDXComponents } from '@/components/mdx';
import { RoadmapNext } from '@/components/roadmap-board-client';
import { getRoadmapLabels } from '@/lib/roadmap-copy';
import { source } from '@/lib/source';

/**
 * 产品路线图：两层结构。
 *
 * - 顶部 nextVer.mdx：下个版本，默认收缩、点击展开（见 roadmap-board-client.tsx）。
 * - 下方按 quarter 倒序分组：每个季度 MDX 正文为一个条目。
 *
 * 季度时间轴复用 ChangelogTimeline 的 DOM 与 CSS 类（changelog-*），
 * 两者共用一套样式方案，避免维护两份时间轴样式。
 *
 * 数据来自 content/docs/<locale>/portable/roadmap/ 下的独立 MDX。
 * visibility=hidden/archived 的页面不对外展示（无需删文件）。
 * locale 由索引页注入（见 [...slug]/page.tsx）。
 */

type QuarterGroup = {
  key: string;
  title: string;
  pages: ReturnType<typeof source.getPages>;
};

// 把 2026-Q4 / 2027-H1 这类标记换算成可比较的月份序号（年份 * 12 + 起始月），
// 避免字符串排序时 Q1 排到 H2 之前（Q 的字母序在 H 之后）。
function quarterOrder(key: string): number {
  const match = key.match(/^(\d{4})-(?:Q([1-4])|H([12]))$/);
  if (!match) return 0;
  const year = Number(match[1]);
  const month = match[2] ? (Number(match[2]) - 1) * 3 + 1 : match[3] === '1' ? 1 : 7;
  return year * 12 + month;
}

export async function RoadmapBoard({ locale }: { locale: string }) {
  const pages = source
    .getPages(locale)
    .filter(
      (page) =>
        page.slugs.length === 3 &&
        page.slugs[0] === 'portable' &&
        page.slugs[1] === 'roadmap' &&
        page.slugs[2] !== 'index' &&
        (page.data as { visibility?: string }).visibility !== 'hidden' &&
        (page.data as { visibility?: string }).visibility !== 'archived',
    );

  const nextVer = pages.find((page) => page.slugs[2] === 'nextVer');
  const quarterPages = pages.filter(
    (page) =>
      page.slugs[2] !== 'nextVer' &&
      Boolean((page.data as { quarter?: string }).quarter),
  );

  // 按时间倒序分组（如 2027-H2 在 2027-Q1 之前）
  const groupMap = new Map<string, QuarterGroup>();
  for (const page of quarterPages) {
    const quarter = (page.data as { quarter: string }).quarter;
    if (!groupMap.has(quarter)) {
      groupMap.set(quarter, {
        key: quarter,
        title: page.data.title,
        pages: [],
      });
    }
    groupMap.get(quarter)!.pages.push(page);
  }
  const groups = Array.from(groupMap.values()).sort(
    (a, b) => quarterOrder(b.key) - quarterOrder(a.key),
  );

  const components = getMDXComponents();
  const labels = getRoadmapLabels(locale);

  let next: React.ReactNode = null;
  if (nextVer) {
    const data = nextVer.data as typeof nextVer.data & { version?: string };
    const text = await nextVer.data.getText('processed');
    const count = (text.match(/^\s*[-*+]\s+/gm) ?? []).length;
    const Body = nextVer.data.body;
    next = (
      <RoadmapNext
        version={locale === 'it' ? (data.version ?? '').replace(/^预计 /, labels.eta + ' ') : data.version ?? ''}
        count={count}
        labels={labels}
      >
        <Body components={components} />
      </RoadmapNext>
    );
  }

  if (!next && groups.length === 0) {
    return <div className="changelog-timeline-empty">{locale === 'it' ? labels.empty : 'No roadmap yet.'}</div>;
  }

  return (
    <div className="roadmap">
      {next}

      {groups.length > 0 && (
        <div className="changelog-timeline">
          {groups.map((group) =>
            group.pages.map((page) => {
              const Body = page.data.body;
              return (
                <div className="changelog-item" key={page.url}>
                  <div className="changelog-date changelog-date--pc">
                    {group.title}
                  </div>
                  <div className="changelog-card">
                    <div className="changelog-date changelog-date--mobile">
                      {group.title}
                    </div>
                    <Body components={components} />
                  </div>
                </div>
              );
            }),
          )}
        </div>
      )}
    </div>
  );
}
