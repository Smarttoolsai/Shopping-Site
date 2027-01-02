import React from 'react';
import { Globe } from 'lucide-react';

interface ProductLangToggleProps {
  value: 'en' | 'bn';
  onChange: (next: 'en' | 'bn') => void;
  className?: string;
}

/**
 * Isolated per-product language toggle (EN | বাংলা).
 * Changes ONLY the currently opened product's title, description, and product labels
 * without affecting the global website language.
 */
export const ProductLangToggle: React.FC<ProductLangToggleProps> = ({
  value,
  onChange,
  className = '',
}) => {
  return (
    <div
      role="group"
      aria-label={value === 'bn' ? 'এই পণ্যের ভাষা নির্বাচন করুন' : 'Switch language for this product'}
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[#CBD5E1] dark:border-white/15 bg-[#F8FAFC] dark:bg-white/[0.06] shrink-0 ${className}`}
    >
      <span
        aria-hidden="true"
        className="inline-flex items-center justify-center pl-1.5 pr-0.5 text-[#64748B] dark:text-[#94A3B8]"
      >
        <Globe className="w-3.5 h-3.5" />
      </span>
      <button
        type="button"
        aria-pressed={value === 'en'}
        onClick={() => onChange('en')}
        className={`h-6 px-2 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
          value === 'en'
            ? 'bg-[#0B5FD7] text-white shadow-xs'
            : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#07162E] dark:hover:text-white'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        aria-pressed={value === 'bn'}
        onClick={() => onChange('bn')}
        className={`h-6 px-2 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
          value === 'bn'
            ? 'bg-[#0B5FD7] text-white shadow-xs'
            : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#07162E] dark:hover:text-white'
        }`}
      >
        বাংলা
      </button>
    </div>
  );
};
