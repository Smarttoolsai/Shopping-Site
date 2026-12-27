import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  collection,
  getDocs,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-bazarmart-bd';
const RULES_PATH = 'PROPOSED_commerce_batch01_firestore.rules';

let testEnv: RulesTestEnvironment;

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
    await setDoc(doc(db, 'admins', 'google_admin'), { enabled: true });
    await setDoc(doc(db, 'admins', 'manual_admin'), { enabled: true });
    await setDoc(doc(db, 'admins', 'disabled_admin'), { enabled: false });
    await setDoc(doc(db, 'admins', 'string_admin'), { enabled: 'true' });

    await setDoc(doc(db, 'orders', 'ord_alice'), {
      id: 'ord_alice',
      orderNumber: 'BM-2026-A1',
      ownerId: 'alice',
      customerId: 'alice',
      customerName: 'Alice',
      mobile: '01712345678',
      address: { division: 'Dhaka', district: 'Dhaka', upazila: 'Mirpur', fullAddress: 'Road 1, Mirpur' },
      items: [{ productId: 'p1', sku: 'S1', name: 'Item', quantity: 1, unitPrice: 500, lineTotal: 500, imageUrl: '' }],
      subtotal: 500,
      discountAmount: 0,
      deliveryCharge: 70,
      deliveryZone: 'inside-dhaka',
      total: 570,
      pricingVerified: false,
      paymentMethod: 'COD',
      paymentStatus: 'unpaid_cod_pending',
      status: 'pending_manual_review',
      supplierSyncStatus: 'manual_required',
      stockDeductedManually: false,
    });

    await setDoc(doc(db, 'orderFinancialSnapshots', 'ord_alice'), {
      id: 'fin_ord_alice',
      orderId: 'ord_alice',
      grossRevenuePaisa: 57000,
      netRevenuePaisa: 57000,
      hasMissingCost: false,
    });

    await setDoc(doc(db, 'orderEvents', 'evt_customer'), {
      id: 'evt_customer',
      orderId: 'ord_alice',
      category: 'status',
      visibility: 'customer',
      actorType: 'customer',
      eventKey: 'placed',
      message: 'Order placed',
    });

    await setDoc(doc(db, 'orderEvents', 'evt_internal'), {
      id: 'evt_internal',
      orderId: 'ord_alice',
      category: 'fulfillment',
      visibility: 'admin_only',
      actorType: 'system',
      eventKey: 'internal_cost',
      message: 'Private supplier cost info',
    });

    await setDoc(doc(db, 'inventoryMovements', 'mov_1'), {
      id: 'mov_1',
      productId: 'p1',
      type: 'manual_adjustment',
      deltaQty: 5,
    });

    await setDoc(doc(db, 'stockReservations', 'res_1'), {
      id: 'res_1',
      orderId: 'ord_alice',
      status: 'active',
    });

    await setDoc(doc(db, 'idempotencyRecords', 'idem_1'), {
      key: 'idem_1',
      scope: 'order',
    });
  });
});

