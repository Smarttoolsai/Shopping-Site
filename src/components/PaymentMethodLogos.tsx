import React from 'react';
import type { CryptoAssetSymbol } from '../config/subscriptionPlans';

interface LogoProps {
  className?: string;
}

/**
 * Brand-accurate payment method logos rendered inside clean vector geometry.
 * Keep crisp white badge surfaces (`.keep-light`) when displaying dark-ink wordmarks
 * so dark mode never washes out official brand colors.
 */

export const BkashLogo: React.FC<LogoProps> = ({ className = 'h-7 w-auto' }) => (
  <img
    src="/assets/aistudio/BKash_Logo_7_b3116d37.png"
    alt="bKash"
    className={`${className} object-contain select-none`}
    referrerPolicy="no-referrer"
    draggable={false}
  />
);

export const NagadLogo: React.FC<LogoProps> = ({ className = 'h-7 w-auto' }) => (
  <img
    src="/assets/aistudio/Nagad_idNpcxg37S_1_dfbd9f1e.png"
    alt="Nagad"
    className={`${className} object-contain select-none`}
    referrerPolicy="no-referrer"
    draggable={false}
  />
);

export const RocketLogo: React.FC<LogoProps> = ({ className = 'h-7 w-auto' }) => (
  <img
    src="/assets/aistudio/rocket_logo_clean.png"
    alt="Rocket (DBBL)"
    className={`${className} object-contain select-none`}
    referrerPolicy="no-referrer"
    draggable={false}
  />
);

export const VisaLogo: React.FC<LogoProps> = ({ className = 'h-6 w-auto' }) => (
  <svg
    viewBox="0 0 88 30"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="Visa"
  >
    {/* Classic Visa deep navy italic wordmark with gold corner accent */}
    <path d="M32.8 24.8L36.2 5.2H41.6L38.2 24.8H32.8Z" fill="#1A1F71" />
    <path
      d="M57.6 5.6C56.5 5.2 54.8 4.7 52.7 4.7C47.3 4.7 43.5 7.4 43.5 11.3C43.5 14.2 46.2 15.8 48.2 16.7C50.3 17.7 51 18.3 51 19.2C51 20.5 49.4 21.1 47.9 21.1C45.8 21.1 44.7 20.8 43 20.1L42.3 19.8L41.6 24.1C42.8 24.6 45.1 25.1 47.4 25.1C53.1 25.1 56.8 22.4 56.8 18.3C56.8 16 55.4 14.3 52.3 12.9C50.4 12 49.3 11.4 49.3 10.4C49.3 9.6 50.2 8.7 52.3 8.7C54 8.7 55.2 9 56.2 9.4L56.7 9.6L57.6 5.6Z"
      fill="#1A1F71"
    />
    <path
      d="M66.2 17.8L68.4 11.9C68.4 11.9 68.8 10.7 69.1 9.9L69.5 11.7L70.8 17.8H66.2ZM72.9 5.2H68.7C67.4 5.2 66.4 5.6 65.8 6.9L57.7 24.8H63.4L64.5 21.8H71.4L72.1 24.8H77.1L72.9 5.2Z"
      fill="#1A1F71"
    />
    <path
      d="M27.6 5.2L22.3 18.6L21.7 15.8C20.7 12.6 17.6 9.1 14.2 7.4L19 24.8H24.7L33.2 5.2H27.6Z"
      fill="#1A1F71"
    />
    <path
      d="M17.4 5.2H8.7L8.6 5.6C15.4 7.2 19.9 11.1 21.7 15.8L19.8 6.9C19.5 5.6 18.5 5.2 17.4 5.2Z"
      fill="#F7B600"
    />
  </svg>
);

export const MastercardLogo: React.FC<LogoProps> = ({ className = 'h-7 w-auto' }) => (
  <svg
    viewBox="0 0 64 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="Mastercard"
  >
    {/* Official Mastercard overlapping red & amber circles with orange lens */}
    <circle cx="24" cy="17" r="12.5" fill="#EB001B" />
    <circle cx="40" cy="17" r="12.5" fill="#F79E1B" />
    <path
      d="M32 7.15A12.48 12.48 0 0 0 27.5 17a12.48 12.48 0 0 0 4.5 9.85A12.48 12.48 0 0 0 36.5 17 12.48 12.48 0 0 0 32 7.15Z"
      fill="#FF5F00"
    />
    <text
      x="32"
      y="37.2"
      textAnchor="middle"
      fill="#111827"
      fontFamily="'Plus Jakarta Sans', 'DM Sans', Arial, sans-serif"
      fontWeight="700"
      fontSize="8.8"
      letterSpacing="-0.2"
    >
      mastercard
    </text>
  </svg>
);

