import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminProduct,
  BlogPost,
  Category,
  ContactSubmission,
  CouponItem,
  CustomerAddressBookEntry,
  Order,
  PublicProduct,
  StoreSettings,
} from '../src/types/commerce';
import {
  INITIAL_BLOG_POSTS,
  INITIAL_CATEGORIES,
  INITIAL_COUPONS,
  INITIAL_PRODUCTS,
  INITIAL_SETTINGS,
} from './seedData';
import { mergeCategoriesWithCatalog } from '../src/config/categoryCatalog';

export interface StoredCustomer {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  passwordHash: string;
  savedAddresses: CustomerAddressBookEntry[];
  createdAt: string;
}

export interface DatabaseSchema {
  adminEmail: string | null;
  adminPasswordHash: string | null;
  settings: StoreSettings;
  categories: Category[];
  products: AdminProduct[];
  coupons: CouponItem[];
  blogPosts: BlogPost[];
  orders: Order[];
  customers: StoredCustomer[];
  contactSubmissions: ContactSubmission[];
  nextOrderSeq: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'store.json');

function defaultDb(): DatabaseSchema {
  return {
    adminEmail: null,
    adminPasswordHash: null,
    settings: { ...INITIAL_SETTINGS },
    categories: structuredClone(INITIAL_CATEGORIES),
    products: structuredClone(INITIAL_PRODUCTS),
    coupons: structuredClone(INITIAL_COUPONS),
    blogPosts: structuredClone(INITIAL_BLOG_POSTS),
    orders: [],
    customers: [],
    contactSubmissions: [],
    nextOrderSeq: 1001,
  };
}

let cachedDb: DatabaseSchema | null = null;

export function loadDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      let mutated = false;

      const rawCategories =
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : structuredClone(INITIAL_CATEGORIES);
      const categories = mergeCategoriesWithCatalog(rawCategories, { includeArchived: true });

      const products = Array.isArray(parsed.products)
        ? parsed.products
        : structuredClone(INITIAL_PRODUCTS);

      const coupons = Array.isArray(parsed.coupons)
        ? parsed.coupons
        : (() => {
            mutated = true;
            return structuredClone(INITIAL_COUPONS);
          })();

      const blogPosts = Array.isArray(parsed.blogPosts)
        ? parsed.blogPosts
        : (() => {
            mutated = true;
            return structuredClone(INITIAL_BLOG_POSTS);
          })();

      const mergedSettings: StoreSettings = {
        ...INITIAL_SETTINGS,
        ...(parsed.settings || {}),
        deliveryChargeInsideDhaka:
          typeof parsed.settings?.deliveryChargeInsideDhaka === 'number' &&
          Number.isFinite(parsed.settings.deliveryChargeInsideDhaka) &&
          parsed.settings.deliveryChargeInsideDhaka >= 0
            ? Math.round(parsed.settings.deliveryChargeInsideDhaka)
            : INITIAL_SETTINGS.deliveryChargeInsideDhaka,
        deliveryChargeOutsideDhaka:
          typeof parsed.settings?.deliveryChargeOutsideDhaka === 'number' &&
          Number.isFinite(parsed.settings.deliveryChargeOutsideDhaka) &&
          parsed.settings.deliveryChargeOutsideDhaka >= 0
            ? Math.round(parsed.settings.deliveryChargeOutsideDhaka)
            : INITIAL_SETTINGS.deliveryChargeOutsideDhaka,
        freeDeliveryThreshold:
          typeof parsed.settings?.freeDeliveryThreshold === 'number' &&
          Number.isFinite(parsed.settings.freeDeliveryThreshold) &&
          parsed.settings.freeDeliveryThreshold >= 0
            ? Math.round(parsed.settings.freeDeliveryThreshold)
            : 0,
        freeDeliveryEnabled:
          typeof parsed.settings?.freeDeliveryEnabled === 'boolean'
            ? parsed.settings.freeDeliveryEnabled
            : false,
        deliveryRatesConfirmed:
          typeof parsed.settings?.deliveryRatesConfirmed === 'boolean'
            ? parsed.settings.deliveryRatesConfirmed
            : false,
        deliveryRatesNote:
          typeof parsed.settings?.deliveryRatesNote === 'string'
            ? parsed.settings.deliveryRatesNote
            : INITIAL_SETTINGS.deliveryRatesNote,
        showCouponsOnHomepage:
          typeof parsed.settings?.showCouponsOnHomepage === 'boolean'
            ? parsed.settings.showCouponsOnHomepage
            : false,
        showBlogOnHomepage:
          typeof parsed.settings?.showBlogOnHomepage === 'boolean'
            ? parsed.settings.showBlogOnHomepage
            : true,
        showAnnouncementBar:
          typeof parsed.settings?.showAnnouncementBar === 'boolean'
            ? parsed.settings.showAnnouncementBar
            : true,
      };
      if (
        mergedSettings.announcementText ===
          'Cash on Delivery across Bangladesh · Free delivery on orders ৳5,000+ · Extra 10% OFF with code BAZAR10' ||
        mergedSettings.announcementText ===
          'Cash on Delivery across Bangladesh · Free delivery on orders ৳5,000+ · New eBooks & Blog Updates live now'
      ) {
        mergedSettings.announcementText = INITIAL_SETTINGS.announcementText;
        mutated = true;
      }
      if (
        parsed.settings?.showCouponsOnHomepage === undefined ||
        parsed.settings?.deliveryRatesConfirmed === undefined ||
        parsed.settings?.freeDeliveryEnabled === undefined
      ) {
        mutated = true;
      }

      cachedDb = {
        ...defaultDb(),
        ...parsed,
        adminEmail: typeof parsed.adminEmail === 'string' ? parsed.adminEmail : null,
        settings: mergedSettings,
        categories,
        products,
        coupons,
        blogPosts,
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        customers: Array.isArray(parsed.customers) ? parsed.customers : [],
        contactSubmissions: Array.isArray(parsed.contactSubmissions) ? parsed.contactSubmissions : [],
        nextOrderSeq: typeof parsed.nextOrderSeq === 'number' ? parsed.nextOrderSeq : 1001,
      };
      if (mutated) {
        saveDb(cachedDb);
      }
      return cachedDb;
    }
  } catch (err) {
    console.warn('Could not read store.json, starting with fresh seed store:', err);
  }
  cachedDb = defaultDb();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
  cachedDb = db;
}

export function toPublicProduct(product: AdminProduct): PublicProduct {
  const {
    supplierCost: _supplierCost,
    applicableExpenses: _applicableExpenses,
    supplierSku: _supplierSku,
    supplierSource: _supplierSource,
    ...publicFields
  } = product;
  return publicFields;
}

export function generateOrderNumber(db: DatabaseSchema): string {
  const year = Math.max(2026, new Date().getFullYear());
  const seq = db.nextOrderSeq;
  db.nextOrderSeq += 1;
  return `BM-${year}-${seq}`;
}
