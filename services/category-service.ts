import { connectDB } from '@/lib/mongodb';
import MenuItem from '@/models/menu-item-model';
import Inventory from '@/models/inventory-model';
import { IMenuItem } from '@/interfaces/menu-item.interface';
import { computeInventoryStatus } from '@/lib/expense-inventory-link';
import { SystemSettingsService } from './system-settings-service';
import { SettingsService } from './settings-service';

/**
 * Resolve the stock status to display on customer-facing surfaces.
 *
 * Computes from live `currentStock` + `minimumStock` rather than reading
 * the cached `status` field. The cached field can drift from reality if
 * any write path updates currentStock without re-running the schema's
 * pre('save') hook (e.g. `$inc` via `updateOne` — see #98). Computing
 * fresh on every read means menu surfaces are always accurate even when
 * older inventory documents have stale `status` from before #99.
 *
 * Items with no Inventory record (e.g. menu items without inventory
 * tracking) default to `'in-stock'` to preserve prior behaviour.
 */
function resolveStockStatus(
  inventory: { currentStock?: number; minimumStock?: number } | null | undefined
): 'in-stock' | 'low-stock' | 'out-of-stock' {
  if (!inventory) return 'in-stock';
  return computeInventoryStatus(
    inventory.currentStock ?? 0,
    inventory.minimumStock ?? 0
  );
}

export interface MenuItemWithStock extends IMenuItem {
  stockStatus: 'in-stock' | 'low-stock' | 'out-of-stock';
  currentStock?: number;
  /**
   * REQ-102 — server-resolved price the customer would actually be
   * charged right now (happyHourPrice / showPrice / price, per ADR-004's
   * precedence). Display surfaces render this instead of `price` directly.
   */
  displayPrice: number;
}

/**
 * Serialize Mongoose document to plain object for Client Components
 */
function serializeMenuItem(item: any): any {
  const { inventoryId: _legacyInvId, ...rest } = item;
  return {
    ...rest,
    _id: item._id.toString(),
    createdAt: item.createdAt?.toISOString(),
    updatedAt: item.updatedAt?.toISOString(),
  };
}

export class CategoryService {
  /**
   * Get all menu items with stock information
   */
  static async getAllMenuItems(): Promise<MenuItemWithStock[]> {
    await connectDB();

    // REQ-034 AC2: kitchen-ingredient MenuItems never appear on customer
    // surfaces — every customer-menu query gates on `kind: 'menu-item'`.
    const items = await MenuItem.find({ isAvailable: true, kind: 'menu-item' })
      .sort({ mainCategory: 1, category: 1, name: 1 })
      .lean();

    const activePriceField = await SettingsService.resolveActivePriceField();
    const itemsWithStock = await Promise.all(
      items.map(async (item) => {
        const inventory = await Inventory.findOne({
          menuItemId: item._id,
        }).lean();
        return serializeMenuItem({
          ...item,
          stockStatus: resolveStockStatus(inventory),
          currentStock: inventory?.currentStock,
          displayPrice: item[activePriceField] ?? item.price, // REQ-102/R-025 fallback
        });
      })
    );

    return itemsWithStock as MenuItemWithStock[];
  }

  /**
   * Get menu items by main category.
   *
   * REQ-075 — `mainCategory` is now any registered slug from the
   * `MainCategoryService` registry.
   */
  static async getItemsByMainCategory(
    mainCategory: string
  ): Promise<MenuItemWithStock[]> {
    await connectDB();

    const items = await MenuItem.find({
      mainCategory,
      isAvailable: true,
      kind: 'menu-item',
    })
      .sort({ category: 1, name: 1 })
      .lean();

    const activePriceField = await SettingsService.resolveActivePriceField();
    const itemsWithStock = await Promise.all(
      items.map(async (item) => {
        const inventory = await Inventory.findOne({
          menuItemId: item._id,
        }).lean();
        return serializeMenuItem({
          ...item,
          stockStatus: resolveStockStatus(inventory),
          currentStock: inventory?.currentStock,
          displayPrice: item[activePriceField] ?? item.price, // REQ-102/R-025 fallback
        });
      })
    );

    return itemsWithStock as MenuItemWithStock[];
  }

  /**
   * Get menu items by category
   */
  static async getItemsByCategory(
    category: string
  ): Promise<MenuItemWithStock[]> {
    await connectDB();

    const items = await MenuItem.find({
      category,
      isAvailable: true,
      kind: 'menu-item',
    } as any)
      .sort({ name: 1 })
      .lean();

    const activePriceField = await SettingsService.resolveActivePriceField();
    const itemsWithStock = await Promise.all(
      items.map(async (item) => {
        const inventory = await Inventory.findOne({
          menuItemId: item._id,
        }).lean();
        return serializeMenuItem({
          ...item,
          stockStatus: resolveStockStatus(inventory),
          currentStock: inventory?.currentStock,
          displayPrice: item[activePriceField] ?? item.price, // REQ-102/R-025 fallback
        });
      })
    );

    return itemsWithStock as MenuItemWithStock[];
  }

