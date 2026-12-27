/**
 * Real Firebase Firestore Emulator Security Rules Test Suite (BazarMart BD)
 *
 * Evaluates candidate rules (`PROPOSED_receipts_firestore.rules`) against a local
 * Firestore Emulator using an isolated test project (`demo-bazarmart-bd`).
 * NEVER touches production Firebase projects, databases, or customer data.
 *
 * Run locally (requires Java 11+ / recommended Java 21) or in GitHub Actions CI:
 *   npm run test:emulator
 */
import test, { after, before, beforeEach } from 'node:test';
import fs from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const PROJECT_ID = 'demo-bazarmart-bd';
const CANDIDATE_RULES = fs.readFileSync('PROPOSED_receipts_firestore.rules', 'utf8');

const serverTimestamp = () => firebase.firestore.FieldValue.serverTimestamp();
const fixedTimestamp = () => firebase.firestore.Timestamp.fromDate(new Date('2026-12-20T10:00:00.000Z'));

let testEnv: RulesTestEnvironment;

const VALID_ISSUER = {
  brandName: 'BazarMart BD',
  tagline: 'Smart Online Shopping in Bangladesh',
  address: 'House 12, Tejgaon, Dhaka-1208',
  phoneDisplay: '+880 1700-000000',
  whatsappDisplay: '+880 1700-000000',
  emailDisplay: 'support@bazarmartbd.com',
  website: 'https://bazarmartbd.com',
  logoPath: 'https://bazarmartbd.com/logo.png',
};

const VALID_ADDRESS = {
  division: 'Dhaka',
  district: 'Dhaka',
  upazila: 'Tejgaon',
  fullAddress: 'House 12, Road 4, Tejgaon Industrial Area',
  instructions: 'Call before delivery',
};

const VALID_ORDER_ITEM = {
  productId: 'prod_1',
  sku: 'BM-SKU-001',
  name: 'Wireless Earbuds Pro',
  variantLabel: 'Black',
  quantity: 2,
  unitPrice: 1200,
  lineTotal: 2400,
  imageUrl: 'https://bazarmartbd.com/images/earbuds.jpg',
};

const VALID_RECEIPT_ITEM = {
  productId: 'prod_1',
  sku: 'BM-SKU-001',
  name: 'Wireless Earbuds Pro',
  variantLabel: 'Black',
  quantity: 2,
  unitPrice: 1200,
  lineTotal: 2400,
};

function makeOrderDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ord_test_001',
    orderNumber: 'BM-2026-0001',
    ownerId: 'custA',
    customerId: 'custA',
    customerName: 'Customer A',
    mobile: '01711111111',
    email: 'custa@example.com',
    address: VALID_ADDRESS,
    items: [VALID_ORDER_ITEM],
    subtotal: 2400,
    discountAmount: 200,
    deliveryCharge: 80,
    deliveryZone: 'inside-dhaka',
    total: 2280,
    estimatedSubtotal: 2400,
    estimatedDiscountAmount: 200,
    estimatedDeliveryCharge: 80,
    estimatedTotal: 2280,
    couponCode: 'SAVE200',
    pricingVerified: false,
    paymentMethod: 'COD',
    paymentStatus: 'unpaid_cod_pending',
    status: 'pending_manual_review',
    supplierSyncStatus: 'manual_required',
    stockDeductedManually: false,
    statusHistory: [
      {
        status: 'pending_manual_review',
        timestamp: '2026-12-20T10:00:00.000Z',
        note: 'Order placed by customer.',
        source: 'system',
      },
    ],
    createdAt: fixedTimestamp(),
    updatedAt: fixedTimestamp(),
    ...overrides,
  };
}

function makeConfirmedOrder(overrides: Record<string, unknown> = {}) {
  return makeOrderDoc({
    status: 'Confirmed',
    pricingVerified: true,
    verifiedSubtotal: 2400,
    verifiedDiscountAmount: 200,
    verifiedDeliveryCharge: 80,
    verifiedTotal: 2280,
    verifiedBy: 'adminEnabled',
    verifiedAt: '2026-12-20T10:05:00.000Z',
    paymentStatus: 'verified_cod',
    statusHistory: [
      {
        status: 'pending_manual_review',
        timestamp: '2026-12-20T10:00:00.000Z',
        note: 'Order placed.',
        source: 'system',
      },
      {
        status: 'Confirmed',
        timestamp: '2026-12-20T10:05:00.000Z',
        note: 'Verified and confirmed.',
        source: 'admin',
      },
    ],
    ...overrides,
  });
}

