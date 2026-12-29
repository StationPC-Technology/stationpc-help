'use client';

import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Sparkles } from 'lucide-react';
import { defaultLanguage } from '@/lib/i18n';
import { isProductSlug, productUrl } from '@/lib/products';
import { chatCopy } from '@/lib/ask/copy';
import { useHomeLine } from './home-line-context';

const AskPanel = dynamic(() => import('./ask-panel'), { ssr: false });
const AskContext = createContext<{
  locale: string;
  open: boolean;
  show: (trigger?: HTMLButtonElement) => void;
  close: () => void;
  setHost: (host: HTMLDivElement | null) => void;
} | null>(null);

export function AskProvider({ children, locale }: { children: ReactNode; locale: string }) {
  const pathname = usePathname();
  const { activeSlug } = useHomeLine();
  const segments = pathname.split('/').filter(Boolean);
  if (segments[0] === locale) segments.shift();
  const product = segments.length === 0 ? activeSlug : isProductSlug(segments[0]) ? segments[0] : undefined;
  const path = segments.length === 0
    ? productUrl(activeSlug, locale)
    : (locale === defaultLanguage ? '' : '/' + locale) + '/' + segments.join('/');
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [state, setState] = useState<'idle' | 'open' | 'closed'>('idle');
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const open = state === 'open';

  function show(button?: HTMLButtonElement) {
    trigger.current = button ?? null;
    setState('open');
    document.querySelector<HTMLTextAreaElement>('#ask-panel textarea')?.focus();
  }

  function close() {
    setState('closed');
    requestAnimationFrame(() => {
      const button = trigger.current?.isConnected
        ? trigger.current
        : Array.from(document.querySelectorAll<HTMLButtonElement>(
            '[aria-controls="ask-panel"], .station-actions > button:first-child',
          )).find((item) => item.getClientRects().length);
      button?.focus({ preventScroll: true });
    });
  }

  return (
    <AskContext.Provider value={{ locale, open, show, close, setHost }}>
      {children}
      {state !== 'idle' && (
        <AskPanel
          key={locale + '/' + (product ?? path)}
          host={host}
          home={segments.length === 0}
          open={open}
          close={close}
          locale={locale}
          path={path}
          product={product}
          article={!product || segments.length > 1}
        />
      )}
    </AskContext.Provider>
  );
}

export function useAsk() {
  return useContext(AskContext)!;
}

export function AskButton() {
  const context = useAsk();
  const label = chatCopy(context.locale).ask;
  return (
    <button
      type="button"
      className="ask-button"
      aria-controls="ask-panel"
      aria-expanded={context.open}
      aria-label={label}
      onClick={(event) => context.show(event.currentTarget)}
    >
      <Sparkles aria-hidden size={15} />
      <span className={label.length > 9 ? 'ask-long-label' : undefined}>{label}</span>
      {label.length > 9 && <span className="ask-short-label">{context.locale === 'it' ? 'Chiedi' : 'Ask AI'}</span>}
    </button>
  );
}
