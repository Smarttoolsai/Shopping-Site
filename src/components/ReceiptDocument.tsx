import React from 'react';
import {
  CheckCircle2,
  Clock,
  Globe,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import type { OrderReceipt, ReceiptLanguage } from '../types/commerce';
import {
  formatReceiptCurrency,
  formatReceiptDate,
  formatReceiptDeliveryZone,
  formatReceiptOrderStatus,
  formatReceiptPaymentMethod,
  formatReceiptPaymentStatus,
  formatReceiptQuantity,
  getReceiptLabels,
  toLocalizedDigits,
} from '../utils/receiptEngine';

interface ReceiptDocumentProps {
  receipt: OrderReceipt;
  displayLanguage: ReceiptLanguage;
  rulesPending?: boolean;
  isPersisted?: boolean;
}

export const ReceiptDocument = React.forwardRef<HTMLDivElement, ReceiptDocumentProps>(
  ({ receipt, displayLanguage, rulesPending = false, isPersisted }, ref) => {
    const t = getReceiptLabels(displayLanguage);
    const savedInFirestore = isPersisted ?? !rulesPending;
    const isDelivery = receipt.stage === 'delivery';
    const isTranslatedCopy = displayLanguage !== receipt.language;
    const originalLangName = receipt.language === 'bn' ? 'বাংলা (BN)' : 'English (EN)';

    const paymentBadgeStyle =
      receipt.paymentStatus === 'paid'
        ? 'bg-[#ECFDF5] text-[#007600] border-[#A7F3D0]'
        : receipt.paymentStatus === 'refunded'
        ? 'bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]'
        : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]';

    const paymentNote =
      receipt.paymentStatus === 'paid'
        ? t.codNotePaid
        : receipt.paymentStatus === 'refunded'
        ? t.codNoteRefunded
        : isDelivery
        ? t.codNoteDeliveryUnpaid
        : t.codNoteConfirmation;

    const fullAddress = [
      receipt.deliveryAddress.fullAddress,
      receipt.deliveryAddress.upazila,
      receipt.deliveryAddress.district,
      receipt.deliveryAddress.division,
    ]
      .filter(Boolean)
      .join(', ');

    return (
      <article
        ref={ref}
        lang={displayLanguage === 'bn' ? 'bn' : 'en'}
        className="receipt-sheet bg-[#FFFFFF] text-[#0F1111] w-full max-w-[794px] mx-auto border border-[#D5D9D9] rounded-xl overflow-hidden shadow-sm font-sans"
      >
        {/* Top Accent Strip */}
        <div className="h-2 bg-gradient-to-r from-[#131921] via-[#232F3E] to-[#FF9900]" />

        {/* Header: Brand Logo + Official Issuer Info + Receipt Title */}
        <header data-pdf-block="true" className="px-6 sm:px-8 pt-6 pb-5 border-b border-[#E5E7EB]">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="space-y-2 max-w-[380px]">
              <img
                src={receipt.issuer.logoPath}
                alt={receipt.issuer.brandName}
                className="h-10 sm:h-11 w-auto object-contain"
              />
              <div>
                <h1 className="font-display text-lg font-extrabold text-[#131921] leading-tight">
                  {receipt.issuer.brandName}
                </h1>
                <p className="text-[11px] font-medium text-[#007185]">{receipt.issuer.tagline}</p>
              </div>
              <div className="text-[11px] text-[#374151] leading-relaxed space-y-0.5 pt-0.5">
                <p className="flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FA8900] shrink-0 mt-0.5" />
                  <span>{receipt.issuer.address}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#007185] shrink-0" />
                  <span className="tabular-nums">
                    {receipt.issuer.phoneDisplay} · WhatsApp: {receipt.issuer.whatsappDisplay}
                  </span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#007185] shrink-0" />
                  <span>{receipt.issuer.website}</span>
                </p>
              </div>
            </div>

            <div className="sm:text-right space-y-2 shrink-0">
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md border text-[11px] font-bold ${
                  !savedInFirestore
                    ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
                    : isDelivery
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#007600]'
                    : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#131921]'
                }`}
              >
                {!savedInFirestore ? (
                  <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                ) : isDelivery ? (
                  <PackageCheck className="w-3.5 h-3.5" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#007185]" />
                )}
                <span>{savedInFirestore ? t.officialBadge : t.previewBadge}</span>
              </div>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#131921] leading-tight">
                  {isDelivery ? t.deliveryTitle : t.confirmationTitle}
                </h2>
                <p className="text-[11px] text-[#565959] mt-0.5">
                  {isDelivery ? t.deliverySubtitle : t.confirmationSubtitle}
                </p>
              </div>
            </div>
          </div>

          {isTranslatedCopy && (
            <div className="mt-4 px-3.5 py-2 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] text-[11px] text-[#92400E] font-semibold">
              {t.translatedCopyBanner} <span className="font-bold">{originalLangName}</span>
            </div>
          )}
        </header>

        {/* Key Metadata Strip */}
        <section
          data-pdf-block="true"
          className="px-6 sm:px-8 py-4 bg-[#F8FAFC] border-b border-[#E5E7EB] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs"
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              {t.receiptNo}
            </p>
            <p className="font-mono font-bold text-[#131921] mt-0.5 break-all">
              {receipt.receiptNumber}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              {t.orderNo}
            </p>
            <p className="font-mono font-bold text-[#007185] mt-0.5 break-all">
              {receipt.orderNumber}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              {t.orderDate}
            </p>
            <p className="font-semibold text-[#0F1111] mt-0.5 tabular-nums">
              {formatReceiptDate(receipt.orderDate, displayLanguage)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              {isDelivery ? t.deliveryDate : t.confirmationDate}
            </p>
            <p className="font-semibold text-[#0F1111] mt-0.5 tabular-nums">
              {formatReceiptDate(
                isDelivery ? receipt.deliveredAt || receipt.issuedAt : receipt.confirmedAt || receipt.issuedAt,
                displayLanguage
              )}
            </p>
          </div>
        </section>

        {/* Customer & Order/Payment Information Grid */}
        <section
          data-pdf-block="true"
          className="px-6 sm:px-8 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-[#E5E7EB]"
        >
          <div className="rounded-lg border border-[#E5E7EB] p-4 space-y-2 bg-[#FFFFFF]">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#131921] border-b border-[#F1F5F9] pb-1.5">
              {t.customerSection}
            </h3>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[#565959] shrink-0">{t.customerName}:</dt>
                <dd className="font-bold text-[#0F1111] text-right">{receipt.customerName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#565959] shrink-0">{t.customerPhone}:</dt>
                <dd className="font-semibold text-[#0F1111] tabular-nums text-right">
                  {receipt.customerMobile}
                </dd>
              </div>
              {receipt.customerEmail && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#565959] shrink-0">{t.customerEmail}:</dt>
                  <dd className="text-[#0F1111] break-all text-right">{receipt.customerEmail}</dd>
                </div>
              )}
              <div className="pt-1 border-t border-[#F1F5F9]">
                <dt className="text-[#565959] mb-0.5">{t.deliveryAddress}:</dt>
                <dd className="font-medium text-[#0F1111] leading-relaxed">{fullAddress}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#565959] shrink-0">{t.deliveryZone}:</dt>
                <dd className="font-semibold text-[#007185] text-right">
                  {formatReceiptDeliveryZone(receipt.deliveryZone, displayLanguage)}
                </dd>
              </div>
              {receipt.deliveryAddress.instructions && (
                <div className="pt-0.5">
                  <dt className="text-[#565959]">{t.instructions}:</dt>
                  <dd className="text-[#374151] italic">{receipt.deliveryAddress.instructions}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] p-4 space-y-2 bg-[#FFFFFF]">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#131921] border-b border-[#F1F5F9] pb-1.5">
              {t.orderInfoSection}
            </h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2 items-center">
                <dt className="text-[#565959] shrink-0">{t.orderStatus}:</dt>
                <dd className="font-bold text-[#007185] text-right">
                  {formatReceiptOrderStatus(receipt.orderStatus, displayLanguage)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 items-center">
                <dt className="text-[#565959] shrink-0">{t.paymentMethod}:</dt>
                <dd className="font-semibold text-[#0F1111] text-right">
                  {formatReceiptPaymentMethod(displayLanguage)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 items-center">
                <dt className="text-[#565959] shrink-0">{t.paymentStatus}:</dt>
                <dd className="text-right">
                  <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${paymentBadgeStyle}`}>
                    {formatReceiptPaymentStatus(receipt.paymentStatus, displayLanguage)}
                  </span>
                </dd>
              </div>
              {isDelivery && receipt.confirmedAt && (
                <div className="flex justify-between gap-2 items-center">
                  <dt className="text-[#565959] shrink-0">{t.confirmationDate}:</dt>
                  <dd className="text-[#0F1111] tabular-nums text-right">
                    {formatReceiptDate(receipt.confirmedAt, displayLanguage)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-2 items-center">
                <dt className="text-[#565959] shrink-0">{t.pricingStatus}:</dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-[#007600] text-right">
                  {receipt.pricingVerified ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                  )}
                  <span className={receipt.pricingVerified ? 'text-[#007600]' : 'text-[#92400E]'}>
                    {receipt.pricingVerified ? t.pricingVerifiedLabel : t.pricingPendingLabel}
                  </span>
                </dd>
              </div>
              <div className="flex justify-between gap-2 items-center pt-1 border-t border-[#F1F5F9]">
                <dt className="text-[#565959] shrink-0">{t.issuedAt}:</dt>
                <dd className="text-[#374151] tabular-nums text-right">
                  {formatReceiptDate(receipt.issuedAt, displayLanguage)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Line Items Table */}
        <section className="px-6 sm:px-8 py-5">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#131921] mb-3">
            {t.itemsSection}
          </h3>
          <div className="overflow-x-auto border border-[#E5E7EB] rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#131921] text-[#FFFFFF]">
                  <th className="py-2.5 px-3 text-center font-bold w-10">{t.colSerial}</th>
                  <th className="py-2.5 px-3 text-left font-bold">{t.colProduct}</th>
                  <th className="py-2.5 px-3 text-center font-bold w-16">{t.colQty}</th>
                  <th className="py-2.5 px-3 text-right font-bold w-24">{t.colUnitPrice}</th>
                  <th className="py-2.5 px-3 text-right font-bold w-28">{t.colSubtotal}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {receipt.items.map((item, idx) => (
                  <tr
                    key={`${item.productId}-${idx}`}
                    data-pdf-block="true"
                    className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-[#FFFFFF]'}
                  >
                    <td className="py-3 px-3 text-center text-[#64748B] font-semibold tabular-nums align-top">
                      {toLocalizedDigits(String(idx + 1), displayLanguage)}
                    </td>
                    <td className="py-3 px-3 align-top">
                      <p className="font-bold text-[#0F1111] leading-snug">{item.name}</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5 text-[10px] text-[#64748B]">
                        {item.sku && (
                          <span className="font-mono">
                            {t.skuLabel}: {item.sku}
                          </span>
                        )}
                        {item.variantLabel && (
                          <span>
                            {t.variantLabel}: {item.variantLabel}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center font-semibold text-[#0F1111] tabular-nums align-top">
                      {formatReceiptQuantity(item.quantity, displayLanguage)}
                    </td>
                    <td className="py-3 px-3 text-right text-[#374151] tabular-nums align-top whitespace-nowrap">
                      {formatReceiptCurrency(item.unitPrice, displayLanguage)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-[#0F1111] tabular-nums align-top whitespace-nowrap">
                      {formatReceiptCurrency(item.lineTotal, displayLanguage)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Totals & Payment Note */}
        <section
          data-pdf-block="true"
          className="px-6 sm:px-8 pb-6 flex flex-col-reverse sm:flex-row sm:items-start sm:justify-between gap-4"
        >
          <div className="sm:max-w-[360px] rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 space-y-2 text-[11px] text-[#374151] leading-relaxed">
            <p className="font-semibold text-[#131921]">{paymentNote}</p>
            <p className="text-[#64748B]">
              {!savedInFirestore
                ? t.previewRecordNote
                : isTranslatedCopy
                ? `${t.translatedCopyBanner} ${originalLangName}`
                : t.originalRecordNote}
            </p>
          </div>

          <div className="w-full sm:w-[290px] rounded-lg border border-[#D5D9D9] bg-[#FFFFFF] overflow-hidden text-xs">
            <div className="p-3.5 space-y-2">
              <div className="flex justify-between text-[#374151]">
                <span>{t.summarySubtotal}</span>
                <span className="font-semibold tabular-nums">
                  {formatReceiptCurrency(receipt.subtotal, displayLanguage)}
                </span>
              </div>
              {receipt.discountAmount > 0 && (
                <div className="flex justify-between text-[#007600]">
                  <span>
                    {t.summaryCouponDiscount}
                    {receipt.couponCode ? ` (${receipt.couponCode})` : ''}
                  </span>
                  <span className="font-bold tabular-nums">
                    −{formatReceiptCurrency(receipt.discountAmount, displayLanguage)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#374151]">
                <span>{t.summaryDeliveryCharge}</span>
                <span className="font-semibold tabular-nums">
                  {formatReceiptCurrency(receipt.deliveryCharge, displayLanguage)}
                </span>
              </div>
            </div>
            <div className="px-3.5 py-3 bg-[#131921] text-[#FFFFFF] flex justify-between items-center">
              <span className="font-bold text-xs">{t.summaryGrandTotal}</span>
              <span className="font-display text-lg font-extrabold text-[#FFD814] tabular-nums">
                {formatReceiptCurrency(receipt.total, displayLanguage)}
              </span>
            </div>
          </div>
        </section>

        {/* Support & Thank-you Footer */}
        <footer
          data-pdf-block="true"
          className="px-6 sm:px-8 py-5 bg-[#F8FAFC] border-t border-[#E5E7EB] space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-[#374151]">
            <p className="font-bold text-[#131921]">{t.supportSection}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Phone className="w-3 h-3 text-[#007185]" />
                {t.supportPhone}: {receipt.issuer.phoneDisplay}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Phone className="w-3 h-3 text-[#007600]" />
                {t.supportWhatsapp}: {receipt.issuer.whatsappDisplay}
              </span>
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3 h-3 text-[#007185]" />
                {receipt.issuer.emailDisplay}
              </span>
            </div>
          </div>

          <div className="text-center pt-2 border-t border-[#E5E7EB] space-y-1">
            <p className="font-display text-sm font-extrabold text-[#131921]">
              {t.thankYouTitle}
            </p>
            <p className="text-[11px] text-[#565959] max-w-xl mx-auto">{t.thankYouBody}</p>
            <p className="text-[10px] text-[#64748B] pt-1">{t.electronicNotice}</p>
          </div>
        </footer>
      </article>
    );
  }
);

ReceiptDocument.displayName = 'ReceiptDocument';
