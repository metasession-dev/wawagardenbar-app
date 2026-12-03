/**
 * @requirement REQ-134 - Checkout keeps the customer's order type and the Pay button stays visible
 * @srs REQ-CHECKOUT-017, REQ-CHECKOUT-020
 *
 * AC1 (#1076): a Pickup tap made before the ordering options arrive is not
 * replaced by the preselection. The options come from a server action, which
 * the spec holds back for a few seconds.
 * AC2 (#1044): on a phone, the first-visit cookie banner does not cover the Pay
 * button, and the Pay bar returns to the bottom once the banner is dismissed.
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
  expectOrderType,
  giveOwnClientIp,
  injectCart,
  payButton,
} from '../helpers/checkout-page';
import { blockGatewayNavigation } from '../helpers/customer-journey';
import { withMongo } from '../helpers/db-assertions';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const PRICE = 5000;

test.describe.configure({ timeout: 90_000 });

let itemId: string;
const customers: SeededCustomerForSession[] = [];

test.beforeAll(async () => {
  itemId = await seedPricedMenuItem(PRICE);
});

test.afterAll(async () => {
  await cleanupMenuItem(itemId);
  for (const customer of customers) {
    await withMongo(async (db) => {
      await db
        .collection('orders')
        .deleteMany({ userId: new ObjectId(customer._id) });
    });
    await cleanupSeededCustomer(customer);
  }
});

async function signIn(
  page: import('@playwright/test').Page,
  acceptCookies: boolean
) {
  const customer = await seedVerifiedCustomer({});
  customers.push(customer);
  await giveOwnClientIp(page.context());
  await attachCustomerSessionToContext(page.context(), customer, BASE_URL);
  await blockGatewayNavigation(page.context());
  await injectCart(page, itemId, PRICE, 'E2E Order Item', acceptCookies);
}

test.describe('[REQ-134] checkout order type and cookie banner', () => {
  test('[REQ-134][AC1] a Pickup tap made before the options arrive is not replaced by the preselection', async ({
    page,
  }) => {
    tagTest('REQ-134', 1);
    await signIn(page, true);

    // Hold back the server actions (ordering options, profile) for a while.
    await page.route(/\/checkout/, async (route) => {
      const request = route.request();
      if (request.method() === 'POST' && request.headers()['next-action']) {
        await new Promise((resolve) => setTimeout(resolve, 6000));
      }
      await route.continue();
    });

    await page.goto('/menu');
    await page.waitForLoadState('networkidle');
    await page.goto('/checkout');
    const pickup = page.locator('label[for="order-type-pickup"]');
    await expect(pickup).toBeVisible({ timeout: 45000 });
    await pickup.click();
    await expectOrderType(page, 'pickup');

    // Let the held-back options arrive and the page settle.
    await page.waitForLoadState('networkidle');
    await expect(payButton(page)).toBeVisible({ timeout: 45000 });
    await page.waitForTimeout(1500);
    await expectOrderType(page, 'pickup');
    await evidenceShot(page, 'REQ-134', 1, 'pickup-kept-after-options');
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 700 } });

    test('[REQ-134][AC2] the cookie banner does not cover the Pay button, and Pay returns to the bottom when it is dismissed', async ({
      page,
    }) => {
      tagTest('REQ-134', 2);
      await signIn(page, false);
      await page.goto('/menu');
      await page.waitForLoadState('networkidle');
      await page.goto('/checkout');
      const banner = page.getByTestId('cookie-consent-banner');
      await expect(banner).toBeVisible({ timeout: 45000 });
      await expect(payButton(page)).toBeVisible({ timeout: 45000 });
      await page.waitForLoadState('networkidle');

      const bannerBox = (await banner.boundingBox())!;
      const payBox = (await payButton(page).boundingBox())!;
      // The Pay button ends above the banner's top edge.
      expect(payBox.y + payBox.height).toBeLessThanOrEqual(bannerBox.y + 1);
      await evidenceShot(page, 'REQ-134', 2, 'pay-above-cookie-banner');

      await page.getByRole('button', { name: 'Got it' }).click();
      await expect(banner).toHaveCount(0);
      await expect
        .poll(async () => {
          const box = (await payButton(page).boundingBox())!;
          return Math.round(700 - (box.y + box.height));
        })
        .toBeLessThan(40);
    });
  });
});
