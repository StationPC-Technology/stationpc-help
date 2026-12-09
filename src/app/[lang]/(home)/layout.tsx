import { HomeLineProvider } from '@/components/home-line-context';

export default function Layout({ children }: LayoutProps<'/[lang]'>) {
  return (
    <div className="flex flex-1 flex-col bg-white">
      <HomeLineProvider>
        {children}
      </HomeLineProvider>
    </div>
  );
}
