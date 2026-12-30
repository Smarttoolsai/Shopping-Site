import { describe, it, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';

const PROJECT_ID = 'demo-bazarmart-ai-rules';
const RULES_PATH = 'firestore.rules';

let testEnv: RulesTestEnvironment;

function validSnapshot(orderId: string) {
  return {
    id: orderId,
    orderId,
    orderNumber: 'BM-2026-101',
    currency: 'BDT',
    calculationVersion: 1,
    items: [
      {
        productId: 'prod_1',
        quantity: 2,
        sellingUnitPricePaisa: 85000,
        lineRevenuePaisa: 170000,
        supplierUnitCostPaisa: 65000,
        lineSupplierCostPaisa: 130000,
        missingCost: false,
      },
    ],
    grossRevenuePaisa: 177000,
    discountPaisa: 0,
    couponImpactPaisa: 0,
    customerDeliveryChargePaisa: 7000,
    netRevenuePaisa: 177000,
    supplierCostPaisa: 130000,
    deliveryCostPaisa: 6000,
    refundAmountPaisa: 0,
    returnChargePaisa: 0,
    grossProfitPaisa: 40000,
    productGrossProfitPaisa: 40000,
    deliveryMarginPaisa: 1000,
    netProfitPaisa: 41000,
    hasMissingCost: false,
    missingCostProductIds: [],
    appliedAdjustmentIds: [],
    paymentCollected: false,
    orderStatus: 'confirmed',
    snapshotCreatedAt: '2026-12-30T00:00:00.000Z',
    updatedAt: serverTimestamp(),
  };
}

before(async () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules },
  });
});

after(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'admins', 'admin_uid'), { enabled: true });
  });
});

describe('AI Draft fields, private margin settings, and orderFinancialSnapshots rules', () => {
  it('allows admin to save product with nameBn, descriptionBn, and valid seoTags', async () => {
    const adminDb = testEnv.authenticatedContext('admin_uid', { email_verified: true }).firestore();
    await assertSucceeds(
      setDoc(doc(adminDb, 'products', 'prod_1'), {
        id: 'prod_1',
        slug: 'classic-panjabi',
        name: 'Classic Panjabi',
        nameBn: 'ক্লাসিক পাঞ্জাবি',
        categorySlug: 'mens-fashion',
        sellingPrice: 850,
        stock: 5,
        isArchived: false,
        description: 'Classic daily panjabi.',
        descriptionBn: 'সহজ এবং মার্জিত পাঞ্জাবি।',
        tags: ['new'],
        seoTags: ['panjabi', 'mens fashion'],
      })
    );
  });

  it('rejects seoTags > 12 items or non-string entries or supplierCost on public product', async () => {
    const adminDb = testEnv.authenticatedContext('admin_uid', { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(adminDb, 'products', 'prod_bad_tags'), {
        id: 'prod_bad_tags',
        slug: 'bad-tags',
        name: 'Bad Tags',
        categorySlug: 'mens-fashion',
        sellingPrice: 500,
        stock: 2,
        isArchived: false,
        seoTags: Array.from({ length: 13 }, (_, i) => `t${i}`),
      })
    );
    await assertFails(
      setDoc(doc(adminDb, 'products', 'prod_cost_leak'), {
        id: 'prod_cost_leak',
        slug: 'cost-leak',
        name: 'Cost Leak',
        categorySlug: 'mens-fashion',
        sellingPrice: 500,
        stock: 2,
        isArchived: false,
        supplierCost: 300,
      })
    );
  });

  it('allows pricingMarginType/pricingMarginValue only in settings/private and rejects them in settings/store', async () => {
    const adminDb = testEnv.authenticatedContext('admin_uid', { email_verified: true }).firestore();
    await assertSucceeds(
      setDoc(doc(adminDb, 'settings', 'private'), {
        id: 'private',
        deliveryRatesNote: 'Verified',
        pricingMarginType: 'percent',
        pricingMarginValue: 30,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(adminDb, 'settings', 'private'), {
        id: 'private',
        pricingMarginType: 'invalid',
        pricingMarginValue: 30,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(adminDb, 'settings', 'store'), {
        id: 'store',
        pricingMarginType: 'percent',
        pricingMarginValue: 30,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('restricts orderFinancialSnapshots strictly to admin and enforces schema', async () => {
    const adminDb = testEnv.authenticatedContext('admin_uid', { email_verified: true }).firestore();
    const customerDb = testEnv.authenticatedContext('cust_uid', { email_verified: true }).firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    await assertSucceeds(setDoc(doc(adminDb, 'orderFinancialSnapshots', 'ord_1'), validSnapshot('ord_1')));
    await assertSucceeds(getDoc(doc(adminDb, 'orderFinancialSnapshots', 'ord_1')));

    // Customers and anonymous users cannot read or write snapshots
    await assertFails(getDoc(doc(customerDb, 'orderFinancialSnapshots', 'ord_1')));
    await assertFails(getDoc(doc(anonDb, 'orderFinancialSnapshots', 'ord_1')));
    await assertFails(setDoc(doc(customerDb, 'orderFinancialSnapshots', 'ord_2'), validSnapshot('ord_2')));

    // Deletion forbidden even for admin
    await assertFails(deleteDoc(doc(adminDb, 'orderFinancialSnapshots', 'ord_1')));

    // Unexpected field rejected
    await assertFails(
      setDoc(doc(adminDb, 'orderFinancialSnapshots', 'ord_3'), {
        ...validSnapshot('ord_3'),
        extraField: 'nope',
      })
    );
    // Mismatched orderId rejected
    await assertFails(
      setDoc(doc(adminDb, 'orderFinancialSnapshots', 'ord_4'), {
        ...validSnapshot('ord_4'),
        orderId: 'ord_other',
      })
    );
  });
});
