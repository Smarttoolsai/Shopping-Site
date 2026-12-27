import React from 'react';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-[calc(var(--mobile-nav-top)+4.5rem)] lg:bottom-5 right-3 sm:right-5 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100%-1.5rem)] pointer-events-none"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#FBBF24] shrink-0" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto animate-toast-in bg-[#131921] text-white rounded-xl px-4 py-3 shadow-2xl border border-white/15 flex items-center gap-3 text-xs sm:text-sm"
          >
            {icon}
            <span className="flex-1 leading-snug font-medium">{toast.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-300 hover:text-white p-0.5 rounded btn-press cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
