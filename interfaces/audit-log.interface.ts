import { Types } from 'mongoose';

export type AuditAction =
  | 'user.create'
  | 'user.update'
  | 'user.delete'
  | 'user.delete_request'
  | 'user.role-change'
  | 'user.password-reset'
  | 'user.password-change'
  | 'user.status-change'
  | 'menu.create'
  | 'menu.update'
  | 'menu.delete'
  | 'inventory.update'
  | 'order.update'
  | 'order.items.kitchen_status'
  | 'order.cancel'
  | 'order.delete'
  | 'order.manual_payment'
  | 'order.partial_payment'
  | 'order.price_override'
  | 'refund.requested'
  | 'refund.approved'
  | 'refund.rejected'
  | 'refund.processed'
  | 'refund.failed'
  | 'booking.status_changed'
  | 'booking.assigned'
  | 'booking.note_added'
  | 'booking.replied'
  | 'reward.create'
  | 'reward.update'
  | 'reward.delete'
  | 'settings.update'
  | 'tab.manual_payment'
  | 'tab.partial_payment'
  | 'tab.delete'
  | 'tab.write_off'
  | 'admin.create'
  | 'admin.login'
  | 'admin.logout'
  | 'admin.login-failed'
  | 'admin.account-locked'
  | 'admin.permissions-updated'
  | 'admin.roles-updated'
  | 'expense.create'
  | 'expense.update'
  | 'expense.delete'
  | 'expense.uploaded_expense_updated'
  | 'expense.uploaded_expense_approved'
  | 'expense.uploaded_expense_rejected'
  | 'expense.uploaded_expense_deleted'
  | 'expense.uploaded_expenses_bulk_deleted'
  | 'inventory.snapshot_submitted'
  | 'inventory.snapshot_edited'
  | 'inventory.snapshot_approved'
  | 'inventory.snapshot_rejected'
  | 'inventory.stock_transferred'
  | 'inventory.batch_transfer'
  | 'inventory.location_tracking_enabled'
  | 'inventory.stock_added_to_location'
  | 'inventory.stock_deducted_from_location'
  | 'settings.inventory_locations_updated'
  | 'settings.whatsapp_notification_switches_updated'
  // REQ-066 AC10 — operator-initiated retry of a stuck deduction via
  // the /dashboard/incidents page. Both success + failure paths log.
  | 'incidents.retry_deduction_succeeded'
  | 'incidents.retry_deduction_failed'
  | 'incidents.retry_deduction_partial';

export interface IAuditLog {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  userEmail: string;
  userRole: string;
  action: AuditAction;
  resource: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}
