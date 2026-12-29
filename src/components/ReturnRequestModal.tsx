import React, { useState } from 'react';
import { Loader2, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { ImageUploadButton } from './admin/ImageUploadButton';
import { submitReturnRequest } from '../utils/growthFeaturesDb';
import { toCustomerSafeError } from '../utils/authErrors';
import type { CustomerReturnRequest, CustomerReturnType, Order } from '../types/commerce';

interface ReturnRequestModalProps {
  order: Order;
  lang: 'en' | 'bn';
  onClose: () => void;
  onSubmitted: (req: CustomerReturnRequest) => void;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const REASONS = [
  { value: 'Damaged or defective item', bn: 'পণ্য ক্ষতিগ্রস্ত বা ত্রুটিপূর্ণ' },
  { value: 'Wrong item or color delivered', bn: 'ভুল পণ্য বা রঙ এসেছে' },
  { value: 'Size or fit issue', bn: 'সাইজ বা ফিট সমস্যা' },
  { value: 'Missing parts or accessories', bn: 'অংশ বা এক্সেসরিজ কম আছে' },
  { value: 'Not as described', bn: 'বিবরণের সাথে মিল নেই' },
];

export const ReturnRequestModal: React.FC<ReturnRequestModalProps> = ({
  order,
  lang,
  onClose,
  onSubmitted,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const [requestType, setRequestType] = useState<CustomerReturnType>('exchange');
  const [reason, setReason] = useState(REASONS[0].value);
  const [details, setDetails] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [photoInput, setPhotoInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const addPhotoUrl = () => {
    const clean = photoInput.trim();
    if (!clean.startsWith('https://')) {
      showToast(isBn ? 'নিরাপদ https:// ছবির লিংক দিন।' : 'Enter a valid https:// photo URL.', 'error');
      return;
    }
    if (images.length >= 4) {
      showToast(isBn ? 'সর্বোচ্চ ৪টি ছবি যোগ করা যাবে।' : 'Maximum 4 photos allowed.', 'info');
      return;
    }
    setImages((prev) => [...prev, clean]);
    setPhotoInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (details.trim().length < 5) {
      showToast(
        isBn ? 'অনুগ্রহ করে সমস্যার সংক্ষিপ্ত বিবরণ লিখুন।' : 'Please describe the issue (at least 5 characters).',
        'error'
      );
      return;
    }
    setSubmitting(true);
    try {
      const created = await submitReturnRequest({
        orderId: order.id,
        orderNumber: order.orderNumber,
        requestType,
        reason,
        details: details.trim(),
        images,
      });
      showToast(
        isBn
          ? 'রিটার্ন / এক্সচেঞ্জ অনুরোধ জমা হয়েছে! আমাদের টিম শীঘ্রই যোগাযোগ করবে।'
          : 'Return / exchange request submitted! Our team will review it shortly.',
        'success'
      );
      onSubmitted(created);
      onClose();
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'অনুরোধ জমা দেওয়া যায়নি।', 'Failed to submit request.'),
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 bg-[#131921] text-white">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#FF9900]" />
            <h3 className="text-sm font-bold">
              {isBn ? 'রিটার্ন / রিপ্লেসমেন্ট অনুরোধ' : 'Return / Replacement Request'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-[#0F172A]">
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#475569]">
            {isBn ? 'অর্ডার নম্বর:' : 'Order:'}{' '}
            <strong className="font-mono text-[#0F172A]">{order.orderNumber}</strong>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold">{isBn ? 'অনুরোধের ধরন' : 'Request Type'}</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'exchange', bn: 'এক্সচেঞ্জ', en: 'Exchange' },
                  { id: 'return', bn: 'রিটার্ন', en: 'Return' },
                  { id: 'refund', bn: 'রিফান্ড', en: 'Refund' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRequestType(opt.id)}
                  className={`h-9 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    requestType === opt.id
                      ? 'bg-[#0B5FD7] text-white border-[#0B5FD7]'
                      : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-slate-50'
                  }`}
                >
                  {isBn ? opt.bn : opt.en}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ret-reason" className="text-xs font-bold">
              {isBn ? 'কারণ নির্বাচন করুন' : 'Reason'}
            </label>
            <select
              id="ret-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {isBn ? r.bn : r.value}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ret-details" className="text-xs font-bold">
              {isBn ? 'বিস্তারিত বিবরণ' : 'Issue Details'}
            </label>
            <textarea
              id="ret-details"
              rows={3}
              required
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={
                isBn
                  ? 'পণ্যের সমস্যা বা কী ধরনের পরিবর্তন চান তা লিখুন...'
                  : 'Describe the issue or replacement you need...'
              }
              className="w-full p-3 rounded-lg border border-[#CBD5E1] text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">
                {isBn ? 'ছবি যুক্ত করুন (ঐচ্ছিক, সর্বোচ্চ ৪টি)' : 'Attach Photos (optional, max 4)'}
              </span>
              {images.length < 4 && (
                <ImageUploadButton
                  folder="returns"
                  label={isBn ? 'ছবি আপলোড' : 'Upload Photo'}
                  onUploaded={(url) => setImages((prev) => (prev.length < 4 ? [...prev, url] : prev))}
                  onError={(message) => showToast(message, 'error')}
                />
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                value={photoInput}
                onChange={(e) => setPhotoInput(e.target.value)}
                placeholder="https://..."
                className="flex-1 h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs"
              />
              <button
                type="button"
                onClick={addPhotoUrl}
                className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs font-bold hover:bg-slate-50 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {isBn ? 'যোগ' : 'Add'}
              </button>
            </div>
            {images.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {images.map((url, idx) => (
                  <div key={url} className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#CBD5E1]">
                    <img src={url} alt={`Evidence ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove photo"
                      className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#475569] hover:bg-slate-50"
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-[#FA8900] hover:bg-[#E07900] text-[#131921] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isBn ? 'অনুরোধ জমা দিন' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
