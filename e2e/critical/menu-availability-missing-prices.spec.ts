/**
 * @requirement REQ-133 — Menu items without show and happy hour prices can be switched and edited (#1119)
 * @srs REQ-MENUMGT-012, REQ-MENUMGT-003
 *
 * Older menu items have no stored `showPrice` or `happyHourPrice`. The
 * availability switch used to save the whole item, which failed validation, so
 * it did nothing; the edit form failed the same way. AC1: the switch changes
 * only the availability flag (and writes one audit row). AC2: saving the edit
 * form succeeds and stores both prices equal to the item's price. AC3: an item
 * that has both prices keeps them and behaves as before.
 *
 * US-B7.1, US-B7.2. The two items are seeded straight into Mongo with unique
 * names and removed in afterAll, with their audit rows.
 */
import { expect, test, type Page } from '@playwright/test';
import { ObjectId } from 'mongodb';
import { tagTest } from '../helpers/test-tags';
import { evidenceShot } from '../helpers/evidence';
import { withMongo, pollForDoc } from '../helpers/db-assertions';
import { superAdminTest, isAuthenticated } from '../kitchen/helpers';

const suffix = Date.now().toString(36);
const OLD_NAME = `E2E133 Old Item ${suffix}`;
const NEW_NAME = `E2E133 Priced Item ${suffix}`;
const ids: { old?: ObjectId; priced?: ObjectId } = {};

async function seedItem(opts: {
  name: string;
  price: number;
  showPrice?: number;
  happyHourPrice?: number;
}): Promise<ObjectId> {
  const now = new Date();
  return withMongo(async (db) => {
    const r = await db.collection('menuitems').insertOne({
      kind: 'menu-item',
      name: opts.name,
      description: 'REQ-133 e2e item',
      price: opts.price,
      ...(opts.showPrice !== undefined ? { showPrice: opts.showPrice } : {}),
      ...(opts.happyHourPrice !== undefined
        ? { happyHourPrice: opts.happyHourPrice }
        : {}),
      mainCategory: 'food',
      category: 'food',
      subcategory: 'starters',
      isAvailable: true,
      isOutOfStock: false,
      preparationTime: 10,
      displayPriority: 0,
      tags: [],
      images: [],
      createdAt: now,
      updatedAt: now,
    });
    return r.insertedId as ObjectId;
  });
}

const readItem = (id: ObjectId): Promise<any> =>
  withMongo((db) => db.collection('menuitems').findOne({ _id: id }));

async function requireSuperAdmin(
  page: Page,
  testInfo: { skip: (condition: boolean, reason: string) => void }
): Promise<void> {
  if (!(await isAuthenticated(page))) {
    if (process.env.CI) throw new Error('Expected a super-admin session');
    testInfo.skip(true, 'super-admin auth missing (local only)');
  }
}

/** Open the menu list, find the item by name and click one of its row actions. */
async function rowAction(
  page: Page,
  name: string,
  action: 'Mark Unavailable' | 'Mark Available'
): Promise<void> {
  await page.goto('/dashboard/menu');
  await page.getByTestId('category-cascade-search').fill(name);
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row).toBeVisible({ timeout: 30_000 });
  await row.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

