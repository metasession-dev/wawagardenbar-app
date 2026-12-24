import { Types } from 'mongoose';
import type { PaymentMethod } from './payment-method.interface';
import type { IPartialPayment } from './tab.interface';

/**
 * @requirement REQ-087 — Per-item inventory deduction tracking types
 */

export type OrderType = 'dine-in' | 'pickup' | 'delivery' | 'pay-now';

/** REQ-120 — who created the order: a customer (Process A) or staff (Process B). */
export type OrderOrigin = 'customer' | 'staff';

/** REQ-120 — entry point that created the order. */
export type OrderChannel =
  | 'web'
  | 'whatsapp_link'
  | 'public_api'
  | 'staff_dashboard';

export type PortionSize = 'full' | 'half' | 'quarter';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'out-for-delivery'
  | 'delivered'
  | 'completed'
  | 'cancelled';

export interface IOrderItem {
  menuItemId: Types.ObjectId;
  name: string;
  price: number;
  quantity: number;
  portionSize: PortionSize;
  portionMultiplier: number;
  customizations: {
    name: string;
    option: string;
    price: number;
  }[];
  specialInstructions?: string;
  subtotal: number;
  costPerUnit: number;
  /** REQ-139: 'portion' = costPerUnit already scaled to this line's portion; absent = legacy full-portion cost. */
  costBasis?: 'portion';
  totalCost: number;
  grossProfit: number;
  profitMargin: number;
  /** REQ-094: immutable taxonomy captured when this line is sold. */
  mainCategoryAtSale?: string;
  /** REQ-094: immutable taxonomy captured when this line is sold. */
  categoryAtSale?: string;
  /** Distinguishes sale-time evidence from a legacy current-menu fallback. */
  categoryAtSaleSource?: 'sale_time' | 'legacy_current_menu_fallback';
  originalPrice?: number;
  priceOverridden: boolean;
  priceOverrideReason?: string;
  priceOverriddenBy?: Types.ObjectId;
  priceOverriddenAt?: Date;
  /** REQ-139: set when a partial payment covers this line; absent = unpaid. */
  paidAt?: Date;
  /** REQ-139: the partial-payment row (on the tab or order) that paid this line. */
  paidViaPaymentId?: Types.ObjectId;
  /**
   * REQ-144 (REQ-KITCHEN-012) — per-item kitchen state. Absent on every order
   * until the first item action (no schema default on purpose: a default would
   * make every old and new order look like item mode). Read it only through
   * `effectiveItemStatuses` in `lib/order-item-status.ts`.
   */
  kitchenStatus?: 'pending' | 'preparing' | 'ready' | 'completed';
}

export interface IDeliveryDetails {
  address: {
    street: string;
    street2?: string;
    city: string;
    state: string;
    postalCode?: string;
    country: string;
  };
  deliveryInstructions?: string;
  estimatedDeliveryTime?: Date;
  actualDeliveryTime?: Date;
}

export interface IPickupDetails {
  preferredPickupTime: Date;
  actualPickupTime?: Date;
}

export interface IDineInDetails {
  tableNumber: string;
  qrCodeScanned: boolean;
}

export type InventoryDeductionStatus = 'pending' | 'deducted' | 'failed';

export interface ILinkedDeductionResult {
  inventoryId: Types.ObjectId;
  status: InventoryDeductionStatus;
  error?: string;
}

export interface IInventoryDeductionDetail {
  menuItemId: Types.ObjectId;
  itemName: string;
  status: InventoryDeductionStatus;
  error?: string;
  deductedAt?: Date;
  quantity: number;
  linkedDeductions: ILinkedDeductionResult[];
}

export interface IDeductionItemResult {
  menuItemId: string;
  itemName: string;
  status: 'deducted' | 'failed' | 'skipped';
  error?: string;
  quantity: number;
  linkedResults: Array<{
    inventoryId: string;
    status: InventoryDeductionStatus;
    error?: string;
  }>;
}

export interface IDeductionResult {
  allSucceeded: boolean;
  results: IDeductionItemResult[];
}

export interface IOrder {
  _id: Types.ObjectId;
  orderNumber: string;
  idempotencyKey?: string;
  userId?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  createdByRole?: import('./user.interface').UserRole;
  /** REQ-120 */
  origin?: OrderOrigin;
  /** REQ-120 */
  channel?: OrderChannel;
  /** REQ-124 — statuses already messaged to the customer. */
  notifiedStatuses?: string[];
  guestEmail?: string;
  guestName?: string;
  guestPhone?: string;
  orderType: OrderType;
  status: OrderStatus;
  tabId?: Types.ObjectId;
  items: IOrderItem[];
  subtotal: number;
  serviceFee: number;
  tax: number;
  deliveryFee: number;
  discount: number;
  tipAmount: number;
  // REQ-035 — independent of `paymentMethod`. Required iff tipAmount > 0.
  tipPaymentMethod?: PaymentMethod;
  total: number;
  totalCost: number;
  grossProfit: number;
  profitMargin: number;
  operationalCosts: {
    delivery?: number;
    packaging?: number;
    processing?: number;
  };
  paymentId?: Types.ObjectId;
  paymentReference?: string;
  transactionReference?: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?:
    | 'pending'
    | 'paid'
    | 'failed'
    | 'cancelled'
    | 'refunded'
    | 'partially_refunded'
    | 'written-off'
    | 'payment_mismatch';
  /** REQ-128 — kobo reserved by pending or processed refunds (cap guard). */
  refundReservedKobo?: number;
  // REQ-123 — customer payment (Paystack hosted checkout), stable per order.
  paymentProvider?: 'paystack' | 'monnify';
  checkoutUrl?: string;
  paystackAccessCode?: string;
  paymentLinkSentAt?: Date;
  cancelReason?: string;
  paidAt?: Date;
  /** REQ-139: partial payments on a single order (same row shape as a tab's). */
  partialPayments?: IPartialPayment[];
  businessDate?: Date;
  deliveryDetails?: IDeliveryDetails;
  pickupDetails?: IPickupDetails;
  dineInDetails?: IDineInDetails;
  specialInstructions?: string;
  estimatedWaitTime: number;
  actualWaitTime?: number;
  statusHistory: {
    status: OrderStatus;
    timestamp: Date;
    note?: string;
  }[];
  rating?: number;
  review?: string;
  inventoryDeducted: boolean;
  inventoryDeductedAt?: Date;
  inventoryDeductedBy?: Types.ObjectId;
  inventoryDeductionDetails?: IInventoryDeductionDetail[];
  // REQ-096 — soft-delete: the document is never removed. `deleteOrder()`
  // sets these fields; every active-order query filters `isDeleted: { $ne: true }`,
  // which matches missing/undefined/false alike (no migration needed).
  isDeleted?: boolean;
  deletedAt?: Date;
  deletedBy?: Types.ObjectId;
  estimatedCompletionTime?: Date;
  preparationStartedAt?: Date;
  kitchenPriority?: 'normal' | 'urgent';
  pointsUsed: number;
  pointsValue: number;
  itemsPaidWithPoints: Array<{
    itemId: Types.ObjectId;
    pointsUsed: number;
  }>;
  appliedRewards: Types.ObjectId[];
  reconciled?: boolean;
  reconciledAt?: Date;
  reconciledBy?: Types.ObjectId;
  // REQ-098 — see ITab/IWriteOff (tab.interface.ts); set only by
  // TabService.writeOffTab() when the linked tab is written off.
  writeOff?: import('./tab.interface').IWriteOff;
  createdAt: Date;
  updatedAt: Date;
}
