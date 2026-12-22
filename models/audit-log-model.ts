import mongoose, { Schema, Model } from 'mongoose';
import { IAuditLog } from '../interfaces/audit-log.interface';

const auditLogSchema = new Schema<IAuditLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userEmail: { type: String, required: true },
    userRole: { type: String, required: true },
    action: {
      type: String,
      required: true,
      enum: [
        'user.create',
        'user.update',
        'user.delete',
        'user.delete_request',
        'user.role-change',
        'user.password-reset',
        'user.password-change',
        'user.status-change',
        'menu.create',
        'menu.update',
        'menu.delete',
        'inventory.update',
        'inventory.snapshot_submitted',
        'inventory.snapshot_approved',
        'inventory.snapshot_rejected',
        'order.update',
        'order.items.kitchen_status',
        'order.cancel',
        'order.delete',
        'order.manual_payment',
        'order.partial_payment',
        'reward.create',
        'reward.update',
        'reward.delete',
        'settings.update',
        'tab.manual_payment',
        'tab.partial_payment',
        'tab.delete',
        'tab.write_off',
        'admin.create',
        'admin.login',
        'admin.logout',
        'admin.login-failed',
        'admin.account-locked',
        'admin.permissions-updated',
        'admin.roles-updated',
        'expense.create',
        'expense.update',
        'expense.delete',
        'expense.uploaded_expense_updated',
        'expense.uploaded_expense_approved',
        'expense.uploaded_expense_rejected',
        'expense.uploaded_expense_deleted',
        'expense.uploaded_expenses_bulk_deleted',
        'inventory.snapshot_edited',
        'inventory.stock_transferred',
        'inventory.batch_transfer',
        'inventory.location_tracking_enabled',
        'inventory.stock_added_to_location',
        'inventory.stock_deducted_from_location',
        'settings.inventory_locations_updated',
        'settings.whatsapp_notification_switches_updated',
        'order.price_override',
        'refund.requested',
        'refund.approved',
        'refund.rejected',
        'refund.processed',
        'refund.failed',
        'booking.status_changed',
        'booking.assigned',
        'booking.note_added',
        'booking.replied',
      ],
    },
    resource: { type: String, required: true },
    resourceId: { type: String },
    details: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
    userAgent: { type: String },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

// Indexes for efficient querying
auditLogSchema.index({ userId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ resource: 1, resourceId: 1 });
auditLogSchema.index({ createdAt: -1 });

const AuditLogModel: Model<IAuditLog> =
  mongoose.models.AuditLog ||
  mongoose.model<IAuditLog>('AuditLog', auditLogSchema);

export default AuditLogModel;
