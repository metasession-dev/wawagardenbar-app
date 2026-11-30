/**
 * @requirement REQ-131 — WhatsApp template status (AC3, AC4)
 * @srs REQ-WA-021, REQ-WA-022
 *
 * The last known Meta status of each template for this environment's account,
 * written from the signed `message_template_status_update` webhook and
 * refreshed from the Graph API. Names, statuses and Meta's rejection reason
 * only.
 */
import { Schema, model, models, type Model, type Document } from 'mongoose';

export type TemplateStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'REJECTED'
  | 'PAUSED'
  | 'DISABLED'
  | 'IN_APPEAL'
  | 'FLAGGED'
  | 'REINSTATED'
  | 'UNKNOWN';

export interface IWhatsAppTemplateStatus extends Document {
  name: string;
  language: string;
  status: TemplateStatus;
  /** Meta's reason for a rejection, when given. */
  reason: string | null;
  source: 'webhook' | 'api';
  /** When Meta last told us (webhook event time or API read time). */
  statusAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const templateStatusSchema = new Schema<IWhatsAppTemplateStatus>(
  {
    name: { type: String, required: true },
    language: { type: String, required: true, default: 'en' },
    status: { type: String, required: true, default: 'UNKNOWN' },
    reason: { type: String, default: null },
    source: { type: String, enum: ['webhook', 'api'], default: 'api' },
    statusAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true }
);

templateStatusSchema.index({ name: 1, language: 1 }, { unique: true });

const WhatsAppTemplateStatusModel: Model<IWhatsAppTemplateStatus> =
  (models.WhatsAppTemplateStatus as Model<IWhatsAppTemplateStatus>) ||
  model<IWhatsAppTemplateStatus>(
    'WhatsAppTemplateStatus',
    templateStatusSchema
  );

export default WhatsAppTemplateStatusModel;
