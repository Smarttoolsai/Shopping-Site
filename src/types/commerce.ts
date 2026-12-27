export type OrderStatus =
  | 'pending_manual_review'
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned';

export const ORDER_STATUSES: OrderStatus[] = [
  'pending_manual_review',
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Returned',
];

export interface ProductVariant {
  id: string;
  label: string;
  type: 'color' | 'size' | 'edition';
  value: string;
  hex?: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductImage {
  url: string;
  alt: string;
  objectPosition?: string;
  zoomScale?: number;
  caption?: string;
  variantStyle?: 'photo' | 'studio-svg';
  svgKind?: 'skincare' | 'accessory' | 'kitchen' | 'watch' | 'audio' | 'apparel';
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  parentGroup: string;
  subcategories: string[];
  featured: boolean;
  bannerSubtitle: string;
  isArchived?: boolean;
}

export interface PublicProduct {
  id: string;
  sku: string;
  slug: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  subcategory: string;
  brand: string;
  description: string;
  features: string[];
  specs: ProductSpec[];
  sellingPrice: number;
  originalPrice?: number;
  stock: number;
  images: ProductImage[];
  variants: ProductVariant[];
  tags: Array<'featured' | 'bestseller' | 'new' | 'deal' | 'recommended'>;
  deliveryEstimateDhaka: string;
  deliveryEstimateOutside: string;
  returnWindowDays: number;
  isSampleData: boolean;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCostRecord {
  id: string;
  supplierCost: number;
  applicableExpenses: number;
  supplierSku?: string;
  supplierSource: 'sample-local' | 'shopemart-pending';
  updatedAt?: string;
}

export interface AdminProduct extends PublicProduct {
  supplierCost: number;
  applicableExpenses: number;
  supplierSku?: string;
  supplierSource: 'sample-local' | 'shopemart-pending';
}

export interface CartItem {
  productId: string;
  variantId?: string;
  variantLabel?: string;
  quantity: number;
  name: string;
  sellingPrice: number;
  originalPrice?: number;
  imageUrl: string;
  imageAlt: string;
  slug: string;
  maxStock: number;
  svgKind?: ProductImage['svgKind'];
  variantStyle?: ProductImage['variantStyle'];
}

export interface OrderItemSnapshot {
  productId: string;
  sku: string;
  name: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl: string;
}

export interface DeliveryAddress {
  division: string;
  district: string;
  upazila: string;
  fullAddress: string;
  instructions?: string;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  timestamp: string;
  note: string;
  source: 'system' | 'admin' | 'supplier-api';
}

export type OrderPaymentStatus =
  | 'unpaid_cod_pending'
  | 'verified_cod'
  | 'paid'
  | 'refunded';

export interface Order {
  id: string;
  orderNumber: string;
  ownerId?: string;
  customerId?: string;
  customerName: string;
  mobile: string;
  email?: string;
  address: DeliveryAddress;
  items: OrderItemSnapshot[];
  subtotal: number;
  couponCode?: string;
  discountAmount?: number;
  deliveryCharge: number;
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  total: number;
  estimatedSubtotal?: number;
  estimatedDiscountAmount?: number;
  estimatedDeliveryCharge?: number;
  estimatedTotal?: number;
  verifiedSubtotal?: number;
  verifiedDiscountAmount?: number;
  verifiedDeliveryCharge?: number;
  verifiedTotal?: number;
  pricingVerified?: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  stockDeductedManually?: boolean;
  adminReviewNote?: string;
  paymentMethod: 'COD';
  paymentStatus?: OrderPaymentStatus;
  status: OrderStatus;
  statusHistory: StatusHistoryEntry[];
  supplierSyncStatus: 'not_configured' | 'manual_required' | 'synced' | 'failed';
  supplierOrderRef?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type ReceiptStage = 'confirmation' | 'delivery';

export type ReceiptLanguage = 'bn' | 'en';

export interface ReceiptIssuerInfo {
  brandName: string;
  tagline: string;
  address: string;
  phoneDisplay: string;
  whatsappDisplay: string;
  emailDisplay: string;
  website: string;
  logoPath: string;
}

export interface ReceiptItemSnapshot {
  productId: string;
  sku: string;
  name: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderReceipt {
  id: string;
  receiptNumber: string;
  orderId: string;
  orderNumber: string;
  ownerId: string;
  stage: ReceiptStage;
  language: ReceiptLanguage;
  issuer: ReceiptIssuerInfo;
  customerName: string;
  customerMobile: string;
  customerEmail?: string;
  deliveryAddress: DeliveryAddress;
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  items: ReceiptItemSnapshot[];
  subtotal: number;
  couponCode?: string;
  discountAmount: number;
  deliveryCharge: number;
  total: number;
  paymentMethod: 'COD';
  paymentStatus: OrderPaymentStatus;
  orderStatus: OrderStatus;
  pricingVerified: boolean;
  orderDate: string;
  confirmedAt?: string;
  deliveredAt?: string;
  issuedAt: string;
  version: number;
}

export interface CustomerAddressBookEntry extends DeliveryAddress {
  id: string;
  label: string;
  recipientName: string;
  mobile: string;
}

export interface CustomerProfile {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  preferredLanguage?: 'en' | 'bn';
  savedAddresses: CustomerAddressBookEntry[];
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  domain: string;
  currencyCode: 'BDT';
  currencySymbol: '৳';
  deliveryChargeInsideDhaka: number;
  deliveryChargeOutsideDhaka: number;
  freeDeliveryThreshold: number;
  freeDeliveryEnabled?: boolean;
  deliveryRatesConfirmed?: boolean;
  deliveryRatesNote?: string;
  defaultReturnDays: number;
  announcementText: string;
  showAnnouncementBar?: boolean;
  showCouponsOnHomepage?: boolean;
  showBlogOnHomepage?: boolean;
  codEnabled: boolean;
  supportPhoneDisplay: string;
  supportWhatsAppDisplay: string;
  supportEmailDisplay: string;
  isPhoneConfigured: boolean;
  isWhatsAppConfigured: boolean;
  isEmailVerified: boolean;
}

export interface CouponItem {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  maxDiscount?: number;
  minSubtotal: number;
  description: string;
  badgeText: string;
  isActive: boolean;
  publicOnHomepage?: boolean;
  expiresAt?: string;
  usageLimit?: number;
  createdAt: string;
  updatedAt: string;
}

export type BlogCategory = 'Update' | 'Buying Guide' | 'Offer' | 'Tech' | 'Tips';

export const BLOG_CATEGORIES: BlogCategory[] = [
  'Update',
  'Buying Guide',
  'Offer',
  'Tech',
  'Tips',
];

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  category: BlogCategory;
  author: string;
  excerpt: string;
  content: string;
  coverImageUrl: string;
  published: boolean;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierIntegrationStatus {
  supplierName: string;
  website: string;
  docsUrl: string;
  configured: boolean;
  missingEnvVars: string[];
  mode: 'manual_processing' | 'api_ready';
  message: string;
  services: Array<{
    name: string;
    status: 'not_configured' | 'ready';
    capability: string;
  }>;
  lastCheckedAt: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface AdminOverviewStats {
  totalOrders: number;
  pendingOrders: number;
  deliveredOrders: number;
  totalRevenue: number;
  estimatedProfit: number;
  totalProducts: number;
  lowStockProducts: number;
  totalCustomers: number;
  totalBlogPosts?: number;
  publishedBlogPosts?: number;
  activeCoupons?: number;
  totalEbooks?: number;
  totalContacts?: number;
}
