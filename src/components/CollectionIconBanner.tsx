import React from 'react';
import {
  Award,
  BadgePercent,
  Flame,
  Gift,
  Heart,
  Home,
  Layers,
  Package,
  PiggyBank,
  Shirt,
  Smartphone,
  Smile,
  Snowflake,
  Sparkles,
  Tag,
  TrendingUp,
  Zap,
} from 'lucide-react';

export interface CollectionVisualMeta {
  Icon: React.FC<{ className?: string }>;
  /** Background surface gradient matching BazarMart BD's refined tonal palette */
  surfaceClass: string;
  /** Elevated icon badge styling */
  iconBoxClass: string;
  /** Soft decorative glow blob color */
  glowClass: string;
  /** Optional short label inside the banner for price-cap tiers */
  tierTag?: string;
  tierTagBn?: string;
}

export function getCollectionVisualMeta(slug: string, name?: string, collectionType?: string): CollectionVisualMeta {
  const key = `${slug} ${name || ''} ${collectionType || ''}`.toLowerCase();

  if (key.includes('trending')) {
    return {
      Icon: TrendingUp,
      surfaceClass:
        'from-[#EFF6FF] via-[#DBEAFE] to-[#BFDBFE] dark:from-[#0C2142] dark:via-[#112B54] dark:to-[#0A1A36]',
      iconBoxClass: 'bg-gradient-to-br from-[#0B5FD7] to-[#1D4ED8] text-white shadow-[0_10px_24px_rgba(11,95,215,0.32)]',
      glowClass: 'bg-[#3B82F6]/25',
    };
  }

  if (key.includes('new-arrival') || key.includes('new arrival') || key.includes('নতুন')) {
    return {
      Icon: Sparkles,
      surfaceClass:
        'from-[#F5F3FF] via-[#EDE9FE] to-[#DBEAFE] dark:from-[#1A163A] dark:via-[#161F45] dark:to-[#0B1633]',
      iconBoxClass: 'bg-gradient-to-br from-[#4F46E5] to-[#0B5FD7] text-[#FFD24C] shadow-[0_10px_24px_rgba(79,70,229,0.30)]',
      glowClass: 'bg-[#6366F1]/25',
    };
  }

  if (key.includes('under-499') || key.includes('499')) {
    return {
      Icon: Tag,
      surfaceClass:
        'from-[#FFFBEB] via-[#FEF3C7] to-[#FDE68A]/70 dark:from-[#2B200B] dark:via-[#1F1B12] dark:to-[#0F172A]',
      iconBoxClass: 'bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-white shadow-[0_10px_24px_rgba(245,158,11,0.30)]',
      glowClass: 'bg-[#F59E0B]/25',
      tierTag: '≤ ৳499',
      tierTagBn: '≤ ৳৪৯৯',
    };
  }

  if (key.includes('under-999') || key.includes('999')) {
    return {
      Icon: BadgePercent,
      surfaceClass:
        'from-[#ECFEFF] via-[#CFFAFE] to-[#DBEAFE] dark:from-[#0B2634] dark:via-[#0E223A] dark:to-[#0B162C]',
      iconBoxClass: 'bg-gradient-to-br from-[#0284C7] to-[#0B5FD7] text-white shadow-[0_10px_24px_rgba(2,132,199,0.30)]',
      glowClass: 'bg-[#06B6D4]/25',
      tierTag: '≤ ৳999',
      tierTagBn: '≤ ৳৯৯৯',
    };
  }

  if (key.includes('budget') || key.includes('বাজেট') || key.includes('affordable')) {
    return {
      Icon: PiggyBank,
      surfaceClass:
        'from-[#ECFDF5] via-[#D1FAE5] to-[#CCFBF1] dark:from-[#0A2622] dark:via-[#0E2429] dark:to-[#0B1626]',
      iconBoxClass: 'bg-gradient-to-br from-[#059669] to-[#0D9488] text-white shadow-[0_10px_24px_rgba(5,150,105,0.28)]',
      glowClass: 'bg-[#10B981]/25',
    };
  }

  if (key.includes('fashion') || key.includes('ফ্যাশন') || key.includes('apparel') || key.includes('wear')) {
    return {
      Icon: Shirt,
      surfaceClass:
        'from-[#FFF1F2] via-[#FFE4E6] to-[#EDE9FE]/80 dark:from-[#2C1324] dark:via-[#1E1635] dark:to-[#0D1528]',
      iconBoxClass: 'bg-gradient-to-br from-[#E11D48] to-[#BE123C] text-white shadow-[0_10px_24px_rgba(225,29,72,0.28)]',
      glowClass: 'bg-[#FB7185]/25',
    };
  }

  if (key.includes('flash') || key.includes('deal') || key.includes('offer') || key.includes('অফার')) {
    return {
      Icon: Zap,
      surfaceClass:
        'from-[#FFFBEB] via-[#FEF3C7] to-[#FFE4E6]/80 dark:from-[#2D1C0E] dark:via-[#261420] dark:to-[#0F172A]',
      iconBoxClass: 'bg-gradient-to-br from-[#F97316] to-[#E11D48] text-[#FFFBEB] shadow-[0_10px_24px_rgba(249,115,22,0.30)]',
      glowClass: 'bg-[#FB923C]/25',
    };
  }

  if (key.includes('hot') || key.includes('popular')) {
    return {
      Icon: Flame,
      surfaceClass:
        'from-[#FFF7ED] via-[#FFEDD5] to-[#FEE2E2] dark:from-[#2B1710] dark:via-[#24131D] dark:to-[#0F172A]',
      iconBoxClass: 'bg-gradient-to-br from-[#EA580C] to-[#DC2626] text-white shadow-[0_10px_24px_rgba(234,88,12,0.30)]',
      glowClass: 'bg-[#F97316]/25',
    };
  }

  if (key.includes('best') || key.includes('top') || key.includes('সেরা')) {
    return {
      Icon: Award,
      surfaceClass:
        'from-[#EFF6FF] via-[#FEF9C3]/70 to-[#DBEAFE] dark:from-[#12203E] dark:via-[#231F14] dark:to-[#0B172E]',
      iconBoxClass: 'bg-gradient-to-br from-[#07162E] to-[#1D4ED8] text-[#FFD24C] shadow-[0_10px_24px_rgba(7,22,46,0.32)]',
      glowClass: 'bg-[#FFD24C]/25',
    };
  }

  if (key.includes('winter') || key.includes('শীত')) {
    return {
      Icon: Snowflake,
      surfaceClass:
        'from-[#F0F9FF] via-[#E0F2FE] to-[#DBEAFE] dark:from-[#0C2238] dark:via-[#102542] dark:to-[#0A162B]',
      iconBoxClass: 'bg-gradient-to-br from-[#0284C7] to-[#1E40AF] text-white shadow-[0_10px_24px_rgba(2,132,199,0.28)]',
      glowClass: 'bg-[#38BDF8]/25',
    };
  }

  if (key.includes('gift') || key.includes('eid') || key.includes('গিফট')) {
    return {
      Icon: Gift,
      surfaceClass:
        'from-[#FDF2F8] via-[#FCE7F3] to-[#FEF3C7]/70 dark:from-[#2A1428] dark:via-[#23192C] dark:to-[#0F172A]',
      iconBoxClass: 'bg-gradient-to-br from-[#DB2777] to-[#7C3AED] text-white shadow-[0_10px_24px_rgba(219,39,119,0.28)]',
      glowClass: 'bg-[#EC4899]/25',
    };
  }

  if (key.includes('home') || key.includes('kitchen') || key.includes('living')) {
    return {
      Icon: Home,
      surfaceClass:
        'from-[#F8FAFC] via-[#E2E8F0]/80 to-[#DBEAFE]/70 dark:from-[#172133] dark:via-[#162033] dark:to-[#0D1627]',
      iconBoxClass: 'bg-gradient-to-br from-[#334155] to-[#0B5FD7] text-white shadow-[0_10px_24px_rgba(51,65,85,0.28)]',
      glowClass: 'bg-[#64748B]/20',
    };
  }

  if (key.includes('tech') || key.includes('electronic') || key.includes('gadget') || key.includes('mobile')) {
    return {
      Icon: Smartphone,
      surfaceClass:
        'from-[#EFF6FF] via-[#E0E7FF] to-[#F1F5F9] dark:from-[#0E1E3A] dark:via-[#161F42] dark:to-[#0B1426]',
      iconBoxClass: 'bg-gradient-to-br from-[#0B5FD7] to-[#07162E] text-white shadow-[0_10px_24px_rgba(11,95,215,0.30)]',
      glowClass: 'bg-[#3B82F6]/25',
    };
  }

  if (key.includes('beauty') || key.includes('care') || key.includes('skin')) {
    return {
      Icon: Heart,
      surfaceClass:
        'from-[#FFF1F2] via-[#FCE7F3] to-[#F5F3FF] dark:from-[#2C1422] dark:via-[#22172B] dark:to-[#0F172A]',
      iconBoxClass: 'bg-gradient-to-br from-[#EC4899] to-[#E11D48] text-white shadow-[0_10px_24px_rgba(236,72,153,0.28)]',
      glowClass: 'bg-[#F472B6]/25',
    };
  }

  if (key.includes('kid') || key.includes('baby') || key.includes('toy')) {
    return {
      Icon: Smile,
      surfaceClass:
        'from-[#FEFCE8] via-[#FEF3C7] to-[#E0F2FE] dark:from-[#28210C] dark:via-[#15243A] dark:to-[#0F172A]',
      iconBoxClass: 'bg-gradient-to-br from-[#F59E0B] to-[#0B5FD7] text-white shadow-[0_10px_24px_rgba(245,158,11,0.28)]',
      glowClass: 'bg-[#FBBF24]/25',
    };
  }

  if (key.includes('combo') || key.includes('bundle') || key.includes('pack')) {
    return {
      Icon: Package,
      surfaceClass:
        'from-[#F0F9FF] via-[#DBEAFE] to-[#EDE9FE] dark:from-[#0E203C] dark:via-[#181B3F] dark:to-[#0A162B]',
      iconBoxClass: 'bg-gradient-to-br from-[#1D4ED8] to-[#6D28D9] text-white shadow-[0_10px_24px_rgba(29,78,216,0.28)]',
      glowClass: 'bg-[#6366F1]/25',
    };
  }

  return {
    Icon: Layers,
    surfaceClass:
      'from-[#EFF6FF] via-[#E2E8F0]/70 to-[#DBEAFE] dark:from-[#11203A] dark:via-[#162238] dark:to-[#0C1628]',
    iconBoxClass: 'bg-gradient-to-br from-[#0A2247] to-[#0B5FD7] text-[#FFD24C] shadow-[0_10px_24px_rgba(10,34,71,0.28)]',
    glowClass: 'bg-[#0B5FD7]/20',
  };
}

