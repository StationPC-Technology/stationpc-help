import { getMDXComponents } from '@/components/mdx';
import { source } from '@/lib/source';

/**
 * 更新日志时间轴：按日期倒序把 portable/changelog 下每篇更新说明完整展开。
 * 对齐旧站 VuePress 的 ChangelogList / ChangelogItem 呈现方式——
 * PC 端日期在卡片左侧（带圆点竖线），移动端日期移到卡片内顶部。
 *
 * locale 由索引页注入（见 [...slug]/page.tsx），组件本身只负责聚合与排版。
 */
export function ChangelogTimeline({ locale }: { locale: string }) {
  const pages = source
    .getPages(locale)
    .filter(
      (page) =>
        page.slugs.length === 3 &&
        page.slugs[0] === 'portable' &&
        page.slugs[1] === 'changelog' &&
        /^\d{4}-\d{2}-\d{2}$/.test(page.slugs[2]),
    )
    .sort((a, b) => b.slugs[2].localeCompare(a.slugs[2]));

  if (pages.length === 0) {
    return (
      <div className="changelog-timeline-empty">
        {locale === 'it' ? 'Nessuna modifica registrata.' : 'No changelog yet.'}
      </div>
    );
  }

  const components = getMDXComponents();

  return (
    <div className="changelog-timeline">
      {pages.map((page) => {
        const Body = page.data.body;
        const date = page.slugs[2];

        return (
          <div className="changelog-item" key={page.url}>
            <time className="changelog-date changelog-date--pc" dateTime={date}>
              {date}
            </time>
            <div className="changelog-card">
              <time className="changelog-date changelog-date--mobile" dateTime={date}>
                {date}
              </time>
              <Body components={components} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
