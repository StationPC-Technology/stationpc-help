import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

// 语言清单单一来源：locales.json
const {
  default: DEFAULT_LOCALE,
  languages,
} = JSON.parse(readFileSync(new URL('./locales.json', import.meta.url), 'utf8'));

// 图片本地化：各语言 MDX 按自身语言引用 /images/<语言>/...（如 /images/zh-Hant/...）。
// 英文基准图库放在 public/images/common/，每种语言的本地化图放在 public/images/<语言>/。
// afterFiles rewrite 保证物理文件优先：本语言目录有图就用本地化图，缺图则回退到 common。
// 部分旧版 common 图为中文，意语缺图时优先复用 en 的英文实机截图，再回退到 common。
// 本地化某张图只需把文件放进 public/images/<语言>/，无需改动任何 MDX。
const IMAGE_LOCALES = languages;

// Next.js does not chain afterFiles rewrites. Only match actual English overrides.
function italianImageOverrides() {
  const root = fileURLToPath(new URL('./public/images/en/', import.meta.url));
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, resolve(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .map((path) => ({ source: `/images/it/${path}`, destination: `/images/en/${path}` }));
}

// 历史 URL：帮助中心曾经挂在 `/docs` 前缀下（/docs/desktop/... 与 /docs/policies/...）。
// 去掉前缀后需要把老链接 301 到新地址。规则顺序敏感：精确路径在通配之前。
// 默认语言（en）有两种历史写法：`/docs/x` 与 `/en/docs/x`，都要落回无前缀地址。
function legacyDocsRedirects() {
  // 默认语言 en 有两种历史写法：无前缀 与 `/en` 前缀（`/en` 是隐藏段，会先被
  // 中间件跳到无前缀地址；这里也直接给出规则，少一跳）
  const prefixes = [
    '',
    `/${DEFAULT_LOCALE}`,
    ...languages.filter((l) => l !== DEFAULT_LOCALE).map((l) => `/${l}`),
  ];
  const rules = [];

  for (const prefix of prefixes) {
    // `/en/docs/x` → `/x`：默认语言不保留前缀（`/en` 是隐藏的默认语言段）
    const base = prefix === `/${DEFAULT_LOCALE}` ? '' : prefix;

    rules.push(
      { source: `${prefix}/docs`, destination: base ? `${base}/` : '/', permanent: true },
      { source: `${prefix}/docs/policies/:slug`, destination: `${base}/policies/:slug`, permanent: true },
      { source: `${prefix}/docs/contact`, destination: `${base}/contact`, permanent: true },
      { source: `${prefix}/docs/:path*`, destination: `${base}/desktop/:path*`, permanent: true },
    );
  }

  return rules;
}

// 旧站 URL（VuePress 时期）：`/pocketcloud/...` 与带语言前缀的 `/zh-CN/pocketcloud/...`。
// 旧站六种语言前缀与新站不同名（zh-CN→zh、zh-TW→zh-Hant、ja-JP→ja、ko-KR→ko、de-DE→de）。
// 旧站时期的链接（/pocketcloud/...）直接打到本站 help.stationpc.com 时，
// 这些规则能让它落到正确页面，而不是 404。
const LEGACY_LOCALES = {
  'zh-CN': 'zh',
  'zh-TW': 'zh-Hant',
  'ja-JP': 'ja',
  'ko-KR': 'ko',
  'de-DE': 'de',
};

function legacySiteRedirects() {
  const rules = [];

  for (const [oldLocale, newLocale] of Object.entries(LEGACY_LOCALES)) {
    rules.push(
      // 旧站「联系我们」是独立页 `/pocketcloud/contact/contact`，新站并到产品域下的 `/portable/contact`
      {
        source: `/${oldLocale}/pocketcloud/contact/contact`,
        destination: `/${newLocale}/portable/contact`,
        permanent: true,
      },
      { source: `/${oldLocale}/pocketcloud`, destination: `/${newLocale}/portable`, permanent: true },
      {
        source: `/${oldLocale}/pocketcloud/:path*`,
        destination: `/${newLocale}/portable/:path*`,
        permanent: true,
      },
      // 旧站语言首页（`/zh-CN/`）落到新站对应语言首页
      { source: `/${oldLocale}`, destination: `/${newLocale}`, permanent: true },
    );
  }

  // 新站语言前缀 + 旧产品名（`/zh/pocketcloud/x`，手工拼过的链接会遇到）
  for (const locale of languages) {
    const base = locale === DEFAULT_LOCALE ? '' : `/${locale}`;
    rules.push(
      {
        source: `/${locale}/pocketcloud/contact/contact`,
        destination: `${base}/portable/contact`,
        permanent: true,
      },
      {
        source: `/${locale}/pocketcloud/:path*`,
        destination: `${base}/portable/:path*`,
        permanent: true,
      },
    );
  }

  // 旧站英文站没有语言前缀（`/pocketcloud/...`）。
  // 顺序敏感：`/pocketcloud/search`（已废弃的站内搜索页）与 `/pocketcloud/contact/contact`
  // 必须排在通配之前。
  rules.push(
    { source: '/pocketcloud/contact/contact', destination: '/portable/contact', permanent: true },
    { source: '/pocketcloud/search', destination: '/portable', permanent: true },
    { source: '/pocketcloud', destination: '/portable', permanent: true },
    { source: '/pocketcloud/:path*', destination: '/portable/:path*', permanent: true },
  );

  return rules;
}

// 旧站的用户协议、隐私政策不在 VuePress 路由里，而是 `public/policies/` 下的静态 HTML：
// `/policies/{agreement|privacy}_{语言}.html`，文件名里只有这六种语言（没有 fr / es）。
// 内容已迁到便携式线（portable/policies），旧链接按语言落到对应译文；en 是默认语言，URL 不带前缀。
// 这组映射同时由 scripts/portable/nginx-map.mjs 写进 Nginx 精确匹配，改这里时两处一起改。
const LEGACY_POLICY_PAGES = { agreement: 'user-agreement', privacy: 'privacy-policy' };
const LEGACY_POLICY_FILE_LOCALES = {
  zh: 'zh',
  'zh-TW': 'zh-Hant',
  en: DEFAULT_LOCALE,
  'ja-JP': 'ja',
  'ko-KR': 'ko',
  'de-DE': 'de',
};

function legacyPoliciesRedirects() {
  const rules = [];
  for (const [fileLocale, locale] of Object.entries(LEGACY_POLICY_FILE_LOCALES)) {
    const base = locale === DEFAULT_LOCALE ? '' : `/${locale}`;
    for (const [file, slug] of Object.entries(LEGACY_POLICY_PAGES)) {
      rules.push({
        source: `/policies/${file}_${fileLocale}.html`,
        destination: `${base}/portable/policies/${slug}`,
        permanent: true,
      });
    }
  }
  return rules;
}

// 栏目调整：桌面式「系统设置」从「应用教程」提升为一级栏目。
// 老地址 `/desktop/app-guide/settings/...` 已经出现在收藏夹、外部链接和搜索结果里，
// 统一 301 到 `/desktop/settings/...`；同时覆盖 `/docs` 前缀时期的老链接，少一跳。
// 顺序敏感：必须排在 legacyDocsRedirects() 的 `/docs/:path*` 通配之前。
function desktopSettingsRedirects() {
  const prefixes = [
    '',
    `/${DEFAULT_LOCALE}`,
    ...languages.filter((l) => l !== DEFAULT_LOCALE).map((l) => `/${l}`),
  ];

  return prefixes.flatMap((prefix) => {
    // 默认语言的 `/en` 是隐藏段，直接落回无前缀地址
    const base = prefix === `/${DEFAULT_LOCALE}` ? '' : prefix;

    return [
      {
        source: `${prefix}/docs/desktop/app-guide/settings/:path*`,
        destination: `${base}/desktop/settings/:path*`,
        permanent: true,
      },
      {
        source: `${prefix}/desktop/app-guide/settings/:path*`,
        destination: `${base}/desktop/settings/:path*`,
        permanent: true,
      },
    ];
  });
}

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  allowedDevOrigins: process.env.NEXT_DEV_ALLOWED_ORIGINS?.split(',')
    .map((hostname) => hostname.trim())
    .filter(Boolean),
  // standalone 输出：产出可直接运行的 server.js，供 Docker 化部署使用
  output: 'standalone',
  async rewrites() {
    return {
      // afterFiles：public 静态文件优先命中，未命中才走 rewrite 回退
      afterFiles: [
        ...italianImageOverrides(),
        {
          source: `/images/:lang(${IMAGE_LOCALES.join('|')})/:path*`,
          destination: '/images/common/:path*',
        },
      ],
    };
  },
  async redirects() {
    // 顺序：VuePress 旧站规则在前（更具体），静态协议页次之，栏目调整次之，`/docs` 前缀规则最后
    return [
      ...legacySiteRedirects(),
      ...legacyPoliciesRedirects(),
      ...desktopSettingsRedirects(),
      ...legacyDocsRedirects(),
    ];
  },
};

export default withMDX(config);