interface CollectionIconBannerProps {
  slug: string;
  name?: string;
  collectionType?: string;
  itemCount: number;
  lang: 'en' | 'bn';
  compact?: boolean;
}

export const CollectionIconBanner: React.FC<CollectionIconBannerProps> = ({
  slug,
  name,
  collectionType,
  itemCount,
  lang,
  compact = false,
}) => {
  const meta = getCollectionVisualMeta(slug, name, collectionType);
  const Icon = meta.Icon;

  return (
    <div
      className={`aspect-[16/9] bg-gradient-to-br ${meta.surfaceClass} overflow-hidden relative flex items-center justify-center border-b border-black/[0.04] dark:border-white/[0.06]`}
    >
      {/* Subtle geometric concentric rings */}
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
      >
        <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full border border-[#07162E]/[0.06] dark:border-white/[0.08]" />
        <div className="absolute w-44 h-44 sm:w-56 sm:h-56 rounded-full border border-[#07162E]/[0.04] dark:border-white/[0.05]" />
      </div>

      {/* Soft accent glow */}
      <div
        aria-hidden="true"
        className={`absolute w-24 h-24 rounded-full blur-2xl ${meta.glowClass} transition-transform duration-300 group-hover:scale-125`}
      />

      {/* Centered icon emblem */}
      <div className="relative z-10 flex flex-col items-center gap-1.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-105">
        <span
          className={`inline-flex items-center justify-center ${
            compact ? 'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl' : 'w-14 h-14 sm:w-16 sm:h-16 rounded-2xl'
          } ${meta.iconBoxClass} ring-4 ring-white/60 dark:ring-white/10`}
        >
          <Icon className={compact ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7 sm:w-8 sm:h-8'} />
        </span>
        {meta.tierTag && (
          <span className="text-[10px] sm:text-[11px] font-extrabold tracking-tight text-[#07162E] dark:text-white bg-white/85 dark:bg-[#0F172A]/85 px-2 py-0.5 rounded-md shadow-xs tabular-nums">
            {lang === 'bn' ? meta.tierTagBn : meta.tierTag}
          </span>
        )}
      </div>

      {/* Item count badge */}
      <span className="absolute bottom-2 right-2 z-10 bg-[#07162E]/88 dark:bg-black/70 backdrop-blur-sm text-white text-[10px] font-bold px-2.5 py-0.5 rounded-md tabular-nums">
        {lang === 'bn'
          ? `${itemCount}টি পণ্য`
          : `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`}
      </span>
    </div>
  );
};
