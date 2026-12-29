import React, { useState } from 'react';
import {
  Baby,
  BookOpen,
  Briefcase,
  Camera,
  Car,
  Coffee,
  Dumbbell,
  Footprints,
  Gem,
  Gift,
  Heart,
  HeartPulse,
  Home,
  Laptop,
  Moon,
  PawPrint,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Smartphone,
  Snowflake,
  Sparkles,
  SprayCan,
  Sun,
  Users,
  Watch,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

interface CategoryVisualTheme {
  icon: LucideIcon;
  bgClass: string;
  accentClass: string;
  ringClass: string;
}

const SLUG_THEMES: Record<string, CategoryVisualTheme> = {
  'winter-collection': {
    icon: Snowflake,
    bgClass: 'from-[#0B254B] via-[#134074] to-[#1D5B9E]',
    accentClass: 'text-[#E0F2FE]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'mens-fashion': {
    icon: Shirt,
    bgClass: 'from-[#1E293B] via-[#334155] to-[#0F172A]',
    accentClass: 'text-[#F8FAFC]',
    ringClass: 'border-white/15 bg-white/10',
  },
  'womens-fashion': {
    icon: Sparkles,
    bgClass: 'from-[#6D2847] via-[#9D3B62] to-[#4C1D35]',
    accentClass: 'text-[#FFE4EC]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'couple-combo-fashion': {
    icon: Heart,
    bgClass: 'from-[#3B1D5A] via-[#7E2A5C] to-[#1E293B]',
    accentClass: 'text-[#FDE68A]',
    ringClass: 'border-[#FDE68A]/30 bg-white/10',
  },
  'unisex-fashion': {
    icon: Shirt,
    bgClass: 'from-[#1E3A5F] via-[#3B4C7A] to-[#0F172A]',
    accentClass: 'text-[#E0E7FF]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'family-combo-sets': {
    icon: Users,
    bgClass: 'from-[#7C2D12] via-[#B45309] to-[#1E293B]',
    accentClass: 'text-[#FEF3C7]',
    ringClass: 'border-[#FEF3C7]/25 bg-white/10',
  },
  'kids-collection': {
    icon: Baby,
    bgClass: 'from-[#D97706] via-[#F59E0B] to-[#B45309]',
    accentClass: 'text-[#FFFBEB]',
    ringClass: 'border-white/25 bg-white/15',
  },
  'bedding-blankets': {
    icon: Home,
    bgClass: 'from-[#475569] via-[#64748B] to-[#334155]',
    accentClass: 'text-[#F1F5F9]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'winter-appliances': {
    icon: Zap,
    bgClass: 'from-[#0F4C5C] via-[#1B6B7F] to-[#0D3B47]',
    accentClass: 'text-[#CFFAFE]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'beauty-personal-care': {
    icon: Sparkles,
    bgClass: 'from-[#7C2D4F] via-[#A24066] to-[#581C37]',
    accentClass: 'text-[#FCE7F3]',
    ringClass: 'border-white/20 bg-white/10',
  },
  electronics: {
    icon: Smartphone,
    bgClass: 'from-[#0F172A] via-[#1E3A8A] to-[#0B192C]',
    accentClass: 'text-[#DBEAFE]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'gift-items': {
    icon: Gift,
    bgClass: 'from-[#0A2247] via-[#163B70] to-[#07162E]',
    accentClass: 'text-[#FFD24C]',
    ringClass: 'border-[#FFD24C]/35 bg-[#FFD24C]/12',
  },
  'watches-accessories': {
    icon: Watch,
    bgClass: 'from-[#1F2937] via-[#374151] to-[#111827]',
    accentClass: 'text-[#F3F4F6]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'modest-fashion': {
    icon: Moon,
    bgClass: 'from-[#064E3B] via-[#047857] to-[#022C22]',
    accentClass: 'text-[#D1FAE5]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'ladies-bags': {
    icon: ShoppingBag,
    bgClass: 'from-[#78350F] via-[#92400E] to-[#451A03]',
    accentClass: 'text-[#FEF3C7]',
    ringClass: 'border-white/20 bg-white/10',
  },
  footwear: {
    icon: Footprints,
    bgClass: 'from-[#292524] via-[#44403C] to-[#1C1917]',
    accentClass: 'text-[#F5F5F4]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'mobile-accessories': {
    icon: Smartphone,
    bgClass: 'from-[#172554] via-[#1E40AF] to-[#0F172A]',
    accentClass: 'text-[#DBEAFE]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'home-living': {
    icon: Home,
    bgClass: 'from-[#3F3F46] via-[#52525B] to-[#27272A]',
    accentClass: 'text-[#F4F4F5]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'kitchen-dining': {
    icon: Coffee,
    bgClass: 'from-[#5C4033] via-[#7C5644] to-[#3B261E]',
    accentClass: 'text-[#FEF3C7]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'organic-grocery': {
    icon: Coffee,
    bgClass: 'from-[#713F12] via-[#A16207] to-[#422006]',
    accentClass: 'text-[#FEF9C3]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'makeup-cosmetics': {
    icon: Sparkles,
    bgClass: 'from-[#881337] via-[#BE123C] to-[#4C0519]',
    accentClass: 'text-[#FFE4E6]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'fragrance-perfume': {
    icon: SprayCan,
    bgClass: 'from-[#312E81] via-[#4338CA] to-[#1E1B4B]',
    accentClass: 'text-[#E0E7FF]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'hair-grooming': {
    icon: Scissors,
    bgClass: 'from-[#1E293B] via-[#475569] to-[#0F172A]',
    accentClass: 'text-[#E2E8F0]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'jewelry-eyewear': {
    icon: Gem,
    bgClass: 'from-[#1E1B4B] via-[#3730A3] to-[#0F172A]',
    accentClass: 'text-[#FDE68A]',
    ringClass: 'border-[#FDE68A]/30 bg-white/10',
  },
  'baby-care-toys': {
    icon: Baby,
    bgClass: 'from-[#0369A1] via-[#0284C7] to-[#0C4A6E]',
    accentClass: 'text-[#E0F2FE]',
    ringClass: 'border-white/20 bg-white/12',
  },
  'bags-luggage': {
    icon: Briefcase,
    bgClass: 'from-[#334155] via-[#475569] to-[#1E293B]',
    accentClass: 'text-[#F1F5F9]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'computers-office': {
    icon: Laptop,
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#020617]',
    accentClass: 'text-[#93C5FD]',
    ringClass: 'border-[#93C5FD]/25 bg-white/10',
  },
  'security-lighting': {
    icon: Camera,
    bgClass: 'from-[#1E3A5F] via-[#2B547E] to-[#0F2537]',
    accentClass: 'text-[#FEF08A]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'health-fitness': {
    icon: HeartPulse,
    bgClass: 'from-[#0F766E] via-[#115E59] to-[#134E4A]',
    accentClass: 'text-[#CCFBF1]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'sports-outdoor': {
    icon: Dumbbell,
    bgClass: 'from-[#14532D] via-[#166534] to-[#052E16]',
    accentClass: 'text-[#DCFCE7]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'books-stationery': {
    icon: BookOpen,
    bgClass: 'from-[#1E3A8A] via-[#2563EB] to-[#172554]',
    accentClass: 'text-[#DBEAFE]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'car-bike-accessories': {
    icon: Car,
    bgClass: 'from-[#18181B] via-[#3F3F46] to-[#09090B]',
    accentClass: 'text-[#FDBA74]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'tools-cleaning': {
    icon: Wrench,
    bgClass: 'from-[#334155] via-[#0F172A] to-[#1E293B]',
    accentClass: 'text-[#FDE047]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'pet-supplies': {
    icon: PawPrint,
    bgClass: 'from-[#7C2D12] via-[#9A3412] to-[#431407]',
    accentClass: 'text-[#FFEDD5]',
    ringClass: 'border-white/20 bg-white/10',
  },
  'summer-monsoon': {
    icon: Sun,
    bgClass: 'from-[#075985] via-[#0369A1] to-[#0C4A6E]',
    accentClass: 'text-[#FEF08A]',
    ringClass: 'border-white/20 bg-white/10',
  },
};

const DEFAULT_THEME: CategoryVisualTheme = {
  icon: ShieldCheck,
  bgClass: 'from-[#0A2247] via-[#1E3A5F] to-[#07162E]',
  accentClass: 'text-[#DBEAFE]',
  ringClass: 'border-white/20 bg-white/10',
};

interface CategoryVisualProps {
  slug: string;
  title: string;
  imageUrl?: string;
  parentGroup?: string;
  className?: string;
  imgClassName?: string;
  compact?: boolean;
}

export const CategoryVisual: React.FC<CategoryVisualProps> = ({
  slug,
  title,
  imageUrl,
  parentGroup,
  className = '',
  imgClassName = '',
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const theme = SLUG_THEMES[slug] || DEFAULT_THEME;
  const Icon = theme.icon;
  const showPhoto = Boolean(imageUrl && imageUrl.trim()) && !imgError;

  if (showPhoto) {
    return (
      <div className={`relative overflow-hidden bg-[#EEF2F7] ${className}`}>
        <img
          src={imageUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${imgClassName}`}
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={title}
      className={`relative overflow-hidden bg-gradient-to-br ${theme.bgClass} flex flex-col items-center justify-center p-4 text-center select-none ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.45) 0%, transparent 45%), radial-gradient(circle at 85% 85%, rgba(255,210,76,0.28) 0%, transparent 40%)',
        }}
      />
      <div
        className={`relative z-10 flex items-center justify-center rounded-2xl border backdrop-blur-sm transition-transform duration-300 group-hover:scale-105 ${theme.ringClass} ${
          compact ? 'w-9 h-9' : 'w-14 h-14 mb-2.5'
        }`}
      >
        <Icon className={`${theme.accentClass} ${compact ? 'w-4 h-4' : 'w-7 h-7'}`} strokeWidth={1.75} />
      </div>
      {!compact && (
        <div className="relative z-10 max-w-[90%]">
          <p className="text-white font-display font-bold text-sm leading-tight line-clamp-2 drop-shadow-sm">
            {title}
          </p>
          {parentGroup && (
            <p className="text-white/75 text-[11px] mt-1 truncate">
              {parentGroup}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
