import mongoose, { Schema, Model } from 'mongoose';
import { randomBytes } from 'crypto';
import {
  IOrder,
  IOrderItem,
  IDeliveryDetails,
  IPickupDetails,
  IDineInDetails,
  IInventoryDeductionDetail,
  ILinkedDeductionResult,
  OrderType,
  OrderStatus,
} from '../interfaces';
import { PAYMENT_METHODS_FULL } from '../interfaces/payment-method.interface';

/**
 * @requirement REQ-087 — inventoryDeductionDetails subdocument schema
 * for per-item deduction tracking with skip-on-retry.
 */

const orderItemSchema = new Schema<IOrderItem>(
  {
    menuItemId: {
      type: Schema.Types.ObjectId,
      ref: 'MenuItem',
      required: true,
    },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    portionSize: {
      type: String,
      enum: ['full', 'half', 'quarter'],
      default: 'full',
    },
    portionMultiplier: {
      type: Number,
      default: 1.0,
      min: 0.25,
      max: 1.0,
    },
    customizations: [
      {
        name: { type: String, required: true },
        option: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
      },
    ],
    specialInstructions: { type: String },
    subtotal: { type: Number, required: true, min: 0 },
    costPerUnit: { type: Number, required: true, min: 0, default: 0 },
    // REQ-139: 'portion' = costPerUnit already scaled to this line's portion.
    costBasis: { type: String, enum: ['portion'] },
    totalCost: { type: Number, required: true, min: 0, default: 0 },
    grossProfit: { type: Number, required: true, default: 0 },
    profitMargin: { type: Number, required: true, default: 0 },
    // REQ-094: report taxonomy is captured on the order line so a later
    // menu-item reclassification cannot rewrite financial history.
    mainCategoryAtSale: { type: String },
    categoryAtSale: { type: String },
    categoryAtSaleSource: {
      type: String,
      enum: ['sale_time', 'legacy_current_menu_fallback'],
    },
    originalPrice: { type: Number, required: false },
    priceOverridden: { type: Boolean, default: false },
    priceOverrideReason: { type: String, required: false },
    priceOverriddenBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    priceOverriddenAt: { type: Date, required: false },
    // REQ-139: item-level paid state, set by a partial payment (ADR-017).
    paidAt: { type: Date },
    paidViaPaymentId: { type: Schema.Types.ObjectId },
    // REQ-144: per-item kitchen state. NO default (see IOrderItem).
    kitchenStatus: {
      type: String,
      enum: ['pending', 'preparing', 'ready', 'completed'],
    },
  },
  { _id: false }
);

const deliveryDetailsSchema = new Schema<IDeliveryDetails>(
  {
    address: {
      street: { type: String, required: true },
      street2: { type: String, required: false },
      city: { type: String, required: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: false },
      country: { type: String, required: true },
    },
    deliveryInstructions: { type: String },
    estimatedDeliveryTime: { type: Date },
    actualDeliveryTime: { type: Date },
  },
  { _id: false }
);

const pickupDetailsSchema = new Schema<IPickupDetails>(
  {
    preferredPickupTime: { type: Date, required: true },
    actualPickupTime: { type: Date },
  },
  { _id: false }
);

const dineInDetailsSchema = new Schema<IDineInDetails>(
  {
    tableNumber: { type: String, required: true },
    qrCodeScanned: { type: Boolean, default: false },
  },
  { _id: false }
);

const linkedDeductionSchema = new Schema<ILinkedDeductionResult>(
  {
    inventoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Inventory',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'deducted', 'failed'],
      default: 'pending',
    },
    error: { type: String },
  },
  { _id: false }
);

