import React, { useEffect, useState } from 'react';
import { ArrowRight, Flame } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';

interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getRemaining(endMs: number): Remaining | null {
  const diff = endMs - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

export const FlashSaleBanner: React.FC = () => {
  const { settings, navigate } = useStore();
  const { lang } = useLanguage();
  const isBn = lang === 'bn';

  const endMs = settings?.flashSaleEndAt ? new Date(settings.flashSaleEndAt).getTime() : NaN;
  const [remaining, setRemaining] = useState<Remaining | null>(() =>
    Number.isFinite(endMs) ? getRemaining(endMs) : null
  );

  useEffect(() => {
    if (!Number.isFinite(endMs)) {
      setRemaining(null);
      return;
    }
    setRemaining(getRemaining(endMs));
    const timer = window.setInterval(() => {
      const next = getRemaining(endMs);
      setRemaining(next);
      if (!next) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [endMs]);

  if (!remaining) return null;

  const title = isBn
    ? settings?.flashSaleTitleBn || 'ফ্ল্যাশ সেল চলছে!'
    : settings?.flashSaleTitle || 'Flash Sale Live!';

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="bg-gradient-to-r from-[#DC2626] via-[#EA580C] to-[#F59E0B] text-white rounded-2xl px-4 sm:px-6 py-3.5 shadow-md flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
          <Flame className="w-5 h-5 text-white" />
        </span>
        <div className="min-w-0">
          <p className="font-display font-extrabold text-sm sm:text-base truncate">{title}</p>
          <p className="text-[11px] text-white/90">
            {isBn ? 'অফার শেষ হতে বাকি:' : 'Ends in:'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-extrabold tabular-nums">
          {remaining.days > 0 && (
            <span className="px-2 py-1 rounded-lg bg-[#131921]/85 text-white">
              {pad(remaining.days)}
              {isBn ? 'দিন' : 'd'}
            </span>
          )}
          <span className="px-2 py-1 rounded-lg bg-[#131921]/85 text-white">
            {pad(remaining.hours)}
            {isBn ? 'ঘ' : 'h'}
          </span>
          <span className="px-2 py-1 rounded-lg bg-[#131921]/85 text-white">
            {pad(remaining.minutes)}
            {isBn ? 'মি' : 'm'}
          </span>
          <span className="px-2 py-1 rounded-lg bg-[#131921]/85 text-white">
            {pad(remaining.seconds)}
            {isBn ? 'সে' : 's'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/deals')}
          className="h-9 px-3.5 rounded-lg bg-white text-[#DC2626] text-xs font-extrabold inline-flex items-center gap-1 hover:bg-amber-50 shrink-0 cursor-pointer"
        >
          {isBn ? 'সব অফার' : 'Shop Deals'}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
