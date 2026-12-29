import React, { useMemo } from 'react';
import { History } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { getRecentlyViewedIds } from '../utils/recentlyViewed';
import { ProductCard } from './ProductCard';

interface RecentlyViewedSectionProps {
  excludeProductId?: string;
}

export const RecentlyViewedSection: React.FC<RecentlyViewedSectionProps> = ({
  excludeProductId,
}) => {
  const { products } = useStore();
  const { lang } = useLanguage();
  const isBn = lang === 'bn';

  const recentProducts = useMemo(() => {
    const ids = getRecentlyViewedIds().filter((id) => id !== excludeProductId);
    const byId = new Map(products.map((p) => [p.id, p]));
    return ids
      .map((id) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .slice(0, 6);
  }, [products, excludeProductId]);

  if (recentProducts.length === 0) return null;

  return (
    <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <History className="w-5 h-5 text-[#0B5FD7]" />
        <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
          {isBn ? 'আপনি সম্প্রতি যা দেখেছেন' : 'Recently Viewed'}
        </h2>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {recentProducts.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
};
