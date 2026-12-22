import React from 'react';
import { SITE_CONFIG } from '../config/siteConfig';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  showTagline?: boolean;
  transparent?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'dark',
  compact = false,
  showTagline = false,
  transparent = false,
}) => {
  const isLight = variant === 'light';

  if (transparent) {
    const src = isLight
      ? SITE_CONFIG.logoTransparentDarkUrl
      : SITE_CONFIG.logoTransparentUrl;
    return (
      <span className="inline-flex items-center justify-center select-none whitespace-nowrap shrink-0">
        <img
          src={src}
          alt={SITE_CONFIG.brandName}
          className={`w-auto object-contain block ${
            compact ? 'h-10 sm:h-11' : 'h-[48px] sm:h-[54px]'
          } ${
            isLight
              ? 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
              : 'drop-shadow-[0_1px_2px_rgba(19,25,33,0.18)]'
          }`}
          draggable={false}
        />
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center justify-center overflow-hidden rounded-lg transition-transform duration-150 ${
          compact ? 'w-[68px] h-9 px-1.5' : 'w-[80px] h-[42px] sm:w-[96px] sm:h-[46px] px-2 py-0.5'
        } ${
          isLight
            ? 'bg-white shadow-sm ring-1 ring-white/30'
            : 'bg-white ring-1 ring-black/5'
        }`}
      >
        <img
          src={SITE_CONFIG.logoUrl}
          alt={SITE_CONFIG.brandName}
          className="h-full w-auto max-w-full object-contain scale-[1.26] block"
          draggable={false}
        />
      </span>
      {showTagline && (
        <span className="hidden sm:flex flex-col leading-tight">
          <span
            className={`font-display text-sm font-bold tracking-tight ${
              isLight ? 'text-white' : 'text-[#131921]'
            }`}
          >
            {SITE_CONFIG.brandName}
          </span>
          <span className={`text-[11px] ${isLight ? 'text-[#CBD5E1]' : 'text-[#565959]'}`}>
            {SITE_CONFIG.tagline}
          </span>
        </span>
      )}
    </span>
  );
};
