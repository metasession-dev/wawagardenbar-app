/**
 * @requirement REQ-145 — Kitchen Display lists orders oldest first (#1235)
 * @requirement SRS REQ-KITCHEN-001
 *
 * AC1: cards are in createdAt ascending order, whatever their status.
 * AC4: a status change does not move a card, and its status stays visible.
 *
 * Seeds three paid staff orders directly (newest inserted first, so the
 * insertion order differs from the age order) and removes them afterwards.
 */
import { test as base, expect } from '@playwright/test';
import path from 'path';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { withMongo } from '../helpers/db-assertions';
import { evidenceShot } from '../helpers/evidence';
import {
  seedVerifiedCustomer,
  cleanupSeededCustomer,
  type SeededCustomerForSession,
} from '../helpers/customer-auth';
import {
  seedPricedMenuItem,
  cleanupMenuItem,
  seedUnpaidOrder,
  cleanupOrderAndAlerts,
} from '../helpers/customer-order-seed';

const ADMIN_FILE = path.join(__dirname, '../../.auth/admin.json');
const test = base.extend<{ storageState: string }>({
  storageState: ADMIN_FILE,
});

test.describe.configure({ mode: 'serial' });

test.describe('[REQ-145] kitchen display oldest first', () => {
  let customer: SeededCustomerForSession;
  let itemId: string;
  const ids: ObjectId[] = [];
  // Ages in minutes: oldest has the biggest number.
  let oldest: { _id: ObjectId; orderNumber: string };
  let middle: { _id: ObjectId; orderNumber: string };
  let newest: { _id: ObjectId; orderNumber: string };

  async function seedPaid(minutesAgo: number, status: string) {
    await new Promise((r) => setTimeout(r, 5));
    const o = await seedUnpaidOrder({
      userId: customer._id,
      itemId,
      origin: 'staff',
    });
    ids.push(o._id);
    const at = new Date(Date.now() - minutesAgo * 60_000);
    await withMongo((db) =>
      db.collection('orders').updateOne(
        { _id: o._id },
        {
          $set: {
            paymentStatus: 'paid',
            paidAt: at,
            status,
            createdAt: at,
          },
        }
      )
    );
    return o;
  }

  test.beforeAll(async () => {
    customer = await seedVerifiedCustomer();
    itemId = await seedPricedMenuItem(3500);
    // Inserted newest first on purpose.
    newest = await seedPaid(5, 'pending');
    middle = await seedPaid(20, 'preparing');
    oldest = await seedPaid(45, 'ready');
  });

  test.afterAll(async () => {
    for (const id of ids)
      await cleanupOrderAndAlerts(id).catch(() => undefined);
    await cleanupMenuItem(itemId).catch(() => undefined);
    await cleanupSeededCustomer(customer).catch(() => undefined);
  });

  /** Our three order numbers in the order the cards appear on the page. */
  async function ourCardOrder(
    page: import('@playwright/test').Page
  ): Promise<string[]> {
    const mine = new Set([
      oldest.orderNumber,
      middle.orderNumber,
      newest.orderNumber,
    ]);
    const texts = await page
      .getByRole('heading')
      .allTextContents()
      .then((all) => all.map((t) => t.trim()));
    return texts.filter((t) => mine.has(t));
  }

  test('[REQ-145][AC1] cards are oldest first whatever their status', async ({
    page,
  }) => {
    tagTest('REQ-145', 1);
    await page.goto('/dashboard/kitchen-display');
    await expect(
      page.getByRole('heading', { name: 'Kitchen Display' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: newest.orderNumber, exact: true })
    ).toBeVisible();

    expect(await ourCardOrder(page)).toEqual([
      oldest.orderNumber, // ready, 45 min ago
      middle.orderNumber, // preparing, 20 min ago
      newest.orderNumber, // pending, 5 min ago
    ]);
    await evidenceShot(page, 'REQ-145', 1, 'kitchen-oldest-first');
  });

  test('[REQ-145][AC4] a status change keeps the card where it is', async ({
    page,
  }) => {
    tagTest('REQ-145', 4);
    await page.goto('/dashboard/kitchen-display');
    await expect(
      page.getByRole('heading', { name: newest.orderNumber, exact: true })
    ).toBeVisible();
    const before = await ourCardOrder(page);

    // Move the oldest order to a different status, then reload the display.
    await withMongo((db) =>
      db
        .collection('orders')
        .updateOne({ _id: oldest._id }, { $set: { status: 'preparing' } })
    );
    await page.reload();
    await expect(
      page.getByRole('heading', { name: oldest.orderNumber, exact: true })
    ).toBeVisible();

    expect(await ourCardOrder(page)).toEqual(before);
    expect(before[0]).toBe(oldest.orderNumber);
    await expect(page.getByText(/preparing/i).first()).toBeVisible();
    await evidenceShot(page, 'REQ-145', 4, 'kitchen-status-keeps-position');
  });
});
