/**
 * @requirement REQ-143, REQ-144 - shared seeds for the staff alert and kitchen
 * item specs: paid orders with N items, directly written alerts, the audio
 * probe (Chromium cannot be heard, so the spec watches the audio element),
 * and the bell/ring accessors.
 */
import type { BrowserContext, Page } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { withMongo } from './db-assertions';
import { seedUnpaidOrder } from './customer-order-seed';

/** Poll helper: the bell's current ring state. */
export async function ringState(page: Page): Promise<string | null> {
  // A short timeout: while the page navigates the bell is briefly absent, and an
  // unbounded wait here would stall the whole poll.
  return page
    .getByTestId('staff-bell')
    .getAttribute('data-ring-state', { timeout: 2_000 })
    .catch(() => null);
}

/**
 * A paid, confirmed customer order with `itemCount` items (distinct names), as
 * the kitchen sees it after payment. `alert: true` also writes its order alert.
 */
export async function seedKitchenOrder(opts: {
  userId: string;
  itemId: string;
  itemCount?: number;
  status?: string;
  origin?: 'customer' | 'staff';
  paid?: boolean;
  alert?: boolean;
  itemOverrides?: Array<Record<string, unknown>>;
}): Promise<{ _id: ObjectId; orderNumber: string }> {
  // seedUnpaidOrder numbers orders from the clock: keep them distinct.
  await new Promise((r) => setTimeout(r, 5));
  const o = await seedUnpaidOrder({
    userId: opts.userId,
    itemId: opts.itemId,
    origin: opts.origin ?? 'customer',
  });
  const n = opts.itemCount ?? 3;
  const names = ['Item A', 'Item B', 'Item C', 'Item D'];
  const paid = opts.paid ?? true;
  await withMongo(async (db) => {
    const base = (await db.collection('orders').findOne({ _id: o._id }))!
      .items[0];
    const items = Array.from({ length: n }, (_, i) => ({
      ...base,
      name: names[i],
      ...(opts.itemOverrides?.[i] ?? {}),
    }));
    await db.collection('orders').updateOne(
      { _id: o._id },
      {
        $set: {
          items,
          status: opts.status ?? 'confirmed',
          ...(paid
            ? {
                paymentStatus: 'paid',
                paymentMethod: 'card',
                paidAt: new Date(),
              }
            : {}),
        },
      }
    );
  });
  if (opts.alert) await seedAlert({ type: 'order', order: o });
  return o;
}

const ACTION_LINKS = {
  order: (id: string) => `/dashboard/orders/${id}`,
  booking: (id: string) => `/dashboard/bookings/${id}`,
  event: (id: string) => `/dashboard/bookings/${id}`,
  support: (id: string) => `/dashboard/support/${id}`,
  refund: (id: string) => `/dashboard/orders/${id}`,
  system: () => `/dashboard/incidents`,
} as const;

const REF_MODEL = {
  order: 'Order',
  booking: 'Booking',
  event: 'Booking',
  support: 'SupportTicket',
  refund: 'Refund',
  system: 'System',
} as const;

const ROLES = {
  order: ['kitchen', 'csr'],
  booking: ['csr', 'admin'],
  event: ['csr', 'admin'],
  support: ['csr'],
  refund: ['manager'],
  system: ['admin'],
} as const;

export type SeedAlertType = keyof typeof REF_MODEL;

/** Write an unacknowledged alert directly (no socket signal: reload to see it). */
export async function seedAlert(opts: {
  type: SeedAlertType;
  order?: { _id: ObjectId; orderNumber: string };
  roles?: string[];
  createdAt?: Date;
}): Promise<{ id: ObjectId; refId: string; reference: string }> {
  const refId = (opts.order?._id ?? new ObjectId()).toString();
  const reference = opts.order?.orderNumber ?? `E2E-${opts.type}-${Date.now()}`;
  const id = new ObjectId();
  const label =
    opts.type === 'order'
      ? `New order ${reference}`
      : `E2E ${opts.type} ${reference}`;
  await withMongo((db) =>
    db.collection('staffnotifications').insertOne({
      _id: id,
      type: opts.type,
      refModel: REF_MODEL[opts.type],
      refId,
      reference,
      title: label,
      link: ACTION_LINKS[opts.type](refId),
      targetRoles: opts.roles ?? [...ROLES[opts.type]],
      targetUserIds: [],
      acknowledgedAt: null,
      escalationLevel: 0,
      createdAt: opts.createdAt ?? new Date(),
      updatedAt: new Date(),
    })
  );
  return { id, refId, reference };
}

export async function alertsForRef(
  refId: string
): Promise<Array<Record<string, any>>> {
  return withMongo<Array<Record<string, any>>>(async (db) =>
    db.collection('staffnotifications').find({ refId }).toArray()
  );
}

export async function cleanupAlerts(...refIds: string[]) {
  await withMongo((db) =>
    db.collection('staffnotifications').deleteMany({ refId: { $in: refIds } })
  );
}

/**
 * Replace HTMLMediaElement.play with a probe, before any page script runs.
 * - `window.__audio.plays` counts play() calls, `.elements` the Audio objects made.
 * - `blockUntilGesture`: play() rejects with NotAllowedError until a real
 *   pointerdown/keydown happens, like a browser's autoplay policy.
 */
export async function installAudioProbe(
  context: BrowserContext,
  opts: { blockUntilGesture?: boolean } = {}
): Promise<void> {
  await context.addInitScript((blockUntilGesture: boolean) => {
    const w = window as unknown as {
      __audio: {
        plays: number;
        created: number;
        gesture: boolean;
        players: Set<unknown>;
      };
    };
    w.__audio = {
      plays: 0,
      created: 0,
      gesture: !blockUntilGesture,
      players: new Set(),
    };
    const mark = () => {
      w.__audio.gesture = true;
    };
    window.addEventListener('pointerdown', mark, true);
    window.addEventListener('keydown', mark, true);
    const OrigAudio = window.Audio;
    window.Audio = function (this: unknown, src?: string) {
      w.__audio.created += 1;
      return new OrigAudio(src);
    } as unknown as typeof Audio;
    window.Audio.prototype = OrigAudio.prototype;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (!w.__audio.gesture) {
        const err = new Error('play() blocked');
        err.name = 'NotAllowedError';
        return Promise.reject(err);
      }
      w.__audio.plays += 1;
      w.__audio.players.add(this);
      Object.defineProperty(this, 'paused', {
        value: false,
        configurable: true,
      });
      // A 1 s "clip": it ends by itself, which is what drives the repeat.
      setTimeout(() => {
        Object.defineProperty(this, 'paused', {
          value: true,
          configurable: true,
        });
        this.dispatchEvent(new Event('ended'));
      }, 1000);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function (this: HTMLMediaElement) {
      Object.defineProperty(this, 'paused', {
        value: true,
        configurable: true,
      });
    };
  }, !!opts.blockUntilGesture);
}

export const audioPlays = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __audio: { plays: number } }).__audio?.plays ?? 0
  );
export const audioCreated = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __audio: { created: number } }).__audio
        ?.created ?? 0
  );
/** Distinct audio elements that actually played (dev StrictMode builds and drops one extra). */
export const audioPlayers = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __audio: { players: Set<unknown> } }).__audio
        ?.players.size ?? 0
  );
export const audioTagCount = (page: Page) =>
  page.evaluate(() => document.querySelectorAll('audio').length);
