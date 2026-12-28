import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Trash2,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { ProductCard } from '../components/ProductCard';
import { ProductVisual } from '../components/ProductVisual';
import { FreeDeliveryBar } from '../components/FreeDeliveryBar';
import { lookupCouponByCode } from '../utils/firestoreDb';
import { calculateCartTotals, formatBDT } from '../utils/commerce';
import { resolveDeliveryZone } from '../utils/deliveryPricing';
import { evaluateCoupon } from '../utils/coupons';
import type { CouponItem } from '../types/commerce';

export const CartPage: React.FC = () => {
  const {
    cart,
    products,
    categories,
    settings,
    deliveryLabel,
    setDeliveryLabel,
    setCartQuantity,
    removeFromCart,
    toggleWishlist,
    isWishlisted,
    appliedCouponCode,
    setAppliedCouponCode,
    clearCoupon,
    showToast,
    navigate,
  } = useStore();
  const { t, lang } = useLanguage();

  usePageSeo(
    t.cart.title,
    'Review your BazarMart BD shopping cart before Cash on Delivery checkout.',
    { canonicalPath: '/cart', robots: 'noindex, nofollow' }
  );

  const [couponInput, setCouponInput] = useState(appliedCouponCode || '');
  const [resolvedCouponDef, setResolvedCouponDef] = useState<CouponItem | null>(null);
  const [couponError, setCouponError] = useState('');
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const liveCart = useMemo(() => {
    const prodMap = new Map(products.map((p) => [p.id, p]));
    return cart.map((item) => {
      const live = prodMap.get(item.productId);
      if (!live) {
        return { ...item, livePriceChanged: false, liveAvailable: true, liveStock: item.maxStock };
      }
      const unavailable = Boolean(live.isArchived) || live.stock <= 0;
      return {
        ...item,
        sellingPrice: live.sellingPrice,
        maxStock: Math.max(0, live.stock),
        livePriceChanged: live.sellingPrice !== item.sellingPrice,
        liveAvailable: !unavailable,
        liveStock: Math.max(0, live.stock),
      };
    });
  }, [cart, products]);

  const zone = resolveDeliveryZone({ selectedZone: deliveryLabel });
  const totals = calculateCartTotals(liveCart, zone, settings);

  // Fetch coupon definition once per applied code; re-evaluate locally whenever subtotal or language changes.
  useEffect(() => {
    let active = true;
    const code = (appliedCouponCode || '').trim().toUpperCase();
    if (!code) {
      setResolvedCouponDef(null);
      return;
    }
    if (resolvedCouponDef && resolvedCouponDef.code.toUpperCase() === code) return;
    lookupCouponByCode(code, totals.subtotal, lang)
      .then((res) => {
        if (!active) return;
        if (res.couponDef) {
          setResolvedCouponDef(res.couponDef);
          setCouponError(res.valid ? '' : res.error || t.common.invalidCoupon);
        } else {
          setResolvedCouponDef(null);
          setCouponError(res.error || t.common.invalidCoupon);
        }
      })
      .catch(() => {
        if (active) setResolvedCouponDef(null);
      });
    return () => {
      active = false;
    };
  }, [appliedCouponCode, totals.subtotal, lang, t.common.invalidCoupon, resolvedCouponDef]);

  const couponEval = useMemo(() => {
    const code = (appliedCouponCode || '').trim().toUpperCase();
    if (!code || !resolvedCouponDef || resolvedCouponDef.code.toUpperCase() !== code) {
      return null;
    }
    return evaluateCoupon(code, totals.subtotal, [resolvedCouponDef], lang);
  }, [appliedCouponCode, resolvedCouponDef, totals.subtotal, lang]);

  const activeCoupon = couponEval?.valid && couponEval.coupon ? couponEval.coupon : null;
  const displayedCouponError = couponEval
    ? couponEval.valid
      ? ''
      : couponEval.error || ''
    : couponError;
  const grandTotal = Math.max(0, totals.total - (activeCoupon?.discountAmount || 0));

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError(t.common.enterCoupon);
      return;
    }
    setCheckingCoupon(true);
    setCouponError('');
    try {
      const res = await lookupCouponByCode(code, totals.subtotal, lang);
      if (res.valid && res.coupon && res.couponDef) {
        setResolvedCouponDef(res.couponDef);
        setAppliedCouponCode(res.coupon.code);
        setCouponInput(res.coupon.code);
        showToast(t.common.couponApplied.replace('{code}', res.coupon.code), 'success');
      } else {
        setResolvedCouponDef(null);
        setCouponError(res.error || t.common.invalidCoupon);
      }
    } catch {
      setCouponError(t.common.couponCheckFailed);
    } finally {
      setCheckingCoupon(false);
    }
  };

  const recommendedProducts = useMemo(() => {
    const inCartIds = new Set(cart.map((c) => c.productId));
    const available = products.filter(
      (p) => !p.isArchived && p.stock > 0 && !inCartIds.has(p.id)
    );
    const gap = Math.max(0, settings.freeDeliveryThreshold - totals.subtotal);
    if (cart.length > 0 && settings.freeDeliveryEnabled === true && gap > 0) {
      return [...available]
        .sort((a, b) => Math.abs(a.sellingPrice - gap) - Math.abs(b.sellingPrice - gap))
        .slice(0, 4);
    }
    const prioritized = available.filter(
      (p) => p.tags.includes('bestseller') || p.tags.includes('deal') || p.tags.includes('featured')
    );
    return (prioritized.length >= 4 ? prioritized : available).slice(0, 4);
  }, [cart, products, settings.freeDeliveryEnabled, settings.freeDeliveryThreshold, totals.subtotal]);

  const handleSaveForLater = (productId: string, name: string, variantId?: string) => {
    if (!isWishlisted(productId)) {
      toggleWishlist(productId, name);
    }
    removeFromCart(productId, variantId);
    showToast(
      lang === 'bn'
        ? `“${name}” উইশলিস্টে সেভ করা হয়েছে।`
        : `Saved “${name}” to your wishlist.`,
      'info'
    );
  };

  if (cart.length === 0) {
    return (
      <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-8 sm:py-12 space-y-10">
        <div className="max-w-lg mx-auto bg-white rounded-2xl border border-[#D5D9D9] p-8 sm:p-10 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#FFFBEB] text-[#FA8900] flex items-center justify-center mx-auto">
            <ShoppingCart className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#0F1111]">
            {t.cart.emptyTitle}
          </h1>
          <p className="text-sm text-[#565959]">{t.cart.emptyDesc}</p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="h-11 px-6 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-bold transition-all btn-press cursor-pointer"
            >
              {t.cart.continueShopping}
            </button>
            <button
              type="button"
              onClick={() => navigate('/wishlist')}
              className="h-11 px-5 rounded-full border border-[#D5D9D9] hover:border-[#131921] text-[#0F1111] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors btn-press cursor-pointer"
            >
              <Heart className="w-4 h-4 text-[#CC0C39]" />
              <span>{t.nav.myWishlist}</span>
            </button>
          </div>
          {categories.length > 0 && (
            <div className="pt-3 border-t border-[#F1F5F9] flex flex-wrap justify-center gap-2">
              {categories.slice(0, 4).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => navigate(`/category/${cat.slug}`)}
                  className="text-xs font-semibold text-[#007185] hover:text-[#B12704] hover:underline cursor-pointer"
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {recommendedProducts.length > 0 && (
          <section>
            <div className="flex items-end justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
                  {lang === 'bn' ? 'জনপ্রিয় ও ট্রেন্ডিং পণ্য' : 'Trending picks for you'}
                </h2>
                <p className="text-xs text-[#565959] mt-0.5">
                  {lang === 'bn'
                    ? 'দ্রুত ক্যাশ অন ডেলিভারিতে অর্ডার করতে পছন্দের পণ্য যোগ করুন।'
                    : 'Start your cart with our most-loved items ready for COD delivery.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/search?tag=bestseller')}
                className="text-xs sm:text-sm font-bold text-[#007185] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.home.viewAll}
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {recommendedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-6 sm:py-8">
      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111] mb-4">
        {t.cart.title}
      </h1>

      <div className="mb-5">
        <FreeDeliveryBar
          subtotal={totals.subtotal}
          threshold={settings.freeDeliveryThreshold}
          enabled={settings.freeDeliveryEnabled === true}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white rounded-2xl border border-[#D5D9D9] divide-y divide-[#E5E7EB] shadow-sm">
          {liveCart.map((item) => (
            <div
              key={`${item.productId}-${item.variantId || ''}`}
              className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center"
            >
              <button
                type="button"
                onClick={() => navigate(`/product/${item.slug}`)}
                className="w-24 sm:w-28 aspect-[4/3] rounded-lg overflow-hidden shrink-0 bg-[#F3F4F6]"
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

              <div className="flex-1 min-w-0 space-y-1">
                <a
                  href={`/product/${item.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/product/${item.slug}`);
                  }}
                  className="font-display text-sm sm:text-base font-bold text-[#0F1111] hover:text-[#007185] line-clamp-2"
                >
                  {item.name}
                </a>
                {item.variantLabel && (
                  <p className="text-xs text-[#565959]">
                    {t.common.option}: {item.variantLabel}
                  </p>
                )}
                <p className="text-sm font-bold text-[#B12704] tabular-nums">
                  {formatBDT(item.sellingPrice)} {t.common.each}
                </p>
                {item.livePriceChanged && (
                  <p className="text-[11px] font-semibold text-amber-700">
                    {t.cart.priceChangedNotice}
                  </p>
                )}
                {!item.liveAvailable ? (
                  <p className="text-[11px] font-bold text-red-600 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t.cart.unavailableWarning}
                  </p>
                ) : item.quantity > item.liveStock ? (
                  <p className="text-[11px] font-bold text-amber-700">
                    {t.cart.stockWarning.replace('{count}', String(item.liveStock))}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <div className="inline-flex items-center border border-[#D5D9D9] rounded-lg h-10 overflow-hidden bg-[#F0F2F2]">
                  <button
                    type="button"
                    aria-label={`Decrease quantity of ${item.name}`}
                    onClick={() => setCartQuantity(item.productId, item.variantId, item.quantity - 1)}
                    className="w-10 h-full flex items-center justify-center hover:bg-[#E3E6E6]"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-9 text-center text-sm font-bold bg-white h-full flex items-center justify-center tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase quantity of ${item.name}`}
                    disabled={!item.liveAvailable || item.quantity >= item.maxStock}
                    onClick={() => setCartQuantity(item.productId, item.variantId, item.quantity + 1)}
                    className="w-10 h-full flex items-center justify-center hover:bg-[#E3E6E6] disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <span className="text-sm font-extrabold text-[#B12704] tabular-nums min-w-[76px] text-right">
                  {formatBDT(item.sellingPrice * item.quantity)}
                </span>

                <button
                  type="button"
                  aria-label={
                    lang === 'bn'
                      ? `${item.name} পরে কিনতে উইশলিস্টে সেভ করুন`
                      : `Save ${item.name} for later`
                  }
                  title={lang === 'bn' ? 'পরে কিনতে সেভ করুন' : 'Save for later'}
                  onClick={() => handleSaveForLater(item.productId, item.name, item.variantId)}
                  className="p-2 text-[#565959] hover:text-[#CC0C39] rounded-lg transition-colors cursor-pointer"
                >
                  <Heart className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => removeFromCart(item.productId, item.variantId)}
                  className="p-2 text-[#565959] hover:text-[#CC0C39] rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </section>

        {/* Summary Card with Coupon Code */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-6 space-y-5 lg:sticky lg:top-32 shadow-sm">
          <h2 className="font-display text-lg font-extrabold text-[#0F1111]">
            {t.cart.orderSummary}
          </h2>

          {/* Coupon Input */}
          <div className="rounded-xl border border-dashed border-[#FA8900] bg-[#FFFBEB] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#92400E]">
              <label htmlFor="cart-coupon" className="flex items-center gap-1.5 cursor-pointer">
                <Tag className="w-3.5 h-3.5 text-[#FA8900]" />
                {t.cart.haveCoupon}
              </label>
              {activeCoupon && (
                <button
                  type="button"
                  onClick={() => {
                    clearCoupon();
                    setResolvedCouponDef(null);
                    setCouponInput('');
                    setCouponError('');
                  }}
                  className="text-[11px] text-[#CC0C39] hover:underline"
                >
                  {t.common.remove}
                </button>
              )}
            </div>
            <div className="flex items-stretch gap-2">
              <input
                id="cart-coupon"
                type="text"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponError('');
                }}
                placeholder={t.cart.couponPlaceholder}
                className="flex-1 min-w-0 h-10 px-2.5 rounded-lg border border-[#FDBA74] bg-white text-xs font-mono font-bold placeholder:font-sans placeholder:font-normal text-[#0F1111] focus:outline-none"
              />
              <button
                type="button"
                disabled={checkingCoupon}
                onClick={() => void handleApplyCoupon()}
                className="h-10 px-4 rounded-lg bg-[#232F3E] hover:bg-[#131921] text-white text-xs font-bold disabled:opacity-60 btn-press"
              >
                {checkingCoupon ? '...' : t.common.apply}
              </button>
            </div>
            {displayedCouponError && <p className="text-[11px] text-[#CC0C39] font-semibold">{displayedCouponError}</p>}
            {activeCoupon && (
              <p className="text-[11px] text-[#007600] font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                {activeCoupon.code} (-{formatBDT(activeCoupon.discountAmount)})
              </p>
            )}
          </div>

          <div className="space-y-2.5 text-sm border-b border-[#E5E7EB] pb-4">
            <div className="flex justify-between text-[#374151]">
              <span>
                {t.cart.subtotal} ({totals.itemCount} {t.common.items})
              </span>
              <span className="tabular-nums font-semibold text-[#0F1111]">
                {formatBDT(totals.subtotal)}
              </span>
            </div>
            {activeCoupon && (
              <div className="flex justify-between text-[#007600] font-semibold">
                <span>
                  {t.cart.couponLabel} ({activeCoupon.code})
                </span>
                <span className="tabular-nums">-{formatBDT(activeCoupon.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between items-start gap-2 text-[#374151]">
              <div>
                <span>
                  {t.cart.estDelivery} (
                  {zone === 'inside-dhaka' ? t.tracking.insideDhaka : t.tracking.outsideDhaka})
                </span>
                {settings.deliveryRatesConfirmed === false && (
                  <span className="block text-[10px] font-semibold text-amber-700">
                    {t.common.pendingConfirmation}
                  </span>
                )}
              </div>
              <span className="tabular-nums font-semibold text-[#0F1111]">
                {formatBDT(totals.deliveryCharge)}
              </span>
            </div>
            {/* Quick Delivery Zone Switcher */}
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-bold text-[#565959]">
                {lang === 'bn' ? 'ডেলিভারি এলাকা নির্বাচন করুন' : 'Estimate delivery zone'}
              </p>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#F0F2F2]">
                {[
                  { label: 'Dhaka City', display: t.tracking.insideDhaka },
                  { label: 'Outside Dhaka', display: t.tracking.outsideDhaka },
                ].map((opt) => {
                  const active = deliveryLabel === opt.label;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setDeliveryLabel(opt.label)}
                      className={`h-8 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#0F1111] shadow-sm'
                          : 'text-[#565959] hover:text-[#0F1111]'
                      }`}
                    >
                      {opt.display}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between items-baseline">
              <span className="font-bold text-[#0F1111]">
                {lang === 'bn' ? 'সর্বমোট' : t.cart.estTotal}
              </span>
              <span className="font-display text-2xl font-extrabold text-[#B12704] tabular-nums">
                {formatBDT(grandTotal)}
              </span>
            </div>
            <div
              data-testid="cart-cod-breakdown"
              className="rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-2.5 space-y-1 text-xs"
            >
              <div className="flex justify-between items-center text-[#166534]">
                <span className="font-semibold">
                  {lang === 'bn' ? 'এখন পরিশোধ করতে হবে' : 'Pay now'}
                </span>
                <span className="font-extrabold tabular-nums">{formatBDT(0)}</span>
              </div>
              <div className="flex justify-between items-center text-[#0F172A]">
                <span className="font-semibold">
                  {lang === 'bn' ? 'পণ্য হাতে পেয়ে পরিশোধ করবেন' : 'Pay on delivery (COD)'}
                </span>
                <span className="font-extrabold tabular-nums">{formatBDT(grandTotal)}</span>
              </div>
            </div>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full h-12 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all btn-press cursor-pointer"
            >
              <span>{t.cart.proceedToCheckout}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="w-full h-11 rounded-full border border-[#D5D9D9] hover:border-[#131921] text-sm font-semibold text-[#0F1111] transition-colors btn-press cursor-pointer"
            >
              {t.cart.continueShopping}
            </button>
            <p className="text-[11px] text-[#565959] flex items-center justify-center gap-1.5 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#007600] shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'নিরাপদ ক্যাশ অন ডেলিভারি · হাতে পেয়ে পেমেন্ট'
                  : 'Safe Cash on Delivery · Pay when received'}
              </span>
            </p>
          </div>
        </aside>
      </div>

      {/* Smart Free-Delivery Booster / Recommended Add-ons */}
      {recommendedProducts.length > 0 && (
        <section className="mt-10 pt-8 border-t border-[#D5D9D9]">
          <div className="flex items-end justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
                {settings.freeDeliveryEnabled === true && settings.freeDeliveryThreshold > 0 && totals.subtotal < settings.freeDeliveryThreshold
                  ? lang === 'bn'
                    ? 'ফ্রি ডেলিভারি পেতে সাথে নিতে পারেন'
                    : 'Add these to unlock free delivery'
                  : lang === 'bn'
                    ? 'আপনার পছন্দ হতে পারে'
                    : 'You might also like'}
              </h2>
              <p className="text-xs text-[#565959] mt-0.5">
                {lang === 'bn'
                  ? 'এক ক্লিকে কার্টে যোগ করে সময় ও ডেলিভারি খরচ বাঁচান।'
                  : 'One-tap add to bundle items into the same delivery.'}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {recommendedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
