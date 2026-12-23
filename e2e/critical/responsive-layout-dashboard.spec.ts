/**
 * @requirement REQ-147 — dashboard fits phones and tablets (#1237 Parts B, C)
 * @requirement SRS REQ-DASH-011
 *
 * AC9 sidebar becomes a drawer below lg, unchanged at 1280px; AC10 listed
 * pages have no sideways overflow at 375, 768 and 1280px; AC11 the header
 * controls fit at 375px.
 */
import { test as base, expect } from '@playwright/test';
import path from 'path';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { fits, measureOverflow } from '../helpers/no-horizontal-overflow';

const test = base.extend<{ storageState: string }>({
  storageState: path.join(__dirname, '../../.auth/super-admin.json'),
});

const PAGES = [
  '/dashboard',
  '/dashboard/orders',
  '/dashboard/orders/express/create-order',
  '/dashboard/finance/expenses',
  '/dashboard/finance/expenses/pending',
  '/dashboard/expenses/uploaded',
  '/dashboard/menu',
  '/dashboard/reports',
  '/dashboard/reports/daily',
  '/dashboard/reports/inventory',
  '/dashboard/rewards',
  '/dashboard/settings',
  '/dashboard/kitchen-display',
];

const WIDTHS = [
  { name: '375', width: 375, height: 800 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 900 },
];

test.describe('[REQ-147] responsive dashboard', () => {
  for (const vp of [WIDTHS[0], WIDTHS[1]]) {
    test(`[REQ-147][AC9] at ${vp.name}px the sidebar is a drawer that navigates and closes`, async ({
      page,
    }) => {
      tagTest('REQ-147', 9);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/dashboard');
      await expect(
        page
          .locator('aside, nav')
          .filter({ hasText: 'Admin Dashboard' })
          .first()
      ).not.toBeVisible();
      const open = page.getByRole('button', { name: 'Open navigation' });
      await expect(open).toBeVisible();
      await open.click();
      const drawer = page.getByRole('dialog');
      await expect(drawer).toBeVisible();
      await evidenceShot(page, 'REQ-147', 9, `dashboard-drawer-${vp.name}`);
      await drawer
        .getByRole('link', { name: /Orders/ })
        .first()
        .click();
      await page.waitForURL(/\/dashboard\/orders/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  }

  test('[REQ-147][AC9] at 1280px the sidebar shows and there is no drawer button', async ({
    page,
  }) => {
    tagTest('REQ-147', [9, 12]);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/dashboard');
    await expect(
      page.getByRole('link', { name: /Orders/ }).first()
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Open navigation' })
    ).toBeHidden();
    await expect(page.getByRole('button', { name: /Collapse/ })).toBeVisible();
  });

  test('[REQ-147][AC11] at 375px the header controls fit on one line and the bell panel fits', async ({
    page,
  }) => {
    tagTest('REQ-147', 11);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/dashboard');
    const header = page.locator('header').first();
    await expect(header).toBeVisible();
    const box = await header.boundingBox();
    expect(box!.height).toBeLessThanOrEqual(60);
    const right = await header.evaluate((h) =>
      Math.max(
        ...Array.from(h.querySelectorAll('button, h2')).map(
          (e) => e.getBoundingClientRect().right
        )
      )
    );
    expect(right).toBeLessThanOrEqual(375);
    const bell = page
      .getByTestId('staff-bell-wrapper')
      .getByRole('button')
      .last();
    await bell.click();
    const panel = page.locator('[data-radix-popper-content-wrapper]').first();
    await expect(panel).toBeVisible();
    const pb = await panel.boundingBox();
    expect(pb!.x).toBeGreaterThanOrEqual(0);
    expect(pb!.x + pb!.width).toBeLessThanOrEqual(375 + 1);
    await evidenceShot(page, 'REQ-147', 11, 'dashboard-header-375');
  });

  for (const vp of WIDTHS) {
    for (const url of PAGES) {
      test(`[REQ-147][AC10] ${url} has no sideways overflow at ${vp.name}px`, async ({
        page,
      }) => {
        tagTest('REQ-147', 10);
        test.setTimeout(90_000);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('main')).toBeVisible({ timeout: 45_000 });
        // Let client data load, then measure.
        await page.waitForTimeout(1500);
        const r = await measureOverflow(page);
        expect(
          fits(r),
          `${url}: page +${r.pageOverflow}px, content +${r.mainOverflow}px (${r.offender})`
        ).toBe(true);
        if (url === '/dashboard/finance/expenses') {
          await evidenceShot(page, 'REQ-147', 10, `expenses-${vp.name}`, {
            tier: 'feature',
          });
        }
      });
    }
  }
});
