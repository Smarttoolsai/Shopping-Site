import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Download,
  Globe,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import type { OrderReceipt, ReceiptLanguage } from '../types/commerce';
import { getReceiptLabels } from '../utils/receiptEngine';
import { downloadReceiptPdf, printActiveReceipt } from '../utils/receiptPdf';
import { ReceiptDocument } from './ReceiptDocument';

interface ReceiptModalProps {
  receipt: OrderReceipt;
  rulesPending?: boolean;
  isPersisted?: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onToast?: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  receipt,
  rulesPending = false,
  isPersisted,
  isAdmin = false,
  onClose,
  onToast,
}) => {
  const savedInFirestore = isPersisted ?? !rulesPending;
  const [displayLang, setDisplayLang] = useState<ReceiptLanguage>(receipt.language);
  const [downloading, setDownloading] = useState(false);
  const docRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDisplayLang(receipt.language);
  }, [receipt.id, receipt.language]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const t = getReceiptLabels(displayLang);
  const isTranslatedCopy = displayLang !== receipt.language;

  const handleDownloadPdf = async () => {
    if (!docRef.current || downloading) return;
    setDownloading(true);
    try {
      const filename = await downloadReceiptPdf(docRef.current, receipt, displayLang);
      onToast?.(
        displayLang === 'bn'
          ? `PDF ডাউনলোড সম্পন্ন: ${filename}`
          : `PDF downloaded: ${filename}`,
        'success'
      );
    } catch (err) {
      console.error('Receipt PDF export failed:', err);
      onToast?.(
        displayLang === 'bn'
          ? 'PDF তৈরি করা যায়নি। অনুগ্রহ করে প্রিন্ট অপশন ব্যবহার করুন।'
          : 'Could not generate PDF. Please use the Print Receipt option.',
        'error'
      );
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    printActiveReceipt(receipt, displayLang);
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={receipt.stage === 'delivery' ? t.deliveryTitle : t.confirmationTitle}
      className="receipt-modal-root fixed inset-0 z-[120] bg-[#0F141B]/75 backdrop-blur-xs flex flex-col animate-backdrop-in"
    >
      {/* Toolbar (hidden when printing) */}
      <div className="receipt-no-print bg-[#131921] text-white border-b border-white/10 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm sm:text-base font-extrabold truncate">
              {receipt.stage === 'delivery' ? t.deliveryTitle : t.confirmationTitle}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#232F3E] border border-white/15 text-[10px] font-bold text-[#FFD814]">
              {isTranslatedCopy ? t.additionalCopyBadge : t.originalLanguageBadge}
            </span>
          </div>
          <p className="text-[11px] font-mono text-[#CBD5E1] truncate">
            {receipt.receiptNumber} · {receipt.orderNumber}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Language Switcher for Viewing/Downloading Additional Copy */}
          <div className="inline-flex items-center rounded-lg bg-[#232F3E] p-0.5 border border-white/15">
            <button
              type="button"
              onClick={() => setDisplayLang('bn')}
              className={`h-8 px-2.5 rounded-md text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                displayLang === 'bn'
                  ? 'bg-[#FF9900] text-[#131921]'
                  : 'text-[#E2E8F0] hover:text-white'
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>বাংলা</span>
            </button>
            <button
              type="button"
              onClick={() => setDisplayLang('en')}
              className={`h-8 px-2.5 rounded-md text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                displayLang === 'en'
                  ? 'bg-[#FF9900] text-[#131921]'
                  : 'text-[#E2E8F0] hover:text-white'
              }`}
            >
              <span>EN</span>
            </button>
          </div>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPdf()}
            className="h-9 px-3.5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60 btn-press"
          >
            {downloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{downloading ? t.downloadingPdf : t.downloadPdf}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 btn-press"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t.printReceipt}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.closePreview}
            className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Preview Area */}
      <div className="receipt-print-scroll flex-1 overflow-y-auto px-3 sm:px-6 py-5 sm:py-8">
        {!savedInFirestore && (
          <div className="receipt-no-print max-w-[794px] mx-auto mb-4 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>{isAdmin ? t.rulesPendingNotice : t.previewNoticeCustomer}</span>
          </div>
        )}
        <ReceiptDocument
          ref={docRef}
          receipt={receipt}
          displayLanguage={displayLang}
          rulesPending={rulesPending}
          isPersisted={savedInFirestore}
        />
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