export const BinancePayLogo: React.FC<LogoProps> = ({ className = 'h-5 w-auto' }) => (
  <img
    src="/assets/aistudio/binance_pay_logo_clean.png"
    alt="Binance Pay"
    className={`${className} object-contain select-none`}
    referrerPolicy="no-referrer"
    draggable={false}
  />
);

export const UsdtLogo: React.FC<LogoProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} role="img" aria-label="USDT Tether">
    <circle cx="16" cy="16" r="16" fill="#26A17B" />
    <path
      d="M17.9 17.3V17.29C17.78 17.3 17.16 17.34 16.03 17.34C15.13 17.34 14.48 17.3 14.16 17.29V17.3C10.52 17.14 7.81 16.51 7.81 15.76C7.81 15.01 10.52 14.38 14.16 14.22V16.68C14.49 16.7 15.15 16.74 16.05 16.74C17.13 16.74 17.67 16.69 17.9 16.68V14.22C21.53 14.38 24.23 15.01 24.23 15.76C24.23 16.51 21.53 17.14 17.9 17.3ZM17.9 13.97V11.77H22.84V8.5H9.21V11.77H14.16V13.97C10.05 14.16 6.96 14.98 6.96 15.96C6.96 16.94 10.05 17.75 14.16 17.94V24.98H17.9V17.94C22 17.75 25.08 16.94 25.08 15.96C25.08 14.98 22 14.16 17.9 13.97Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const BtcLogo: React.FC<LogoProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} role="img" aria-label="Bitcoin BTC">
    <circle cx="16" cy="16" r="16" fill="#F7931A" />
    <path
      d="M22.2 13.8C22.5 11.7 20.9 10.6 18.7 9.9L19.4 7L17.6 6.6L16.9 9.4C16.4 9.3 15.9 9.2 15.4 9.1L16.1 6.2L14.3 5.8L13.6 8.7C13.2 8.6 12.8 8.5 12.4 8.4L10 7.8L9.5 9.7C9.5 9.7 10.8 10 10.8 10C11.5 10.2 11.6 10.6 11.6 11L10.8 14.4L9.7 18.8C9.6 19.1 9.3 19.5 8.7 19.3C8.7 19.3 7.4 19 7.4 19L6.5 21.1L8.8 21.7C9.2 21.8 9.6 21.9 10.1 22L9.4 24.9L11.2 25.4L11.9 22.5C12.4 22.6 12.9 22.7 13.4 22.9L12.7 25.7L14.5 26.2L15.2 23.3C18.3 23.9 20.7 23.6 21.6 20.8C22.4 18.5 21.6 17.2 19.9 16.4C21.1 16.1 22 15.3 22.2 13.8ZM18.1 19.7C17.5 22 13.8 20.8 12.6 20.5L13.6 16.6C14.8 16.9 18.7 17.4 18.1 19.7ZM18.7 13.7C18.2 15.8 15.1 14.8 14.1 14.5L15 10.9C16 11.2 19.2 11.6 18.7 13.7Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const BnbLogo: React.FC<LogoProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} role="img" aria-label="BNB">
    <circle cx="16" cy="16" r="16" fill="#F0B90B" />
    <path d="M16 6.8L19.4 10.2L16 13.6L12.6 10.2L16 6.8Z" fill="#FFFFFF" />
    <path d="M21.8 12.6L25.2 16L21.8 19.4L18.4 16L21.8 12.6Z" fill="#FFFFFF" />
    <path d="M10.2 12.6L13.6 16L10.2 19.4L6.8 16L10.2 12.6Z" fill="#FFFFFF" />
    <path d="M16 18.4L19.4 21.8L16 25.2L12.6 21.8L16 18.4Z" fill="#FFFFFF" />
    <path d="M16 13.1L18.9 16L16 18.9L13.1 16L16 13.1Z" fill="#FFFFFF" />
  </svg>
);

export const CryptoCoinIcon: React.FC<{ symbol: CryptoAssetSymbol; className?: string }> = ({
  symbol,
  className = 'w-6 h-6',
}) => {
  if (symbol === 'BTC') return <BtcLogo className={className} />;
  if (symbol === 'BNB') return <BnbLogo className={className} />;
  return <UsdtLogo className={className} />;
};
