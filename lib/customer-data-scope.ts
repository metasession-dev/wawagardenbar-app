/**
 * @requirement REQ-131 — Customer data scope (AC1)
 * @srs REQ-PRIVACY-004, REQ-PRIVACY-005
 *
 * One definition of "a customer's data", used by BOTH the self-service export
 * and the approved deletion so the two cannot drift apart (ADR-016).
 *
 * Matching uses only the id of the user concerned and that user's own verified
 * phone, for the rows that can exist before an account link (an inbound
 * message or a ticket from a customer who had not signed up yet). Pure: no I/O.
 *
 * The phone is matched in every stored form of the same number (#976 review):
 * Meta stores a sender as `234…`, staff type `0803…`, accounts hold `+234…`.
 */
import { phoneLookupVariants } from '@/lib/auth-utils';

/** The user the request is about. Nothing else is ever used to select rows. */
export interface CustomerIdentity {
  userId: string;
  /** The user's own phone, only when it is verified; otherwise null. */
  verifiedPhone: string | null;
  /**
   * Every stored form of the verified phone (`+234…`, `234…`, `0…`); empty
   * when there is no verified phone. Rows are matched against all of them.
   */
  phoneVariants: string[];
}

export type CustomerDataCollection =
  | 'incomingMessages'
  | 'notificationLogs'
  | 'supportTickets'
  | 'bookings'
  | 'rewards'
  | 'pointsTransactions'
  | 'instagramPostCredits'
  | 'orders'
  | 'payments'
  | 'tabs'
  | 'refunds';

/** How each collection is treated on deletion (ADR-016). */
export type DeletionTreatment = 'delete' | 'anonymise';

export const DELETION_TREATMENT: Record<
  CustomerDataCollection,
  DeletionTreatment
> = {
  incomingMessages: 'delete',
  notificationLogs: 'delete',
  supportTickets: 'delete',
  bookings: 'delete',
  rewards: 'delete',
  pointsTransactions: 'delete',
  instagramPostCredits: 'delete',
  // Money and accounting records are kept with the person removed.
  orders: 'anonymise',
  payments: 'anonymise',
  tabs: 'anonymise',
  refunds: 'anonymise',
};

/** Build an identity from a user document; an unverified phone is never used to match. */
export function customerIdentity(user: {
  _id: unknown;
  phone?: string | null;
  phoneVerified?: boolean | null;
  whatsappVerifiedAt?: Date | null;
}): CustomerIdentity {
  const verified = Boolean(user.phoneVerified || user.whatsappVerifiedAt);
  const phone = typeof user.phone === 'string' ? user.phone.trim() : '';
  const verifiedPhone = verified && phone ? phone : null;
  return {
    userId: String(user._id),
    verifiedPhone,
    phoneVariants: verifiedPhone ? phoneLookupVariants(verifiedPhone) : [],
  };
}

/** `{ $or: [...] }` over the given fields, or a plain match when there is no verified phone. */
function userOrPhone(
  id: CustomerIdentity,
  userField: string,
  phoneField: string | null
): Record<string, unknown> {
  const byUser = { [userField]: id.userId };
  if (!phoneField || id.phoneVariants.length === 0) return byUser;
  return { $or: [byUser, { [phoneField]: { $in: id.phoneVariants } }] };
}

/**
 * Mongo filters per collection. Collections whose `userId` is an ObjectId take
 * `objectId` so the caller passes mongoose's constructor (keeps this file pure).
 */
export function customerFilters(
  id: CustomerIdentity,
  objectId: (value: string) => unknown
): Record<CustomerDataCollection, Record<string, unknown>> {
  const oid = objectId(id.userId);
  return {
    incomingMessages: userOrPhone(id, 'userId', 'from'),
    notificationLogs: { userId: id.userId },
    supportTickets: userOrPhone(id, 'userId', 'customerPhone'),
    bookings: userOrPhone(id, 'userId', 'phone'),
    rewards: { userId: oid },
    pointsTransactions: { userId: oid },
    instagramPostCredits: { userId: oid },
    // A guest order placed from the customer's verified phone is theirs too.
    orders:
      id.phoneVariants.length > 0
        ? {
            $or: [{ userId: oid }, { guestPhone: { $in: id.phoneVariants } }],
          }
        : { userId: oid },
    payments: { userId: oid },
    tabs: { userId: oid },
    // Refunds hold no customer reference of their own: they belong to the
    // customer's orders (resolved by the caller from the order ids) or were
    // requested by the customer.
    refunds: { requestedBy: oid },
  };
}
