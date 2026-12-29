'use client';

import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { LocaleConfig } from '@/lib/i18n';

const labels: Record<LocaleConfig['id'], string[]> = {
  en: ['View image', 'Zoom out', 'Zoom in', 'Close'],
  zh: ['查看大图', '缩小', '放大', '关闭'],
  'zh-Hant': ['查看大圖', '縮小', '放大', '關閉'],
  ja: ['画像を表示', '縮小', '拡大', '閉じる'],
  ko: ['이미지 보기', '축소', '확대', '닫기'],
  de: ['Bild anzeigen', 'Verkleinern', 'Vergrößern', 'Schließen'],
  fr: ['Afficher l’image', 'Zoom arrière', 'Zoom avant', 'Fermer'],
  es: ['Ver imagen', 'Alejar', 'Acercar', 'Cerrar'],
  it: ['Visualizza immagine', 'Riduci', 'Ingrandisci', 'Chiudi'],
};

// 旧正文中也有 alt 为空的操作图。装饰图可显式标记 data-no-zoom。
function canZoom(img: HTMLImageElement) {
  if (
    !img.naturalWidth ||
    img.onclick ||
    img.closest(
      'a,button,summary,label,dialog,[usemap],[onclick],[data-no-zoom],[aria-hidden="true"],' +
        '[role="link"],[role="button"],[role="tab"],[role="menuitem"],[contenteditable="true"]',
    )
  )
    return false;
  // 教程截图的描述可能提到“图标”，仅匹配独立的替代文本。
  const name = [(img.dataset.originalSrc || img.src).split('/').pop(), img.className].join(' ');
  if (/^(icon|icona|logo|图标|圖示|装饰)$/i.test(img.alt.trim())) return false;
  if (/(^|[\W_])(icons?|logo|decorative|avatar|emoji)([\W_]|$)/i.test(name)) return false;
  return (
    ['width', 'height'].every((key) => {
      const size = Number(
        img.getAttribute(key) || img.style[key as 'width' | 'height'].replace(/px$/, ''),
      );
      return !(size > 0 && size <= 64);
    }) && Math.max(img.naturalWidth, img.naturalHeight) > 64
  );
}

type Point = { x: number; y: number };

function bindGestures(dialog: HTMLDialogElement, image: HTMLImageElement) {
  const pointers = new Map<number, Point>();
  const [minus, plus] = dialog.querySelectorAll('button');
  let scale = 1;
  let x = 0;
  let y = 0;

  function change(next: number, dx = 0, dy = 0, origin?: Point) {
    const zoom = Math.max(1, Math.min(8, next));
    const clamp = (value: number, size: number, viewport: number) => {
      const limit = Math.max(0, (size * zoom - viewport) / 2);
      return Math.min(limit, Math.max(-limit, value));
    };
    // 缩放时保持指尖下的图像位置，同时限制拖动范围。
    const ratio = zoom / scale;
    x = clamp(x * ratio + (origin?.x ?? 0) * (1 - ratio) + dx, image.offsetWidth, dialog.clientWidth);
    y = clamp(y * ratio + (origin?.y ?? 0) * (1 - ratio) + dy, image.offsetHeight, dialog.clientHeight);
    scale = zoom;
    image.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    image.style.cursor = zoom > 1 ? 'grab' : 'default';
    minus.disabled = zoom === 1;
    plus.disabled = zoom === 8;
  }

  function position(e: MouseEvent) {
    return { x: e.clientX - dialog.clientWidth / 2, y: e.clientY - dialog.clientHeight / 2 };
  }

  function gesture() {
    const [a, b = a] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  const controller = new AbortController();
  const options = { signal: controller.signal };
  minus.addEventListener('click', () => change(scale / 1.5), options);
  plus.addEventListener('click', () => change(scale * 1.5), options);
  dialog.addEventListener(
    'keydown',
    (e) => {
      switch (e.key) {
        case '+':
        case '=':
          change(scale * 1.5);
          break;
        case '-':
          change(scale / 1.5);
          break;
        case '0':
          change(1);
          break;
        case 'ArrowLeft':
          change(scale, 60);
          break;
        case 'ArrowRight':
          change(scale, -60);
          break;
        case 'ArrowUp':
          change(scale, 0, 60);
          break;
        case 'ArrowDown':
          change(scale, 0, -60);
          break;
        default:
          return;
      }
      e.preventDefault();
    },
    options,
  );
  dialog.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      change(scale * Math.exp(-e.deltaY * 0.002), 0, 0, position(e));
    },
    { ...options, passive: false },
  );
  let backdropTap = false;
  dialog.addEventListener(
    'click',
    (e) => {
      if (e.target === dialog && backdropTap) dialog.close();
    },
    options,
  );
  dialog.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || (e.target !== image && e.target !== dialog)) return;
      backdropTap = e.target === dialog && pointers.size === 0;
      pointers.set(e.pointerId, position(e));
      (e.target === image ? image : dialog).setPointerCapture(e.pointerId);
    },
    options,
  );
  dialog.addEventListener(
    'pointermove',
    (e) => {
      if (!pointers.has(e.pointerId)) return;
      const before = gesture();
      pointers.set(e.pointerId, position(e));
      const after = gesture();
      change(
        before.distance ? (scale * after.distance) / before.distance : scale,
        after.x - before.x,
        after.y - before.y,
        before,
      );
    },
    options,
  );
  dialog.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId), options);
  window.addEventListener('resize', () => change(scale), options);
  return {
    reset() {
      pointers.clear();
      change(1);
    },
    dispose() {
      controller.abort();
    },
  };
}

