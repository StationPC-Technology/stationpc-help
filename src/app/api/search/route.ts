import { defaultLanguage, languages } from '@/lib/i18n';
import { isProductSlug } from '@/lib/products';
import { getSearchAPI } from '@/lib/search-api';

/**
 * 搜索接口按 `?locale=` 取语言，只构建该语言的索引（见 `@/lib/search-api`）。
 * `?warm=1` 不返回结果，只用来在空闲时先把索引建好，见首页搜索框的预热请求。
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const scope = url.searchParams.get('scope');
  const locale = url.searchParams.get('locale');
  const search = getSearchAPI(locale && languages.includes(locale) ? locale : defaultLanguage);

  if (url.searchParams.get('warm') === '1') {
    // 任意 query 都会触发建索引；结果没人要，省一次序列化
    await search.search('a');
    return Response.json([]);
  }

  const query = url.searchParams.get('query');
  if (!query) return Response.json([]);
  const tag = scope && isProductSlug(scope) ? scope : undefined;
  return Response.json(await search.search(query, { tag }));
}
