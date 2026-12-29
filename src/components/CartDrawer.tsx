import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Minus, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { ProductVisual } from './ProductVisual';
import { FreeDeliveryBar } from './FreeDeliveryBar';
import { calculateCartTotals, formatBDT } from '../utils/commerce';
import { resolveDeliveryZone } from '../utils/deliveryPricing';

export const CART_DRAWER_EVENT = 'bazarmart:open-cart-drawer';

export function openCartDrawer() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CART_DRAWER_EVENT));
  }
}

export const CartDrawer: React.FC = () => {
  const {
    cart,
    products,
    settings,
    deliveryLabel,
    setCartQuantity,
    removeFromCart,
    addToCart,
    navigate,
    pathname,
  } = useStore();
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(CART_DRAWER_EVENT, onOpen);
    return () => window.removeEventListener(CART_DRAWER_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const zone = resolveDeliveryZone({ selectedZone: deliveryLabel });
  const totals = calculateCartTotals(cart, zone, settings);

  const recommended = useMemo(() => {
    const inCartIds = new Set(cart.map((c) => c.productId));
    return products
      .filter((p) => !p.isArchived && p.stock > 0 && !inCartIds.has(p.id))
      .slice(0, 2);
  }, [cart, products]);

  if (!open) return null;

  const goTo = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.cart.title}
    >
      <div
        className="fixed inset-0 bg-[#0F141B]/55 backdrop-blur-[2px] animate-backdrop-in"
        onClick={() => setOpen(false)}
      />

      <aside className="relative z-10 w-full max-w-[400px] bg-white h-full shadow-2xl flex flex-col animate-drawer-right-in">
        {/* Header */}
        <div className="px-5 py-4 bg-[#131921] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingCart className="w-5 h-5 text-[#FF9900]" />
            <h2 className="font-display text-base font-extrabold">
              {t.cart.title}{' '}
              <span className="text-xs font-semibold text-[#CBD5E1] tabular-nums">
                ({totals.itemCount})
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={lang === 'bn' ? 'কার্ট বন্ধ করুন' : 'Close cart drawer'}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center btn-press cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <FreeDeliveryBar
            subtotal={totals.subtotal}
            threshold={settings.freeDeliveryThreshold}
            enabled={settings.freeDeliveryEnabled === true}
            compact
          />

          {cart.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] text-[#FA8900] flex items-center justify-center mx-auto">
                <ShoppingCart className="w-6 h-6" />
              </div>
              <h3 className="font-display text-base font-bold text-[#0F1111]">
                {t.cart.emptyTitle}
              </h3>
              <p className="text-xs text-[#565959] max-w-[240px] mx-auto">
                {t.cart.emptyDesc}
              </p>
              <button
                type="button"
                onClick={() => goTo('/search')}
                className="h-10 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs font-bold btn-press cursor-pointer"
              >
                {t.cart.continueShopping}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E5E7EB]">
              {cart.map((item) => (
                <li
                  key={`${item.productId}-${item.variantId || ''}`}
                  className="py-3 first:pt-0 flex gap-3 items-start"
                >
                  <button
                    type="button"
                    onClick={() => goTo(`/product/${item.slug}`)}
                    className="w-16 aspect-[4/3] rounded-lg overflow-hidden shrink-0 bg-[#F3F4F6] border border-[#E5E7EB]"
                  >
                    <ProductVisual
                      image={{
                        url: item.imageUrl,
                        alt: item.imageAlt,
                        variantStyle: item.variantStyle,
                        svgKind: item.svgKind,
                      }}
                      alt={item.name}
                      className="w-full h-full"
                    />
                  </button>
                  <div className="flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => goTo(`/product/${item.slug}`)}
                      className="text-left text-xs font-bold text-[#0F1111] hover:text-[#007185] line-clamp-2 leading-snug"
                    >
                      {item.name}
                    </button>
                    {item.variantLabel && (
                      <p className="text-[11px] text-[#565959] mt-0.5 truncate">
                        {item.variantLabel}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-[#D5D9D9] rounded-md h-7 overflow-hidden bg-[#F0F2F2]">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${item.name}`}
                          onClick={() => setCartQuantity(item.productId, item.variantId, item.quantity - 1)}
                          className="w-7 h-full flex items-center justify-center hover:bg-[#E3E6E6]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-bold bg-white h-full flex items-center justify-center tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${item.name}`}
                          disabled={item.quantity >= item.maxStock}
                          onClick={() => setCartQuantity(item.productId, item.variantId, item.quantity + 1)}
                          className="w-7 h-full flex items-center justify-center hover:bg-[#E3E6E6] disabled:opacity-40"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-xs font-extrabold text-[#B12704] tabular-nums">
                        {formatBDT(item.sellingPrice * item.quantity)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeFromCart(item.productId, item.variantId)}
                        className="p-1 text-[#6B7280] hover:text-[#CC0C39]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Smart Quick-Add Suggestions */}
          {recommended.length > 0 && cart.length < 3 && (
            <div className="pt-3 border-t border-[#E5E7EB] space-y-2.5">
              <p className="text-xs font-bold text-[#0F1111]">
                {lang === 'bn' ? 'সাথে নিতে পারেন' : 'You might also like'}
              </p>
              <div className="space-y-2">
                {recommended.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2.5 p-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB]"
                  >
                    <button
                      type="button"
                      onClick={() => goTo(`/product/${p.slug}`)}
                      className="w-12 aspect-[4/3] rounded-md overflow-hidden shrink-0 bg-white"
                    >
                      <ProductVisual image={p.images[0]} alt={p.name} className="w-full h-full" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-semibold text-[#0F1111] truncate">{p.name}</p>
                      <p className="text-[11px] font-extrabold text-[#B12704] tabular-nums">
                        {formatBDT(p.sellingPrice)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        addToCart({
                          productId: p.id,
                          variantId: p.variants[0]?.id,
                          variantLabel: p.variants[0]?.label,
                          quantity: 1,
                          name: p.name,
                          sellingPrice: p.sellingPrice,
                          originalPrice: p.originalPrice,
                          imageUrl: p.images[0]?.url || '',
                          imageAlt: p.images[0]?.alt || p.name,
                          slug: p.slug,
                          maxStock: p.stock,
                          svgKind: p.images[0]?.svgKind,
                          variantStyle: p.images[0]?.variantStyle,
                        })
                      }
                      className="h-7 px-2.5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-[11px] font-bold shrink-0 whitespace-nowrap btn-press cursor-pointer"
                    >
                      + {lang === 'bn' ? 'যোগ' : 'Add'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        {cart.length > 0 && (
          <div className="p-4 border-t border-[#D5D9D9] bg-[#F9FAFB] space-y-2.5 shrink-0">
            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between text-[#374151]">
                <span>{lang === 'bn' ? 'পণ্যের মোট মূল্য' : t.cart.subtotal}</span>
                <span className="font-bold text-[#0F1111] tabular-nums">
                  {formatBDT(totals.subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#374151]">
                <span>
                  {lang === 'bn' ? 'ডেলিভারি চার্জ' : t.cart.estDelivery} (
                  {zone === 'inside-dhaka' ? t.tracking.insideDhaka : t.tracking.outsideDhaka})
                </span>
                <span className="font-bold text-[#0F1111] tabular-nums">
                  {formatBDT(totals.deliveryCharge)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-[#E5E7EB] text-sm">
                <span className="font-bold text-[#0F1111]">
                  {lang === 'bn' ? 'সর্বমোট' : t.cart.estTotal}
                </span>
                <span className="text-base font-extrabold text-[#B12704] tabular-nums">
                  {formatBDT(totals.total)}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[#166534]">
                {lang === 'bn'
                  ? `এখন পরিশোধ: ${formatBDT(0)} · পণ্য হাতে পেয়ে পরিশোধ: ${formatBDT(totals.total)}`
                  : `Pay now: ${formatBDT(0)} · Pay on delivery: ${formatBDT(totals.total)}`}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => goTo('/cart')}
                className="h-10 rounded-lg border border-[#D5D9D9] bg-white hover:bg-[#F3F4F6] text-[#0F1111] text-xs font-bold whitespace-nowrap btn-press cursor-pointer"
              >
                {lang === 'bn' ? 'সম্পূর্ণ কার্ট' : 'View Cart'}
              </button>
              <button
                type="button"
                onClick={() => goTo('/checkout')}
                className="h-10 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap btn-press cursor-pointer"
              >
                <span>{lang === 'bn' ? 'চেকআউট' : 'Checkout'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
