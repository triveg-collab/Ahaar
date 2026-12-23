export type OrderStatus =
  | 'confirmed'
  | 'packing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type N8nStatus = 'sent' | 'not_configured' | 'failed';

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

export interface DeliveryArea {
  id: string;
  name: string;
  city: string;
  pincode?: string;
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
  n8nStatus: N8nStatus;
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
  deliveryArea: string;
  fullAddress: string;
  flatNumber: string;
  landmark: string;
  deliveryInstructions?: string;
}

export interface IntegrationCapabilities {
  razorpayConfigured: boolean;
  n8nConfigured: boolean;
}
