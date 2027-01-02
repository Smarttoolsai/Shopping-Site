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
  active?: boolean;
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

export type CategorySeason =
  | 'winter'
  | 'new-year'
  | 'all-season'
  | 'summer'
  | 'monsoon'
  | 'festive';

export interface Category {
  id: string;
  slug: string;
  name: string;
  nameBn?: string;
  description: string;
  descriptionBn?: string;
  parentGroup: string;
  parentGroupBn?: string;
  subcategories: string[];
  subcategoriesBn?: string[];
  featured: boolean;
  trending?: boolean;
  season?: CategorySeason;
  displayOrder?: number;
  imageUrl?: string;
  bannerSubtitle: string;
  bannerSubtitleBn?: string;
  sourceSites?: string[];
  isArchived?: boolean;
  seoTitle?: string;
  seoDescription?: string;
}

export type ProductKind = 'physical' | 'ebook' | 'digital';

export interface EbookPageItem {
  pageNumber: number;
  title?: string;
  imageUrl?: string;
  svgContent?: string;
  textSummary?: string;
}

export type EbookPricingMode = 'both' | 'full_only' | 'per_page_only';

export interface EbookConfig {
  author?: string;
  language?: 'bn' | 'en' | 'bilingual';
  format: 'pdf' | 'pages' | 'both';
  pdfUrl?: string;
  pages?: EbookPageItem[];
  totalPages: number;
  freePreviewPages: number;
  pricingMode: EbookPricingMode;
  pricePerPage: number;
  fullPrice: number;
  isbnOrCode?: string;
  allowDownloadAfterFullPurchase?: boolean;
}

export type DigitalAssetType =
  | 'pdf'
  | 'svg'
  | 'template'
  | 'software'
  | 'course'
  | 'planner'
  | 'voucher'
  | 'zip'
  | 'link';

export interface DigitalAssetConfig {
  assetType: DigitalAssetType;
  fileUrl?: string;
  fileSizeLabel?: string;
  licenseType?: 'personal' | 'commercial' | 'multi-device';
  deliveryNote?: string;
  previewUrl?: string;
}

export interface PublicProduct {
  id: string;
  sku: string;
  slug: string;
  name: string;
  nameBn?: string;
  categorySlug: string;
  categoryName: string;
  subcategory: string;
  brand: string;
  description: string;
  descriptionBn?: string;
  features: string[];
  specs: ProductSpec[];
  sellingPrice: number;
  originalPrice?: number;
  stock: number;
  images: ProductImage[];
  variants: ProductVariant[];
  tags: Array<'featured' | 'bestseller' | 'new' | 'deal' | 'recommended'>;
  seoTags?: string[];
  deliveryEstimateDhaka: string;
  deliveryEstimateOutside: string;
  returnWindowDays: number;
  isSampleData: boolean;
  isArchived?: boolean;
  status?: ProductStatus;
  availability?: ProductAvailability;
  productType?: ProductKind;
  ebookConfig?: EbookConfig;
  digitalAsset?: DigitalAssetConfig;
  createdAt: string;
  updatedAt: string;
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrlOverride?: string;
  primaryImageAlt?: string;
  videoUrl?: string;
  videoTitle?: string;
  externalLinkUrl?: string;
  externalLinkLabel?: string;
  orderCount?: number;
  ratingAverage?: number;
  reviewCount?: number;
  ratingBreakdown?: Record<'1' | '2' | '3' | '4' | '5', number>;
}

export type ProductReviewStatus = 'published' | 'pending' | 'hidden';

export interface RatingSummary {
  average: number;
  total: number;
  breakdown: Record<'1' | '2' | '3' | '4' | '5', number>;
}

