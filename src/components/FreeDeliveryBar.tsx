import React from 'react';
import { CheckCircle2, Truck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { formatBDT } from '../utils/commerce';

interface FreeDeliveryBarProps {
  subtotal: number;
  threshold: number;
  enabled: boolean;
  compact?: boolean;
}

export const FreeDeliveryBar: React.FC<FreeDeliveryBarProps> = ({
  subtotal,
  threshold,
  enabled,
  compact = false,
}) => {
  const { lang } = useLanguage();
  if (!enabled || threshold <= 0) return null;

  const remaining = Math.max(0, threshold - subtotal);
  const pct = Math.min(100, Math.round((subtotal / threshold) * 100));
  const unlocked = remaining <= 0;

  return (
    <div
      className={`rounded-xl border transition-colors ${
        unlocked
          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex items-start gap-2.5 text-xs sm:text-[13px] font-semibold">
        {unlocked ? (
          <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
        ) : (
          <Truck className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
        )}
        <p className="leading-snug">
          {unlocked ? (
            lang === 'bn' ? (
              'অভিনন্দন! এই অর্ডারে আপনি ফ্রি ডেলিভারি আনলক করেছেন।'
            ) : (
              'Unlocked! Your order qualifies for Free Delivery.'
            )
          ) : lang === 'bn' ? (
            <>
              আর মাত্র <span className="font-extrabold tabular-nums text-[#B12704]">{formatBDT(remaining)}</span>{' '}
              এর পণ্য যোগ করলেই <span className="font-extrabold">ফ্রি ডেলিভারি</span>!
            </>
          ) : (
            <>
              Add <span className="font-extrabold tabular-nums text-[#B12704]">{formatBDT(remaining)}</span>{' '}
              more to unlock <span className="font-extrabold">Free Delivery</span>.
            </>
          )}
        </p>
      </div>
      <div className="mt-2.5 h-2 w-full rounded-full bg-black/10 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ease-out ${
            unlocked ? 'bg-[#059669]' : 'bg-gradient-to-r from-[#FF9900] to-[#FA8900]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
