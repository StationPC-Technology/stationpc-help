'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUp, BookOpen, LoaderCircle, RefreshCw, Sparkles, Square, Trash2, X } from 'lucide-react';
import { chatCopy } from '@/lib/ask/copy';
import { lines, type ChatEvent, type Citation } from '@/lib/ask/stream';
import { getProductLabels } from '@/lib/product-labels';
import type { Product } from '@/lib/products';

type Props = {
  host: HTMLDivElement | null;
  home: boolean;
  locale: string;
  product?: Product['slug'];
  article: boolean;
  path: string;
  open: boolean;
  close: () => void;
};

type Turn = {
  question: string;
  text: string;
  sources: Citation[];
  state: 'pending' | 'done' | 'missing' | 'failed' | 'limited' | 'stopped';
};

// Only the server-generated reference list is interactive. Do not load external
// resources, compile MDX, or render links supplied by the model.
const Answer = memo(function Answer({ text }: { text: string }) {
  return (
    <div className="ask-answer">
      <Markdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        allowedElements={['p', 'strong', 'em', 'del', 'ul', 'ol', 'li', 'br', 'code', 'pre',
          'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr']}
        unwrapDisallowed
      >
        {text}
      </Markdown>
    </div>
  );
});

export default function AskPanel({ host, home, open, close, locale, product, path, article }: Props) {
  const t = chatCopy(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const active = useRef<AbortController | null>(null);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [availability, setAvailability] = useState<'checking' | 'ready' | 'unavailable' | 'failed'>('checking');
  const [attempt, setAttempt] = useState(0);
  const pending = turns.at(-1)?.state === 'pending';
  const labels = getProductLabels(locale);
  const suggestions = [...(article ? [t.summary] : []), ...(product ? [t[product], t.backup] : [])];

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setAvailability('checking');
    const timeout = setTimeout(() => {
      controller.abort();
      setAvailability('failed');
    }, 10000);
    fetch('/api/chat', {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    }).then((res) => {
      if (!controller.signal.aborted) setAvailability(res.ok ? 'ready' : res.status === 503 ? 'unavailable' : 'failed');
    }).catch(() => {
      if (!controller.signal.aborted) setAvailability('failed');
    }).finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [open, attempt]);

  useEffect(() => {
    if (!open || !dialog.current) return;
    const panel = dialog.current;
    const wide = window.matchMedia(home ? '(min-width: 74rem)' : '(min-width: 80rem)');
    const viewport = window.visualViewport;
    function resize() {
      if (!wide.matches && viewport) {
        panel.style.setProperty('--visible-height', viewport.height + 'px');
        panel.style.setProperty('--visible-top', viewport.offsetTop + 'px');
      }
    }
    function dock() {
      panel.close();
      document.body.dataset.ask = wide.matches ? (home ? 'dock' : 'spacious') : 'modal';
      if (wide.matches) panel.show();
      else panel.showModal();
      resize();
      input.current?.focus({ preventScroll: true });
    }
    dock();
    wide.addEventListener('change', dock);
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    return () => {
      panel.close();
      delete document.body.dataset.ask;
      wide.removeEventListener('change', dock);
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
    };
  }, [open, host, home]);

  useEffect(() => () => active.current?.abort(), []);

  useEffect(() => {
    if (open && follow.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, open, host]);

  function stop() {
    active.current?.abort();
    active.current = null;
    setTurns((items) => items.map((item) => item.state === 'pending' ? { ...item, state: 'stopped' } : item));
    input.current?.focus();
  }

  async function ask(question: string, retry = false) {
    question = question.trim();
    if (!question || active.current || availability !== 'ready') return;
    const before = retry ? turns.slice(0, -1) : turns;
    const history = before.filter((item) => item.state === 'done').slice(-3).map((item) => item.question);
    const controller = new AbortController();
    active.current = controller;
    follow.current = true;
    if (!retry) setDraft('');
    input.current?.focus();
    const turn: Turn = { question, state: 'pending', text: '', sources: [] };
    function update(change: Partial<Turn>) {
      if (controller.signal.aborted) return;
      Object.assign(turn, change);
      setTurns([...before.slice(-19), { ...turn }]);
    }
    update({});
    const timeout = setTimeout(() => {
      update({ state: 'failed' });
      controller.abort();
    }, 55000);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale, path, question, history }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        if (response.status === 503) setAvailability('unavailable');
        return update({ state: response.status === 429 ? 'limited' : 'failed' });
      }
      for await (const line of lines(response.body)) {
        const event: ChatEvent = JSON.parse(line);
        if (event.type === 'text') update({ text: turn.text + event.text });
        else if (event.type === 'done') return update({ state: 'done', sources: event.sources });
        else return update({ state: event.type === 'missing' ? 'missing' : 'failed', text: '' });
      }
      update({ state: 'failed' });
    } catch {
      update({ state: 'failed' });
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) active.current = null;
    }
  }

  const ready = availability === 'ready';
  const panel = (
    <dialog
      ref={dialog}
      id="ask-panel"
      aria-labelledby="ask-title"
      className="ph-no-capture ph-mask"
      onCancel={(e) => { e.preventDefault(); close(); }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          close();
        }
      }}
    >
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Sparkles size={17} aria-hidden className="text-blue-500" />
        <h2 id="ask-title" className="text-sm font-semibold">{t.ask}</h2>
        <span className="min-w-0 flex-1 truncate text-xs text-fd-muted-foreground">
          {product ? labels.line[product] : labels.hub.title}
        </span>
        {turns.length > 0 && (
          <button type="button" className="ask-icon" title={t.clear} aria-label={t.clear}
            onClick={() => { stop(); setTurns([]); setDraft(''); }}>
            <Trash2 size={16} />
          </button>
        )}
        <button type="button" className="ask-icon" title={t.close} aria-label={t.close} onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div className="ask-log" role="log" ref={log} onScroll={(event) => {
        const el = event.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      }}>
        {!turns.length && (
          <div className="mt-auto pt-5">
            <h3 className="mb-3 text-lg font-semibold">{t.welcome}</h3>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((text) => (
                <button key={text} className="ask-suggestion" disabled={!ready} onClick={() => ask(text)}>{text}</button>
              ))}
            </div>
          </div>
        )}
        {turns.map((turn, i) => (
          <div key={i} className="grid min-w-0 gap-3">
            <p className="max-w-[88%] justify-self-end rounded-2xl bg-fd-muted px-3.5 py-2 whitespace-pre-wrap">{turn.question}</p>
            {turn.text && <Answer text={turn.text} />}
            {turn.state === 'pending' && !turn.text && (
              <p className="flex items-center gap-2 text-fd-muted-foreground">
                <LoaderCircle size={14} className="motion-safe:animate-spin" />{t.searching}
              </p>
            )}
            {turn.state === 'missing' && <p>{t.missing}</p>}
            {turn.sources.length > 0 && (
              <div className="grid gap-1.5">
                <h4 className="flex items-center gap-1.5 text-xs text-fd-muted-foreground"><BookOpen size={14} />{t.sources}</h4>
                {turn.sources.map((source) => (
                  <Link key={source.url} href={source.url} className="ask-source" prefetch={false}
                    onClick={() => { if (document.body.dataset.ask === 'modal') close(); }}>
                    <span>[{source.id}]</span>{source.title}
                  </Link>
                ))}
              </div>
            )}
            {turn.state !== 'pending' && turn.state !== 'done' && turn.state !== 'missing' && (
              <p className="text-fd-muted-foreground">{t[turn.state]}{' '}
                {i === turns.length - 1 && ready && (
                  <button className="ask-retry" onClick={() => ask(turn.question, true)}><RefreshCw size={13} />{t.retry}</button>
                )}
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="ask-footer">
        {(availability === 'unavailable' || availability === 'failed') && (
          <p role="status" className="mb-3 text-sm">
            {availability === 'unavailable' ? t.unavailable : t.failed}{' '}
            <button className="ask-retry" onClick={() => setAttempt((a) => a + 1)}><RefreshCw size={13} />{t.retry}</button>
          </p>
        )}
        <form className="ask-form" onSubmit={(e) => { e.preventDefault(); void ask(draft); }}>
          <div className="grid min-w-0 flex-1 text-sm">
            <textarea ref={input} rows={1} maxLength={600} value={draft} readOnly={!ready}
              aria-label={t.placeholder} placeholder={t.placeholder} autoComplete="off"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) event.stopPropagation();
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                  event.preventDefault();
                  void ask(draft);
                }
              }}
            />
            {/* Mirror wrapped lines so the input grows even without field-sizing. */}
            <div aria-hidden="true" className="invisible col-start-1 row-start-1 max-h-40 overflow-hidden px-1.5 py-1 whitespace-pre-wrap wrap-anywhere">{draft + '\n'}</div>
          </div>
          {pending ? (
            <button key="stop" type="button" aria-label={t.stop} title={t.stop} onClick={stop}><Square size={13} fill="currentColor" /></button>
          ) : (
            <button key="send" type="submit" aria-label={t.send} title={t.send} disabled={!ready || !draft.trim()}><ArrowUp size={16} strokeWidth={2.25} /></button>
          )}
        </form>
      </div>
    </dialog>
  );

  // The provider survives navigation even when the Spacious layout remounts.
  return home ? panel : host && createPortal(panel, host);
}
