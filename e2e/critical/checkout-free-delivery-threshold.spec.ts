/**
 * @requirement REQ-134 - The free-delivery message uses the configured threshold (#1052)
 * @srs REQ-CHECKOUT-021
 *
 * Sets the free-delivery threshold in settings and checks that the checkout
 * summary shows the amount still needed to reach it (not a fixed number), and
 * "Free Delivery!" once the subtotal reaches it. Settings are shared state, so
 * this spec runs alone (see AGGREGATE_SPECS in playwright.config.ts) and
 * restores them afterwards.
 */
import { test, expect } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import {
  attachCustomerSessionToContext,
  cleanupSeededCustomer,
  seedVerifiedCustomer,
  type SeededCustomerForSession,
} from '../helpers/customer-auth';
import {
  cleanupMenuItem,
  seedPricedMenuItem,
} from '../helpers/customer-order-seed';
import {
  giveOwnClientIp,
  injectCart,
  naira,
  openCheckout,
} from '../helpers/checkout-page';
import { blockGatewayNavigation } from '../helpers/customer-journey';
import {
  applySettings,
  restoreSettings,
  snapshotSettings,
} from '../helpers/settings-control';
import { withMongo } from '../helpers/db-assertions';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const KEYS = ['freeDeliveryThreshold', 'deliveryFeeBase', 'deliveryFeeReduced'];
const PRICE = 5000;

test.describe.configure({ timeout: 90_000 });

let customer: SeededCustomerForSession;
let itemId: string;
let original: Record<string, unknown>;

test.beforeAll(async () => {
  await fetch(`${BASE_URL}/api/settings/business-hours-status`).catch(() => {});
  customer = await seedVerifiedCustomer();
  itemId = await seedPricedMenuItem(PRICE);
  original = await snapshotSettings(KEYS);
});

test.afterAll(async () => {
  await restoreSettings(original);
  await cleanupMenuItem(itemId);
  await withMongo(async (db) => {
    await db
      .collection('orders')
      .deleteMany({ userId: new ObjectId(customer._id) });
  });
  await cleanupSeededCustomer(customer);
});

async function openDeliveryCheckout(page: import('@playwright/test').Page) {
  await giveOwnClientIp(page.context());
  await attachCustomerSessionToContext(page.context(), customer, BASE_URL);
  await blockGatewayNavigation(page.context());
  await injectCart(page, itemId, PRICE);
  await openCheckout(page, '?type=delivery');
  await expect(page.locator('#order-type-delivery')).toHaveAttribute(
    'data-state',
    'checked'
  );
}

test.describe('[REQ-134] free-delivery message uses the configured threshold', () => {
  test('[REQ-134][AC3] below the configured threshold the message states the amount still needed', async ({
    page,
  }) => {
    tagTest('REQ-134', 3);
    // Not 2,000: the old fixed number would show a free-delivery badge here.
    await applySettings({
      freeDeliveryThreshold: 9000,
      deliveryFeeBase: 500,
      deliveryFeeReduced: 0,
    });
    await openDeliveryCheckout(page);

    await expect(
      page.getByText(
        new RegExp(`Add ${naira(4000).source} more for free\\s+delivery`)
      )
    ).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('Free Delivery!')).toHaveCount(0);
    await evidenceShot(page, 'REQ-134', 3, 'threshold-message-below');
  });

  test('[REQ-134][AC3] at or above the configured threshold the summary shows Free Delivery', async ({
    page,
  }) => {
    tagTest('REQ-134', 3);
    await applySettings({
      freeDeliveryThreshold: 3000,
      deliveryFeeBase: 500,
      deliveryFeeReduced: 0,
    });
    await openDeliveryCheckout(page);

    await expect(page.getByText('Free Delivery!')).toBeVisible({
      timeout: 30000,
    });
    await expect(page.getByText(/more for free\s+delivery/)).toHaveCount(0);
  });
});
