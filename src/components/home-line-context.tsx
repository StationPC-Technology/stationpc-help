'use client';

import { createContext, useContext, useState } from 'react';
import type { Product } from '@/lib/products';

/** 首页产品区当前选中的产品线。 */
interface HomeLineState {
  activeSlug: Product['slug'];
  setActiveSlug: (slug: Product['slug']) => void;
}

const HomeLineContext = createContext<HomeLineState | null>(null);

export function HomeLineProvider({ children }: { children: React.ReactNode }) {
  const [activeSlug, setActiveSlug] = useState<Product['slug']>('desktop');
  return (
    <HomeLineContext.Provider value={{ activeSlug, setActiveSlug }}>
      {children}
    </HomeLineContext.Provider>
  );
}

export function useHomeLine(): HomeLineState {
  const ctx = useContext(HomeLineContext);
  if (!ctx) throw new Error('useHomeLine must be used within HomeLineProvider');
  return ctx;
}