function makeValidConfirmationReceipt(overrides: Record<string, unknown> = {}) {
  return {
    id: 'rcpt_ord_test_001_confirmation',
    receiptNumber: 'BM-CFM-2026-0001',
    orderId: 'ord_test_001',
    orderNumber: 'BM-2026-0001',
    ownerId: 'custA',
    stage: 'confirmation',
    language: 'bn',
    issuer: VALID_ISSUER,
    customerName: 'Customer A',
    customerMobile: '01711111111',
    customerEmail: 'custa@example.com',
    deliveryAddress: VALID_ADDRESS,
    deliveryZone: 'inside-dhaka',
    items: [VALID_RECEIPT_ITEM],
    subtotal: 2400,
    couponCode: 'SAVE200',
    discountAmount: 200,
    deliveryCharge: 80,
    total: 2280,
    paymentMethod: 'COD',
    paymentStatus: 'verified_cod',
    orderStatus: 'Confirmed',
    pricingVerified: true,
    orderDate: '2026-12-20T10:00:00.000Z',
    confirmedAt: '2026-12-20T10:05:00.000Z',
    issuedAt: '2026-12-20T10:05:00.000Z',
    version: 1,
    createdAt: serverTimestamp(),
    ...overrides,
  };
}

function ctxGuest() {
  return testEnv.unauthenticatedContext().firestore();
}

function ctxUnverifiedCustomer() {
  return testEnv
    .authenticatedContext('custUnverified', {
      email: 'unverified@example.com',
      email_verified: false,
    })
    .firestore();
}

function ctxCustA() {
  return testEnv
    .authenticatedContext('custA', {
      email: 'custa@example.com',
      email_verified: true,
    })
    .firestore();
}

function ctxCustB() {
  return testEnv
    .authenticatedContext('custB', {
      email: 'custb@example.com',
      email_verified: true,
    })
    .firestore();
}

function ctxAdminEnabled() {
  return testEnv
    .authenticatedContext('adminEnabled', {
      email: 'admin@bazarmartbd.com',
      email_verified: true,
    })
    .firestore();
}

function ctxAdminDisabled() {
  return testEnv
    .authenticatedContext('adminDisabled', {
      email: 'disabled@bazarmartbd.com',
      email_verified: true,
    })
    .firestore();
}

function ctxAdminUnverified() {
  return testEnv
    .authenticatedContext('adminUnverified', {
      email: 'unverified-admin@bazarmartbd.com',
      email_verified: false,
    })
    .firestore();
}

