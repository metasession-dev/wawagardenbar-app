/**
 * @requirement REQ-144 - Item status persists, shows on every display, and a
 * stale view is refused
 * @srs REQ-KITCHEN-012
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
} from '../helpers/customer-order-seed';
import {
  createStaff,
  deleteStaff,
  loginAsStaff,
  type ThrowawayStaff,
} from '../helpers/staff-roles';
import { seedKitchenOrder } from '../helpers/staff-alert-seed';

test.describe.configure({ timeout: 120_000 });
let customer: SeededCustomerForSession;
let itemId: string;
const staff: ThrowawayStaff[] = [];
const orders: ObjectId[] = [];

test.beforeAll(async () => {
  customer = await seedVerifiedCustomer();
  itemId = await seedPricedMenuItem(4000);
});
test.afterAll(async () => {
  for (const id of orders) await cleanupOrderAndAlerts(id);
  await deleteStaff(...staff.map((s) => s.id));
  await cleanupMenuItem(itemId);
  await cleanupSeededCustomer(customer);
});

async function display(browser: Browser) {
  const m = await createStaff('krt', ['kitchen']);
  staff.push(m);
  return loginAsStaff(browser, m);
}
const card = (page: Page, n: string) =>
  page
    .getByRole('heading', { name: n, exact: true })
    .locator('xpath=ancestor::div[contains(@class,"border-2")][1]');
async function seed() {
  const o = await seedKitchenOrder({ userId: customer._id, itemId });
  orders.push(o._id);
  return o;
}
async function openKds(page: Page, n: string) {
  await page.goto('/dashboard/kitchen-display');
  await expect(page.getByRole('heading', { name: n, exact: true })).toBeVisible(
    { timeout: 30_000 }
  );
}

test.describe('[REQ-144] item status persistence and real time', () => {
  test('[REQ-144][AC4] a started item shows the same after a reload, and on a second display that never shows a blank order status', async ({
    browser,
  }) => {
    tagTest('REQ-144', 4);
    const o = await seed();
    const a = await display(browser);
    const b = await display(browser);
    try {
      await openKds(a.page, o.orderNumber);
      await openKds(b.page, o.orderNumber);
      const c = card(a.page, o.orderNumber);
      await c.getByTestId('kitchen-item-select-0').check();
      await c.getByTestId('kitchen-items-start').click();
      await expect(c.getByTestId('kitchen-item-status-0')).toHaveText(
        'Preparing',
        {
          timeout: 15_000,
        }
      );

      await a.page.reload();
      await expect(
        card(a.page, o.orderNumber).getByTestId('kitchen-item-status-0')
      ).toHaveText('Preparing');
      await evidenceShot(a.page, 'REQ-144', 4, 'persisted-after-reload');

      // Second display: shows it after the update (socket or its 30 s refresh).
      const other = card(b.page, o.orderNumber);
      await expect(other.getByTestId('kitchen-item-status-0')).toHaveText(
        'Preparing',
        {
          timeout: 60_000,
        }
      );
      await expect(other).not.toContainText(/undefined/i);
      await expect(
        other.getByRole('button', { name: 'Mark Ready' })
      ).toBeVisible();
    } finally {
      await a.context.close();
      await b.context.close();
    }
  });

  test('[REQ-144][AC10] a stale view is refused with "This order changed" and nothing changes', async ({
    browser,
  }) => {
    tagTest('REQ-144', 10);
    const o = await seed();
    const a = await display(browser);
    try {
      await openKds(a.page, o.orderNumber);
      const c = card(a.page, o.orderNumber);
      await c.getByTestId('kitchen-item-select-1').check();
      // Another user removes item 2 (index 1) after this view loaded.
      await withMongo(async (db) => {
        const cur = (await db.collection('orders').findOne({ _id: o._id }))!;
        await db.collection('orders').updateOne(
          { _id: o._id },
          {
            $set: {
              items: cur.items.filter((_: unknown, i: number) => i !== 1),
            },
          }
        );
      });
      await c.getByTestId('kitchen-items-start').click();
      await expect(
        a.page
          .getByRole('status')
          .filter({ hasText: /This order changed, refresh and try again/ })
          .first()
      ).toBeVisible({ timeout: 15_000 });
      const r = await withMongo<Record<string, any>>(
        async (db) => (await db.collection('orders').findOne({ _id: o._id }))!
      );
      expect(r.items.every((i: any) => !i.kitchenStatus)).toBe(true);
      expect(r.status).toBe('confirmed');
      await evidenceShot(a.page, 'REQ-144', 10, 'stale-refused');
    } finally {
      await a.context.close();
    }
  });
});
