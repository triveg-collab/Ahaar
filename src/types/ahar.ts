export type UserRole = 'CUSTOMER' | 'ADMIN' | 'DELIVERY_PARTNER';

export type OrderStatus =
  | 'confirmed'
  | 'packing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type N8nStatus = 'sent' | 'not_configured' | 'failed';

export type SheetsSyncStatus = 'PENDING' | 'SYNCED' | 'FAILED';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  teluguName?: string;
  categoryId: string;
  categoryName: string;
  pricePerKg: number;
  stockKg: number;
  isAvailable: boolean;
  isPopular: boolean;
  imageUrl: string;
  quantityOptions: string[];
  allowCustomQuantity: boolean;
  unitLabel: string;
  description?: string;
  originPlace?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DeliveryStatus =
  | 'Pending'
  | 'Assigned'
  | 'Accepted'
  | 'Picked Up'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Failed Delivery'
  | 'Cancelled';

export type AddressType = 'home' | 'office' | 'other';

export interface DeliveryArea {
  id: string;
  name: string;
  city: string;
  pincode?: string;
  aliases?: string[];
  deliverySlot: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliverySettings {
  baseCharge: number;
  baseWeightLimitKg: number;
  extraChargePerKg: number;
  deliveryTimingLabel: string;
  deliveryWindow: string;
  deliverySlots?: string[];
  supportPhone?: string;
  supportWhatsApp?: string;
  supportEmail?: string;
  updatedAt?: unknown;
}

export interface CartItem {
  key: string;
  productId: string;
  productName: string;
  teluguName?: string;
  imageUrl: string;
  quantityLabel: string;
  weightGrams: number;
  units: number;
  pricePerKg: number;
  unitPrice: number;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  teluguName?: string;
  quantityLabel: string;
  weightGrams: number;
  units: number;
  unitPrice: number;
  lineTotal: number;
  createdAt?: unknown;
}

export interface CustomerAddress {
  id: string;
  userId: string;
  receiverName: string;
  receiverMobile: string;
  alternateMobile?: string;
  houseFlatNumber: string;
  buildingName?: string;
  streetRoad: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  deliveryInstructions?: string;
  formattedAddress?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string;
  addressType: AddressType;
  isDefault: boolean;
  locationConfirmed?: boolean;
  locationMismatchWarning?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryLocation {
  latitude: number;
  longitude: number;
  source: 'gps' | 'manual' | 'saved_address';
  confirmed: boolean;
}

export interface OrderAddressSnapshot {
  addressId?: string;
  receiverName: string;
  receiverMobile: string;
  alternateMobile?: string;
  houseFlatNumber: string;
  buildingName?: string;
  streetRoad: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  deliveryInstructions?: string;
  fullFormattedAddress: string;
  addressType: AddressType;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string;
  locationConfirmed: boolean;
  locationMismatchWarning: boolean;
  snapshotCreatedAt?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  customerName: string;
  mobileNumber: string;
  deliveryArea: string;
  fullAddress: string;
  flatNumber: string;
  landmark: string;
  deliveryInstructions?: string;
  deliveryTiming: string;
  preferredDeliverySlot?: string;
  itemCount: number;
  itemsSummary: string;
  totalWeightKg: number;
  subtotal: number;
  deliveryCharge: number;
  finalTotal: number;
  paymentStatus: PaymentStatus;
  paymentProvider: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  orderStatus: OrderStatus;
  deliveryStatus?: DeliveryStatus;
  assignedPartnerId?: string;
  assignedPartnerUid?: string;
  assignedPartnerEmail?: string;
  assignedPartnerName?: string;
  assignedPartnerActive?: boolean;
  deliveryDate?: string;
  deliveryNote?: string;
  failedReason?: string;
  deliveredAt?: string;
  deliveryAddressSnapshot?: OrderAddressSnapshot;
  deliveryLocation?: DeliveryLocation | null;
  googleMapsUrl?: string;
  n8nStatus: N8nStatus;
  sheetsSyncStatus?: SheetsSyncStatus;
  sheetsSyncedAt?: string;
  sheetsSyncError?: string;
  sheetsSyncAttempts?: number;
  sheetsRowNumber?: number | null;
  createdAt?: unknown;
  updatedAt?: unknown;
  items?: OrderItem[];
}

export interface UserProfile {
  uid: string;
  displayName?: string;
  email: string;
  mobileNumber?: string;
  deliveryArea?: string;
  fullAddress?: string;
  flatNumber?: string;
  landmark?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CheckoutFormInput {
  customerName: string;
  mobileNumber: string;
  receiverName?: string;
  receiverMobile?: string;
  alternateMobile?: string;
  selectedAddressId?: string;
  addressType?: AddressType;
  deliveryArea: string;
  city?: string;
  state?: string;
  pincode?: string;
  fullAddress: string;
  flatNumber: string;
  buildingName?: string;
  landmark: string;
  deliveryInstructions?: string;
  preferredDeliverySlot?: string;
  formattedAddress?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string;
  locationSource?: 'gps' | 'manual' | 'saved_address';
  locationConfirmed?: boolean;
  locationMismatchWarning?: boolean;
}

export interface IntegrationCapabilities {
  razorpayConfigured: boolean;
  n8nConfigured: boolean;
  googleSheetsConfigured?: boolean;
  googleSheetsMode?: 'service_account' | 'webhook' | 'none';
  emailConfigured?: boolean;
  emailMode?: 'resend' | 'smtp' | 'n8n' | 'gmail_oauth';
}

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  tabName: string;
  title: string;
  connectedByEmail: string;
  updatedAt?: unknown;
}

export type BasketUnit = 'g' | 'kg' | 'pcs';

export interface CustomBasketItem {
  productId: string;
  productName: string;
  teluguName?: string;
  unit: BasketUnit;
  amount: number;
  weightGrams: number;
  quantityLabel: string;
}

export interface SavedCustomBasket {
  id: string;
  userId: string;
  name: string;
  items: CustomBasketItem[];
  itemCount: number;
  totalWeightKg: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryPartner {
  id: string;
  uid?: string;
  email: string;
  name: string;
  phone: string;
  vehicleType?: string;
  vehicleNumber?: string;
  assignedArea?: string;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WishlistItem {
  id: string;
  userId: string;
  productId: string;
  productName: string;
  teluguName?: string;
  imageUrl?: string;
  pricePerKg: number;
  createdAt?: unknown;
}

export type NotificationCategory =
  | 'order'
  | 'delivery'
  | 'payment'
  | 'inventory'
  | 'support'
  | 'system';

export interface AppNotification {
  id: string;
  recipientUid?: string;
  recipientEmail?: string;
  recipientRole: UserRole;
  title: string;
  message: string;
  category: NotificationCategory;
  relatedOrderId?: string;
  isRead: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  userId: string;
  userEmail: string;
  customerName: string;
  mobileNumber?: string;
  orderNumber?: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuthSessionProfile {
  uid: string;
  email: string;
  displayName?: string;
  role: UserRole;
  isAdmin: boolean;
  isDeliveryPartner: boolean;
  otpVerified: boolean;
  emailDeliveryConfigured?: boolean;
  emailMode?: 'resend' | 'smtp' | 'n8n' | 'gmail_oauth';
  deliveryPartner?: DeliveryPartner | null;
}