async function seedFixtures() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('admins/adminEnabled').set({ enabled: true, email: 'admin@bazarmartbd.com' });
    await db.doc('admins/adminDisabled').set({ enabled: false, email: 'disabled@bazarmartbd.com' });
    await db.doc('admins/adminUnverified').set({ enabled: true, email: 'unverified-admin@bazarmartbd.com' });

    await db.doc('users/custA').set({
      uid: 'custA',
      displayName: 'Customer A',
      email: 'custa@example.com',
      mobile: '01711111111',
      preferredLanguage: 'bn',
      createdAt: fixedTimestamp(),
      updatedAt: fixedTimestamp(),
    });
    await db.doc('users/custA/addresses/addr_a1').set({
      id: 'addr_a1',
      ownerId: 'custA',
      label: 'Home',
      recipientName: 'Customer A',
      mobile: '01711111111',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Tejgaon',
      fullAddress: 'House 12, Road 4, Tejgaon',
      createdAt: fixedTimestamp(),
    });
    await db.doc('users/custB').set({
      uid: 'custB',
      displayName: 'Customer B',
      email: 'custb@example.com',
      mobile: '01822222222',
      preferredLanguage: 'en',
      createdAt: fixedTimestamp(),
      updatedAt: fixedTimestamp(),
    });

    await db.doc('products/prod_live').set({
      id: 'prod_live',
      slug: 'wireless-earbuds-pro',
      name: 'Wireless Earbuds Pro',
      price: 1200,
      stock: 15,
      isArchived: false,
      images: [{ url: 'https://bazarmartbd.com/img/earbuds.jpg', alt: 'Earbuds' }],
    });
    await db.doc('products/prod_archived').set({
      id: 'prod_archived',
      slug: 'archived-item',
      name: 'Archived Item',
      price: 500,
      stock: 0,
      isArchived: true,
      images: [],
    });
    await db.doc('productCosts/prod_live').set({
      productId: 'prod_live',
      supplierCost: 700,
    });
    await db.doc('categories/cat_live').set({ id: 'cat_live', name: 'Electronics', isArchived: false });
    await db.doc('categories/cat_arch').set({ id: 'cat_arch', name: 'Old', isArchived: true });
    await db.doc('coupons/cpn_public').set({ id: 'cpn_public', code: 'SAVE200', isActive: true, publicOnHomepage: true });
    await db.doc('coupons/cpn_hidden').set({ id: 'cpn_hidden', code: 'VIP500', isActive: true, publicOnHomepage: false });
    await db.doc('couponLookups/SAVE200').set({ code: 'SAVE200', type: 'fixed', value: 200, isActive: true });
    await db.doc('blogPosts/post_pub').set({ id: 'post_pub', title: 'Published', published: true });
    await db.doc('blogPosts/post_draft').set({ id: 'post_draft', title: 'Draft', published: false });
    await db.doc('settings/store').set({ id: 'store', storeName: 'BazarMart BD' });
    await db.doc('settings/private').set({ id: 'private', deliveryRatesNote: 'Internal carrier rates' });
  });
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: CANDIDATE_RULES,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seedFixtures();
});

after(async () => {
  await testEnv.cleanup();
});

test('Global default-deny blocks unknown collections for everyone including enabled admin', async () => {
  await assertFails(ctxGuest().doc('unknownCollection/doc1').get());
  await assertFails(ctxCustA().doc('unknownCollection/doc1').get());
  await assertFails(ctxAdminEnabled().doc('unknownCollection/doc1').get());
  await assertFails(ctxAdminEnabled().doc('unknownCollection/doc1').set({ foo: 'bar' }));
});

test('Admin allowlist allows self-get only and blocks client list/write', async () => {
  await assertSucceeds(ctxAdminEnabled().doc('admins/adminEnabled').get());
  await assertFails(ctxCustA().doc('admins/adminEnabled').get());
  await assertFails(ctxAdminEnabled().collection('admins').get());
  await assertFails(ctxAdminEnabled().doc('admins/newAdmin').set({ enabled: true }));
});

test('Disabled or unverified admins cannot perform privileged operations', async () => {
  await assertFails(ctxAdminDisabled().doc('productCosts/prod_live').get());
  await assertFails(ctxAdminUnverified().doc('productCosts/prod_live').get());
  await assertFails(ctxAdminDisabled().collection('users').get());
  await assertFails(ctxAdminUnverified().collection('orders').get());
  await assertSucceeds(ctxAdminEnabled().doc('productCosts/prod_live').get());
  await assertSucceeds(ctxAdminEnabled().collection('users').get());
});

