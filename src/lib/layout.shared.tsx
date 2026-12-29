import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { i18n, localeConfigs } from './i18n';
import { uiTranslations } from 'fumadocs-ui/i18n';
import { gitConfig } from './shared';
import { zhCN } from '@fumadocs/language/zh-cn';
import { zhTW } from '@fumadocs/language/zh-tw';
import { ja } from '@fumadocs/language/ja';
import { ko } from '@fumadocs/language/ko';
import { de } from '@fumadocs/language/de';
import { fr } from '@fumadocs/language/fr';
import { es } from '@fumadocs/language/es';
import { it } from '@fumadocs/language/it';
import { chatCopy } from './ask/copy';
import { uiStrings } from './ui-translations';
import { getProductLabels } from './product-labels';

// UI translations: official Fumadocs language pack + per-locale display names
// + localized UI strings (src/lib/ui-translations.ts; missing keys fall back to
// Fumadocs' English defaults). `displayName` is the language switcher label.
export const translations = i18n
  .translations()
  .extend(uiTranslations())
  .preset('zh', zhCN())
  .preset('zh-Hant', zhTW())
  .preset('ja', ja())
  .preset('ko', ko())
  .preset('de', de())
  .preset('fr', fr())
  .preset('es', es())
  .preset('it', it())
  .add(
    Object.fromEntries(
      localeConfigs.map((locale) => [
        locale.id,
        { displayName: locale.displayName, 'Ask AI(AI chat button)': chatCopy(locale.id).ask, ...uiStrings[locale.id] },
      ]),
    ),
  );

/** 站首页 URL：默认语言无前缀，其他语言带 /<lang>（与 productUrl 一致） */
export function homeUrl(locale: string): string {
  return locale === i18n.defaultLanguage ? '/' : `/${locale}`;
}

export function baseOptions(locale: string): BaseLayoutProps {
  const labels = getProductLabels(locale);

  return {
    nav: {
      // 站名（各语言文案在 src/lib/product-labels.ts 的 hub.title）
      title: labels.hub.title,
      // Fumadocs 默认把 logo 链到 '/'，中文等语言会跳回英文首页
      url: homeUrl(locale),
    },
    // 产品切换不放顶栏：文档页由侧栏 tabs 承担，站首页由产品卡承担
    links: [],
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
