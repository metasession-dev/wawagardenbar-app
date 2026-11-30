import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { NextResponse } from 'next/server';
import { sessionOptions, SessionData } from '@/lib/session';
import { connectDB } from '@/lib/mongodb';
import { checkRateLimit } from '@/lib/rate-limit';
import { UserModel } from '@/models';
import OrderModel from '@/models/order-model';
import PointsTransactionModel from '@/models/points-transaction-model';
import TabModel from '@/models/tab-model';
import RewardModel from '@/models/reward-model';
import SupportTicketModel from '@/models/support-ticket-model';
import NotificationLogModel from '@/models/notification-log-model';
import IncomingMessageModel from '@/models/incoming-message-model';
import InstagramPostCreditModel from '@/models/instagram-post-credit-model';
import BookingModel from '@/models/booking-model';
import RefundModel from '@/models/refund-model';
import { customerFilters, customerIdentity } from '@/lib/customer-data-scope';

const RATE_LIMIT_MS = 60_000;

/**
 * @requirement REQ-065 — Self-service data export (#117 P4 #19)
 *
 * GET /api/user/export — returns the logged-in user's full data footprint
 * as a downloadable JSON document. Session-gated; rate-limited at one
 * request per user per 60 seconds.
 *
 * REQ-131 adds bookings and refunds and matches inbound messages and tickets
 * by the user's verified phone as well as by id (11 collections). The
 * projection covers every model that stores something
 * tied to the user. The find filter is keyed on `session.userId` for
 * every query — no cross-user reads possible from the endpoint shape.
 * User-doc secrets (verificationPin, pinExpiresAt, sessionToken) are
 * projected out explicitly.
 */
export async function GET(): Promise<Response> {
  const cookieStore = await cookies();
  const session = await getIronSession<SessionData>(
    cookieStore,
    sessionOptions
  );

  if (!session.isLoggedIn || !session.userId) {
    return NextResponse.json(
      { error: 'Authentication required' },
      { status: 401 }
    );
  }

  const rate = checkRateLimit(`export:${session.userId}`, RATE_LIMIT_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit — try again in ${rate.retryAfterSec} seconds`,
        retryAfterSec: rate.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSec) },
      }
    );
  }

  try {
    await connectDB();
    const userId = session.userId;

    // REQ-131 (REQ-PRIVACY-004) — the same scope the deletion uses
    // (`lib/customer-data-scope.ts`): the user's id and, for rows that can
    // exist before an account link, the user's own verified phone.
    const profile = await UserModel.findById(userId)
      .select('-verificationPin -pinExpiresAt -sessionToken')
      .lean();
    const identity = customerIdentity({
      _id: userId,
      phone: (profile as { phone?: string } | null)?.phone,
      phoneVerified: (profile as { phoneVerified?: boolean } | null)
        ?.phoneVerified,
      whatsappVerifiedAt: (profile as { whatsappVerifiedAt?: Date } | null)
        ?.whatsappVerifiedAt,
    });
    // Mongoose casts the string id to an ObjectId for the ObjectId fields.
    const f = customerFilters(identity, (v) => v);

    const orders = await OrderModel.find(f.orders)
      .sort({ createdAt: -1 })
      .lean();
    const orderIds = orders.map((o) => o._id);

    const [
      pointsTransactions,
      tabs,
      rewards,
      supportTickets,
      notificationLog,
      incomingMessages,
      instagramPostCredits,
      bookings,
      refunds,
    ] = await Promise.all([
      PointsTransactionModel.find(f.pointsTransactions)
        .sort({ createdAt: -1 })
        .lean(),
      TabModel.find(f.tabs).sort({ createdAt: -1 }).lean(),
      RewardModel.find(f.rewards).sort({ createdAt: -1 }).lean(),
      SupportTicketModel.find(f.supportTickets).sort({ createdAt: -1 }).lean(),
      NotificationLogModel.find(f.notificationLogs)
        .sort({ attemptedAt: -1 })
        .lean(),
      IncomingMessageModel.find(f.incomingMessages)
        .sort({ receivedAt: -1 })
        .lean(),
      InstagramPostCreditModel.find(f.instagramPostCredits)
        .sort({ postedAt: -1 })
        .lean(),
      BookingModel.find(f.bookings).sort({ createdAt: -1 }).lean(),
      // Refunds belong to the customer's orders, or were requested by them.
      RefundModel.find({
        $or: [{ orderId: { $in: orderIds } }, f.refunds],
      })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const exportedAt = new Date().toISOString();
    const filename = `wawa-data-${userId}-${exportedAt.slice(0, 10)}.json`;

    return NextResponse.json(
      {
        exportedAt,
        userId,
        profile,
        orders,
        pointsTransactions,
        tabs,
        rewards,
        supportTickets,
        notificationLog,
        incomingMessages,
        instagramPostCredits,
        bookings,
        refunds,
      },
      {
        headers: {
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      }
    );
  } catch (error) {
    console.error('[data-export] failed:', error);
    return NextResponse.json(
      { error: 'Failed to build data export' },
      { status: 500 }
    );
  }
}