test('Customer profile and address isolation prevents cross-customer access', async () => {
  await assertSucceeds(ctxCustA().doc('users/custA').get());
  await assertSucceeds(ctxCustA().doc('users/custA/addresses/addr_a1').get());
  await assertFails(ctxCustB().doc('users/custA').get());
  await assertFails(ctxCustB().doc('users/custA/addresses/addr_a1').get());
  await assertFails(ctxCustB().doc('users/custA').update({ displayName: 'Hacked' }));
  await assertFails(ctxCustB().doc('users/custA/addresses/addr_a1').delete());
  await assertFails(ctxGuest().doc('users/custA').get());
  await assertFails(ctxCustA().collection('users').get());
  await assertFails(ctxUnverifiedCustomer().doc('users/custUnverified').set({
    uid: 'custUnverified',
    displayName: 'Unverified',
    email: 'unverified@example.com',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
});

test('Public catalog, coupons, settings, and blog enforce visibility and admin isolation', async () => {
  await assertSucceeds(ctxGuest().doc('products/prod_live').get());
  await assertFails(ctxGuest().doc('products/prod_archived').get());
  await assertSucceeds(ctxAdminEnabled().doc('products/prod_archived').get());
  await assertFails(ctxGuest().doc('productCosts/prod_live').get());

  await assertSucceeds(ctxGuest().doc('categories/cat_live').get());
  await assertFails(ctxGuest().doc('categories/cat_arch').get());
  await assertSucceeds(ctxGuest().doc('coupons/cpn_public').get());
  await assertFails(ctxGuest().doc('coupons/cpn_hidden').get());
  await assertSucceeds(ctxGuest().doc('couponLookups/SAVE200').get());
  await assertFails(ctxGuest().collection('couponLookups').get());
  await assertSucceeds(ctxGuest().doc('blogPosts/post_pub').get());
  await assertFails(ctxGuest().doc('blogPosts/post_draft').get());
  await assertSucceeds(ctxGuest().doc('settings/store').get());
  await assertFails(ctxGuest().doc('settings/private').get());
  await assertFails(ctxGuest().collection('settings').get());
});

test('Product validation blocks unsafe image URLs across images[1..5]', async () => {
  await assertSucceeds(
    ctxAdminEnabled().doc('products/prod_good_img').set({
      id: 'prod_good_img',
      slug: 'good-img',
      name: 'Good Image Product',
      description: 'desc',
      categorySlug: 'electronics',
      sellingPrice: 100,
      stock: 5,
      isArchived: false,
      images: [
        { url: 'https://bazarmartbd.com/ok1.jpg', alt: 'ok1' },
        { url: 'https://bazarmartbd.com/ok2.jpg', alt: 'ok2' },
      ],
    })
  );

  await assertFails(
    ctxAdminEnabled().doc('products/prod_bad_img').set({
      id: 'prod_bad_img',
      slug: 'bad-img',
      name: 'Bad Image Product',
      description: 'desc',
      categorySlug: 'electronics',
      sellingPrice: 100,
      stock: 5,
      isArchived: false,
      images: [
        { url: 'https://bazarmartbd.com/ok.jpg', alt: 'ok' },
        { url: 'javascript:alert(1)', alt: 'bad' },
      ],
    })
  );
});

test('Customer order creation validates ownership, initial status, arithmetic, and item lineTotal', async () => {
  const validOrder = makeOrderDoc({
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await assertSucceeds(ctxCustA().doc('orders/ord_test_001').set(validOrder));

  // Unverified email denied
  await assertFails(
    ctxUnverifiedCustomer().doc('orders/ord_unv').set(
      makeOrderDoc({
        id: 'ord_unv',
        ownerId: 'custUnverified',
        customerId: 'custUnverified',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  // Forged pricingVerified or Confirmed status denied
  await assertFails(
    ctxCustA().doc('orders/ord_forged').set(
      makeOrderDoc({
        id: 'ord_forged',
        status: 'Confirmed',
        pricingVerified: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  // Tampered arithmetic / discount > subtotal denied
  await assertFails(
    ctxCustA().doc('orders/ord_bad_math').set(
      makeOrderDoc({
        id: 'ord_bad_math',
        discountAmount: 5000,
        estimatedDiscountAmount: 5000,
        total: 0,
        estimatedTotal: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  // Tampered lineTotal denied
  await assertFails(
    ctxCustA().doc('orders/ord_bad_line').set(
      makeOrderDoc({
        id: 'ord_bad_line',
        items: [{ ...VALID_ORDER_ITEM, lineTotal: 1 }],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  // Unexpected extra field denied
  await assertFails(
    ctxCustA().doc('orders/ord_extra_field').set(
      makeOrderDoc({
        id: 'ord_extra_field',
        isAdmin: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  // Invalid couponCode format denied (lowercase / symbols)
  await assertFails(
    ctxCustA().doc('orders/ord_bad_coupon').set(
      makeOrderDoc({
        id: 'ord_bad_coupon',
        couponCode: 'save-200!',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );
});

test('Order isolation blocks cross-customer read/list/update/delete', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc('orders/ord_test_001').set(makeOrderDoc());
  });

  await assertSucceeds(ctxCustA().doc('orders/ord_test_001').get());
  await assertSucceeds(ctxCustA().collection('orders').where('ownerId', '==', 'custA').get());
  await assertFails(ctxCustB().doc('orders/ord_test_001').get());
  await assertFails(ctxCustB().collection('orders').where('ownerId', '==', 'custA').get());
  await assertFails(ctxCustA().doc('orders/ord_test_001').update({ status: 'Cancelled' }));
  await assertFails(ctxCustB().doc('orders/ord_test_001').delete());
});

test('Admin order updates enforce allowed transitions, pricingVerified, arithmetic, and verifiedBy', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc('orders/ord_pending').set(makeOrderDoc({ id: 'ord_pending' }));
    await ctx.firestore().doc('orders/ord_cancelled').set(makeOrderDoc({ id: 'ord_cancelled', status: 'Cancelled' }));
  });

  // Invalid jump: pending_manual_review -> Delivered
  await assertFails(
    ctxAdminEnabled().doc('orders/ord_pending').update({
      status: 'Delivered',
      pricingVerified: true,
      verifiedSubtotal: 2400,
      verifiedDiscountAmount: 200,
      verifiedDeliveryCharge: 80,
      verifiedTotal: 2280,
      verifiedBy: 'adminEnabled',
      updatedAt: serverTimestamp(),
    })
  );

  // Invalid jump: Cancelled -> Delivered
  await assertFails(
    ctxAdminEnabled().doc('orders/ord_cancelled').update({
      status: 'Delivered',
      pricingVerified: true,
      verifiedSubtotal: 2400,
      verifiedDiscountAmount: 200,
      verifiedDeliveryCharge: 80,
      verifiedTotal: 2280,
      verifiedBy: 'adminEnabled',
      updatedAt: serverTimestamp(),
    })
  );

  // Confirmed without pricingVerified denied
  await assertFails(
    ctxAdminEnabled().doc('orders/ord_pending').update({
      status: 'Confirmed',
      pricingVerified: false,
      updatedAt: serverTimestamp(),
    })
  );

  // Spoofed verifiedBy denied
  await assertFails(
    ctxAdminEnabled().doc('orders/ord_pending').update({
      status: 'Confirmed',
      pricingVerified: true,
      verifiedSubtotal: 2400,
      verifiedDiscountAmount: 200,
      verifiedDeliveryCharge: 80,
      verifiedTotal: 2280,
      verifiedBy: 'someoneElse',
      updatedAt: serverTimestamp(),
    })
  );

  // Arithmetic mismatch denied
  await assertFails(
    ctxAdminEnabled().doc('orders/ord_pending').update({
      status: 'Confirmed',
      pricingVerified: true,
      verifiedSubtotal: 2400,
      verifiedDiscountAmount: 200,
      verifiedDeliveryCharge: 80,
      verifiedTotal: 999,
      total: 999,
      verifiedBy: 'adminEnabled',
      updatedAt: serverTimestamp(),
    })
  );

  // Valid confirmation succeeds
  await assertSucceeds(
    ctxAdminEnabled().doc('orders/ord_pending').update({
      status: 'Confirmed',
      pricingVerified: true,
      paymentStatus: 'verified_cod',
      verifiedSubtotal: 2400,
      verifiedDiscountAmount: 200,
      verifiedDeliveryCharge: 80,
      verifiedTotal: 2280,
      verifiedBy: 'adminEnabled',
      updatedAt: serverTimestamp(),
    })
  );
});

test('Receipts enforce admin-only create, cross-document order match, owner-only read, and immutability', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc('orders/ord_test_001').set(makeConfirmedOrder());
  });

  // Non-admin / disabled admin cannot create receipt
  await assertFails(
    ctxCustA().doc('receipts/rcpt_ord_test_001_confirmation').set(makeValidConfirmationReceipt())
  );
  await assertFails(
    ctxAdminDisabled().doc('receipts/rcpt_ord_test_001_confirmation').set(makeValidConfirmationReceipt())
  );

  // Tampered total or mobile or item mismatch against live order denied
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .set(makeValidConfirmationReceipt({ total: 100 }))
  );
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .set(makeValidConfirmationReceipt({ customerMobile: '01999999999' }))
  );
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .set(makeValidConfirmationReceipt({ items: [{ ...VALID_RECEIPT_ITEM, name: 'Tampered Name' }] }))
  );

  // Stage / prefix / timestamp guards
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_delivery')
      .set(
        makeValidConfirmationReceipt({
          id: 'rcpt_ord_test_001_delivery',
          receiptNumber: 'BM-DLV-2026-0001',
          stage: 'delivery',
          orderStatus: 'Confirmed',
          deliveredAt: '2026-12-20T12:00:00.000Z',
        })
      )
  );
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .set(makeValidConfirmationReceipt({ deliveredAt: '2026-12-20T12:00:00.000Z' }))
  );
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .set(makeValidConfirmationReceipt({ receiptNumber: 'BM-DLV-2026-0001' }))
  );

  // Valid confirmation receipt creation succeeds for enabled admin
  await assertSucceeds(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .set(makeValidConfirmationReceipt())
  );

  // Duplicate overwrite / update / delete strictly forbidden (immutable)
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .set(makeValidConfirmationReceipt())
  );
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .update({ total: 1 })
  );
  await assertFails(
    ctxAdminEnabled()
      .doc('receipts/rcpt_ord_test_001_confirmation')
      .delete()
  );

  // Customer A can read own receipt; Customer B & guest cannot
  await assertSucceeds(ctxCustA().doc('receipts/rcpt_ord_test_001_confirmation').get());
  await assertSucceeds(
    ctxCustA().collection('receipts').where('ownerId', '==', 'custA').where('orderId', '==', 'ord_test_001').get()
  );
  await assertFails(ctxCustB().doc('receipts/rcpt_ord_test_001_confirmation').get());
  await assertFails(ctxGuest().doc('receipts/rcpt_ord_test_001_confirmation').get());
});

test('Contact submissions allow public create-only and admin-only read/delete', async () => {
  const submission = {
    id: 'cnt_001',
    name: 'Visitor One',
    email: 'visitor@example.com',
    mobile: '01700000000',
    subject: 'Delivery inquiry',
    message: 'How long does delivery take to Chattogram?',
    createdAt: serverTimestamp(),
  };
  await assertSucceeds(ctxGuest().doc('contactSubmissions/cnt_001').set(submission));
  await assertFails(ctxGuest().doc('contactSubmissions/cnt_001').get());
  await assertFails(ctxCustA().doc('contactSubmissions/cnt_001').get());
  await assertSucceeds(ctxAdminEnabled().doc('contactSubmissions/cnt_001').get());
  await assertSucceeds(ctxAdminEnabled().doc('contactSubmissions/cnt_001').delete());
});

test('Coupons and couponLookups reject percent values above 100', async () => {
  await assertFails(
    ctxAdminEnabled().doc('coupons/cpn_bad_pct').set({
      id: 'cpn_bad_pct',
      code: 'BADPCT',
      type: 'percent',
      value: 101,
      minSubtotal: 0,
      isActive: true,
      publicOnHomepage: true,
    })
  );
  await assertFails(
    ctxAdminEnabled().doc('couponLookups/BADPCT').set({
      id: 'BADPCT',
      code: 'BADPCT',
      type: 'percent',
      value: 101,
      minSubtotal: 0,
      isActive: true,
    })
  );
  await assertSucceeds(
    ctxAdminEnabled().doc('coupons/cpn_good_pct').set({
      id: 'cpn_good_pct',
      code: 'GOODPCT',
      type: 'percent',
      value: 100,
      minSubtotal: 0,
      isActive: true,
      publicOnHomepage: true,
    })
  );
  await assertSucceeds(
    ctxAdminEnabled().doc('couponLookups/GOODPCT').set({
      id: 'GOODPCT',
      code: 'GOODPCT',
      type: 'percent',
      value: 100,
      minSubtotal: 0,
      isActive: true,
    })
  );
});

test('Customer profile updates protect immutable uid/createdAt and enforce HTTPS photoURL', async () => {
  await assertFails(
    ctxCustA().doc('users/custA').update({
      uid: 'custB',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    ctxCustA().doc('users/custA').update({
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    ctxCustA().doc('users/custA').update({
      photoURL: 'http://insecure.example/avatar.png',
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    ctxCustA().doc('users/custA').update({
      displayName: 'Customer A Updated',
      photoURL: 'https://example.com/avatar.png',
      updatedAt: serverTimestamp(),
    })
  );
});

