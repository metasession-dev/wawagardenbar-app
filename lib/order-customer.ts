/**
 * @requirement REQ-138 - Order detail shows the customer, never the staff member (#677)
 *
 * Orders rung up by staff carry the staff member's own account in `userId`
 * and `createdBy`. Reading the customer's name, email and phone from that
 * account showed staff details as the customer's. The linked account counts
 * as the customer only when it is not a staff account and is not the account
 * that created the order on a staff role's behalf.
 */
const STAFF_ROLES = new Set([
  'kitchen',
  'csr',
  'manager',
  'admin',
  'super-admin',
]);

interface LinkedUser {
  _id?: unknown;
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  roles?: string[];
}

export interface OrderCustomerSource {
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
  userId?: unknown;
  createdBy?: unknown;
  createdByRole?: string;
  dineInDetails?: { tableNumber?: string } | null;
}

export interface OrderCustomer {
  name: string;
  email?: string;
  phone?: string;
}

function idOf(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'object' && value !== null && '_id' in value) {
    return String((value as { _id: unknown })._id);
  }
  return String(value);
}

function linkedCustomer(order: OrderCustomerSource): LinkedUser | null {
  const u = order.userId as LinkedUser | undefined;
  if (!u || typeof u !== 'object' || !('name' in u || 'email' in u)) {
    return null;
  }
  const roles = [u.role, ...(u.roles ?? [])].filter(Boolean) as string[];
  if (roles.some((r) => STAFF_ROLES.has(r))) return null;
  const createdBy = idOf(order.createdBy);
  if (
    createdBy &&
    createdBy === idOf(u) &&
    order.createdByRole &&
    order.createdByRole !== 'customer'
  ) {
    return null;
  }
  return u;
}

export function resolveOrderCustomer(
  order: OrderCustomerSource
): OrderCustomer {
  const user = linkedCustomer(order);
  return {
    name:
      order.guestName ||
      user?.name ||
      order.dineInDetails?.tableNumber ||
      'Guest',
    email: order.guestEmail || user?.email,
    phone: order.guestPhone || user?.phone,
  };
}
