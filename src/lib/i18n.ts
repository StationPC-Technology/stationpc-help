import { defineI18n } from 'fumadocs-core/i18n';
import locales from '../../locales.json';

// 语言清单单一来源是根目录 locales.json（新增语言步骤见 AGENTS.md）。
// `content/docs/zh/**` 是唯一人工编写的源语言，其余语言由 LLM 翻译流程（.agents/skills/translate-docs）生成。
export const languages: readonly string[] = locales.languages;
export const defaultLanguage: string = locales.default;
export const sourceLanguage: string = locales.source;

export type Locale = (typeof languages)[number];

// UI 显示名与搜索分词配置（仅元数据，语言清单见 locales.json）
export const localeConfigs = [
  { id: 'zh', tag: 'zh-Hans', displayName: '简体中文', direction: 'ltr', search: 'cjk' },
  { id: 'zh-Hant', tag: 'zh-Hant', displayName: '繁體中文', direction: 'ltr', search: 'cjk' },
  { id: 'en', tag: 'en', displayName: 'English', direction: 'ltr', search: 'english' },
  { id: 'ja', tag: 'ja', displayName: '日本語', direction: 'ltr', search: 'cjk' },
  { id: 'ko', tag: 'ko', displayName: '한국어', direction: 'ltr', search: 'cjk' },
  { id: 'de', tag: 'de', displayName: 'Deutsch', direction: 'ltr', search: 'english' },
  { id: 'fr', tag: 'fr', displayName: 'Français', direction: 'ltr', search: 'english' },
  { id: 'es', tag: 'es', displayName: 'Español', direction: 'ltr', search: 'english' },
  { id: 'it', tag: 'it', displayName: 'Italiano', direction: 'ltr', search: 'italian' },
] as const;

export type LocaleConfig = (typeof localeConfigs)[number];

export function getLocaleConfig(locale: string): LocaleConfig {
  return localeConfigs.find((item) => item.id === locale) ?? localeConfigs[0];
}

export const i18n = defineI18n({
  defaultLanguage,
  languages: [...languages],
  parser: 'dir',
  // Default locale (en) is served without a URL prefix:
  //   /docs    -> English (rewritten internally to /en/docs)
  //   /zh/docs -> Chinese, /ja/docs -> Japanese, ...
  hideLocale: 'default-locale',
  // 缺译不必回退英文：回退会让 /fr/portable/x 这类路径渲染英文正文，
  // 与侧栏（按语言过滤后的页面树）不一致，直接 404 更诚实。
  fallbackLanguage: null,
});
