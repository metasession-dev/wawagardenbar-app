/**
 * @requirement REQ-056 — WhatsApp inbound-message router
 *
 * Persists every inbound WhatsApp message we receive, with the
 * classifier output and the routing decision the router took.
 * Companion to REQ-055's NotificationLog: outbound audit trail there,
 * inbound audit trail here.
 *
 * Forensic surface for "the customer says they messaged us — what did
 * we do with it?" + the data backing future support-queue UI.
 */
import { Schema, model, models, type Model, type Document } from 'mongoose';

export type IncomingCustomerState =
  | 'new'
  | 'signing_up'
  | 'active'
  | 'dormant'
  | 'phone_mismatch';

export type IncomingMessageIntent =
  | 'opt_out'
  | 'opt_in'
  | 'chat_with_staff'
  // REQ-126 — "order" gets the menu link; status enquiries raise an urgent ticket.
  | 'order_start'
  | 'order_status'
  // REQ-128 (REQ-WA-019) — a short "cancel" message from the order's own phone.
  | 'order_cancel'
  // REQ-129 (REQ-WA-020) — a short booking message gets the /book link.
  | 'booking'
  | 'support_text';

export interface IIncomingMessage extends Document {
  from: string;
  body: string | null;
  messageType: string;
  messageId: string;
  classifiedState: IncomingCustomerState;
  classifiedIntent: IncomingMessageIntent;
  actionTaken: string;
  userId: string | null;
  receivedAt: Date;
  /** REQ-131 (REQ-PRIVACY-006) — set when `body` was cleared by the 12-month retention job. */
  contentPurgedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const incomingMessageSchema = new Schema<IIncomingMessage>(
  {
    from: { type: String, required: true },
    body: { type: String, default: null },
    messageType: { type: String, required: true },
    messageId: { type: String, required: true, unique: true },
    classifiedState: {
      type: String,
      required: true,
      enum: ['new', 'signing_up', 'active', 'dormant', 'phone_mismatch'],
    },
    classifiedIntent: {
      type: String,
      required: true,
      enum: [
        'opt_out',
        'opt_in',
        'chat_with_staff',
        'order_start',
        'order_status',
        'order_cancel',
        'booking',
        'support_text',
      ],
    },
    actionTaken: { type: String, required: true },
    userId: { type: String, default: null },
    receivedAt: { type: Date, default: () => new Date() },
    contentPurgedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Indexes:
//   - from + receivedAt: "show me this customer's recent inbound traffic"
//   - messageId: unique; dedup if Meta retries
//   - receivedAt: admin recent-inbound view
incomingMessageSchema.index({ from: 1, receivedAt: -1 });
incomingMessageSchema.index({ receivedAt: -1 });

const IncomingMessageModel: Model<IIncomingMessage> =
  (models.IncomingMessage as Model<IIncomingMessage>) ||
  model<IIncomingMessage>('IncomingMessage', incomingMessageSchema);

export default IncomingMessageModel;
