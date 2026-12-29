import type { Locale } from './i18n';
import { uiStrings } from './ui-translations';

// 自定义 Markdown 复制按钮的失败提示。成功文案与按钮文案复用
// ui-translations.ts 中的 Copy Markdown，英文回退到 fumadocs 默认值。
const failedLabels: Record<Locale, string> = {
  en: 'Copy failed',
  zh: '复制失败',
  'zh-Hant': '複製失敗',
  ja: 'コピーに失敗しました',
  ko: '복사하지 못했습니다',
  de: 'Kopieren fehlgeschlagen',
  fr: 'Échec de la copie',
  es: 'Error al copiar',
  it: 'Copia non riuscita',
};

export function getMarkdownCopyLabels(locale: string) {
  const id = locale as Locale;
  return {
    label: uiStrings[id]?.['Copy Markdown(page actions)'] ?? 'Copy Markdown',
    failedLabel: failedLabels[id] ?? failedLabels.en,
  };
}
