/**
 * @requirement REQ-139 — Daily Report: unpaid menu items by category, revenue
 * from prior-day sales paid today (one line per tab/order, linked, sub-totalled),
 * and legacy unallocated payments. Assertions are on this run's own seeded
 * documents, never on shop-wide totals.
 */
import { test as base, expect, type Page } from '@playwright/test';
import path from 'path';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import {
  RUN,
  seedOrder,
  seedTab,
  cleanupSeed,
  daysAgo,
} from '../helpers/partial-payment-items-seed';

const ADMIN_FILE = path.join(__dirname, '../../.auth/admin.json');
const test = base.extend({ storageState: ADMIN_FILE });
test.describe.configure({ mode: 'serial' });

const names = {
  paidBeer: `E2E139 PaidBeer ${RUN}`,
  unpaidCola: `E2E139 UnpaidCola ${RUN}`,
  oldWine: `E2E139 OldWine ${RUN}`,
};
const ids = {
  tabNumber: '',
  tabId: new ObjectId(),
  unpaidOrderNumber: '',
  priorOrderNumber: '',
  priorOrderId: '',
  legacyTabNumber: '',
};

test.beforeAll(async () => {
  const now = new Date();
  const payId = new ObjectId();

  // Tab sold and part-paid today: one paid line, one unpaid line.
  const tab = await seedTab({
    suffix: 'MAIN',
    total: 2500,
    _id: ids.tabId,
    partialPayments: [
      {
        _id: payId,
        amount: 2000,
        note: 'E2E139 drinks',
        paymentType: 'cash',
        paidAt: now,
        allocation: [{ orderId: 'x', lineIndex: 0, quantity: 2, amount: 2000 }],
      },
    ],
  });
  ids.tabNumber = tab.tabNumber;
  const o = await seedOrder({
    suffix: 'TABTODAY',
    tabId: ids.tabId,
    lines: [
      {
        name: names.paidBeer,
        quantity: 2,
        unit: 1000,
        cat: 'drinks',
        paid: { at: now, paymentId: payId },
      },
      { name: names.unpaidCola, quantity: 1, unit: 500, cat: 'drinks' },
    ],
  });
  ids.unpaidOrderNumber = o.orderNumber;

  // Standalone order sold two days ago, one line paid today.
  const prior = await seedOrder({
    suffix: 'PRIOR',
    createdAt: daysAgo(2),
    lines: [
      {
        name: names.oldWine,
        quantity: 1,
        unit: 4000,
        cat: 'drinks',
        paid: { at: now, paymentId: new ObjectId() },
      },
    ],
  });
  ids.priorOrderNumber = prior.orderNumber;
  ids.priorOrderId = String(prior.orderId);

  // Legacy tab: a payment with no allocation.
  const legacy = await seedTab({
    suffix: 'LEGACY',
    total: 3000,
    partialPayments: [
      {
        amount: 1200,
        note: 'E2E139 legacy',
        paymentType: 'cash',
        paidAt: now,
      },
    ],
  });
  ids.legacyTabNumber = legacy.tabNumber;
});

test.afterAll(async () => {
  await cleanupSeed();
});

async function openTodayReport(page: Page) {
  await page.goto('/dashboard/reports/daily');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Today' }).click();
  await page
    .getByText('Generating report...')
    .waitFor({ state: 'hidden', timeout: 20000 })
    .catch(() => {});
  await expect(page.getByTestId('pnl-item-buckets')).toBeVisible({
    timeout: 20000,
  });
}

test.describe('[REQ-139] Daily Report payment-status sections', () => {
  test('[REQ-139][AC7][AC11] unpaid items are listed by category and kept out of received revenue', async ({
    page,
  }) => {
    tagTest('REQ-139', [7, 11]);
    await openTodayReport(page);

    const unpaid = page.getByTestId('pnl-unpaid');
    await expect(unpaid).toContainText('Unpaid menu items');
    await expect(unpaid).toContainText('Drinks unpaid');
    await evidenceShot(page, 'REQ-139', 7, 'pnl-unpaid-by-category');

    await page.getByRole('tab', { name: 'Revenue' }).click();
    const list = page.getByTestId('revenue-unpaid-list');
    const row = list.getByRole('row').filter({ hasText: names.unpaidCola });
    await expect(row).toContainText(ids.unpaidOrderNumber);
    await expect(row).toContainText(ids.tabNumber);
    await expect(row).toContainText('500');
    await expect(row).toContainText('drinks');
    await expect(
      row.getByRole('link', { name: ids.unpaidOrderNumber })
    ).toHaveAttribute('href', /\/dashboard\/orders\//);
    await expect(
      row.getByRole('link', { name: ids.tabNumber })
    ).toHaveAttribute('href', new RegExp(`/tabs/${ids.tabId}`));
    // The unpaid line is not listed among received revenue items.
    await expect(
      page.getByRole('row').filter({ hasText: names.unpaidCola })
    ).toHaveCount(1);
    await evidenceShot(page, 'REQ-139', 11, 'unpaid-list-with-links');
  });

  test('[REQ-139][AC8] prior-day sales paid today are one linked line per order with a sub-total', async ({
    page,
  }) => {
    tagTest('REQ-139', 8);
    await openTodayReport(page);

    const prior = page.getByTestId('pnl-prior-days');
    const link = prior.getByTestId('report-doc-link').filter({
      hasText: ids.priorOrderNumber,
    });
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute(
      'href',
      new RegExp(`/dashboard/orders/${ids.priorOrderId}`)
    );
    // One line for the order, never the individual item.
    await expect(prior).not.toContainText(names.oldWine);
    await expect(prior.getByTestId('pnl-prior-subtotal')).toContainText('₦');
    await evidenceShot(page, 'REQ-139', 8, 'pnl-prior-days-line');
  });

  test('[REQ-139][AC9] Revenue from prior days lists item, price, quantity and total by category', async ({
    page,
  }) => {
    tagTest('REQ-139', 9);
    await openTodayReport(page);
    await page.getByRole('tab', { name: 'Revenue' }).click();

    const section = page.getByTestId('revenue-prior-days');
    await expect(section).toContainText('Revenue from prior days');
    const row = section.getByRole('row').filter({ hasText: names.oldWine });
    await expect(row).toContainText('4,000');
    await expect(row.getByRole('cell').nth(2)).toHaveText('1');
    await evidenceShot(page, 'REQ-139', 9, 'revenue-from-prior-days');
  });

  test('[REQ-139][AC10] same-day paid items are not repeated under prior days', async ({
    page,
  }) => {
    tagTest('REQ-139', 10);
    await openTodayReport(page);
    await page.getByRole('tab', { name: 'Revenue' }).click();
    await expect(page.getByTestId('revenue-prior-days')).not.toContainText(
      names.paidBeer
    );
    await expect(page.getByTestId('revenue-prior-days')).not.toContainText(
      names.unpaidCola
    );
    await evidenceShot(page, 'REQ-139', 10, 'same-day-not-in-prior-days');
  });

  test('[REQ-139][AC11] a payment taken before items were recorded shows on its own unallocated line', async ({
    page,
  }) => {
    tagTest('REQ-139', 11);
    await openTodayReport(page);
    const un = page.getByTestId('pnl-unallocated');
    await expect(un).toContainText('Unallocated payments');
    await expect(un).toContainText(ids.legacyTabNumber);
    await expect(
      un.getByTestId('report-doc-link').filter({ hasText: ids.legacyTabNumber })
    ).toHaveAttribute('href', /\/dashboard\/orders\/tabs\//);
    await evidenceShot(page, 'REQ-139', 11, 'unallocated-payments-line');
  });
});
