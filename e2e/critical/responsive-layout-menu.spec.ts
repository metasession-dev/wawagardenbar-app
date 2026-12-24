/**
 * @requirement REQ-147 — /menu navigation and item layout on small screens
 *   (#1237 Part A)
 * @requirement SRS REQ-MENU-009, REQ-MENU-002, REQ-MENU-003
 *
 * AC1 ?mainCategory filters; AC2 search box; AC3 phone bar; AC4 subcategory
 * chips; AC5 old ?category= links; AC6 sticky bar; AC7 compact rows vs cards;
 * AC8 item dialog on a phone; AC12 add to cart still works on desktop.
 *
 * The main and subcategory slugs come from the page itself (the registry is
 * settings-driven); the spec seeds its own items under them and removes them.
 */
import { test, expect, type Page } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { withMongo } from '../helpers/db-assertions';
import { evidenceShot } from '../helpers/evidence';

const PHONE = { width: 375, height: 800 };
const DESKTOP = { width: 1280, height: 900 };
const STAMP = Date.now().toString(36);

interface Seeded {
  main: string;
  mainLabel: string;
  sub: string;
  subLabel: string;
  inItem: { id: ObjectId; name: string };
  otherItem: { id: ObjectId; name: string };
  fillers: ObjectId[];
}

