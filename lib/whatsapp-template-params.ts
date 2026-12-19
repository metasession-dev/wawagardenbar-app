/**
 * @requirement REQ-115 — one parameter builder per WhatsApp template.
 *
 * Each builder returns the header/body/button variables for its template,
 * in the order the template's `{{n}}` placeholders expect. The template
 * definitions live in `docs/whatsapp-templates/<name>.json`; the contract
 * test (`__tests__/lib/whatsapp-template-contract.test.ts`) checks that
 * every builder returns exactly as many variables as its template declares.
 */
import { format } from 'date-fns';
import type { WhatsAppTemplateParams } from '@/lib/whatsapp';
import { getCurrentBusinessDayKey } from '@/lib/business-time';

const TIME_FORMAT = 'h:mm a';
const REPLY_MAX_CHARS = 700;

type DayHours = { open: string; close: string; closed: boolean };
export interface BusinessHoursLike {
  [day: string]: DayHours;
}

function formatHHmm(hhmm: string): string {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  return format(new Date(2000, 0, 1, h, m), TIME_FORMAT);
}

export function firstNameOrFallback(name?: string | null): string {
  const first = (name ?? '').trim().split(/\s+/)[0];
  return first || 'there';
}

/**
 * REQ-142 — the Chat with Staff quick reply (third button of both welcome
 * templates) carries this payload; the inbound service routes on it.
 */
export const CHAT_WITH_STAFF_PAYLOAD = 'chat_with_staff';
const CHAT_WITH_STAFF_BUTTON = { index: 2, payload: CHAT_WITH_STAFF_PAYLOAD };

/** `welcome_new_user` = [today's opening time, today's closing time]. */
export function welcomeNewUserParams(
  businessHours: BusinessHoursLike,
  now: Date = new Date()
): WhatsAppTemplateParams {
  const today = businessHours[getCurrentBusinessDayKey(now)];
  const open =
    today && !today.closed ? formatHHmm(today.open) : 'our opening time';
  const close = today && !today.closed ? formatHHmm(today.close) : 'closing';
  return {
    bodyParams: [open, close],
    quickReplyPayloads: [CHAT_WITH_STAFF_BUTTON],
  };
}

/** `welcome_back` = [customer first name, fallback `there`]. */
export function welcomeBackParams(user: {
  firstName?: string | null;
  name?: string | null;
}): WhatsAppTemplateParams {
  return {
    bodyParams: [firstNameOrFallback(user.firstName ?? user.name)],
    quickReplyPayloads: [CHAT_WITH_STAFF_BUTTON],
  };
}

/** `support_reply` = header [ticket number], body [first name, subject, reply]. */
export function supportReplyParams(input: {
  ticketNumber: string;
  customerName?: string | null;
  subject: string;
  reply: string;
}): WhatsAppTemplateParams {
  // Meta rejects newlines/tabs and 4+ consecutive spaces inside a variable.
  const clean = (text: string) =>
    text
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/ {4,}/g, '   ')
      .trim();
  const reply = clean(input.reply);
  return {
    headerParams: [input.ticketNumber],
    bodyParams: [
      firstNameOrFallback(input.customerName),
      clean(input.subject),
      reply.length > REPLY_MAX_CHARS
        ? `${reply.slice(0, REPLY_MAX_CHARS - 1)}…`
        : reply,
    ],
  };
}

/** `account_recovery` = [last four digits of the phone on file]. */
export function accountRecoveryParams(
  phoneOnFile: string
): WhatsAppTemplateParams {
  return { bodyParams: [phoneOnFile.replace(/\D/g, '').slice(-4)] };
}

/** `order_confirmation` = [order number, total, estimated time]. */
export function orderConfirmationParams(input: {
  orderNumber: string;
  total: string;
  estimatedTime: string;
}): WhatsAppTemplateParams {
  return { bodyParams: [input.orderNumber, input.total, input.estimatedTime] };
}

/**
 * `order_status_update_v2` = body [order number, status text], URL button
 * [`<order id>?t=<tracking token>`] (REQ-124, ADR-013). The suffix comes from
 * `buildTrackingButtonSuffix` so the link opens the order for a guest.
 */
export function orderStatusUpdateV2Params(input: {
  orderNumber: string;
  statusText: string;
  trackingSuffix: string;
}): WhatsAppTemplateParams {
  return {
    bodyParams: [input.orderNumber, input.statusText],
    buttonParams: [{ index: 0, params: [input.trackingSuffix] }],
  };
}

/** REQ-128 — `order_cancelled` = body [order number, refund sentence]. */
export function orderCancelledParams(input: {
  orderNumber: string;
  refundSentence: string;
}): WhatsAppTemplateParams {
  return { bodyParams: [input.orderNumber, input.refundSentence] };
}

/** REQ-128 — `refund_processed` = body [amount, order number]. */
export function refundProcessedParams(input: {
  amountText: string;
  orderNumber: string;
}): WhatsAppTemplateParams {
  return { bodyParams: [input.amountText, input.orderNumber] };
}