describe('PROPOSED_commerce_batch01_firestore.rules — Emulator Security Tests', () => {
  it('allows both enabled Google admin and enabled UNVERIFIED manual password admin on /suppliers and blocks secrets', async () => {
    const googleDb = testEnv.authenticatedContext('google_admin', { email_verified: true }).firestore();
    const manualDb = testEnv.authenticatedContext('manual_admin', { email_verified: false }).firestore();
    const validSupplier = {
      id: 'dropbazarbd',
      name: 'DropbazarBD',
      adapterKey: 'dropbazarbd',
      active: false,
      fulfillmentMode: 'api_pending',
      connectionState: 'pending_backend_api',
      supportsCod: true,
      updatedBy: 'manual_admin',
      updatedAt: serverTimestamp(),
    };

    await assertSucceeds(setDoc(doc(manualDb, 'suppliers', 'dropbazarbd'), validSupplier));
    await assertSucceeds(getDoc(doc(googleDb, 'suppliers', 'dropbazarbd')));

    // Secret field must be rejected even for admins
    await assertFails(
      setDoc(doc(googleDb, 'suppliers', 'dropbazarbd'), {
        ...validSupplier,
        apiSecret: 'must-fail',
      })
    );
    // Built-in suppliers cannot be deleted
    await assertFails(deleteDoc(doc(googleDb, 'suppliers', 'dropbazarbd')));
  });

  it('denies /suppliers and /productSupplierMappings to guests, verified customers, unverified users, disabled/string admins', async () => {
    const actors = [
      testEnv.unauthenticatedContext().firestore(),
      testEnv.authenticatedContext('alice', { email_verified: true }).firestore(),
      testEnv.authenticatedContext('bob', { email_verified: false }).firestore(),
      testEnv.authenticatedContext('disabled_admin', { email_verified: true }).firestore(),
      testEnv.authenticatedContext('string_admin', { email_verified: true }).firestore(),
    ];
    for (const db of actors) {
      await assertFails(getDocs(collection(db, 'suppliers')));
      await assertFails(getDocs(collection(db, 'productSupplierMappings')));
      await assertFails(
        setDoc(doc(db, 'suppliers', 'custom_sup'), {
          id: 'custom_sup',
          name: 'Hacker Sup',
          adapterKey: 'custom_sup',
          active: true,
          fulfillmentMode: 'manual',
          connectionState: 'manual_ready',
          supportsCod: true,
        })
      );
    }
  });

  it('enforces /productSupplierMappings autoSync flags false and rejects secrets', async () => {
    const adminDb = testEnv.authenticatedContext('manual_admin', { email_verified: false }).firestore();
    await assertSucceeds(
      setDoc(doc(adminDb, 'productSupplierMappings', 'prod_1'), {
        localProductId: 'prod_1',
        primarySupplierId: 'shopemart',
        supplierCostPaisa: 50000,
        supplierActive: true,
        autoSyncStock: false,
        autoSyncPrice: false,
        syncStatus: 'pending_api',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(adminDb, 'productSupplierMappings', 'prod_2'), {
        localProductId: 'prod_2',
        primarySupplierId: 'shopemart',
        supplierCostPaisa: 50000,
        supplierActive: true,
        autoSyncStock: true,
        autoSyncPrice: false,
        syncStatus: 'pending_api',
      })
    );
    await assertFails(
      setDoc(doc(adminDb, 'productSupplierMappings', 'prod_3'), {
        localProductId: 'prod_3',
        primarySupplierId: 'shopemart',
        supplierCostPaisa: 50000,
        supplierActive: true,
        autoSyncStock: false,
        autoSyncPrice: false,
        syncStatus: 'pending_api',
        apiKey: 'blocked',
      })
    );
  });

  it('enforces /inventory math and blocks client writes to server-managed collections', async () => {
    const adminDb = testEnv.authenticatedContext('google_admin', { email_verified: true }).firestore();
    const custDb = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();

    await assertSucceeds(
      setDoc(doc(adminDb, 'inventory', 'prod_1'), {
        productId: 'prod_1',
        onHandQty: 10,
        reservedQty: 3,
        availableQty: 7,
        lowStockThreshold: 5,
        availability: 'in_stock',
        updatedAt: serverTimestamp(),
      })
    );
    // Bad math denied
    await assertFails(
      setDoc(doc(adminDb, 'inventory', 'prod_1'), {
        productId: 'prod_1',
        onHandQty: 10,
        reservedQty: 3,
        availableQty: 99,
        lowStockThreshold: 5,
        availability: 'in_stock',
      })
    );
    // Delete denied
    await assertFails(deleteDoc(doc(adminDb, 'inventory', 'prod_1')));

    // Server-managed collections: even admins cannot write directly
    await assertFails(setDoc(doc(adminDb, 'inventoryMovements', 'mov_x'), { id: 'mov_x' }));
    await assertFails(setDoc(doc(adminDb, 'stockReservations', 'res_x'), { id: 'res_x' }));
    await assertFails(setDoc(doc(adminDb, 'orderFinancialSnapshots', 'ord_alice'), { id: 'tampered' }));
    await assertFails(getDoc(doc(custDb, 'orderFinancialSnapshots', 'ord_alice')));
    await assertSucceeds(getDoc(doc(adminDb, 'orderFinancialSnapshots', 'ord_alice')));

    // Idempotency records: nobody (even admin) can read/write directly
    await assertFails(getDoc(doc(adminDb, 'idempotencyRecords', 'idem_1')));
    await assertFails(setDoc(doc(adminDb, 'idempotencyRecords', 'idem_2'), { key: 'idem_2' }));
  });

  it('isolates /orderEvents so customers only read customer-visible events on their own verified order', async () => {
    const aliceDb = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
    const bobDb = testEnv.authenticatedContext('bob', { email_verified: true }).firestore();
    const unverifiedAliceDb = testEnv.authenticatedContext('alice', { email_verified: false }).firestore();
    const adminDb = testEnv.authenticatedContext('manual_admin', { email_verified: false }).firestore();

    await assertSucceeds(getDoc(doc(aliceDb, 'orderEvents', 'evt_customer')));
    await assertFails(getDoc(doc(aliceDb, 'orderEvents', 'evt_internal')));
    await assertFails(getDoc(doc(bobDb, 'orderEvents', 'evt_customer')));
    await assertFails(getDoc(doc(unverifiedAliceDb, 'orderEvents', 'evt_customer')));
    await assertSucceeds(getDoc(doc(adminDb, 'orderEvents', 'evt_internal')));
    await assertFails(setDoc(doc(adminDb, 'orderEvents', 'evt_forged'), { visibility: 'customer' }));
  });

  it('enforces append-only /financialAdjustments and secret-free /fulfillmentRecords', async () => {
    const adminDb = testEnv.authenticatedContext('google_admin', { email_verified: true }).firestore();
    const custDb = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();

    await assertSucceeds(
      setDoc(doc(adminDb, 'fulfillmentRecords', 'ful_ord_alice'), {
        id: 'ful_ord_alice',
        orderId: 'ord_alice',
        supplierId: 'shopemart',
        dispatchStatus: 'supplier_placed',
        deliveryStatus: 'pending',
        supplierOrderRef: 'SM-123',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(getDoc(doc(custDb, 'fulfillmentRecords', 'ful_ord_alice')));
    await assertFails(
      setDoc(doc(adminDb, 'fulfillmentRecords', 'ful_ord_alice'), {
        id: 'ful_ord_alice',
        orderId: 'ord_alice',
        supplierId: 'shopemart',
        dispatchStatus: 'supplier_placed',
        deliveryStatus: 'pending',
        apiKey: 'secret',
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, 'financialAdjustments', 'adj_1'), {
        id: 'adj_1',
        orderId: 'ord_alice',
        type: 'refund',
        amountPaisa: 5000,
        reason: 'Partial refund',
        idempotencyKey: 'idem_adj_1',
        createdBy: 'google_admin',
        createdAt: serverTimestamp(),
      })
    );
    // Append-only: update and delete denied
    await assertFails(updateDoc(doc(adminDb, 'financialAdjustments', 'adj_1'), { amountPaisa: 1 }));
    await assertFails(deleteDoc(doc(adminDb, 'financialAdjustments', 'adj_1')));
    await assertFails(getDoc(doc(custDb, 'financialAdjustments', 'adj_1')));
  });

  it('rejects bad supplier IDs, excessive lengths, invalid types, and unexpected fields on /suppliers', async () => {
    const adminDb = testEnv.authenticatedContext('google_admin', { email_verified: true }).firestore();
    const base = {
      id: 'custom_sup',
      name: 'Valid Supplier',
      adapterKey: 'custom_sup',
      active: true,
      fulfillmentMode: 'manual',
      connectionState: 'manual_ready',
      supportsCod: true,
      updatedAt: serverTimestamp(),
    };

    // Custom supplier create & delete allowed for enabled admin
    await assertSucceeds(setDoc(doc(adminDb, 'suppliers', 'custom_sup'), base));
    await assertSucceeds(deleteDoc(doc(adminDb, 'suppliers', 'custom_sup')));

    // Bad supplier ID (uppercase / space)
    await assertFails(setDoc(doc(adminDb, 'suppliers', 'Bad_ID'), { ...base, id: 'Bad_ID', adapterKey: 'Bad_ID' }));
    // Excessive name length (> 80)
    await assertFails(setDoc(doc(adminDb, 'suppliers', 'custom_len'), { ...base, id: 'custom_len', name: 'A'.repeat(85) }));
    // Excessive notes length (> 600)
    await assertFails(setDoc(doc(adminDb, 'suppliers', 'custom_note'), { ...base, id: 'custom_note', notes: 'N'.repeat(650) }));
    // Non-HTTPS website URL
    await assertFails(setDoc(doc(adminDb, 'suppliers', 'custom_url'), { ...base, id: 'custom_url', website: 'http://insecure.example' }));
    // Unexpected extra field
    await assertFails(setDoc(doc(adminDb, 'suppliers', 'custom_extra'), { ...base, id: 'custom_extra', unexpectedField: true }));
    // Wrong type for active
    await assertFails(setDoc(doc(adminDb, 'suppliers', 'custom_type'), { ...base, id: 'custom_type', active: 'yes' }));
  });

  it('validates /productSupplierMappings deletion rules, bad IDs, and unexpected fields', async () => {
    const adminDb = testEnv.authenticatedContext('manual_admin', { email_verified: false }).firestore();
    const custDb = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
    const valid = {
      localProductId: 'prod_del',
      primarySupplierId: 'manual',
      supplierCostPaisa: 10000,
      supplierActive: true,
      autoSyncStock: false,
      autoSyncPrice: false,
      syncStatus: 'manual',
      updatedAt: serverTimestamp(),
    };
    await assertSucceeds(setDoc(doc(adminDb, 'productSupplierMappings', 'prod_del'), valid));
    // Customer cannot read or delete mapping
    await assertFails(getDoc(doc(custDb, 'productSupplierMappings', 'prod_del')));
    await assertFails(deleteDoc(doc(custDb, 'productSupplierMappings', 'prod_del')));
    // Mismatched document ID vs localProductId denied
    await assertFails(setDoc(doc(adminDb, 'productSupplierMappings', 'prod_mismatch'), { ...valid, localProductId: 'other_id' }));
    // Negative cost denied
    await assertFails(setDoc(doc(adminDb, 'productSupplierMappings', 'prod_neg'), { ...valid, localProductId: 'prod_neg', supplierCostPaisa: -100 }));
    // Unexpected field denied
    await assertFails(setDoc(doc(adminDb, 'productSupplierMappings', 'prod_extra'), { ...valid, localProductId: 'prod_extra', bonusField: 1 }));
    // Admin can delete mapping
    await assertSucceeds(deleteDoc(doc(adminDb, 'productSupplierMappings', 'prod_del')));
  });

  it('rejects /inventory when reservedQty exceeds onHandQty or customer attempts read/write', async () => {
    const adminDb = testEnv.authenticatedContext('google_admin', { email_verified: true }).firestore();
    const custDb = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
    const unauthDb = testEnv.unauthenticatedContext().firestore();

    await assertFails(
      setDoc(doc(adminDb, 'inventory', 'prod_over'), {
        productId: 'prod_over',
        onHandQty: 3,
        reservedQty: 5,
        availableQty: -2,
        lowStockThreshold: 2,
        availability: 'out_of_stock',
      })
    );
    await assertFails(
      setDoc(doc(adminDb, 'inventory', 'prod_bad_avail'), {
        productId: 'prod_bad_avail',
        onHandQty: 5,
        reservedQty: 2,
        availableQty: 3,
        lowStockThreshold: 2,
        availability: 'invalid_state',
      })
    );
    await assertFails(getDoc(doc(custDb, 'inventory', 'prod_1')));
    await assertFails(getDoc(doc(unauthDb, 'inventory', 'prod_1')));
    await assertFails(setDoc(doc(custDb, 'inventory', 'prod_1'), { productId: 'prod_1', onHandQty: 99, reservedQty: 0, availableQty: 99, lowStockThreshold: 5, availability: 'in_stock' }));
  });

  it('blocks deletes on /fulfillmentRecords and validates /financialAdjustments createdBy & server timestamp', async () => {
    const adminDb = testEnv.authenticatedContext('google_admin', { email_verified: true }).firestore();
    const disabledDb = testEnv.authenticatedContext('disabled_admin', { email_verified: true }).firestore();

    await assertSucceeds(
      setDoc(doc(adminDb, 'fulfillmentRecords', 'ful_2'), {
        id: 'ful_2',
        orderId: 'ord_alice',
        supplierId: 'manual',
        dispatchStatus: 'manual_pending',
        deliveryStatus: 'pending',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(adminDb, 'fulfillmentRecords', 'ful_2')));
    await assertFails(getDoc(doc(disabledDb, 'fulfillmentRecords', 'ful_2')));
    await assertFails(
      setDoc(doc(adminDb, 'fulfillmentRecords', 'ful_3'), {
        id: 'ful_3',
        orderId: 'ord_alice',
        supplierId: 'manual',
        dispatchStatus: 'manual_pending',
        deliveryStatus: 'pending',
        internalNotes: 'X'.repeat(650),
      })
    );

    // Forged createdBy on financial adjustment denied
    await assertFails(
      setDoc(doc(adminDb, 'financialAdjustments', 'adj_forged'), {
        id: 'adj_forged',
        orderId: 'ord_alice',
        type: 'refund',
        amountPaisa: 1000,
        reason: 'Forged actor',
        idempotencyKey: 'k_forged',
        createdBy: 'manual_admin',
        createdAt: serverTimestamp(),
      })
    );
    // Secret field on financial adjustment denied
    await assertFails(
      setDoc(doc(adminDb, 'financialAdjustments', 'adj_secret'), {
        id: 'adj_secret',
        orderId: 'ord_alice',
        type: 'refund',
        amountPaisa: 1000,
        reason: 'Has secret',
        idempotencyKey: 'k_sec',
        createdBy: 'google_admin',
        createdAt: serverTimestamp(),
        privateKey: 'nope',
      })
    );
    // Negative adjustment amount denied
    await assertFails(
      setDoc(doc(adminDb, 'financialAdjustments', 'adj_neg'), {
        id: 'adj_neg',
        orderId: 'ord_alice',
        type: 'refund',
        amountPaisa: -50,
        reason: 'Negative',
        idempotencyKey: 'k_neg',
        createdBy: 'google_admin',
        createdAt: serverTimestamp(),
      })
    );
  });

  it('denies non-admin reads and all client writes on server-managed ledgers', async () => {
    const aliceDb = testEnv.authenticatedContext('alice', { email_verified: true }).firestore();
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    const disabledDb = testEnv.authenticatedContext('disabled_admin', { email_verified: true }).firestore();
    const stringDb = testEnv.authenticatedContext('string_admin', { email_verified: true }).firestore();
    const adminDb = testEnv.authenticatedContext('google_admin', { email_verified: true }).firestore();

    for (const db of [unauthDb, aliceDb, disabledDb, stringDb]) {
      await assertFails(getDoc(doc(db, 'inventoryMovements', 'mov_1')));
      await assertFails(getDoc(doc(db, 'stockReservations', 'res_1')));
      await assertFails(getDoc(doc(db, 'orderFinancialSnapshots', 'ord_alice')));
      await assertFails(getDoc(doc(db, 'idempotencyRecords', 'idem_1')));
      await assertFails(getDocs(collection(db, 'orderEvents')));
    }

    // Enabled admins can read server-managed audit/inventory/reservation records, but NEVER write or delete
    await assertSucceeds(getDoc(doc(adminDb, 'inventoryMovements', 'mov_1')));
    await assertSucceeds(getDoc(doc(adminDb, 'stockReservations', 'res_1')));
    await assertFails(deleteDoc(doc(adminDb, 'inventoryMovements', 'mov_1')));
    await assertFails(deleteDoc(doc(adminDb, 'stockReservations', 'res_1')));
    await assertFails(deleteDoc(doc(adminDb, 'orderFinancialSnapshots', 'ord_alice')));
    await assertFails(deleteDoc(doc(adminDb, 'orderEvents', 'evt_customer')));
    await assertFails(deleteDoc(doc(adminDb, 'idempotencyRecords', 'idem_1')));
  });
});
