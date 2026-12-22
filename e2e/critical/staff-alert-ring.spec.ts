/**
 * @requirement REQ-143 - The staff alert sound rings until acknowledged
 * @srs REQ-DASH-009, REQ-DASH-004
 *
 * The browser cannot be heard, so the bell exposes `data-ring-state` and the
 * spec watches the one audio element through a probe (helpers/staff-alert-seed).
 * Live alerts come from a real signed Paystack webhook; alerts that exist
 * before login are written directly. One worker, in order: every alert here is
 * shared by all kitchen/csr users, so each test starts from a clean slate.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo } from '../helpers/db-assertions';
import {
  cleanupSeededCustomer,
  seedVerifiedCustomer,
  type SeededCustomerForSession,
} from '../helpers/customer-auth';
import {
  cleanupMenuItem,
  cleanupOrderAndAlerts,
  seedPricedMenuItem,
  seedUnpaidOrder,
} from '../helpers/customer-order-seed';
import {
  createStaff,
  deleteStaff,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import {
  ensurePaystackSecret,
  payViaPaystackWebhook,
} from '../helpers/customer-journey';
import {
  audioPlayers,
  audioPlays,
  audioTagCount,
  installAudioProbe,
  ringState,
  seedAlert,
} from '../helpers/staff-alert-seed';

test.describe.configure({ timeout: 180_000, mode: 'serial' });

let customer: SeededCustomerForSession;
let itemId: string;
let paystack: Awaited<ReturnType<typeof ensurePaystackSecret>>;
const staff: ThrowawayStaff[] = [];
const orders: ObjectId[] = [];

test.beforeAll(async () => {
  customer = await seedVerifiedCustomer();
  itemId = await seedPricedMenuItem(5000);
  paystack = await ensurePaystackSecret();
});

test.afterAll(async () => {
  for (const id of orders) await cleanupOrderAndAlerts(id);
  await deleteStaff(...staff.map((s) => s.id));
  await paystack?.restore();
  await cleanupMenuItem(itemId);
  await cleanupSeededCustomer(customer);
});

// A clean slate: nothing unacknowledged for kitchen/csr from earlier tests.
test.beforeEach(async () => {
  await withMongo((db) =>
    db
      .collection('staffnotifications')
      .updateMany(
        { acknowledgedAt: null },
        { $set: { acknowledgedAt: new Date(), acknowledgedBy: 'e2e-reset' } }
      )
  );
});

async function member(
  browser: Browser,
  roles: ThrowawayStaff['roles'],
  probe: { blockUntilGesture?: boolean } = {}
) {
  const m = await createStaff('ring', roles);
  staff.push(m);
  const session = await loginAsStaff(browser, m);
  await installAudioProbe(session.context, probe);
  await session.page.reload();
  await session.page.waitForLoadState('networkidle');
  return { m, ...session };
}

async function payOrder() {
  const order = await seedUnpaidOrder({ userId: customer._id, itemId });
  orders.push(order._id);
  const { status } = await payViaPaystackWebhook(order, paystack.secret);
  expect(status).toBe(200);
  return order;
}

const ring = (page: Page) => ringState(page);
const expectRing = (page: Page, state: string, timeout = 60_000) =>
  expect.poll(() => ring(page), { timeout }).toBe(state);

test.describe('[REQ-143] staff alert ring', () => {
  test('[REQ-143][AC1][AC2] a paid order rings the bell on the kitchen display: one audio element, repeating, no other sound', async ({
    browser,
  }) => {
    tagTest('REQ-143', [1, 2]);
    const { page, context } = await member(browser, ['kitchen']);
    try {
      await page.goto('/dashboard/kitchen-display');
      await page.waitForLoadState('networkidle');
      await expectRing(page, 'idle', 10_000);
      await payOrder();
      await expectRing(page, 'ringing');
      // The Kitchen Display has no <audio> of its own any more.
      expect(await audioTagCount(page)).toBe(0);
      expect(await audioPlayers(page)).toBe(1);
      await evidenceShot(page, 'REQ-143', 1, 'kitchen-display-ringing');
      // It repeats while unacknowledged (the probe clip is 1 s long).
      await expect
        .poll(() => audioPlays(page), { timeout: 15_000 })
        .toBeGreaterThan(2);
      expect(await audioPlayers(page)).toBe(1);
      await expect(page.getByTestId('staff-bell')).toHaveAttribute(
        'data-ring-state',
        'ringing'
      );
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC2] two alerts at once: still one audio element; acknowledging one keeps ringing, the second stops it', async ({
    browser,
  }) => {
    tagTest('REQ-143', 2);
    const { page, context } = await member(browser, ['csr']);
    try {
      const a = await payOrder();
      const b = await payOrder();
      await expect
        .poll(() => page.getByTestId('staff-bell-count').innerText(), {
          timeout: 60_000,
        })
        .toBe('2');
      await expectRing(page, 'ringing');
      expect(await audioPlayers(page)).toBe(1);
      await page.getByTestId('staff-bell').click();
      await page
        .getByRole('button', { name: 'Acknowledge', exact: true })
        .first()
        .click();
      await expect(page.getByTestId('staff-bell-count')).toHaveText('1');
      await expectRing(page, 'ringing', 8_000);
      await page
        .getByRole('button', { name: 'Acknowledge', exact: true })
        .first()
        .click();
      await expectRing(page, 'idle', 8_000);
      const paused = await page.evaluate(() => {
        const w = window as unknown as { __audio: { plays: number } };
        return w.__audio.plays;
      });
      await page.waitForTimeout(2500);
      expect(await audioPlays(page)).toBe(paused); // no further play once idle
      await evidenceShot(page, 'REQ-143', 2, 'acknowledged-idle');
      void a;
      void b;
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC2] Acknowledge all, and opening the alert link, each stop the ring', async ({
    browser,
  }) => {
    tagTest('REQ-143', 2);
    const { page, context } = await member(browser, ['csr']);
    try {
      await payOrder();
      await payOrder();
      await expectRing(page, 'ringing');
      await page.getByTestId('staff-bell').click();
      await page.getByRole('button', { name: 'Acknowledge all' }).click();
      await expectRing(page, 'idle', 8_000);
      await page.keyboard.press('Escape'); // close the popover

      const o = await payOrder();
      await expectRing(page, 'ringing');
      // Opening the item acknowledges it; the order page itself is not needed
      // here (and compiles slowly in dev), so its navigation is cut off.
      await page.route(`**/dashboard/orders/${o._id}**`, (r) => r.abort());
      await page.getByTestId('staff-bell').click();
      await page
        .getByTestId('staff-bell-list')
        .getByRole('link', { name: new RegExp(o.orderNumber) })
        .click({ noWaitAfter: true });
      await expect
        .poll(
          async () =>
            (
              await withMongo<Array<Record<string, any>>>(async (db) =>
                db
                  .collection('staffnotifications')
                  .find({ refId: o._id.toString() })
                  .toArray()
              )
            )[0]?.acknowledgedAt != null,
          { timeout: 20_000 }
        )
        .toBe(true);
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC3] acknowledging in one session stops the other without waiting for the 30 s poll', async ({
    browser,
  }) => {
    tagTest('REQ-143', 3);
    const k = await member(browser, ['kitchen']);
    const c = await member(browser, ['csr']);
    try {
      await payOrder();
      await expectRing(k.page, 'ringing');
      await expectRing(c.page, 'ringing');
      await c.page.getByTestId('staff-bell').click();
      await c.page
        .getByRole('button', { name: 'Acknowledge', exact: true })
        .first()
        .click();
      const started = Date.now();
      await expectRing(k.page, 'idle', 20_000);
      expect(Date.now() - started).toBeLessThan(25_000);
      await evidenceShot(k.page, 'REQ-143', 3, 'other-session-stopped');
    } finally {
      await k.context.close();
      await c.context.close();
    }
  });

  test('[REQ-143][AC4] an alert waiting before login rings at load', async ({
    browser,
  }) => {
    tagTest('REQ-143', 4);
    const o = await seedUnpaidOrder({ userId: customer._id, itemId });
    orders.push(o._id);
    await seedAlert({ type: 'order', order: o });
    const { page, context } = await member(browser, ['kitchen']);
    try {
      await expectRing(page, 'ringing', 20_000);
      await evidenceShot(page, 'REQ-143', 4, 'rings-at-load');
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC6] blocked audio shows "Alert sound off", one click starts the ring and removes the control', async ({
    browser,
  }) => {
    tagTest('REQ-143', 6);
    const o = await seedUnpaidOrder({ userId: customer._id, itemId });
    orders.push(o._id);
    await seedAlert({ type: 'order', order: o });
    const { page, context } = await member(browser, ['kitchen'], {
      blockUntilGesture: true,
    });
    try {
      await expectRing(page, 'blocked', 20_000);
      const control = page.getByTestId('staff-bell-enable-sound');
      await expect(control).toContainText('Alert sound off');
      await evidenceShot(page, 'REQ-143', 6, 'sound-blocked');
      await control.click();
      await expectRing(page, 'ringing', 10_000);
      await expect(control).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC7] Silence stops the sound but keeps the alert; a newer alert rings again; reload keeps the silence', async ({
    browser,
  }) => {
    tagTest('REQ-143', 7);
    const first = await seedUnpaidOrder({ userId: customer._id, itemId });
    orders.push(first._id);
    await seedAlert({ type: 'order', order: first });
    const { page, context } = await member(browser, ['kitchen']);
    try {
      await expectRing(page, 'ringing', 20_000);
      await page.getByTestId('staff-bell-silence').click();
      await expectRing(page, 'silenced', 5_000);
      await expect(page.getByTestId('staff-bell-count')).toHaveText('1');
      await evidenceShot(page, 'REQ-143', 7, 'silenced');

      await page.reload();
      await page.waitForLoadState('networkidle');
      await expectRing(page, 'silenced', 20_000);

      await payOrder(); // a newer alert
      await expectRing(page, 'ringing');
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC2] the tab title shows the bell and count while ringing, and neither once idle', async ({
    browser,
  }) => {
    tagTest('REQ-143', 2);
    const { page, context } = await member(browser, ['csr']);
    try {
      await payOrder();
      await expectRing(page, 'ringing');
      await expect.poll(() => page.title()).toMatch(/^🔔 \(1\)/);
      await page.getByTestId('staff-bell').click();
      await page.getByRole('button', { name: 'Acknowledge all' }).click();
      await expectRing(page, 'idle', 8_000);
      await expect.poll(() => page.title()).not.toMatch(/🔔|\(\d+\)/);
    } finally {
      await context.close();
    }
  });

  test('[REQ-143][AC5] a hidden tab still reaches ringing, and the bell keeps polling without the socket', async ({
    browser,
  }) => {
    tagTest('REQ-143', 5);
    const { page, context } = await member(browser, ['csr']);
    try {
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', {
          value: 'hidden',
          configurable: true,
        });
        Object.defineProperty(document, 'hidden', {
          value: true,
          configurable: true,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await payOrder();
      await expectRing(page, 'ringing');

      // Polling continues in a hidden tab: block the socket and expect a list
      // request on the interval.
      let lists = 0;
      page.on('request', (r) => {
        if (r.method() === 'POST' && r.headers()['next-action']) lists += 1;
      });
      await page.route('**/socket.io/**', (r) => r.abort());
      await expect.poll(() => lists, { timeout: 45_000 }).toBeGreaterThan(0);
    } finally {
      await context.close();
    }
  });
});
