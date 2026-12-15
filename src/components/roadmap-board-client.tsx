'use client';

import { useState, type ReactNode } from 'react';
import type { RoadmapLabels } from '@/lib/roadmap-copy';

/**
 * 下个版本区块的展开/收起交互层。默认收缩，点击或键盘展开。
 * 交互与历史 RoadmapBoardClient 的 nextRelease 区块一致。
 */
export function RoadmapNext({
  version,
  count,
  labels,
  children,
}: {
  version: string;
  count: number;
  labels: RoadmapLabels;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const toggle = () => setExpanded((v) => !v);

  return (
    <div className="roadmap-next">
      <div
        className="roadmap-next__head"
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            toggle();
          }
        }}
      >
        <span className="roadmap-next__label">{labels.nextRelease}</span>
        {version && <span className="roadmap-next__version">{version}</span>}
        {count > 0 && (
          <span className="roadmap-next__count">
            {count} {labels.itemUnit}
          </span>
        )}
        <span className="roadmap-next__toggle">
          {expanded ? labels.collapse : labels.viewDetail}
        </span>
        <span
          className={`roadmap-next__arrow${
            expanded ? ' roadmap-next__arrow--open' : ''
          }`}
        >
          ›
        </span>
      </div>
      {expanded && <div className="roadmap-next__detail">{children}</div>}
    </div>
  );
}
