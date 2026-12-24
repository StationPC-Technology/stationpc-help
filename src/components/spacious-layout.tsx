'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';
import { DocsLayout, useSpaciousLayout, type DocsLayoutProps } from 'fumadocs-ui/layouts/spacious';
import { HeaderActions } from 'fumadocs-ui/layouts/spacious/slots/actions';
import { AskButton, useAsk } from './ask-ai';

function NavTitle({ className, ...props }: ComponentProps<'a'>) {
  const { props: { nav } } = useSpaciousLayout();
  if (typeof nav?.title === 'function') return <nav.title {...props} href={nav.url} />;
  return (
    <>
      <Link {...props} href={nav?.url ?? '/'} className={className}>
        <span className="truncate">{nav?.title}</span>
      </Link>
      <span className="md:hidden"><AskButton /></span>
    </>
  );
}

function Actions({ className, ...props }: ComponentProps<'div'>) {
  return <HeaderActions {...props} className={`station-actions ${className}`} />;
}

export function StationDocsLayout(props: DocsLayoutProps) {
  const { open, show, close, setHost } = useAsk();
  return (
    <DocsLayout
      {...props}
      slots={{ navTitle: NavTitle, actions: Actions }}
      aiChat={{
        open,
        onOpenChange: (next) => next ? show() : close(),
        panel: <div ref={setHost} className="size-full min-h-0" />,
      }}
    />
  );
}
