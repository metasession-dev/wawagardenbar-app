/**
 * @requirement REQ-131 — Messaging health state (AC2, AC4)
 * @srs REQ-PRIVACY-006, REQ-WA-022
 *
 * Small keyed state for the scheduler: when the retention job last ran and what
 * it did, which health conditions are currently breached (so each breach raises
 * one alert, not one per tick). Holds counts and timestamps only — never
 * message content or secrets.
 */
import { Schema, model, models, type Model, type Document } from 'mongoose';

export interface IMessagingHealthState extends Document {
  key: string;
  value: Record<string, unknown>;
  updatedAt: Date;
}

const messagingHealthStateSchema = new Schema<IMessagingHealthState>(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

const MessagingHealthStateModel: Model<IMessagingHealthState> =
  (models.MessagingHealthState as Model<IMessagingHealthState>) ||
  model<IMessagingHealthState>(
    'MessagingHealthState',
    messagingHealthStateSchema
  );

export default MessagingHealthStateModel;
