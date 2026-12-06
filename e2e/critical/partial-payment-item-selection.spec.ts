/**
 * @requirement REQ-139 — item-level partial payments on tabs and single orders
 * (ADR-017). Staff tick the menu items a payment covers; the total is computed
 * from the ticked items; items already paid are locked.
 */
import { test as base, expect, type Page } from '@playwright/test';
import path from 'path';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo } from '../helpers/db-assertions';
import {
  tickFirstUnpaidItem,
  parseNaira,
} from '../helpers/payment-item-picker';
import {
  RUN,
  seedOrder,
  seedTab,
  cleanupSeed,
} from '../helpers/partial-payment-items-seed';

const ADMIN_FILE = path.join(__dirname, '../../.auth/admin.json');
const test = base.extend({ storageState: ADMIN_FILE });
test.describe.configure({ mode: 'serial' });

const LINES = [
  { name: `E2E139 Beer ${RUN}`, quantity: 2, unit: 1000, cat: 'drinks' },
  { name: `E2E139 Soup ${RUN}`, quantity: 1, unit: 3000, cat: 'food' },
  { name: `E2E139 Rice ${RUN}`, quantity: 1, unit: 3000, cat: 'food' },
] as const;

let tabId = '';
let tabOrderId: ObjectId;
let soloOrderId = '';

test.beforeAll(async () => {
  const tabOid = new ObjectId();
  const order = await seedOrder({
    suffix: 'TABORD',
    lines: [...LINES],
    tabId: tabOid,
  });
  tabOrderId = order.orderId;
  const tab = await seedTab({
    suffix: 'SEL',
    total: 8000,
    orderIds: [order.orderId],
    _id: tabOid,
  });
  tabId = String(tab.tabId);
  const solo = await seedOrder({
    suffix: 'SOLO',
    lines: [
      { name: `E2E139 Wine ${RUN}`, quantity: 1, unit: 4000, cat: 'drinks' },
      { name: `E2E139 Fish ${RUN}`, quantity: 1, unit: 2500, cat: 'food' },
    ],
  });
  soloOrderId = String(solo.orderId);
});

test.afterAll(async () => {
  await cleanupSeed();
});

async function openTabPartial(page: Page) {
  await page.goto(`/dashboard/orders/tabs/${tabId}`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /Customer Wants to Pay/i }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('label', { hasText: 'Partial Payment' }).click();
  return dialog;
}

async function openOrderPartial(page: Page) {
  await page.goto(`/dashboard/orders/${soloOrderId}`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /Process Payment/i }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('label', { hasText: 'Partial Payment' }).click();
  return dialog;
}

