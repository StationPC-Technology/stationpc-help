'use client';

import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface MarkdownCopyButtonProps {
  markdownUrl: string;
  label: string;
  failedLabel: string;
}

const pendingRequests = new Map<string, Promise<string>>();

function fetchMarkdown(url: string): Promise<string> {
  const existing = pendingRequests.get(url);
  if (existing) return existing;

  const request = fetch(url).then((response) => {
    if (!response.ok) {
      throw new Error(`Failed to load markdown (${response.status})`);
    }
    return response.text();
  });
  pendingRequests.set(url, request);
  request.catch(() => pendingRequests.delete(url));
  return request;
}

/**
 * 复制纯文本。优先使用 Clipboard API；在 HTTP 内网地址等非安全上下文中
 * navigator.clipboard 不存在或权限被拒时，回退到隐藏 textarea + execCommand。
 */
async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // 权限被拒或浏览器限制，继续走降级方案
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.setAttribute('aria-hidden', 'true');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.width = '1px';
  textarea.style.height = '1px';
  textarea.style.padding = '0';
  textarea.style.margin = '0';
  textarea.style.border = 'none';
  textarea.style.opacity = '0';

  const activeElement = document.activeElement;
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, text.length);

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } finally {
    textarea.remove();
    if (activeElement instanceof HTMLElement) activeElement.focus();
  }

  if (!copied) throw new Error('Copy command was rejected');
}

const FEEDBACK_DURATION = 2000;

export function MarkdownCopyButton({
  markdownUrl,
  label,
  failedLabel,
}: MarkdownCopyButtonProps) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  function showStatus(next: 'copied' | 'failed') {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setStatus(next);
    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      timerRef.current = null;
    }, FEEDBACK_DURATION);
  }

  async function handleClick() {
    if (loading) return;
    setLoading(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setStatus('idle');

    try {
      const markdown = await fetchMarkdown(markdownUrl);
      await copyText(markdown);
      showStatus('copied');
    } catch {
      showStatus('failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handleClick}
      className={cn(
        buttonVariants({
          color: 'secondary',
          size: 'sm',
          className: 'gap-2 [&_svg]:size-3.5 [&_svg]:text-fd-muted-foreground',
        }),
        status === 'failed' && 'text-fd-error',
      )}
    >
      {status === 'copied' ? <Check /> : <Copy />}
      {status === 'failed' ? failedLabel : label}
    </button>
  );
}