export interface ProductReview {
  id: string;
  productId: string;
  productSlug: string;
  productName: string;
  ownerId: string;
  reviewerName: string;
  rating: number;
  title?: string;
  comment: string;
  images: string[];
  variantLabel?: string;
  orderId?: string;
  orderNumber?: string;
  verifiedPurchase: boolean;
  status: ProductReviewStatus;
  helpfulCount: number;
  adminReply?: string;
  adminRepliedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type KnownSupplierSource =
  | 'sample-local'
  | 'manual'
  | 'shopemart-pending'
  | 'dropbazarbd-pending';

export type SupplierSource = KnownSupplierSource | (string & {});

export interface ProductCostRecord {
  id: string;
  supplierCost: number;
  applicableExpenses: number;
  supplierSku?: string;
  supplierSource: SupplierSource;
  updatedAt?: string;
}

export interface AdminProduct extends PublicProduct {
  supplierCost: number;
  applicableExpenses: number;
  supplierSku?: string;
  supplierSource: SupplierSource;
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
  courierProvider?: CourierProvider | 'manual';
  courierTrackingCode?: string;
  actualDeliveryCost?: number;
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

export type PricingMarginType = 'percent' | 'fixed';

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
  pricingMarginType?: PricingMarginType;
  pricingMarginValue?: number;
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
  gaMeasurementId?: string;
  metaPixelId?: string;
  bkashNumber?: string;
  nagadNumber?: string;
  rocketNumber?: string;
  flashSaleTitle?: string;
  flashSaleTitleBn?: string;
  flashSaleEndAt?: string;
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

// ---------------------------------------------------------------------------
// MODULE 01 & 03: MULTI-SUPPLIER & PRODUCT SUPPLIER MAPPING
// ---------------------------------------------------------------------------

export type SupplierFulfillmentMode = 'manual' | 'assisted_manual' | 'api_pending' | 'api_disabled';

export type SupplierConnectionState =
  | 'manual_ready'
  | 'not_configured'
  | 'pending_backend_api'
  | 'disabled';

export interface SupplierConfigRecord {
  id: string;
  name: string;
  adapterKey: 'manual' | 'shopemart' | 'dropbazarbd' | (string & {});
  active: boolean;
  fulfillmentMode: SupplierFulfillmentMode;
  connectionState: SupplierConnectionState;
  supportsCod: boolean;
  leadTimeDaysMin: number;
  leadTimeDaysMax: number;
  website?: string;
  notes?: string;
  isBuiltIn?: boolean;
  updatedBy?: string;
  updatedAt: string;
  createdAt?: string;
}

export interface VariantSupplierMapping {
  localVariantId: string;
  localVariantLabel: string;
  externalVariantId?: string;
  externalSku?: string;
  supplierCostPaisaOverride?: number;
}

export interface ProductSupplierMappingRecord {
  localProductId: string;
  primarySupplierId: string;
  externalProductId?: string;
  externalSku?: string;
  supplierCostPaisa: number;
  costOverridePaisa?: number;
  applicableExpensesPaisa?: number;
  supplierStock?: number;
  lastStockCheckedAt?: string;
  variantMappings: VariantSupplierMapping[];
  supplierActive: boolean;
  autoSyncStock: boolean;
  autoSyncPrice: boolean;
  syncStatus: 'manual' | 'unmapped' | 'pending_api' | 'disabled';
  updatedBy?: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// MODULE 04: PRODUCT MANAGEMENT READINESS
// ---------------------------------------------------------------------------

export type ProductStatus =
  | 'draft'
  | 'active'
  | 'inactive'
  | 'out_of_stock'
  | 'archived';

export type ProductAvailability =
  | 'in_stock'
  | 'low_stock'
  | 'out_of_stock'
  | 'manual_check';

// ---------------------------------------------------------------------------
// MODULE 05: INVENTORY MANAGEMENT
// ---------------------------------------------------------------------------

export interface InventoryRecord {
  productId: string;
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
  lowStockThreshold: number;
  availability: ProductAvailability;
  updatedBy?: string;
  updatedAt: string;
}

export type InventoryMovementType =
  | 'manual_adjustment'
  | 'reservation_hold'
  | 'reservation_release'
  | 'reservation_expiry'
  | 'order_deduct'
  | 'return_restock';

export interface InventoryMovementRecord {
  id: string;
  productId: string;
  type: InventoryMovementType;
  deltaQty: number;
  onHandAfter: number;
  reservedAfter: number;
  orderId?: string;
  reservationId?: string;
  reason: string;
  actorType: 'admin' | 'system' | 'customer';
  actorId?: string;
  createdAt: string;
}

export interface StockReservationRecord {
  id: string;
  orderId: string;
  idempotencyKey: string;
  items: Array<{ productId: string; variantId?: string; quantity: number }>;
  status: 'active' | 'committed' | 'released' | 'expired';
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// MODULE 07 & 15: EXACT-MONEY PRICING & DELIVERY CHARGE CONFIG
// ---------------------------------------------------------------------------

export interface DeliveryChargeConfig {
  currency: 'BDT';
  insideDhakaPaisa: number;
  outsideDhakaPaisa: number;
  freeDeliveryEnabled: boolean;
  freeDeliveryThresholdPaisa: number;
  supplierDeliveryExpenseInsideDhakaPaisa: number;
  supplierDeliveryExpenseOutsideDhakaPaisa: number;
  ratesConfirmed: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface DeliveryChargeSnapshot {
  zone: 'inside-dhaka' | 'outside-dhaka';
  customerDeliveryChargePaisa: number;
  supplierDeliveryExpensePaisa: number | null;
  freeDeliveryApplied: boolean;
  manualOverrideApplied: boolean;
  overrideReason?: string;
  overrideBy?: string;
  currency: 'BDT';
  version: number;
}

export interface PricingSnapshotItem {
  productId: string;
  variantId?: string;
  variantLabel?: string;
  sku: string;
  name: string;
  quantity: number;
  unitPricePaisa: number;
  lineTotalPaisa: number;
}

export interface PricingSnapshot {
  currency: 'BDT';
  items: PricingSnapshotItem[];
  subtotalPaisa: number;
  discountPaisa: number;
  couponCode?: string;
  deliveryChargePaisa: number;
  totalPaisa: number;
  amountDueNowPaisa: number;
  codPayableOnDeliveryPaisa: number;
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  freeDeliveryApplied: boolean;
  calculatedAt: string;
  version: number;
}

// ---------------------------------------------------------------------------
// MODULE 09, 10, 16, 17: CANONICAL LIFECYCLE, FULFILLMENT, EVENTS, ADJUSTMENTS
// ---------------------------------------------------------------------------

export type CanonicalOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'packed'
  | 'ready_for_dispatch'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'refunded'
  | 'failed';

export type FulfillmentStatus =
  | 'unassigned'
  | 'manual_pending'
  | 'supplier_placed'
  | 'packed'
  | 'dispatched'
  | 'in_transit'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'failed';

export interface FulfillmentRecord {
  id: string;
  orderId: string;
  supplierId: string;
  supplierOrderRef?: string;
  courierName?: string;
  trackingNumber?: string;
  dispatchStatus: FulfillmentStatus;
  deliveryStatus: 'pending' | 'in_transit' | 'delivered' | 'returned' | 'failed';
  internalNotes?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  updatedBy?: string;
  updatedAt: string;
}

export type OrderEventActorType = 'customer' | 'admin' | 'system';

export type OrderEventVisibility = 'customer' | 'admin_only';

export type OrderEventCategory =
  | 'status'
  | 'fulfillment'
  | 'payment'
  | 'financial_adjustment'
  | 'inventory'
  | 'note';

export interface OrderEventRecord {
  id: string;
  orderId: string;
  category: OrderEventCategory;
  visibility: OrderEventVisibility;
  actorType: OrderEventActorType;
  actorId?: string;
  eventKey: string;
  fromStatus?: string;
  toStatus?: string;
  message: string;
  createdAt: string;
}

export type RefundStatus =
  | 'none'
  | 'pending_manual'
  | 'processed_manual'
  | 'rejected';

export type FinancialAdjustmentType =
  | 'refund'
  | 'return_delivery_cost'
  | 'delivery_expense_correction'
  | 'supplier_cost_correction'
  | 'cancellation_loss'
  | 'partial_writeoff';

export interface FinancialAdjustmentRecord {
  id: string;
  orderId: string;
  type: FinancialAdjustmentType;
  amountPaisa: number;
  reason: string;
  refundStatus?: RefundStatus;
  idempotencyKey: string;
  createdBy: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// MODULE 13 & 14: PRIVATE ORDER FINANCIAL SNAPSHOTS & P&L
// ---------------------------------------------------------------------------

export interface OrderFinancialSnapshotItem {
  productId: string;
  variantId?: string;
  quantity: number;
  sellingUnitPricePaisa: number;
  lineRevenuePaisa: number;
  supplierUnitCostPaisa: number | null;
  lineSupplierCostPaisa: number | null;
  missingCost: boolean;
}

export interface OrderFinancialSnapshot {
  id: string;
  orderId: string;
  orderNumber: string;
  currency: 'BDT';
  calculationVersion: number;
  items: OrderFinancialSnapshotItem[];
  grossRevenuePaisa: number;
  discountPaisa: number;
  couponCode?: string;
  couponImpactPaisa: number;
  customerDeliveryChargePaisa: number;
  netRevenuePaisa: number;
  supplierCostPaisa: number | null;
  deliveryCostPaisa: number | null;
  refundAmountPaisa: number;
  returnChargePaisa: number;
  grossProfitPaisa: number | null;
  productGrossProfitPaisa?: number | null;
  deliveryMarginPaisa?: number | null;
  netProfitPaisa: number | null;
  hasMissingCost: boolean;
  missingCostProductIds: string[];
  appliedAdjustmentIds: string[];
  paymentCollected: boolean;
  orderStatus: CanonicalOrderStatus;
  snapshotCreatedAt: string;
  updatedAt: string;
}

export interface ReturnRequestRecord {
  id: string;
  orderId: string;
  requestedBy: string;
  reason: string;
  status: 'requested' | 'approved' | 'rejected' | 'completed';
  refundStatus: RefundStatus;
  requestedRefundPaisa: number;
  returnDeliveryCostPaisa: number | null;
  restockItems: boolean;
  adminNote?: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProfitLossSummary {
  currency: 'BDT';
  totalOrders: number;
  deliveredCollectedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  missingCostOrders: number;
  grossRevenuePaisa: number;
  netRevenuePaisa: number;
  realizedRevenuePaisa: number;
  totalSupplierCostPaisa: number;
  totalDeliveryExpensePaisa: number;
  totalRefundsPaisa: number;
  totalReturnChargesPaisa: number;
  pendingProfitPaisa: number;
  realizedProfitPaisa: number;
  cancelledOrderLossPaisa: number;
  returnLossPaisa: number;
}

export type QuestionStatus = 'pending' | 'published' | 'hidden';

export interface ProductQuestion {
  id: string;
  productId: string;
  productSlug: string;
  productName: string;
  ownerId: string;
  askerName: string;
  question: string;
  answer?: string;
  answeredAt?: string;
  status: QuestionStatus;
  createdAt: string;
  updatedAt: string;
}

export type CustomerReturnType = 'return' | 'exchange' | 'refund';
export type CustomerReturnStatus =
  | 'pending'
  | 'approved'
  | 'pickup_scheduled'
  | 'completed'
  | 'rejected';

export interface CustomerReturnRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  ownerId: string;
  requestType: CustomerReturnType;
  reason: string;
  details: string;
  images?: string[];
  status: CustomerReturnStatus;
  adminNote?: string;
  refundMethod?: string;
  refundTrxId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockNotificationRecord {
  id: string;
  productId: string;
  productSlug: string;
  productName: string;
  ownerId: string;
  contact: string;
  notified: boolean;
  notifiedAt?: string;
  createdAt: string;
}

export type CourierProvider = 'steadfast' | 'pathao' | 'redx';