test.describe('[REQ-139] item-level partial payments on a tab', () => {
  test('[REQ-139][AC1] every unpaid item has an unticked checkbox and the total starts at zero', async ({
    page,
  }) => {
    tagTest('REQ-139', 1);
    const dialog = await openTabPartial(page);
    const boxes = dialog
      .getByTestId('payment-item-picker')
      .getByRole('checkbox');
    await expect(boxes).toHaveCount(3);
    for (let i = 0; i < 3; i++) await expect(boxes.nth(i)).not.toBeChecked();
    expect(
      parseNaira(await dialog.getByTestId('payment-item-total').textContent())
    ).toBe(0);
    await evidenceShot(page, 'REQ-139', 1, 'tab-items-unticked');
  });

  test('[REQ-139][AC3] ticking items computes the payment total, un-ticking removes it', async ({
    page,
  }) => {
    tagTest('REQ-139', 3);
    const dialog = await openTabPartial(page);
    const boxes = dialog
      .getByTestId('payment-item-picker')
      .getByRole('checkbox');
    await boxes.nth(0).click(); // 2 × Beer
    await expect(dialog.getByTestId('payment-item-total')).toContainText(
      '2,000'
    );
    await boxes.nth(1).click(); // + Soup
    await expect(dialog.getByTestId('payment-item-total')).toContainText(
      '5,000'
    );
    await boxes.nth(0).click();
    await expect(dialog.getByTestId('payment-item-total')).toContainText(
      '3,000'
    );
    await evidenceShot(page, 'REQ-139', 3, 'tab-total-computed');
  });

  test('[REQ-139][AC4] submitting with no item ticked shows an inline error', async ({
    page,
  }) => {
    tagTest('REQ-139', 4);
    const dialog = await openTabPartial(page);
    await dialog.locator('#partialNote').fill('E2E no item');
    await dialog
      .getByRole('button', { name: /Record Partial Payment/i })
      .click();
    await expect(dialog.getByTestId('payment-item-error')).toContainText(
      /tick every menu item/i
    );
    await evidenceShot(page, 'REQ-139', 4, 'no-item-inline-error');
  });

  test('[REQ-139][AC6] a partial payment stores its allocation and marks the lines paid; they show as already paid', async ({
    page,
  }) => {
    tagTest('REQ-139', 6);
    const dialog = await openTabPartial(page);
    const total = await tickFirstUnpaidItem(dialog);
    expect(total).toBe(2000);
    await dialog.locator('#partialNote').fill('E2E drinks round');
    await dialog.locator('#partial-cash').click();
    await dialog
      .getByRole('button', { name: /Record Partial Payment/i })
      .click();
    await expect(
      page.getByText(/Partial Payment Recorded/i).first()
    ).toBeVisible({ timeout: 10000 });

    const { tab, order } = await withMongo<{ tab: any; order: any }>(
      async (db) => ({
        tab: await db.collection('tabs').findOne({ _id: new ObjectId(tabId) }),
        order: await db.collection('orders').findOne({ _id: tabOrderId }),
      })
    );
    expect(tab.partialPayments).toHaveLength(1);
    expect(tab.partialPayments[0].amount).toBe(2000);
    expect(tab.partialPayments[0].allocation).toHaveLength(1);
    expect(order.items[0].paidViaPaymentId).toBeTruthy();
    expect(order.items[1].paidViaPaymentId).toBeUndefined();

    // Reopen: the paid line is locked and labelled.
    const again = await openTabPartial(page);
    const picker = again.getByTestId('payment-item-picker');
    await expect(picker.getByText('Already paid')).toHaveCount(1);
    await expect(picker.getByRole('checkbox').first()).toBeDisabled();
    await expect(picker.getByRole('checkbox', { disabled: false })).toHaveCount(
      2
    );
    await evidenceShot(page, 'REQ-139', 6, 'tab-already-paid-locked');
  });

  test('[REQ-139][AC5] ticking every remaining unpaid item settles the tab instead of recording a partial payment', async ({
    page,
  }) => {
    tagTest('REQ-139', 5);
    const dialog = await openTabPartial(page);
    const boxes = dialog
      .getByTestId('payment-item-picker')
      .getByRole('checkbox', {
        disabled: false,
      });
    await boxes.nth(0).click();
    await boxes.nth(1).click();
    await dialog.locator('#partialNote').fill('E2E settle all');
    await dialog
      .getByRole('button', { name: /Record Partial Payment/i })
      .click();
    await expect(
      page.getByText(/This settles the whole tab/i).first()
    ).toBeVisible();
    // No partial payment row was added by that click.
    const tab = await withMongo<any>((db) =>
      db.collection('tabs').findOne({ _id: new ObjectId(tabId) })
    );
    expect(tab.partialPayments).toHaveLength(1);
    await evidenceShot(page, 'REQ-139', 5, 'settle-all-switches-to-full');
  });
});

test.describe('[REQ-139] item-level partial payments on a single order', () => {
  test('[REQ-139][AC2] a single order offers item checkboxes, records the payment and locks the paid item', async ({
    page,
  }) => {
    tagTest('REQ-139', 2);
    const dialog = await openOrderPartial(page);
    const picker = dialog.getByTestId('payment-item-picker');
    await expect(picker.getByRole('checkbox')).toHaveCount(2);
    await expect(picker.getByRole('checkbox').first()).not.toBeChecked();
    await evidenceShot(page, 'REQ-139', 2, 'order-items-unticked');

    expect(await tickFirstUnpaidItem(dialog)).toBe(4000);
    await dialog.locator('#cash').click();
    await dialog.locator('#reference').fill('E2E139-REF');
    await dialog.locator('#comments').fill('E2E wine only');
    await dialog
      .getByRole('button', { name: /Record Partial Payment/i })
      .click();
    await expect(
      page.getByText(/Partial Payment Recorded/i).first()
    ).toBeVisible({ timeout: 10000 });

    const order = await withMongo<any>((db) =>
      db.collection('orders').findOne({ _id: new ObjectId(soloOrderId) })
    );
    expect(order.partialPayments).toHaveLength(1);
    expect(order.partialPayments[0].amount).toBe(4000);
    expect(order.items[0].paidViaPaymentId).toBeTruthy();
    expect(order.paymentStatus).not.toBe('paid');

    const again = await openOrderPartial(page);
    await expect(
      again.getByTestId('payment-item-picker').getByText('Already paid')
    ).toHaveCount(1);
    await expect(
      again.getByTestId('payment-item-picker').getByRole('checkbox').first()
    ).toBeDisabled();
    await evidenceShot(page, 'REQ-139', 2, 'order-already-paid-locked');
  });
});