const inventoryDeductionDetailSchema = new Schema<IInventoryDeductionDetail>(
  {
    menuItemId: {
      type: Schema.Types.ObjectId,
      ref: 'MenuItem',
      required: true,
    },
    itemName: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'deducted', 'failed'],
      default: 'pending',
    },
    error: { type: String },
    deductedAt: { type: Date },
    quantity: { type: Number, required: true },
    linkedDeductions: { type: [linkedDeductionSchema], default: [] },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
    },
    idempotencyKey: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdByRole: {
      type: String,
      enum: ['customer', 'csr', 'admin', 'super-admin'],
      default: 'customer',
    },
    // REQ-120 — customer vs staff creation, and the entry point. `origin`
    // defaults to 'staff' so every staff writer stays valid; the customer
    // order service sets 'customer' explicitly.
    origin: {
      type: String,
      enum: ['customer', 'staff'],
      required: true,
      default: 'staff',
      index: true,
    },
    channel: {
      type: String,
      enum: ['web', 'whatsapp_link', 'public_api', 'staff_dashboard'],
    },
    // REQ-124 — statuses already messaged to the customer (once-per-status claim).
    notifiedStatuses: { type: [String], default: [] },
    guestEmail: { type: String, lowercase: true, trim: true },
    guestName: { type: String, trim: true },
    guestPhone: { type: String, trim: true },
    tabId: { type: Schema.Types.ObjectId, ref: 'Tab' },
    orderType: {
      type: String,
      enum: ['dine-in', 'pickup', 'delivery', 'pay-now'] as OrderType[],
      required: true,
    },
    status: {
      type: String,
      enum: [
        'pending',
        'confirmed',
        'preparing',
        'ready',
        'out-for-delivery',
        'delivered',
        'completed',
        'cancelled',
      ] as OrderStatus[],
      default: 'pending',
    },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    serviceFee: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    deliveryFee: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    tipAmount: { type: Number, default: 0, min: 0 },
    // REQ-035 — payment method the *tip* arrived on. Optional and
    // independent of `paymentMethod` (customer can pay card and tip cash).
    // Validated below: required iff `tipAmount > 0`.
    tipPaymentMethod: {
      type: String,
      enum: [...PAYMENT_METHODS_FULL],
    },
    total: { type: Number, required: true, min: 0 },
    totalCost: { type: Number, default: 0, min: 0 },
    grossProfit: { type: Number, default: 0 },
    profitMargin: { type: Number, default: 0 },
    operationalCosts: {
      delivery: { type: Number, default: 0, min: 0 },
      packaging: { type: Number, default: 0, min: 0 },
      processing: { type: Number, default: 0, min: 0 },
    },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    paymentReference: { type: String },
    transactionReference: { type: String },
    paymentMethod: {
      type: String,
      enum: [...PAYMENT_METHODS_FULL],
    },
    paymentStatus: {
      type: String,
      enum: [
        'pending',
        'paid',
        'failed',
        'cancelled',
        'refunded',
        'partially_refunded',
        'written-off',
        'payment_mismatch',
      ],
      default: 'pending',
    },
    // REQ-128 — kobo already reserved by pending or processed refunds (cap guard, ADR-015).
    refundReservedKobo: { type: Number, default: 0, min: 0 },
    // REQ-123 — customer payment (Paystack hosted checkout), stable per order.
    paymentProvider: { type: String, enum: ['paystack', 'monnify'] },
    checkoutUrl: { type: String },
    paystackAccessCode: { type: String },
    paymentLinkSentAt: { type: Date },
    cancelReason: { type: String },
    paidAt: { type: Date },
    // REQ-139 — partial payments on a single (non-tab) order; same row shape
    // as TabModel.partialPayments, incl. the item allocation.
    partialPayments: {
      type: [
        {
          amount: { type: Number, required: true, min: 0 },
          note: { type: String, required: true },
          paymentType: {
            type: String,
            enum: ['cash', 'transfer', 'card'],
            required: true,
          },
          paymentReference: { type: String },
          processedBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          paidAt: { type: Date, default: Date.now },
          businessDate: { type: Date },
          tipAmount: { type: Number, default: 0, min: 0 },
          tipPaymentMethod: {
            type: String,
            enum: ['cash', 'transfer', 'card'],
          },
          allocation: {
            type: [
              {
                orderId: {
                  type: Schema.Types.ObjectId,
                  ref: 'Order',
                  required: true,
                },
                lineIndex: { type: Number, required: true, min: 0 },
                name: { type: String, required: true },
                quantity: { type: Number, required: true, min: 1 },
                amount: { type: Number, required: true, min: 0 },
                _id: false,
              },
            ],
            default: undefined,
          },
        },
      ],
      default: undefined,
    },
    businessDate: { type: Date },
    deliveryDetails: { type: deliveryDetailsSchema },
    pickupDetails: { type: pickupDetailsSchema },
    dineInDetails: { type: dineInDetailsSchema },
    specialInstructions: { type: String },
    estimatedWaitTime: { type: Number, required: true, min: 0 },
    actualWaitTime: { type: Number, min: 0 },
    statusHistory: [
      {
        status: {
          type: String,
          enum: [
            'pending',
            'confirmed',
            'preparing',
            'ready',
            'out-for-delivery',
            'delivered',
            'completed',
            'cancelled',
          ] as OrderStatus[],
          required: true,
        },
        timestamp: { type: Date, default: Date.now },
        note: { type: String },
      },
    ],
    rating: { type: Number, min: 1, max: 5 },
    review: { type: String },
    inventoryDeducted: { type: Boolean, default: false },
    inventoryDeductedAt: { type: Date },
    inventoryDeductedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    inventoryDeductionDetails: {
      type: [inventoryDeductionDetailSchema],
      default: [],
    },
    // REQ-096 — soft-delete (ADR-002): additive fields, no migration.
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    estimatedCompletionTime: { type: Date },
    preparationStartedAt: { type: Date },
    kitchenPriority: {
      type: String,
      enum: ['normal', 'urgent'],
      default: 'normal',
    },
    pointsUsed: { type: Number, default: 0, min: 0 },
    pointsValue: { type: Number, default: 0, min: 0 },
    itemsPaidWithPoints: [
      {
        itemId: { type: Schema.Types.ObjectId, ref: 'MenuItem' },
        pointsUsed: { type: Number },
      },
    ],
    appliedRewards: [{ type: Schema.Types.ObjectId, ref: 'Reward' }],
    reconciled: {
      type: Boolean,
      default: false,
    },
    reconciledAt: {
      type: Date,
    },
    reconciledBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    // REQ-098 / ADR-003 — mirrors Tab's writeOff subdocument; set only by
    // TabService.writeOffTab() when the linked tab is written off.
    writeOff: {
      amount: { type: Number },
      reason: { type: String },
      writtenOffBy: { type: Schema.Types.ObjectId, ref: 'User' },
      writtenOffAt: { type: Date },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, orderType: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ businessDate: 1 });
