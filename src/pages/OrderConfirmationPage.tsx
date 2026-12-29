import React from 'react';
import { CheckCircle2, PackageSearch } from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { SocialIcon } from '../components/SocialIcons';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { formatBDT } from '../utils/commerce';
import { formatOrderStatusLabel } from '../utils/validation';
import { parseAdvanceDeliveryNote } from '../utils/advanceDelivery';

export const OrderConfirmationPage: React.FC = () => {
  const { lastCreatedOrder, navigate } = useStore();
  const { t, lang } = useLanguage();

  usePageSeo(
    t.confirmation.title,
    'Your BazarMart BD Cash on Delivery order request has been received.',
    { canonicalPath: '/order-confirmation', robots: 'noindex, nofollow' }
  );

  if (!lastCreatedOrder) {
    return (
      <main className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-extrabold text-[#0F1111]">
          {t.confirmation.emptyTitle}
        </h1>
        <p className="text-sm text-[#565959]">{t.confirmation.emptyDesc}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/track-order')}
            className="h-11 px-6 rounded-full bg-[#FFD814] border border-[#FCD200] text-[#0F1111] text-sm font-bold btn-press"
          >
            {t.nav.trackOrder}
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-11 px-6 rounded-full border border-[#D5D9D9] text-sm font-semibold text-[#0F1111] btn-press"
          >
            {t.nav.home}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-3 sm:px-4 lg:px-6 py-8 sm:py-10">
      <div className="bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-10 space-y-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#007600] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs font-bold text-amber-700 uppercase tracking-wide">
              {formatOrderStatusLabel(lastCreatedOrder.status, lang)}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111] mt-0.5">
              {t.confirmation.title}
            </h1>
            <p className="text-sm text-[#374151] mt-1 leading-relaxed">{t.confirmation.subtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm">
          <div>
            <span className="text-xs text-[#565959] block">{t.confirmation.orderNumber}</span>
            <span className="font-mono font-bold text-[#0F1111]" data-testid="confirmed-order-number">
              {lastCreatedOrder.orderNumber}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#565959] block">{t.confirmation.statusLabel}</span>
            <span className="font-bold text-amber-700">
              {formatOrderStatusLabel(lastCreatedOrder.status, lang)}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#565959] block">{t.confirmation.estimatedTotal}</span>
            <span className="font-extrabold text-[#B12704] tabular-nums">
              {formatBDT(lastCreatedOrder.total)}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs sm:text-sm text-[#0B1F3A] space-y-1.5">
          <p className="font-extrabold">{t.confirmation.nextStepsTitle}</p>
          <ol className="list-decimal pl-5 space-y-1 text-[#334155]">
            <li>{t.confirmation.nextStep1}</li>
            <li>{t.confirmation.nextStep2}</li>
            <li>{t.confirmation.nextStep3}</li>
          </ol>
        </div>

        <div>
          <h2 className="font-display text-base font-extrabold text-[#0F1111] mb-3">
            {t.cart.orderSummary}
          </h2>
          <ul className="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
            {lastCreatedOrder.items.map((item) => (
              <li
                key={`${item.productId}-${item.variantLabel || ''}`}
                className="py-3 flex justify-between gap-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-[#0F1111]">{item.name}</p>
                  <p className="text-xs text-[#565959]">
                    {item.quantity} × {formatBDT(item.unitPrice)}
                    {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                  </p>
                </div>
                <span className="font-bold text-[#0F1111] tabular-nums shrink-0">
                  {formatBDT(item.lineTotal)}
                </span>
              </li>
            ))}
          </ul>
          <div className="pt-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-[#374151]">
              <span>{t.cart.subtotal}</span>
              <span className="tabular-nums">{formatBDT(lastCreatedOrder.subtotal)}</span>
            </div>
            {lastCreatedOrder.discountAmount && lastCreatedOrder.discountAmount > 0 && (
              <div className="flex justify-between text-[#007600] font-semibold">
                <span>
                  {t.cart.couponLabel} ({lastCreatedOrder.couponCode})
                </span>
                <span className="tabular-nums">-{formatBDT(lastCreatedOrder.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#374151]">
              <span>{t.cart.estDelivery}</span>
              <span className="tabular-nums">
                {formatBDT(lastCreatedOrder.deliveryCharge)}
              </span>
            </div>
            <div className="flex justify-between font-extrabold text-base text-[#B12704] pt-2 border-t border-[#E5E7EB]">
              <span>
                {lastCreatedOrder.pricingVerified
                  ? t.tracking.verifiedTotalLabel
                  : t.confirmation.estimatedTotal}
              </span>
              <span className="tabular-nums">{formatBDT(lastCreatedOrder.total)}</span>
            </div>
            {(() => {
              const advClaim = parseAdvanceDeliveryNote(lastCreatedOrder.address.instructions);
              const remainingCod = advClaim
                ? Math.max(0, lastCreatedOrder.total - advClaim.amount)
                : lastCreatedOrder.total;
              return (
                <div
                  className="mt-2 p-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] space-y-1 text-xs"
                  data-testid="confirmation-cod-breakdown"
                >
                  <div className="flex justify-between text-[#166534] font-semibold">
                    <span>
                      {advClaim
                        ? advClaim.mode === 'trx'
                          ? lang === 'bn'
                            ? `অগ্রিম ডেলিভারি চার্জ দাবি (${advClaim.provider} · যাচাই বাকি)`
                            : `Advance delivery claimed (${advClaim.provider} · Pending verify)`
                          : lang === 'bn'
                            ? 'অগ্রিম ডেলিভারি চার্জ অনুরোধ (কল করে নিশ্চিত করা হবে)'
                            : 'Advance delivery fee requested (via Call/WhatsApp)'
                        : lang === 'bn'
                          ? 'এখন পরিশোধ করুন'
                          : 'Pay now'}
                    </span>
                    <span className="tabular-nums">{formatBDT(advClaim ? advClaim.amount : 0)}</span>
                  </div>
                  {advClaim?.mode === 'trx' && advClaim.trxId && (
                    <p className="text-[11px] font-mono text-[#1E40AF]">
                      TrxID: {advClaim.trxId} · From: {advClaim.senderPhone}
                    </p>
                  )}
                  <div className="flex justify-between text-[#0F1111] font-bold">
                    <span>
                      {advClaim
                        ? lang === 'bn'
                          ? 'যাচাই শেষে ডেলিভারিতে বাকি (COD)'
                          : 'Remaining on delivery after verify (COD)'
                        : lang === 'bn'
                          ? 'ডেলিভারিতে পরিশোধ (ক্যাশ অন ডেলিভারি)'
                          : 'Pay on delivery (COD)'}
                    </span>
                    <span className="tabular-nums">{formatBDT(remainingCod)}</span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              navigate(`/track-order?order=${encodeURIComponent(lastCreatedOrder.orderNumber)}`)
            }
            className="h-11 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-bold inline-flex items-center gap-2 transition-all btn-press"
          >
            <PackageSearch className="w-4 h-4" />
            <span>{t.confirmation.trackOrder}</span>
          </button>
          <a
            href={buildWhatsAppUrl(
              `Assalamualaikum, BazarMart BD! আমার অর্ডার কনফার্মেশন সম্পর্কে জানতে চাই। Order No: ${lastCreatedOrder.orderNumber}`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold inline-flex items-center gap-2 transition-all btn-press"
          >
            <SocialIcon id="whatsapp" className="w-4 h-4" />
            <span>{t.confirmation.whatsappConfirm}</span>
          </a>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-11 px-5 rounded-full border border-[#D5D9D9] text-sm font-bold text-[#0F1111] hover:border-[#131921] btn-press"
          >
            {t.confirmation.continueShopping}
          </button>
        </div>
      </div>
    </main>
  );
};
