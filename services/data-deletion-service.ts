/**
 * @requirement REQ-131 — Customer data deletion and anonymisation (AC1)
 * @srs REQ-PRIVACY-005
 *
 * ADR-016: delete a customer's content, anonymise the records that carry money
 * (orders, payments, tabs, refunds) so accounting still adds up, and delete the
 * user record last. Idempotent: running it again for a user that no longer
 * exists changes nothing. Only the id and the verified phone of the user
 * concerned select rows (`lib/customer-data-scope.ts`).
 */
import { Types } from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import {
  customerFilters,
  customerIdentity,
  type CustomerDataCollection,
} from '@/lib/customer-data-scope';
import { UserModel } from '@/models';
import OrderModel from '@/models/order-model';
import PaymentModel from '@/models/payment-model';
import TabModel from '@/models/tab-model';
import RefundModel from '@/models/refund-model';
import BookingModel from '@/models/booking-model';
import SupportTicketModel from '@/models/support-ticket-model';
import NotificationLogModel from '@/models/notification-log-model';
import IncomingMessageModel from '@/models/incoming-message-model';
import RewardModel from '@/models/reward-model';
import PointsTransactionModel from '@/models/points-transaction-model';
import InstagramPostCreditModel from '@/models/instagram-post-credit-model';
import StaffNotificationModel from '@/models/staff-notification-model';

export type DeletionCounts = Record<CustomerDataCollection, number>;

export interface DeletionResult {
  userId: string;
  /** Rows deleted (content) or anonymised (money records), per collection. */
  counts: DeletionCounts;
  /** Staff alerts that targeted this user and no longer do. */
  staffAlertsUnlinked: number;
}

const REMOVED = '[removed]';

export class DataDeletionService {
  /**
   * Remove or anonymise everything held about `userId`, then delete the user.
   * Returns `null` when the user no longer exists (already deleted).
   */
  static async eraseCustomer(userId: string): Promise<DeletionResult | null> {
    await connectDB();
    if (!Types.ObjectId.isValid(userId)) return null;

    const user = await UserModel.findById(userId)
      .select('phone phoneVerified whatsappVerifiedAt')
      .lean<{
        _id: unknown;
        phone?: string;
        phoneVerified?: boolean;
        whatsappVerifiedAt?: Date;
      } | null>();
    if (!user) return null;

    const identity = customerIdentity(user);
    const f = customerFilters(identity, (v) => new Types.ObjectId(v));

    // 1. Content: delete. Ticket ids are read first so refunds that point at a
    // deleted ticket can be unlinked.
    const tickets = await SupportTicketModel.find(f.supportTickets)
      .select('_id')
      .lean<Array<{ _id: Types.ObjectId }>>();
    const ticketIds = tickets.map((t) => t._id);

    const [messages, logs, ticketDel, bookings, rewards, points, credits] =
      await Promise.all([
        IncomingMessageModel.deleteMany(f.incomingMessages),
        NotificationLogModel.deleteMany(f.notificationLogs),
        SupportTicketModel.deleteMany(f.supportTickets),
        BookingModel.deleteMany(f.bookings),
        RewardModel.deleteMany(f.rewards),
        PointsTransactionModel.deleteMany(f.pointsTransactions),
        InstagramPostCreditModel.deleteMany(f.instagramPostCredits),
      ]);

    // 2. Money records: keep, remove the person. updateMany does not run
    // schema validators, so required string fields can be overwritten.
    const orderIds = (
      await OrderModel.find(f.orders)
        .select('_id')
        .lean<Array<{ _id: Types.ObjectId }>>()
    ).map((o) => o._id);

    const orders = await OrderModel.updateMany(f.orders, {
      $unset: {
        userId: '',
        guestName: '',
        guestPhone: '',
        guestEmail: '',
        'deliveryDetails.address.street2': '',
        'deliveryDetails.deliveryInstructions': '',
      },
    });
    // The street is required on a delivery address; blank it rather than unset.
    await OrderModel.updateMany(
      {
        _id: { $in: orderIds },
        'deliveryDetails.address.street': { $exists: true },
      },
      { $set: { 'deliveryDetails.address.street': REMOVED } }
    );

    const payments = await PaymentModel.updateMany(f.payments, {
      $unset: { userId: '' },
      $set: {
        'metadata.customerEmail': 'removed@removed.invalid',
        'metadata.customerName': REMOVED,
      },
    });

    const tabs = await TabModel.updateMany(f.tabs, {
      $unset: { userId: '', customerEmail: '', customerPhone: '' },
      $set: { customerName: REMOVED },
    });

    const refunds = await RefundModel.updateMany(f.refunds, {
      $set: { requestedBy: null },
    });
    if (ticketIds.length > 0) {
      await RefundModel.updateMany(
        { supportTicketId: { $in: ticketIds } },
        { $set: { supportTicketId: null } }
      );
    }

    // 3. A staff user's alerts: stop targeting the deleted user.
    const unlinked = await StaffNotificationModel.updateMany(
      { targetUserIds: identity.userId },
      { $pull: { targetUserIds: identity.userId } }
    );

    // 4. The user record (and with it any verified alert number) goes last, so
    // a failure above leaves the user in place and the request can be retried.
    await UserModel.findByIdAndDelete(userId);

    return {
      userId: identity.userId,
      counts: {
        incomingMessages: messages.deletedCount ?? 0,
        notificationLogs: logs.deletedCount ?? 0,
        supportTickets: ticketDel.deletedCount ?? 0,
        bookings: bookings.deletedCount ?? 0,
        rewards: rewards.deletedCount ?? 0,
        pointsTransactions: points.deletedCount ?? 0,
        instagramPostCredits: credits.deletedCount ?? 0,
        orders: orders.modifiedCount ?? 0,
        payments: payments.modifiedCount ?? 0,
        tabs: tabs.modifiedCount ?? 0,
        refunds: refunds.modifiedCount ?? 0,
      },
      staffAlertsUnlinked: unlinked.modifiedCount ?? 0,
    };
  }
}
