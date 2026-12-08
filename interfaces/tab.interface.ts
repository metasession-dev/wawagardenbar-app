import { Types } from 'mongoose';

export type TabStatus = 'open' | 'settling' | 'closed';

/**
 * @requirement REQ-012 - Partial payment record for tabs
 * @requirement REQ-035 - per-row tipAmount
 * @requirement REQ-036 - independent per-row tipPaymentMethod (falls back to paymentType)
 */
/**
 * REQ-139 — one order line covered by a partial payment (ADR-017). A line is
 * identified by its order and its index in `order.items`. `amount` is the line's
 * payable amount in naira (price after discount plus its share of any fee).
 */
export interface IPaymentAllocationItem {
  orderId: Types.ObjectId;
  lineIndex: number;
  name: string;
  quantity: number;
  amount: number;
}

export interface IPartialPayment {
  /** Subdocument id; order lines point at it via `paidViaPaymentId`. */
  _id?: Types.ObjectId;
  amount: number;
  note: string;
  paymentType: 'cash' | 'transfer' | 'card';
  paymentReference?: string;
  processedBy: Types.ObjectId;
  paidAt: Date;
  /**
   * REQ-139 — business day the payment counts on, stamped when it was taken
   * with the cutoff in force then. Absent on older rows (the report falls back
   * to the payment time).
   */
  businessDate?: Date;
  /**
   * REQ-035 — tip on this partial-payment row. Defaults to 0. Tab-level
   * `tipAmount` is recomputed server-side as the sum of these via
   * TabModel.pre('save').
   */
  tipAmount?: number;
  /**
   * REQ-036 — independent tip payment method. Optional; when unset, the
   * daily-report aggregator falls back to this row's `paymentType`.
   */
  tipPaymentMethod?: 'cash' | 'transfer' | 'card';
  /**
   * REQ-139 — the items this payment covers. Absent on payments recorded
   * before REQ-139: they stay valid and are reported as "unallocated".
   */
  allocation?: IPaymentAllocationItem[];
}

/**
 * @requirement REQ-098 - Write-off record stamped on a tab/order when
 * reclassified as uncollectible bad debt (ADR-003: nested subdocument, not
 * a flat triplet, so the four facts always travel/read together).
 */
export interface IWriteOff {
  amount: number;
  reason: string;
  writtenOffBy: Types.ObjectId;
  writtenOffAt: Date;
}

export interface ITab {
  _id: Types.ObjectId;
  tabNumber: string;
  customName?: string;
  tableNumber: string;
  userId?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  createdByRole?: import('./user.interface').UserRole;
  openedByStaffId?: Types.ObjectId;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  guestId?: string;
  status: TabStatus;
  orders: Types.ObjectId[];
  subtotal: number;
  serviceFee: number;
  tax: number;
  deliveryFee: number;
  discountTotal: number;
  tipAmount: number;
  total: number;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'written-off';
  paymentReference?: string;
  transactionReference?: string;
  partialPayments: IPartialPayment[];
  paidAt?: Date;
  businessDate?: Date;
  openedAt: Date;
  closedAt?: Date;
  reconciled?: boolean;
  reconciledAt?: Date;
  reconciledBy?: Types.ObjectId;
  // REQ-098 — see IWriteOff; set only by TabService.writeOffTab().
  writeOff?: IWriteOff;
  createdAt: Date;
  updatedAt: Date;
}
