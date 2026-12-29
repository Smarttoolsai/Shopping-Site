import React from 'react';
import { Star } from 'lucide-react';

interface StarRatingProps {
  value: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<StarRatingProps['size']>, string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-5 h-5',
};

export const StarRating: React.FC<StarRatingProps> = ({
  value,
  size = 'sm',
  className = '',
}) => {
  const safeVal = Math.max(0, Math.min(5, Number(value) || 0));
  const iconCls = SIZE_CLASSES[size];

  return (
    <span
      className={`inline-flex items-center gap-0.5 shrink-0 ${className}`}
      aria-label={`${safeVal.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = safeVal >= n - 0.25;
        const half = !filled && safeVal >= n - 0.75;
        if (half) {
          return (
            <span key={n} className={`relative inline-block ${iconCls}`}>
              <Star className={`${iconCls} text-[#CBD5E1]`} />
              <span className="absolute inset-0 overflow-hidden w-1/2">
                <Star className={`${iconCls} text-[#F59E0B] fill-[#F59E0B]`} />
              </span>
            </span>
          );
        }
        return (
          <Star
            key={n}
            className={`${iconCls} ${
              filled ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-[#CBD5E1]'
            }`}
          />
        );
      })}
    </span>
  );
};
