/**
 * @requirement REQ-148 - Items are completed one by one on the Kitchen Display
 * @srs REQ-KITCHEN-012, REQ-KITCHEN-013, REQ-ORDER-007, REQ-ORDMGT-020
 *
 * AC3: Start, Ready and Complete selected move only the ticked item.
 * AC4: only items in the same status can be ticked together.
 * AC5: no order-level buttons; Select all ticks same-status items.
 * AC6: order is Ready when all items are Ready/Completed, Completed with the
 *      last item, and leaves the display.
 * AC7: exactly one customer message, at completion.
 * AC8: delivery orders: Out for delivery, no message, completes with last item.
 * AC10: legacy preparing / ready / delivered orders can be finished.
 */
import { test, expect, type Page } from '@playwright/test';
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
} from '../helpers/customer-order-seed';
import { notificationRows } from '../helpers/paystack-lifecycle';

/** The customer's messages about one order (the tests share one customer). */
async function messagesFor(customerId: string, orderId: ObjectId) {
  const rows = await notificationRows(customerId, 'order_status_update_v2');
  return rows.filter((r: unknown) =>
    JSON.stringify(r).includes(String(orderId))
  );
}
import {
  createStaff,
  deleteStaff,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import { seedOrder } from '../helpers/order-tracking-seed';
import { seedKitchenOrder } from '../helpers/staff-alert-seed';

test.describe.configure({ timeout: 150_000 });

let customer: SeededCustomerForSession;
let itemId: string;
let member: ThrowawayStaff;
const orders: ObjectId[] = [];

test.beforeAll(async () => {
  customer = await seedVerifiedCustomer();
  itemId = await seedPricedMenuItem(4000);
  member = await createStaff('kcomp', ['kitchen']);
});
test.afterAll(async () => {
  for (const id of orders) await cleanupOrderAndAlerts(id);
  await deleteStaff(member.id);
  await cleanupMenuItem(itemId);
  await cleanupSeededCustomer(customer);
});

const card = (page: Page, n: string) =>
  page
    .getByRole('heading', { name: n, exact: true })
    .locator('xpath=ancestor::div[contains(@class,"border-2")][1]');
const badge = (c: ReturnType<typeof card>, i: number) =>
  c.getByTestId(`kitchen-item-status-${i}`);
const row = (id: ObjectId) =>
  withMongo<Record<string, any>>(
    async (db) => (await db.collection('orders').findOne({ _id: id }))!
  );
const historyCount = (r: Record<string, any>, s: string) =>
  (r.statusHistory ?? []).filter((h: any) => h.status === s).length;

async function open(page: Page, n: string) {
  await page.goto('/dashboard/kitchen-display');
  await expect(page.getByRole('heading', { name: n, exact: true })).toBeVisible(
    {
      timeout: 30_000,
    }
  );
  return card(page, n);
}
/**
 * Tick the items and press the step's button. A refresh of the display can
 * clear the ticks between the tick and the click, so tick and wait for the
 * button to enable as one retried unit.
 */
async function step(
  c: ReturnType<typeof card>,
  kind: 'start' | 'ready' | 'complete',
  idx: number[]
) {
  const btn = c.getByTestId(`kitchen-items-${kind}`);
  await expect(async () => {
    for (const i of idx) {
      const box = c.getByTestId(`kitchen-item-select-${i}`);
      if (!(await box.isChecked())) await box.check({ timeout: 5_000 });
    }
    await expect(btn).toBeEnabled({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await btn.click({ timeout: 10_000 });
}

test.describe('[REQ-148] item completion', () => {
  test('[REQ-148][AC3][AC4][AC5] steps move only the ticked item, mixed statuses cannot be ticked, and there are no order-level buttons', async ({
    browser,
  }) => {
    tagTest('REQ-148', [3, 4, 5]);
    const o = await seedKitchenOrder({ userId: customer._id, itemId });
    orders.push(o._id);
    const { context, page } = await loginAsStaff(browser, member);
    try {
      const c = await open(page, o.orderNumber);
      for (const i of [0, 1, 2])
        await expect(badge(c, i)).toHaveText('Not started');
      await expect(
        c.getByRole('button', {
          name: /Start Preparing|Mark Ready|Complete Order/,
        })
      ).toHaveCount(0);
      await evidenceShot(page, 'REQ-148', 5, 'no-order-level-buttons');

      await step(c, 'start', [0]);
      await expect(badge(c, 0)).toHaveText('Preparing', { timeout: 15_000 });
      await expect(badge(c, 1)).toHaveText('Not started', { timeout: 20_000 });
      expect((await row(o._id)).status).toBe('preparing');

      // Item 0 is Preparing: a Not started item cannot be ticked with it.
      await expect(async () => {
        const box = c.getByTestId('kitchen-item-select-0');
        if (!(await box.isChecked())) await box.check({ timeout: 5_000 });
        await expect(c.getByTestId('kitchen-item-select-1')).toBeDisabled({
          timeout: 2_000,
        });
        await expect(c.getByTestId('kitchen-items-start')).toBeDisabled({
          timeout: 2_000,
        });
      }).toPass({ timeout: 20_000 });
      await evidenceShot(page, 'REQ-148', 4, 'mixed-status-disabled');
      await step(c, 'ready', [0]);
      await expect(badge(c, 0)).toHaveText('Ready', { timeout: 15_000 });

      await step(c, 'complete', [0]);
      await expect(badge(c, 0)).toHaveText('Completed', { timeout: 15_000 });
      await expect(c.getByTestId('kitchen-item-select-0')).toBeDisabled();
      await expect(badge(c, 1)).toHaveText('Not started', { timeout: 20_000 });
      expect((await row(o._id)).status).toBe('preparing');
      await evidenceShot(page, 'REQ-148', 3, 'item-completed-order-preparing');

      // Select all ticks the Not started items only.
      await c.getByTestId('kitchen-items-select-all').click();
      await expect(c.getByTestId('kitchen-items-start')).toHaveText(
        'Start selected (2)'
      );
    } finally {
      await context.close();
    }
  });

  test('[REQ-148][AC6][AC7] the order is Ready, then Completed with its last item and leaves the display; the customer gets one message', async ({
    browser,
  }) => {
    tagTest('REQ-148', [6, 7]);
    const o = await seedOrder({
      userId: customer._id,
      itemId,
      orderType: 'pickup',
      status: 'confirmed',
    });
    orders.push(o._id);
    await withMongo((db) =>
      db.collection('orders').updateOne(
        { _id: o._id },
        {
          $set: {
            items: ['A', 'B'].map((n) => ({
              name: n,
              menuItemId: new ObjectId(),
              quantity: 1,
              price: 1,
              subtotal: 1,
              customizations: [],
            })),
          },
        }
      )
    );
    const { context, page } = await loginAsStaff(browser, member);
    try {
      const c = await open(page, o.orderNumber);
      await c.getByTestId('kitchen-items-select-all').click();
      await c.getByTestId('kitchen-items-start').click();
      await expect(badge(c, 1)).toHaveText('Preparing', { timeout: 15_000 });
      await step(c, 'ready', [0]);
      await expect(badge(c, 0)).toHaveText('Ready', { timeout: 15_000 });
      expect((await row(o._id)).status).toBe('preparing');
      await step(c, 'ready', [1]);
      await expect
        .poll(async () => (await row(o._id)).status, { timeout: 20_000 })
        .toBe('ready');
      await evidenceShot(page, 'REQ-148', 6, 'order-ready-all-items-ready');

      await step(c, 'complete', [0]);
      await expect(badge(c, 0)).toHaveText('Completed', { timeout: 15_000 });
      expect((await row(o._id)).status).toBe('ready');
      expect(await messagesFor(customer._id, o._id)).toHaveLength(0);
      await step(c, 'complete', [1]);
      await expect
        .poll(async () => (await row(o._id)).status, { timeout: 20_000 })
        .toBe('completed');
      await expect(card(page, o.orderNumber)).toHaveCount(0, {
        timeout: 20_000,
      });

      const r = await row(o._id);
      for (const s of ['preparing', 'ready', 'completed'])
        expect(historyCount(r, s)).toBe(1);
      await expect
        .poll(async () => (await messagesFor(customer._id, o._id)).length, {
          timeout: 20_000,
        })
        .toBe(1);
      await page.waitForTimeout(1500);
      expect(await messagesFor(customer._id, o._id)).toHaveLength(1);
      await evidenceShot(page, 'REQ-148', 7, 'completed-card-removed');
    } finally {
      await context.close();
    }
  });

  test('[REQ-148][AC8] a delivery order goes Out for delivery with no message, items unchanged, and completes with its last item', async ({
    browser,
  }) => {
    tagTest('REQ-148', 8);
    const o = await seedOrder({
      userId: customer._id,
      itemId,
      orderType: 'delivery',
      status: 'ready',
      delivery: {
        street: '12 Bode Thomas Street',
        city: 'Surulere',
        state: 'Lagos',
      },
    });
    orders.push(o._id);
    const { context, page } = await loginAsStaff(browser, member);
    try {
      const c = await open(page, o.orderNumber);
      await expect(badge(c, 0)).toHaveText('Ready');
      await c.getByTestId('order-out-for-delivery').click();
      await expect
        .poll(async () => (await row(o._id)).status, { timeout: 20_000 })
        .toBe('out-for-delivery');
      await expect(badge(c, 0)).toHaveText('Ready');
      await expect(c.getByTestId('order-mark-delivered')).toHaveCount(0);
      await evidenceShot(
        page,
        'REQ-148',
        8,
        'out-for-delivery-no-delivered-step'
      );
      await page.waitForTimeout(1500);
      expect(await messagesFor(customer._id, o._id)).toHaveLength(0);

      await step(c, 'complete', [0]);
      await expect
        .poll(async () => (await row(o._id)).status, { timeout: 20_000 })
        .toBe('completed');
      await expect
        .poll(async () => (await messagesFor(customer._id, o._id)).length, {
          timeout: 20_000,
        })
        .toBe(1);
    } finally {
      await context.close();
    }
  });

  test('[REQ-148][AC10] legacy preparing, ready and delivered orders can be finished', async ({
    browser,
  }) => {
    tagTest('REQ-148', 10);
    const mk = async (s: string) => {
      const o = await seedKitchenOrder({
        userId: customer._id,
        itemId,
        status: s,
        itemCount: 1,
      });
      orders.push(o._id);
      return o;
    };
    const prep = await mk('preparing');
    const ready = await mk('ready');
    // `delivered` exists only for delivery orders.
    const delivered = await seedOrder({
      userId: customer._id,
      itemId,
      orderType: 'delivery',
      status: 'delivered',
      delivery: {
        street: '12 Bode Thomas Street',
        city: 'Surulere',
        state: 'Lagos',
      },
    });
    orders.push(delivered._id);
    const { context, page } = await loginAsStaff(browser, member);
    try {
      await page.goto('/dashboard/kitchen-display');
      const cp = card(page, prep.orderNumber);
      await expect(badge(cp, 0)).toHaveText('Preparing', { timeout: 30_000 });
      await expect(badge(card(page, ready.orderNumber), 0)).toHaveText('Ready');
      await step(cp, 'ready', [0]);
      await step(cp, 'complete', [0]);
      await expect
        .poll(async () => (await row(prep._id)).status, { timeout: 20_000 })
        .toBe('completed');

      await step(card(page, ready.orderNumber), 'complete', [0]);
      await expect
        .poll(async () => (await row(ready._id)).status, { timeout: 20_000 })
        .toBe('completed');

      const cd = card(page, delivered.orderNumber);
      await cd
        .getByTestId('order-complete-delivered')
        .click({ timeout: 15_000 });
      await expect
        .poll(async () => (await row(delivered._id)).status, {
          timeout: 20_000,
        })
        .toBe('completed');
      await evidenceShot(page, 'REQ-148', 10, 'legacy-orders-finished');
    } finally {
      await context.close();
    }
  });
});
