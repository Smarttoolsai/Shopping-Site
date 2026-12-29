import React, { useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const baseClass =
    variant === 'header'
      ? 'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#FF9900] text-[#131921] text-[11px] font-bold hover:bg-[#F3A847] transition-colors shrink-0 btn-press cursor-pointer'
      : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0B5FD7]/30 bg-[#EFF6FF] text-[#0B5FD7] text-xs font-bold hover:bg-[#DBEAFE] transition-colors cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={baseClass}>
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{isBn ? 'অ্যাপ ইনস্টল' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={baseClass}>
          <Share2 className="w-3.5 h-3.5 shrink-0" />
          <span>{isBn ? 'অ্যাপ হিসেবে যোগ করুন' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3 text-[#0F172A]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold">
                  {isBn ? 'iPhone / iPad-এ ইনস্টল করুন' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isBn ? (
                  <>
                    ১. Safari-এর নিচে থাকা <strong>Share</strong> বাটনে ট্যাপ করুন।<br />
                    ২. স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari toolbar.<br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-xl bg-[#131921] text-white text-sm font-bold"
              >
                {isBn ? 'বুঝেছি' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