function menuDoc(name: string, main: string, category: string) {
  return {
    _id: new ObjectId(),
    kind: 'menu-item',
    name,
    description: 'REQ-147 e2e item',
    price: 1500,
    mainCategory: main,
    category,
    isAvailable: true,
    isOutOfStock: false,
    preparationTime: 10,
    displayPriority: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

test.describe('[REQ-147] responsive /menu', () => {
  test.describe.configure({ mode: 'serial' });
  let seeded: Seeded;

  test.beforeAll(async ({ browser }) => {
    // Discover the first main category that has a subcategory.
    const page = await browser.newPage({ viewport: PHONE });
    await page.goto('/menu');
    await page.waitForLoadState('networkidle');
    const pills = page.getByTestId('menu-main-categories').getByRole('tab');
    const count = await pills.count();
    let main = '';
    let mainLabel = '';
    let sub = '';
    let subLabel = '';
    for (let i = 1; i < count && !sub; i++) {
      await pills.nth(i).click();
      await page.waitForURL(/mainCategory=/);
      const chips = page.getByTestId('menu-subcategories').getByRole('button');
      if ((await chips.count()) > 1) {
        main = new URL(page.url()).searchParams.get('mainCategory')!;
        mainLabel = (await pills.nth(i).innerText()).trim();
        await chips.nth(1).click();
        await page.waitForURL(/category=/);
        sub = new URL(page.url()).searchParams.get('category')!;
        subLabel = (await chips.nth(1).innerText()).trim();
      }
    }
    await page.close();
    expect(sub, 'a main category with a subcategory exists').toBeTruthy();

    const inItem = menuDoc(`E2E Menu In ${STAMP}`, main, sub);
    const otherItem = menuDoc(
      `E2E Menu Other ${STAMP}`,
      `e2e-other-${STAMP}`,
      `e2e-other-${STAMP}`
    );
    const fillers = Array.from({ length: 14 }, (_, i) =>
      menuDoc(`E2E Menu Filler ${STAMP} ${i}`, main, sub)
    );
    await withMongo((db) =>
      db.collection('menuitems').insertMany([inItem, otherItem, ...fillers])
    );
    seeded = {
      main,
      mainLabel,
      sub,
      subLabel,
      inItem: { id: inItem._id, name: inItem.name },
      otherItem: { id: otherItem._id, name: otherItem.name },
      fillers: fillers.map((f) => f._id),
    };
  });

  test.afterAll(async () => {
    if (!seeded) return;
    await withMongo((db) =>
      db.collection('menuitems').deleteMany({
        _id: {
          $in: [seeded.inItem.id, seeded.otherItem.id, ...seeded.fillers],
        },
      })
    );
  });

  const card = (page: Page, id: ObjectId) =>
    page.locator(`[data-testid="menu-item-${id.toString()}"]`);

  test('[REQ-147][AC1] ?mainCategory lists only that main; an unknown slug lists every item', async ({
    page,
  }) => {
    tagTest('REQ-147', 1);
    await page.setViewportSize(PHONE);
    await page.goto(`/menu?mainCategory=${seeded.main}`);
    await expect(card(page, seeded.inItem.id)).toBeVisible();
    await expect(card(page, seeded.otherItem.id)).toHaveCount(0);

    await page.goto('/menu?mainCategory=no-such-main');
    await expect(card(page, seeded.inItem.id)).toBeVisible();
    await expect(card(page, seeded.otherItem.id)).toBeVisible();
  });

  test('[REQ-147][AC2] the search box filters on Enter and Clear removes it', async ({
    page,
  }) => {
    tagTest('REQ-147', 2);
    await page.setViewportSize(PHONE);
    await page.goto('/menu');
    const search = page.getByTestId('menu-search');
    await search.fill(seeded.inItem.name);
    await search.press('Enter');
    await page.waitForURL(/search=/);
    await expect(card(page, seeded.inItem.id)).toBeVisible();
    await expect(card(page, seeded.otherItem.id)).toHaveCount(0);
    await expect(page.getByText(/Results for/)).toBeVisible();
    await evidenceShot(page, 'REQ-147', 2, 'menu-search-results');

    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.has('search'))
      .toBe(false);
    await expect(card(page, seeded.otherItem.id)).toBeVisible();
  });

  test('[REQ-147][AC3] at 375px the search box and the pills show in one row with the first item in view', async ({
    page,
  }) => {
    tagTest('REQ-147', 3);
    await page.setViewportSize(PHONE);
    await page.goto('/menu');
    await expect(page.getByTestId('menu-search')).toBeVisible();
    const pills = page.getByTestId('menu-main-categories').getByRole('tab');
    expect(await pills.count()).toBeGreaterThan(1);
    const tops = await pills.evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().top))
    );
    expect(new Set(tops).size, 'all pills sit in one row').toBe(1);
    const first = page.locator('[data-testid^="menu-item-"]').first();
    await expect(first).toBeInViewport();
    await evidenceShot(page, 'REQ-147', 3, 'menu-phone-bar');
  });

  test('[REQ-147][AC4] a main category shows its chips; a chip keeps the main; All hides the row', async ({
    page,
  }) => {
    tagTest('REQ-147', 4);
    await page.setViewportSize(PHONE);
    await page.goto('/menu');
    await expect(page.getByTestId('menu-subcategories')).toHaveCount(0);

    await page
      .getByTestId('menu-main-categories')
      .getByRole('tab', { name: seeded.mainLabel, exact: true })
      .click();
    const chips = page.getByTestId('menu-subcategories').getByRole('button');
    await expect(chips.first()).toHaveText(
      new RegExp(`^All ${seeded.mainLabel}`)
    );
    await chips.filter({ hasText: seeded.subLabel }).first().click();
    await page.waitForURL(/category=/);
    const q = new URL(page.url()).searchParams;
    expect(q.get('category')).toBe(seeded.sub);
    expect(q.get('mainCategory')).toBe(seeded.main);
    await evidenceShot(page, 'REQ-147', 4, 'menu-subcategory-chips');

    await chips.first().click();
    await expect
      .poll(() => new URL(page.url()).searchParams.has('category'))
      .toBe(false);
    expect(new URL(page.url()).searchParams.get('mainCategory')).toBe(
      seeded.main
    );

    await page
      .getByTestId('menu-main-categories')
      .getByRole('tab', { name: 'All Items' })
      .click();
    await expect(page.getByTestId('menu-subcategories')).toHaveCount(0);
  });

  test('[REQ-147][AC5] an old ?category= link selects its main pill and chip', async ({
    page,
  }) => {
    tagTest('REQ-147', 5);
    await page.setViewportSize(PHONE);
    await page.goto(`/menu?category=${seeded.sub}`);
    await expect(
      page
        .getByTestId('menu-main-categories')
        .getByRole('tab', { name: seeded.mainLabel, exact: true })
    ).toHaveAttribute('aria-selected', 'true');
    await expect(
      page
        .getByTestId('menu-subcategories')
        .getByRole('button', { name: seeded.subLabel })
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('[REQ-147][AC6] the category bar stays under the navbar when scrolled', async ({
    page,
  }) => {
    tagTest('REQ-147', 6);
    await page.setViewportSize(PHONE);
    await page.goto(`/menu?mainCategory=${seeded.main}`);
    await expect(card(page, seeded.inItem.id)).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 1000));
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    const bar = page.getByTestId('menu-category-nav');
    await expect(bar).toBeInViewport();
    const top = await bar.evaluate((e) => e.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThanOrEqual(70);
    await evidenceShot(page, 'REQ-147', 6, 'menu-sticky-bar');
  });

  test('[REQ-147][AC7] compact rows below 640px, image cards from 640px; the card opens the dialog', async ({
    page,
  }) => {
    tagTest('REQ-147', 7);
    await page.setViewportSize(PHONE);
    await page.goto(`/menu?mainCategory=${seeded.main}`);
    const c = card(page, seeded.inItem.id);
    await expect(c).toBeVisible();
    expect(await c.evaluate((e) => getComputedStyle(e).flexDirection)).toBe(
      'row'
    );
    const imgBox = await c.locator('div.relative').first().boundingBox();
    expect(imgBox!.width).toBeLessThanOrEqual(100);
    await c.click();
    await expect(
      page.getByRole('dialog').getByRole('button', { name: /add to cart/i })
    ).toBeVisible();
    await page.keyboard.press('Escape');

    await page.setViewportSize(DESKTOP);
    await page.goto(`/menu?mainCategory=${seeded.main}`);
    expect(await c.evaluate((e) => getComputedStyle(e).flexDirection)).toBe(
      'column'
    );
    await evidenceShot(page, 'REQ-147', 7, 'menu-desktop-cards');
  });

  test('[REQ-147][AC8] on a phone the dialog keeps the total and Add to Cart in view and names the category by label', async ({
    page,
  }) => {
    tagTest('REQ-147', 8);
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(`/menu?mainCategory=${seeded.main}`);
    const dialog = page.getByRole('dialog');
    // A click before hydration does nothing, so retry until the dialog opens.
    await expect(async () => {
      await card(page, seeded.inItem.id).click();
      await expect(dialog).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await expect(
      dialog.getByRole('button', { name: /add to cart/i })
    ).toBeInViewport();
    await expect(dialog.getByText('Total:')).toBeInViewport();
    await expect(dialog).toContainText(seeded.subLabel);
    await evidenceShot(page, 'REQ-147', 8, 'menu-dialog-phone');
  });

  test('[REQ-147][AC12] on desktop an item still adds to the cart', async ({
    page,
  }) => {
    tagTest('REQ-147', 12);
    await page.setViewportSize(DESKTOP);
    await page.goto(`/menu?mainCategory=${seeded.main}`);
    await expect(async () => {
      await card(page, seeded.inItem.id).click();
      await expect(page.getByRole('dialog')).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /add to cart/i })
      .click();
    await expect(page.locator('[data-testid="cart-button"]')).toContainText(
      '1',
      {
        timeout: 10000,
      }
    );
  });
});
