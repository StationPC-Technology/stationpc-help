import { HomeHeader } from '@/components/home-header';
import { HomeLineProvider } from '@/components/home-line-context';

/**
 * 首页布局（首页改版设计稿）：自带顶栏（logo + 产品线导航 + 语言切换），
 * 不再包 Fumadocs 的 HomeLayout（文档页仍走 Fumadocs 顶栏）。
 * 首页按设计稿固定浅色外观，暗色主题不影响首页。
 */
export default async function Layout({ params, children }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  return (
    <div className="flex flex-1 flex-col bg-white">
      <HomeLineProvider>
        <HomeHeader lang={lang} />
        {children}
      </HomeLineProvider>
    </div>
  );
}
