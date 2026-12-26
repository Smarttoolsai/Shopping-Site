import React from 'react';
import { CheckCircle2, PackageSearch } from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { SocialIcon } from '../components/SocialIcons';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { formatBDT } from '../utils/commerce';

export const OrderConfirmationPage: React.FC = () => {
  const { lastCreatedOrder, navigate } = useStore();
  usePageSeo('Order Confirmation', 'Your BazarMart BD Cash on Delivery order has been received.');

  if (!lastCreatedOrder) {
    return (
      <main className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-extrabold text-[#0F1111]">No recent order in session</h1>
        <p className="text-sm text-[#565959]">
          If you already placed an order, sign in to your verified account on the Order Tracking page to view its status.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/track-order')}
            className="h-10 px-5 rounded-full bg-[#FFD814] border border-[#FCD200] text-[#0F1111] text-sm font-bold btn-press"
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-10 px-5 rounded-full border border-[#D5D9D9] text-sm font-semibold text-[#0F1111] btn-press"
          >
            Go Home
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-4 lg:px-6 py-10">
      <div className="bg-white rounded-2xl border border-[#D5D9D9] p-6 sm:p-10 space-y-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#007600] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs font-bold text-amber-700 uppercase tracking-wide">
              Order Request Received · Pending Manual Review
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111] mt-0.5">
              Thank you, {lastCreatedOrder.customerName}
            </h1>
            <p className="text-sm text-[#374151] mt-1">
              Your Cash on Delivery order request has been saved with reference{' '}
              <strong className="font-mono text-[#131921]" data-testid="confirmed-order-number">
                {lastCreatedOrder.orderNumber}
              </strong>. Our team will verify price, stock, and delivery charges manually before confirming.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-sm">
          <div>
            <span className="text-xs text-[#565959] block">Order Number</span>
            <span className="font-mono font-bold text-[#0F1111]">{lastCreatedOrder.orderNumber}</span>
          </div>
          <div>
            <span className="text-xs text-[#565959] block">Status</span>
            <span className="font-bold text-amber-700">
              {lastCreatedOrder.status === 'pending_manual_review'
                ? 'Pending Manual Review'
                : lastCreatedOrder.status}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#565959] block">Pricing Status</span>
            <span className="font-bold text-[#0F1111]">
              {lastCreatedOrder.pricingVerified ? 'Verified' : 'Estimate — Pending Check'}
            </span>
          </div>
        </div>

        <div>
          <h2 className="font-display text-base font-extrabold text-[#0F1111] mb-3">Order Summary</h2>
          <ul className="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
            {lastCreatedOrder.items.map((item) => (
              <li key={`${item.productId}-${item.variantLabel || ''}`} className="py-3 flex justify-between text-sm">
                <div>
                  <p className="font-semibold text-[#0F1111]">{item.name}</p>
                  <p className="text-xs text-[#565959]">
                    Qty {item.quantity} × {formatBDT(item.unitPrice)}
                    {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                  </p>
                </div>
                <span className="font-bold text-[#0F1111] tabular-nums">{formatBDT(item.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <div className="pt-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-[#374151]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatBDT(lastCreatedOrder.subtotal)}</span>
            </div>
            {lastCreatedOrder.discountAmount && lastCreatedOrder.discountAmount > 0 && (
              <div className="flex justify-between text-[#007600] font-semibold">
                <span>Coupon Discount ({lastCreatedOrder.couponCode})</span>
                <span className="tabular-nums">-{formatBDT(lastCreatedOrder.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#374151]">
              <span>Delivery Charge</span>
              <span className="tabular-nums">
                {lastCreatedOrder.deliveryCharge === 0 ? 'Free' : formatBDT(lastCreatedOrder.deliveryCharge)}
              </span>
            </div>
            <div className="flex justify-between font-extrabold text-base text-[#B12704] pt-2 border-t border-[#E5E7EB]">
              <span>
                {lastCreatedOrder.pricingVerified
                  ? 'Verified Total Due on Delivery (COD)'
                  : 'Estimated Total Due on Delivery (COD)'}
              </span>
              <span className="tabular-nums">{formatBDT(lastCreatedOrder.total)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate(`/track-order?order=${encodeURIComponent(lastCreatedOrder.orderNumber)}`)}
            className="h-11 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-bold inline-flex items-center gap-2 transition-all btn-press"
          >
            <PackageSearch className="w-4 h-4" />
            <span>Track This Order</span>
          </button>
          <a
            href={buildWhatsAppUrl(
              `Assalamualaikum, BazarMart BD! আমার অর্ডার কনফার্মেশন সম্পর্কে জানতে চাই। Order No: ${lastCreatedOrder.orderNumber}`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-full bg-[#25D366] hover:bg-[#1EBE5B] text-white text-sm font-bold inline-flex items-center gap-2 transition-all btn-press"
          >
            <SocialIcon id="whatsapp" className="w-4 h-4" />
            <span>Confirm on WhatsApp</span>
          </a>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-11 px-5 rounded-full border border-[#D5D9D9] text-sm font-bold text-[#0F1111] hover:border-[#131921] btn-press"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    </main>
  );
};
