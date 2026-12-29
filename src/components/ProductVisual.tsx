import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import type { ProductImage } from '../types/commerce';

interface ProductVisualProps {
  image?: ProductImage;
  alt: string;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
}

const StudioSvgIllustration: React.FC<{ kind?: ProductImage['svgKind']; title: string }> = ({
  kind = 'accessory',
  title,
}) => {
  if (kind === 'skincare') {
    return (
      <div
        className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F1F5F9] via-[#E8EEF5] to-[#DCE6F2] p-6"
        role="img"
        aria-label={title}
      >
        <svg viewBox="0 0 240 190" className="w-full h-full max-w-[230px]" fill="none">
          <ellipse cx="120" cy="166" rx="56" ry="8" fill="#0F172A" fillOpacity="0.1" />
          <rect x="86" y="68" width="68" height="94" rx="14" fill="url(#serumBottle)" stroke="#0F172A" strokeOpacity="0.12" />
          <rect x="94" y="88" width="52" height="54" rx="4" fill="#FFFFFF" fillOpacity="0.92" />
          <line x1="103" y1="104" x2="137" y2="104" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="106" y1="115" x2="134" y2="115" stroke="#64748B" strokeWidth="2" strokeLinecap="round" />
          <line x1="108" y1="125" x2="132" y2="125" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="108" y="48" width="24" height="22" rx="4" fill="#1E293B" />
          <rect x="114" y="24" width="12" height="26" rx="6" fill="#0F172A" />
          <defs>
            <linearGradient id="serumBottle" x1="86" y1="68" x2="154" y2="162" gradientUnits="userSpaceOnUse">
              <stop stopColor="#2563EB" />
              <stop offset="0.55" stopColor="#1D4ED8" />
              <stop offset="1" stopColor="#0B1F3A" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  }

  return (
    <div
      className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F1F5F9] via-[#E9EFF7] to-[#DBEAFE] p-6"
      role="img"
      aria-label={title}
    >
      <svg viewBox="0 0 240 190" className="w-full h-full max-w-[230px]" fill="none">
        <ellipse cx="120" cy="162" rx="68" ry="8" fill="#0F172A" fillOpacity="0.09" />
        <path
          d="M66 130C66 86 174 86 174 130C174 148 152 154 120 154C88 154 66 148 66 130Z"
          stroke="#1E3A8A"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M78 124C78 96 162 96 162 124"
          stroke="#3B82F6"
          strokeWidth="3.5"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />
        <rect x="64" y="42" width="22" height="38" rx="5" fill="#0F172A" />
        <rect x="69" y="28" width="12" height="14" rx="2.5" fill="#94A3B8" />
        <rect x="154" y="42" width="22" height="38" rx="5" fill="#0F172A" />
        <rect x="159" y="28" width="12" height="14" rx="2.5" fill="#94A3B8" />
        <path d="M75 80V122M165 80V122" stroke="#1E3A8A" strokeWidth="8" strokeLinecap="round" />
      </svg>
    </div>
  );
};

export const ProductVisual: React.FC<ProductVisualProps> = ({
  image,
  alt,
  className = '',
  imgClassName = '',
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [image?.url]);

  if (!image || image.variantStyle === 'studio-svg' || !image.url || failed) {
    if (image?.variantStyle === 'studio-svg' && !failed) {
      return (
        <div className={`overflow-hidden ${className}`}>
          <StudioSvgIllustration kind={image.svgKind} title={alt} />
        </div>
      );
    }
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0] text-[#475569] p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-8 h-8 text-[#1D4ED8]/70 mb-2" strokeWidth={1.6} />
        <span className="text-xs text-center font-medium line-clamp-2 max-w-[180px]">{alt}</span>
      </div>
    );
  }

  const transformStyle =
    image.zoomScale && image.zoomScale !== 1
      ? {
          objectPosition: image.objectPosition || 'center center',
          transform: `scale(${image.zoomScale})`,
        }
      : { objectPosition: image.objectPosition || 'center center' };

  return (
    <div className={`overflow-hidden bg-[#EEF2F6] ${className}`}>
      <img
        src={image.url}
        alt={image.alt || alt}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={transformStyle}
        className={`w-full h-full object-cover transition-transform duration-300 ease-out ${imgClassName}`}
      />
    </div>
  );
};