  /**
   * Get a single menu item by ID with stock information
   */
  static async getItemById(itemId: string): Promise<MenuItemWithStock | null> {
    await connectDB();

    // REQ-034 AC2: by-id lookup gates on kind so a kitchen-ingredient
    // menu-item id submitted via URL or API can never resolve here.
    const item = await MenuItem.findOne({
      _id: itemId,
      kind: 'menu-item',
    }).lean();
    if (!item) return null;

    const inventory = await Inventory.findOne({ menuItemId: item._id }).lean();
    const activePriceField = await SettingsService.resolveActivePriceField();

    return serializeMenuItem({
      ...item,
      stockStatus: resolveStockStatus(inventory),
      currentStock: inventory?.currentStock,
      displayPrice: item[activePriceField] ?? item.price, // REQ-102/R-025 fallback
    }) as MenuItemWithStock;
  }

  /**
   * Get available categories grouped by main category.
   *
   * REQ-075 — Returns the new envelope shape keyed off the configurable
   * main-category registry. This is a BREAKING API contract change from
   * REQ-071's `{ food: [...], drinks: [...] }` shape; the REQ-071 spec
   * file is amended in the same PR.
   *
   * @returns Envelope with main-category list. Each entry has the slug,
   *          label, display order, and the enabled sub-category slugs
   *          (settings + legacy DB rows merged + de-duplicated).
   */
  static async getCategories(): Promise<{
    mainCategories: Array<{
      slug: string;
      label: string;
      order: number;
      subCategories: string[];
    }>;
  }> {
    await connectDB();

    const [mainCats, menuSettings] = await Promise.all([
      SystemSettingsService.getMainCategories(),
      SystemSettingsService.getMenuCategories(),
    ]);

    const enabledMains = mainCats
      .filter((m) => m.isEnabled)
      .sort((a, b) => a.order - b.order);

    const result = await Promise.all(
      enabledMains.map(async (main) => {
        const fromSettings = (menuSettings[main.slug] || [])
          .filter((c) => c.isEnabled)
          .sort((a, b) => a.order - b.order)
          .map((c) => c.value);

        // Legacy support — pick up sub-categories present on MenuItem
        // documents but missing from settings.
        const fromDb = await MenuItem.distinct('category', {
          mainCategory: main.slug,
          isAvailable: true,
          kind: 'menu-item',
        });

        const subCategories = [...fromSettings];
        for (const cat of fromDb) {
          if (!subCategories.includes(cat)) {
            subCategories.push(cat);
          }
        }

        return {
          slug: main.slug,
          label: main.label,
          order: main.order,
          subCategories,
        };
      })
    );

    return { mainCategories: result };
  }

  /**
   * Search menu items by query
   */
  static async searchItems(query: string): Promise<MenuItemWithStock[]> {
    await connectDB();

    // Escape regex special characters to prevent injection/ReDoS
    const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const items = await MenuItem.find({
      isAvailable: true,
      kind: 'menu-item',
      $or: [
        { name: { $regex: safeQuery, $options: 'i' } },
        { description: { $regex: safeQuery, $options: 'i' } },
        { tags: { $regex: safeQuery, $options: 'i' } },
      ],
    })
      .sort({ name: 1 })
      .lean();

    const activePriceField = await SettingsService.resolveActivePriceField();
    const itemsWithStock = await Promise.all(
      items.map(async (item) => {
        const inventory = await Inventory.findOne({
          menuItemId: item._id,
        }).lean();
        return serializeMenuItem({
          ...item,
          stockStatus: resolveStockStatus(inventory),
          currentStock: inventory?.currentStock,
          displayPrice: item[activePriceField] ?? item.price, // REQ-102/R-025 fallback
        });
      })
    );

    return itemsWithStock as MenuItemWithStock[];
  }

  /**
   * Check if an item is available for ordering
   */
  static async checkAvailability(itemId: string): Promise<{
    available: boolean;
    stockStatus: 'in-stock' | 'low-stock' | 'out-of-stock';
    currentStock?: number;
  }> {
    await connectDB();

    // REQ-034 AC2: kitchen-ingredient items are not orderable, ever.
    const item = await MenuItem.findOne({ _id: itemId, kind: 'menu-item' });
    if (!item || !item.isAvailable) {
      return { available: false, stockStatus: 'out-of-stock' };
    }

    const inventory = await Inventory.findOne({ menuItemId: itemId });
    if (!inventory) {
      return { available: true, stockStatus: 'in-stock' };
    }

    return {
      available: inventory.status !== 'out-of-stock',
      stockStatus: inventory.status,
      currentStock: inventory.currentStock,
    };
  }
}