/** Meta rejects newlines/tabs and 4+ consecutive spaces inside a variable. */
function cleanVariable(text: string, max = REPLY_MAX_CHARS): string {
  const clean = text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {4,}/g, '   ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * REQ-129 — `booking_received` = body [first name, "table" or "event",
 * party/guests text, date and time text, booking number].
 */
export function bookingReceivedParams(input: {
  customerName?: string | null;
  typeLabel: string;
  guestsText: string;
  whenText: string;
  bookingNumber: string;
}): WhatsAppTemplateParams {
  return {
    bodyParams: [
      firstNameOrFallback(input.customerName),
      input.typeLabel,
      input.guestsText,
      input.whenText,
      input.bookingNumber,
    ],
  };
}

/**
 * REQ-129 — `booking_update` = body [first name, booking number, update text],
 * URL button [booking id] (opens `/profile/bookings/{{1}}`).
 */
export function bookingUpdateParams(input: {
  customerName?: string | null;
  bookingNumber: string;
  bookingId: string;
  updateText: string;
}): WhatsAppTemplateParams {
  return {
    bodyParams: [
      firstNameOrFallback(input.customerName),
      input.bookingNumber,
      cleanVariable(input.updateText),
    ],
    buttonParams: [{ index: 0, params: [input.bookingId] }],
  };
}

/**
 * `receipt` = header [order number], body [items, total, payment method, points],
 * URL button [order id]. The button opens `/orders/{{1}}`, which looks the order
 * up by its database id, so the button takes the id and not the order number
 * (REQ-123: the number gave a 404 on UAT).
 */
export function receiptParams(input: {
  orderNumber: string;
  orderId: string;
  itemsList: string;
  total: string;
  paymentMethod: string;
  pointsEarned: string;
}): WhatsAppTemplateParams {
  return {
    headerParams: [input.orderNumber],
    bodyParams: [
      input.itemsList,
      input.total,
      input.paymentMethod,
      input.pointsEarned,
    ],
    buttonParams: [{ index: 0, params: [input.orderId] }],
  };
}

/** `reward_earned` = [first name, points earned, new balance, naira equivalent]. */
export function rewardEarnedParams(input: {
  firstName?: string | null;
  pointsEarned: string;
  newBalance: string;
  nairaEquivalent: string;
}): WhatsAppTemplateParams {
  return {
    bodyParams: [
      firstNameOrFallback(input.firstName),
      input.pointsEarned,
      input.newBalance,
      input.nairaEquivalent,
    ],
  };
}

/** `reward_expiring_soon` = [first name, expiring points, days remaining, naira equivalent]. */
export function rewardExpiringSoonParams(input: {
  firstName?: string | null;
  expiringPoints: string;
  daysRemaining: string;
  nairaEquivalent: string;
}): WhatsAppTemplateParams {
  return {
    bodyParams: [
      firstNameOrFallback(input.firstName),
      input.expiringPoints,
      input.daysRemaining,
      input.nairaEquivalent,
    ],
  };
}

/**
 * `payment_link` = body [first name, amount, minutes until the link expires],
 * URL button [Paystack access code] (`https://checkout.paystack.com/{{1}}`).
 */
export function paymentLinkParams(input: {
  firstName?: string | null;
  amount: string;
  accessCode: string;
  expiresInMinutes: string;
}): WhatsAppTemplateParams {
  return {
    bodyParams: [
      firstNameOrFallback(input.firstName),
      input.amount,
      input.expiresInMinutes,
    ],
    buttonParams: [{ index: 0, params: [input.accessCode] }],
  };
}

/** `payment_confirmation` = [amount, card last four]. */
export function paymentConfirmationParams(input: {
  amount: string;
  cardLast4: string;
}): WhatsAppTemplateParams {
  return { bodyParams: [input.amount, input.cardLast4] };
}

/** `bank_transfer_details` = [amount, account number, account name, bank name, expires in hours]. */
export function bankTransferDetailsParams(input: {
  amount: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  expiresInHours: string;
}): WhatsAppTemplateParams {
  return {
    bodyParams: [
      input.amount,
      input.accountNumber,
      input.accountName,
      input.bankName,
      input.expiresInHours,
    ],
  };
}

/**
 * REQ-122 — `staff_alert` = body [label, reference, minutes waiting], URL button
 * [dashboard path after `/dashboard/`]. The label and reference are single
 * lines: Meta rejects newlines and tabs inside a variable.
 */
export function staffAlertParams(input: {
  label: string;
  reference: string;
  minutesWaiting: number;
  path: string;
}): WhatsAppTemplateParams {
  const oneLine = (text: string) => text.replace(/[\r\n\t]+/g, ' ').trim();
  return {
    bodyParams: [
      oneLine(input.label),
      oneLine(input.reference),
      String(Math.max(0, Math.floor(input.minutesWaiting))),
    ],
    buttonParams: [{ index: 0, params: [input.path] }],
  };
}
