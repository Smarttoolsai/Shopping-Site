import type {
  CouponItem,
  DeliveryChargeConfig,
  PricingSnapshot,
  PricingSnapshotItem,
  PublicProduct,
} from '../../../src/types/commerce';
import { calculateDeliveryChargePaisa, DEFAULT_DELIVERY_CHARGE_CONFIG } from '../../../src/utils/deliveryPricing';
import {
  assertNonNegativePaisa,
  bdtToPaisa,
  computePercentDiscountPaisa,
  multiplyUnitPricePaisa,
} from '../../../src/utils/money';
import { ValidationError } from '../../backend/errors';
import type { ValidatedPricingQuoteRequest } from '../../backend/validation';

/**
 * MODULE 07 — SERVER-SIDE ONLY: Authoritative Pricing Validation Service.
 *
 * - Operates strictly in integer paisa (1 BDT = 100 paisa).
 * - Never trusts client-supplied unit prices, discounts, totals, delivery fees, or costs.
 * - Enforces COD payment rule: customer pays 0 paisa at placement, and pays
 *   (selling subtotal - discount + delivery charge) on delivery.
 */
export interface PricingDataProvider {
  getProductById(productId: string): Promise<(PublicProduct & { variantPrices?: Record<string, number> }) | null>;
  getCouponByCode(code: string): Promise<CouponItem | null>;
  getCouponUsageCount?(code: string): Promise<number>;
  getDeliveryConfig(): Promise<DeliveryChargeConfig>;
}

export class PricingService {
  private readonly provider: PricingDataProvider;

  constructor(provider: PricingDataProvider) {
    this.provider = provider;
  }

  async calculateQuote(
    req: ValidatedPricingQuoteRequest,
    nowIso: string = new Date().toISOString()
  ): Promise<PricingSnapshot> {
    const items: PricingSnapshotItem[] = [];
    const requestedQtyByProduct = new Map<string, number>();

    for (const rawItem of req.items) {
      const product = await this.provider.getProductById(rawItem.productId);
      if (
        !product ||
        product.isArchived ||
        product.status === 'draft' ||
        product.status === 'inactive' ||
        product.status === 'out_of_stock' ||
        product.status === 'archived'
      ) {
        throw new ValidationError(`Product "${rawItem.productId}" is unavailable for ordering.`);
      }
      if (!Number.isFinite(product.sellingPrice) || product.sellingPrice <= 0) {
        throw new ValidationError(`Product "${product.name}" does not have a valid selling price.`);
      }

      const prevQty = requestedQtyByProduct.get(product.id) || 0;
      const nextTotalQty = prevQty + rawItem.quantity;
      if (nextTotalQty > product.stock) {
        throw new ValidationError(
          `Insufficient stock for "${product.name}". Only ${product.stock} available.`
        );
      }
      requestedQtyByProduct.set(product.id, nextTotalQty);

      let variantLabel: string | undefined;
      let unitPriceBdt = product.sellingPrice;
      if (rawItem.variantId) {
        const variant = product.variants.find((v) => v.id === rawItem.variantId);
        if (!variant) {
          throw new ValidationError(
            `Selected variant "${rawItem.variantId}" is not valid for "${product.name}".`
          );
        }
        if (variant.active === false) {
          throw new ValidationError(
            `Selected variant "${variant.label}" is currently unavailable for "${product.name}".`
          );
        }
        variantLabel = variant.label;
        const variantOverrideBdt = product.variantPrices?.[rawItem.variantId];
        if (typeof variantOverrideBdt === 'number' && Number.isFinite(variantOverrideBdt) && variantOverrideBdt > 0) {
          unitPriceBdt = variantOverrideBdt;
        }
      }

      const unitPricePaisa = assertNonNegativePaisa(bdtToPaisa(unitPriceBdt), 'unitPricePaisa');
      const lineTotalPaisa = multiplyUnitPricePaisa(unitPricePaisa, rawItem.quantity);

      items.push({
        productId: product.id,
        ...(rawItem.variantId ? { variantId: rawItem.variantId } : {}),
        ...(variantLabel ? { variantLabel } : {}),
        sku: product.sku,
        name: product.name,
        quantity: rawItem.quantity,
        unitPricePaisa,
        lineTotalPaisa,
      });
    }

    const subtotalPaisa = assertNonNegativePaisa(
      items.reduce((sum, it) => sum + it.lineTotalPaisa, 0),
      'subtotalPaisa'
    );

    let discountPaisa = 0;
    let appliedCouponCode: string | undefined;
    if (req.couponCode) {
      const code = req.couponCode.trim().toUpperCase();
      const coupon = await this.provider.getCouponByCode(code);
      if (!coupon || !coupon.isActive) {
        throw new ValidationError(`Coupon code "${code}" is invalid or inactive.`);
      }
      if (coupon.expiresAt) {
        const expMs = Date.parse(coupon.expiresAt);
        if (Number.isFinite(expMs) && Date.parse(nowIso) > expMs) {
          throw new ValidationError(`Coupon code "${code}" has expired.`);
        }
      }
      if (
        typeof coupon.usageLimit === 'number' &&
        coupon.usageLimit >= 0 &&
        this.provider.getCouponUsageCount
      ) {
        const usedCount = await this.provider.getCouponUsageCount(code);
        if (!Number.isFinite(usedCount) || usedCount >= coupon.usageLimit) {
          throw new ValidationError(`Coupon code "${code}" has reached its usage limit.`);
        }
      }
      const minSubtotalPaisa = bdtToPaisa(Math.max(0, Number(coupon.minSubtotal || 0)));
      if (subtotalPaisa < minSubtotalPaisa) {
        throw new ValidationError(`Coupon "${code}" does not meet the minimum order subtotal.`);
      }
      if (coupon.type === 'percent') {
        discountPaisa = computePercentDiscountPaisa(
          subtotalPaisa,
          coupon.value,
          typeof coupon.maxDiscount === 'number' ? bdtToPaisa(coupon.maxDiscount) : undefined
        );
      } else {
        discountPaisa = Math.min(subtotalPaisa, bdtToPaisa(Math.max(0, coupon.value)));
      }
      appliedCouponCode = coupon.code.toUpperCase();
    }

    const deliveryConfig = (await this.provider.getDeliveryConfig()) || DEFAULT_DELIVERY_CHARGE_CONFIG;
    const { customerDeliveryChargePaisa, freeDeliveryApplied } = calculateDeliveryChargePaisa({
      subtotalPaisa,
      zone: req.deliveryZone,
      config: deliveryConfig,
    });

    const totalPaisa = assertNonNegativePaisa(
      Math.max(0, subtotalPaisa - discountPaisa + customerDeliveryChargePaisa),
      'totalPaisa'
    );

    return {
      currency: 'BDT',
      items,
      subtotalPaisa,
      discountPaisa,
      ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
      deliveryChargePaisa: customerDeliveryChargePaisa,
      totalPaisa,
      // Fixed business rule: Customer pays zero at order placement; full total payable on delivery (COD).
      amountDueNowPaisa: 0,
      codPayableOnDeliveryPaisa: totalPaisa,
      deliveryZone: req.deliveryZone,
      freeDeliveryApplied,
      calculatedAt: nowIso,
      version: 1,
    };
  }
}
