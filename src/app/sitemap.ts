import type { MetadataRoute } from 'next';
import { languages } from '@/lib/i18n';
import { homeUrl } from '@/lib/layout.shared';
import { siteUrl } from '@/lib/shared';
import { source } from '@/lib/source';

export default function sitemap(): MetadataRoute.Sitemap {
  return languages.flatMap((locale) => {
    const paths = [
      homeUrl(locale),
      ...source.getPages(locale)
        .filter((page) => !['hidden', 'archived'].includes(page.data.visibility ?? 'public'))
        .map((page) => page.url),
    ];
    return paths.map((path) => ({ url: new URL(path, siteUrl).href }));
  });
}
