/**
 * Exact integer money helpers for BazarMart BD.
 *
 * Convention (NEVER mix taka and paisa silently):
 *   - All trusted pricing, delivery, COD, and financial snapshot calculations
 *     operate strictly in integer `paisa` (1 BDT = 100 paisa).
 *   - Use explicit `bdtToPaisa()` and `paisaToBdt()` conversion boundaries.
 */

export const PAISA_PER_BDT = 100;

export function assertIntegerPaisa(value: number, label = 'amountPaisa'): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isSafeInteger(value)) {
    throw new Error(`Invalid exact money value for ${label}: expected a safe integer in paisa.`);
  }
  return value;
}

export function assertNonNegativePaisa(value: number, label = 'amountPaisa'): number {
  const safe = assertIntegerPaisa(value, label);
  if (safe < 0) {
    throw new Error(`Invalid money value for ${label}: cannot be negative.`);
  }
  return safe;
}

export function bdtToPaisa(bdt: number): number {
  if (typeof bdt !== 'number' || !Number.isFinite(bdt)) {
    throw new Error('Invalid BDT amount: expected a finite number.');
  }
  return Math.round(bdt * PAISA_PER_BDT);
}

export function paisaToBdt(paisa: number): number {
  const safe = assertIntegerPaisa(paisa, 'paisa');
  return safe / PAISA_PER_BDT;
}

export function paisaToBdtWhole(paisa: number): number {
  const safe = assertIntegerPaisa(paisa, 'paisa');
  return Math.round(safe / PAISA_PER_BDT);
}

export function formatPaisaAsBDT(paisa: number, showPoisha = false): string {
  const safe = assertIntegerPaisa(paisa, 'paisa');
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (!showPoisha && abs % PAISA_PER_BDT === 0) {
    return `${sign}৳${(abs / PAISA_PER_BDT).toLocaleString('en-BD')}`;
  }
  const bdt = abs / PAISA_PER_BDT;
  return `${sign}৳${bdt.toLocaleString('en-BD', {
    minimumFractionDigits: showPoisha ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function multiplyUnitPricePaisa(unitPricePaisa: number, quantity: number): number {
  const unit = assertNonNegativePaisa(unitPricePaisa, 'unitPricePaisa');
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 10_000) {
    throw new Error('Invalid quantity for money multiplication.');
  }
  return assertNonNegativePaisa(unit * quantity, 'lineTotalPaisa');
}

/**
 * Compute integer-paisa percentage discount using half-up rounding,
 * capped by optional `maxDiscountPaisa` and never exceeding `subtotalPaisa`.
 */
export function computePercentDiscountPaisa(
  subtotalPaisa: number,
  percent: number,
  maxDiscountPaisa?: number
): number {
  const sub = assertNonNegativePaisa(subtotalPaisa, 'subtotalPaisa');
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
    throw new Error('Discount percentage must be between 0 and 100.');
  }
  // Multiply using basis points to minimize float rounding error
  const basisPoints = Math.round(percent * 100);
  let discount = Math.floor((sub * basisPoints + 5000) / 10000);
  if (typeof maxDiscountPaisa === 'number') {
    discount = Math.min(discount, assertNonNegativePaisa(maxDiscountPaisa, 'maxDiscountPaisa'));
  }
  return Math.min(discount, sub);
}