test.describe('[REQ-133] menu items without show and happy hour prices', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  test.beforeAll(async () => {
    // No showPrice and no happyHourPrice stored: what older items look like.
    ids.old = await seedItem({ name: OLD_NAME, price: 1200 });
    ids.priced = await seedItem({
      name: NEW_NAME,
      price: 1500,
      showPrice: 1400,
      happyHourPrice: 1000,
    });
  });

  test.afterAll(async () => {
    await withMongo(async (db) => {
      const all = [ids.old, ids.priced].filter(Boolean) as ObjectId[];
      await db.collection('menuitems').deleteMany({ _id: { $in: all } });
      await db
        .collection('auditlogs')
        .deleteMany({ resourceId: { $in: all.map(String) } });
    });
  });

  superAdminTest(
    '[REQ-133][AC1] US-B7.1: an item with no stored show or happy hour price can be switched unavailable and back',
    async ({ page }, testInfo) => {
      tagTest('REQ-133', 1);
      await requireSuperAdmin(page, testInfo);
      const id = ids.old!;

      await rowAction(page, OLD_NAME, 'Mark Unavailable');
      await pollForDoc(
        'menuitems',
        { _id: id, isAvailable: false },
        { timeoutMs: 20_000 }
      );
      let item = await readItem(id);
      expect(item.isAvailable).toBe(false);
      // Only the flag changed: the two prices are still not stored.
      expect(item.showPrice).toBeUndefined();
      expect(item.happyHourPrice).toBeUndefined();
      const audits: any[] = await withMongo((db) =>
        db
          .collection('auditlogs')
          .find({ resourceId: String(id), action: 'menu.update' })
          .toArray()
      );
      expect(audits).toHaveLength(1);
      expect(audits[0].details).toMatchObject({
        name: OLD_NAME,
        isAvailable: false,
      });

      await page.reload();
      await page.getByTestId('category-cascade-search').fill(OLD_NAME);
      await expect(
        page.getByRole('row').filter({ hasText: OLD_NAME })
      ).toContainText('Unavailable', { timeout: 30_000 });
      await evidenceShot(page, 'REQ-133', 1, 'item-switched-unavailable');

      await rowAction(page, OLD_NAME, 'Mark Available');
      await pollForDoc(
        'menuitems',
        { _id: id, isAvailable: true },
        { timeoutMs: 20_000 }
      );
      item = await readItem(id);
      expect(item.isAvailable).toBe(true);
      expect(item.showPrice).toBeUndefined();
    }
  );

  superAdminTest(
    '[REQ-133][AC2] US-B7.2: saving the edit form of an item with no stored show or happy hour price stores both prices',
    async ({ page }, testInfo) => {
      tagTest('REQ-133', 2);
      await requireSuperAdmin(page, testInfo);
      const id = ids.old!;

      await page.goto(`/dashboard/menu/${id}/edit`);
      const save = page.getByRole('button', { name: 'Save Changes' });
      await expect(save).toBeVisible({ timeout: 30_000 });
      await save.click();

      // The save succeeds (the form stays on the item) and both prices are
      // now stored, equal to the item's price.
      await pollForDoc(
        'menuitems',
        { _id: id, showPrice: 1200, happyHourPrice: 1200 },
        { timeoutMs: 30_000 }
      );
      const item = await readItem(id);
      expect(item.showPrice).toBe(1200);
      expect(item.happyHourPrice).toBe(1200);
      expect(item.price).toBe(1200);
      await expect(
        page.getByText('Menu item updated successfully').first()
      ).toBeVisible({ timeout: 30_000 });
      await evidenceShot(page, 'REQ-133', 2, 'edit-saved-prices-stored');
    }
  );

  superAdminTest(
    '[REQ-133][AC3] US-B7.1: an item with both prices keeps them when it is switched and edited',
    async ({ page }, testInfo) => {
      tagTest('REQ-133', 3);
      await requireSuperAdmin(page, testInfo);
      const id = ids.priced!;

      await rowAction(page, NEW_NAME, 'Mark Unavailable');
      await pollForDoc(
        'menuitems',
        { _id: id, isAvailable: false },
        { timeoutMs: 20_000 }
      );

      await page.goto(`/dashboard/menu/${id}/edit`);
      const save = page.getByRole('button', { name: 'Save Changes' });
      await expect(save).toBeVisible({ timeout: 30_000 });
      await save.click();
      await expect(
        page.getByText('Menu item updated successfully').first()
      ).toBeVisible({ timeout: 30_000 });

      const item = await readItem(id);
      expect(item.price).toBe(1500);
      // Stored prices are never replaced by the default.
      expect(item.showPrice).toBe(1400);
      expect(item.happyHourPrice).toBe(1000);
    }
  );
});