orderSchema.index({ guestEmail: 1 });
// REQ-123 — webhook lookup by reference, and the unpaid-order jobs.
orderSchema.index({ paymentReference: 1 });
orderSchema.index({ origin: 1, paymentStatus: 1, status: 1, createdAt: 1 });

orderSchema.pre('save', function preSave() {
  if (this.isNew) {
    if (!this.idempotencyKey) {
      const timestamp = Date.now();
      const randomString = randomBytes(8).toString('hex');
      this.idempotencyKey = `checkout-${timestamp}-${randomString}`;
    }

    this.statusHistory = [
      {
        status: this.status,
        timestamp: new Date(),
      },
    ];
  }
});

// REQ-035 — invariant: a non-zero tip must declare its payment method.
// Mongoose `validate` runs before `save`, so this catches both new docs
// and updates that mutate either field.
orderSchema.pre('validate', function preValidateTip() {
  const tip = this.tipAmount ?? 0;
  if (tip > 0 && !this.tipPaymentMethod) {
    throw new Error(
      'Order: tipPaymentMethod is required when tipAmount > 0 (REQ-035)'
    );
  }
});

const OrderModel: Model<IOrder> =
  mongoose.models.Order || mongoose.model<IOrder>('Order', orderSchema);

export default OrderModel;