export function DocImageViewer({ locale }: { locale: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [view, out, zoom, close] = labels[locale as LocaleConfig['id']] ?? labels.en;

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const body = dialog.parentElement!;
    const image = dialog.querySelector('img')!;
    const gestures = bindGestures(dialog, image);
    const triggers = new Set<HTMLImageElement>();

    function prepare(img: HTMLImageElement) {
      if (
        triggers.has(img) ||
        img.hasAttribute('tabindex') ||
        img.hasAttribute('role') ||
        img.hasAttribute('aria-label') ||
        !canZoom(img)
      )
        return;
      triggers.add(img);
      img.tabIndex = 0;
      img.role = 'button';
      img.setAttribute('aria-haspopup', 'dialog');
      img.setAttribute('aria-label', img.alt ? `${view} · ${img.alt}` : view);
    }

    function loaded(e: Event) {
      if (e.target instanceof HTMLImageElement) prepare(e.target);
    }

    function open(e: MouseEvent | KeyboardEvent) {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !triggers.has(img) || e.defaultPrevented) return;
      if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      img.focus({ preventScroll: true });
      image.src = img.dataset.originalSrc || img.src;
      image.alt = img.alt;
      gestures.reset();
      dialog.showModal();
    }

    // DocsBody 同时包含 Markdown、原生 JSX、Tab 以及聚合页中的嵌套 MDX。
    body.querySelectorAll('img').forEach(prepare);
    const dismiss = () => dialog.close();
    window.addEventListener('popstate', dismiss);
    window.addEventListener('pagehide', dismiss);
    body.addEventListener('load', loaded, true);
    body.addEventListener('keydown', open);
    body.addEventListener('click', open);
    return () => {
      window.removeEventListener('popstate', dismiss);
      window.removeEventListener('pagehide', dismiss);
      body.removeEventListener('load', loaded, true);
      body.removeEventListener('keydown', open);
      body.removeEventListener('click', open);
      dialog.close();
      gestures.dispose();
      for (const img of triggers) {
        for (const key of ['tabindex', 'role', 'aria-haspopup', 'aria-label']) img.removeAttribute(key);
      }
    };
  }, [view]);

  return (
    <dialog
      ref={ref}
      aria-label={view}
      className="doc-viewer not-prose fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none touch-none overflow-hidden bg-transparent p-0 text-white open:grid open:place-items-center backdrop:bg-black/80"
    >
      <img alt="" draggable={false} className="max-h-[85dvh] max-w-[96vw] select-none" />
      <div className="absolute end-3 top-[calc(env(safe-area-inset-top)+0.75rem)] flex gap-1 rounded-full bg-black/70 p-1 shadow-lg [&_button]:grid [&_button]:size-11 [&_button]:place-items-center [&_button]:rounded-full [&_button:hover]:bg-white/20 [&_button:disabled]:opacity-40">
        <button type="button" aria-label={out} title={out}>
          <ZoomOut />
        </button>
        <button type="button" aria-label={zoom} title={zoom}>
          <ZoomIn />
        </button>
        <button type="button" aria-label={close} title={close} onClick={() => ref.current?.close()}>
          <X />
        </button>
      </div>
    </dialog>
  );
}
