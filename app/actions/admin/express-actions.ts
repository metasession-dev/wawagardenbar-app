'use server';

/**
 * @requirement REQ-009 - Express Actions: accelerated admin tab, order, and close flows
 * @requirement REQ-081 - Main-category to sub-category cascade for express item selection
 * @requirement REQ-089 - Price override, stock validation, special instructions for admin order management
 */

import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { revalidatePath } from 'next/cache';
import { connectDB } from '@/lib/mongodb';
import {
  sessionOptions,
  SessionData,
  hasAnyRole,
  getPrimaryRole,
} from '@/lib/session';
import { TabService } from '@/services';
import { OrderService } from '@/services/order-service';
import TabModel from '@/models/tab-model';
import MenuItemModel from '@/models/menu-item-model';
import InventoryModel from '@/models/inventory-model';
import { ITab, IMenuItem } from '@/interfaces';
import { buildExpressPickupDetails } from '@/lib/express-pickup-details';
import { computeInventoryStatus } from '@/lib/expense-inventory-link';
import { CategoryService } from '@/services/category-service';
import { SettingsService } from '@/services/settings-service';
import {
  reconcileAndValidateOrderLines,
  type MenuItemForReconcile,
} from '@/lib/order-line-totals';
import type { SelectedCustomization } from '@/lib/customization-validation';
import { normaliseSitInTable } from '@/lib/sit-in-table';

interface ActionResult<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

async function requireAdminSession(): Promise<SessionData> {
  const cookieStore = await cookies();
  const session = await getIronSession<SessionData>(
    cookieStore,
    sessionOptions
  );

  if (
    !session.userId ||
    !hasAnyRole(session, ['csr', 'manager', 'admin', 'super-admin'])
  ) {
    throw new Error('Unauthorized');
  }

  return session;
}

/**
 * List all open tabs for the express create-tab flow
 */
export async function expressListOpenTabsAction(): Promise<
  ActionResult<{ tabs: ITab[] }>
> {
  try {
    await requireAdminSession();
    await connectDB();

    const tabs = await TabModel.find({ status: 'open' })
      .sort({ openedAt: -1 })
      .lean();

    return {
      success: true,
      data: { tabs: JSON.parse(JSON.stringify(tabs)) },
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to list tabs',
    };
  }
}

/**
 * Create a tab with minimal info (express flow)
 */
export async function expressCreateTabAction(params: {
  tableNumber: string;
  customerName?: string;
}): Promise<ActionResult<{ tab: ITab }>> {
  try {
    const session = await requireAdminSession();
    await connectDB();

    if (!params.tableNumber) {
      return { success: false, error: 'Table number is required' };
    }

    const existingTab = await TabService.getOpenTabForTable(params.tableNumber);
    if (existingTab) {
      return {
        success: false,
        error: `Table ${params.tableNumber} already has an open tab (${existingTab.tabNumber})`,
      };
    }

    const tab = await TabService.createTab({
      tableNumber: params.tableNumber,
      customerName: params.customerName || 'Walk-in Customer',
      openedByStaffId: session.userId,
      createdBy: session.userId,
      createdByRole: getPrimaryRole(session) as 'admin' | 'super-admin',
    });

    revalidatePath('/dashboard/orders');
    revalidatePath('/dashboard/orders/tabs');

    return {
      success: true,
      message: 'Tab created successfully',
      data: { tab: JSON.parse(JSON.stringify(tab)) },
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create tab',
    };
  }
}

/**
 * Search menu items for the express order flow.
 *
 * Each returned item is enriched with live stock info (computed from
 * Inventory.currentStock + Inventory.minimumStock, NOT the cached
 * Inventory.status field — see #98) so the order-creation UI can
 * surface "Out of Stock" / "Low Stock (N left)" to staff. Items
 * without a paired Inventory record default to `'in-stock'`.
 */
export type ExpressMenuItem = IMenuItem & {
  stockStatus: 'in-stock' | 'low-stock' | 'out-of-stock';
  currentStock?: number;
  // REQ-102: the price staff should actually see and select against —
  // resolved via SettingsService.resolveActivePriceField() the same way
  // the public menu resolves it, so this screen never shows a different
  // number than what the order will actually be charged.
  displayPrice: number;
};

export interface ExpressMainCategory {
  slug: string;
  label: string;
  subCategories: string[];
}

export async function expressSearchMenuAction(params: {
  query?: string;
  mainCategory?: string;
  category?: string;
}): Promise<ActionResult<{ items: ExpressMenuItem[] }>> {
  try {
    await requireAdminSession();
    await connectDB();

    // REQ-034 AC2: never surface kitchen-ingredient MenuItems on admin
    // search either — admins place orders here, and a sellable item by
    // definition has kind:'menu-item'.
    const filter: Record<string, unknown> = {
      isAvailable: true,
      kind: 'menu-item',
    };

    if (params.query) {
      filter.$or = [
        { name: { $regex: params.query, $options: 'i' } },
        { description: { $regex: params.query, $options: 'i' } },
        { tags: { $regex: params.query, $options: 'i' } },
      ];
    }

    if (params.category) {
      filter.category = params.category;
    }

    if (params.mainCategory) {
      filter.mainCategory = params.mainCategory;
    }

    const items = await MenuItemModel.find(filter)
      .sort({ mainCategory: 1, category: 1, name: 1 })
      .lean();

    // One batched fetch of paired Inventory rows; avoids N+1 lookups.
    const itemIds = items.map((i) => i._id);
    const inventories = await InventoryModel.find(
      { menuItemId: { $in: itemIds } },
      'menuItemId currentStock minimumStock'
    ).lean();
    const invByMenuItem = new Map(
      inventories.map((inv) => [
        String((inv as { menuItemId: unknown }).menuItemId),
        inv,
      ])
    );

    const activePriceField = await SettingsService.resolveActivePriceField();

    const enriched = items.map((item) => {
      const inv = invByMenuItem.get(String(item._id)) as
        | { currentStock?: number; minimumStock?: number }
        | undefined;
      const stockStatus = inv
        ? computeInventoryStatus(inv.currentStock ?? 0, inv.minimumStock ?? 0)
        : 'in-stock';
      return {
        ...item,
        stockStatus,
        currentStock: inv?.currentStock,
        displayPrice: item[activePriceField] ?? item.price, // REQ-102/R-025 fallback
      };
    });

    return {
      success: true,
      data: { items: JSON.parse(JSON.stringify(enriched)) },
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to search menu',
    };
  }
}

/**
 * Get menu categories for filtering
 */
export async function expressGetCategoriesAction(): Promise<
  ActionResult<{ mainCategories: ExpressMainCategory[] }>
> {
  try {
    await requireAdminSession();

    const categories = await CategoryService.getCategories();

    return {
      success: true,
      data: { mainCategories: categories.mainCategories },
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : 'Failed to get categories',
    };
  }
}

/**
 * #1135 — map the flat Express delivery form to `deliveryDetailsSchema`
 * (`address.*` + `deliveryInstructions`). The model has no landmark field, so
 * a landmark is appended to the instructions. The form hard-codes the
 * country to Nigeria, which the model requires.
 */
function toDeliveryDetails(info: {
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode?: string;
  landmark?: string;
  instructions?: string;
}) {
  const notes = [
    info.instructions?.trim(),
    info.landmark?.trim() ? `Landmark: ${info.landmark.trim()}` : '',
  ].filter(Boolean);
  return {
    address: {
      street: info.street,
      city: info.city,
      state: info.state,
      country: info.country,
      ...(info.postalCode ? { postalCode: info.postalCode } : {}),
    },
    ...(notes.length ? { deliveryInstructions: notes.join('. ') } : {}),
  } as any;
}

/**
 * Create an order and optionally attach to a tab (express flow).
 *
 * @requirement REQ-035 — accepts optional `tipAmount` + `tipPaymentMethod`
 * for the immediate-pay branch. The tip's payment method is independent
 * of the bill's `paymentMethod` (default = paymentMethod, override-able).
 * @requirement REQ-084 — accepts `orderType`, `customerInfo`, `deliveryInfo`,
 * `pickupTime` for pickup/delivery support. Uses SettingsService.calculateOrderTotals
 * for correct fee/tax computation per order type.
 */
export async function expressCreateOrderAction(params: {
  items: Array<{
    menuItemId: string;
    name: string;
    price: number;
    quantity: number;
    portionSize?: 'full' | 'half' | 'quarter';
    specialInstructions?: string;
    customizations?: SelectedCustomization[];
    priceOverridden?: boolean;
    originalPrice?: number;
    priceOverrideReason?: string;
  }>;
  orderType?: 'dine-in' | 'pickup' | 'delivery' | 'pay-now';
  tabId?: string;
  tableNumber?: string;
  /**
   * @requirement REQ-146 — "Sit-in & Pay Now": a seated customer who pays at
   * once. Saved as a paid dine-in order with a required free-text table and
   * never added to a tab.
   */
  sitInPayNow?: boolean;
  paymentMethod?: 'cash' | 'transfer' | 'card';
  paymentReference?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  deliveryInfo?: {
    street: string;
    city: string;
    state: string;
    country: string;
    postalCode?: string;
    landmark?: string;
    instructions?: string;
  };
  pickupTime?: string;
  tipAmount?: number;
  tipPaymentMethod?: 'cash' | 'transfer' | 'card';
}): Promise<ActionResult<{ order: any; tab?: ITab }>> {
  try {
    const session = await requireAdminSession();
    await connectDB();

    if (!params.items || params.items.length === 0) {
      return { success: false, error: 'At least one item is required' };
    }

    // REQ-146: a sit-in pay-now order is a paid dine-in order with a table and
    // no tab. Checked here, not only on the screen. The Settings > Order
    // toggles are customer-only, so no order-type setting is consulted.
    if (params.sitInPayNow) {
      if (params.tabId) {
        return {
          success: false,
          error: 'A sit-in pay-now order cannot be added to a tab',
        };
      }
      if (params.orderType && params.orderType !== 'dine-in') {
        return {
          success: false,
          error: 'A sit-in pay-now order must be a dine-in order',
        };
      }
      if (!params.paymentMethod) {
        return { success: false, error: 'Payment method is required' };
      }
      const table = normaliseSitInTable(params.tableNumber);
      if (!table.ok) {
        return { success: false, error: table.error };
      }
      params = { ...params, orderType: 'dine-in', tableNumber: table.value };
    }

    // REQ-135 (#1072): a Pickup order stores its time as preferredPickupTime.
    const pickup =
      params.orderType === 'pickup'
        ? buildExpressPickupDetails(params.pickupTime)
        : null;
    if (pickup && !pickup.ok) {
      return { success: false, error: pickup.error };
    }

    // REQ-031: validate (group, option) pairs against the menu and recompute
    // subtotal server-side. The menu is the source of truth for prices, not
    // the client. AC7 (validation) and AC15 (server total) covered here.
    const menuItemIds = Array.from(
      new Set(params.items.map((i) => i.menuItemId))
    );
    // REQ-034 AC2: validate that every submitted id resolves to a
    // sellable menu-item (kitchen-ingredient ids are rejected — the
    // existing length-mismatch guard below turns missing rows into a
    // user-facing error).
    const menuItemDocs = await MenuItemModel.find({
      _id: { $in: menuItemIds },
      kind: 'menu-item',
    }).lean();
    const menuMap = new Map<string, MenuItemForReconcile>(
      menuItemDocs.map((m: any) => [
        m._id.toString(),
        {
          _id: m._id.toString(),
          name: m.name,
          price: m.price,
          showPrice: m.showPrice,
          happyHourPrice: m.happyHourPrice,
          customizations: m.customizations,
          allowManualPriceOverride: m.allowManualPriceOverride ?? false,
          portionOptions: m.portionOptions,
        },
      ])
    );

    const portionMultiplierFor = (size?: string) =>
      size === 'half' ? 0.5 : size === 'quarter' ? 0.25 : 1.0;

    const reconciled = await reconcileAndValidateOrderLines({
      menuItems: menuMap,
      lines: params.items.map((item) => ({
        menuItemId: item.menuItemId,
        quantity: item.quantity,
        portionMultiplier: portionMultiplierFor(item.portionSize),
        customizations: item.customizations,
        priceOverride: item.priceOverridden ? item.price : undefined,
      })),
    });
    if (!reconciled.valid) {
      return { success: false, error: reconciled.error };
    }
    const subtotal = reconciled.recomputedSubtotal;

    // REQ-089: stock validation — reject if any item's requested quantity
    // (adjusted by portion multiplier) exceeds available currentStock.
    const stockItemIds = menuItemIds;
    const stockInventories = await InventoryModel.find(
      { menuItemId: { $in: stockItemIds } },
      'menuItemId currentStock minimumStock'
    ).lean();
    const stockMap = new Map(
      stockInventories.map((inv: any) => [
        String(inv.menuItemId),
        inv.currentStock ?? 0,
      ])
    );
    for (const item of params.items) {
      const stock = stockMap.get(item.menuItemId);
      if (stock !== undefined) {
        const multiplier = portionMultiplierFor(item.portionSize);
        const effectiveQty = item.quantity * multiplier;
        if (effectiveQty > stock) {
          return {
            success: false,
            error: `Insufficient stock for ${item.name}: requested ${effectiveQty} units, only ${stock} available.`,
          };
        }
      }
    }

    const orderType =
      params.orderType ??
      (params.tabId ? ('dine-in' as const) : ('pay-now' as const));
    const items = params.items.map((item) => {
      const menuItem = menuMap.get(item.menuItemId);
      const basePrice = menuItem?.price ?? item.price;
      const multiplier = portionMultiplierFor(item.portionSize);
      const surcharge = (item.customizations ?? []).reduce(
        (s, c) => s + (typeof c.price === 'number' ? c.price : 0),
        0
      );
      // REQ-089: when price is overridden, use the overridden price as the base.
      const effectiveBase = item.priceOverridden ? item.price : basePrice;
      // REQ-097: flat portion-option surcharge — added after the multiplier
      // (not itself fractioned), still applies on top of a price override.
      const portionSurcharge =
        item.portionSize === 'half'
          ? (menuItem?.portionOptions?.halfPortionSurcharge ?? 0)
          : item.portionSize === 'quarter'
            ? (menuItem?.portionOptions?.quarterPortionSurcharge ?? 0)
            : 0;
      const adjustedBase =
        Math.round(effectiveBase * multiplier) + portionSurcharge;
      const itemSubtotal = Math.round(
        (adjustedBase + surcharge * multiplier) * item.quantity
      );
      return {
        menuItemId: item.menuItemId,
        name: item.name,
        price: adjustedBase,
        quantity: item.quantity,
        portionSize: item.portionSize || 'full',
        portionMultiplier: multiplier,
        customizations: item.customizations ?? [],
        specialInstructions: item.specialInstructions,
        subtotal: itemSubtotal,
        costPerUnit: 0,
        totalCost: 0,
        grossProfit: 0,
        profitMargin: 0,
        priceOverridden: item.priceOverridden || false,
        originalPrice: item.priceOverridden
          ? Math.round(basePrice * multiplier)
          : undefined,
        priceOverrideReason: item.priceOverrideReason,
      };
    });

    // REQ-084: use SettingsService.calculateOrderTotals for correct
    // service fee, delivery fee, and tax computation per order type.
    const { SettingsService } = await import('@/services');
    const totals = await SettingsService.calculateOrderTotals(
      subtotal,
      orderType
    );

    const order = await OrderService.createOrder({
      orderType,
      items: items as any,
      subtotal,
      tax: totals.tax,
      deliveryFee: totals.deliveryFee,
      discount: 0,
      total: totals.total,
      createdBy: session.userId,
      createdByRole: getPrimaryRole(session) as 'admin' | 'super-admin',
      guestName: params.customerName || 'Walk-in Customer',
      guestPhone: params.customerPhone,
      guestEmail: params.customerEmail,
      dineInDetails: params.tableNumber
        ? ({ tableNumber: params.tableNumber } as any)
        : undefined,
      // #1135: map the flat form input to the order model's nested shape.
      deliveryDetails:
        orderType === 'delivery' && params.deliveryInfo
          ? toDeliveryDetails(params.deliveryInfo)
          : undefined,
      pickupDetails: pickup && pickup.ok ? pickup.details : undefined,
    });

    // For pay-now orders, mark as paid immediately with the chosen payment method.
    // REQ-035 — forward tip fields when supplied. completeOrderPaymentManually
    // validates non-zero tipAmount requires a tipPaymentMethod.
    if (!params.tabId && params.paymentMethod) {
      await OrderService.completeOrderPaymentManually({
        orderId: order._id.toString(),
        paymentType: params.paymentMethod,
        paymentReference: params.paymentReference || `EXPRESS-${Date.now()}`,
        processedByAdminId: session.userId!,
        tipAmount: params.tipAmount,
        tipPaymentMethod: params.tipPaymentMethod,
      });
    }

    let tab: ITab | undefined;
    if (params.tabId) {
      tab = await TabService.addOrderToTab(params.tabId, order._id.toString());
      tab = JSON.parse(JSON.stringify(tab));
    }

    revalidatePath('/dashboard/orders');
    revalidatePath('/dashboard/orders/tabs');
    if (params.tabId) {
      revalidatePath(`/dashboard/orders/tabs/${params.tabId}`);
    }

    return {
      success: true,
      message: params.tabId ? 'Order added to tab' : 'Order created',
      data: { order: JSON.parse(JSON.stringify(order)), tab },
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create order',
    };
  }
}

/**
 * Get tab details for closing (express flow)
 */
export async function expressGetTabForCloseAction(
  tabId: string
): Promise<ActionResult<{ tab: ITab; orders: any[] }>> {
  try {
    await requireAdminSession();
    await connectDB();

    const details = await TabService.getTabDetails(tabId);

    return {
      success: true,
      data: JSON.parse(JSON.stringify(details)),
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : 'Failed to get tab details',
    };
  }
}

/**
 * Close a tab with payment (express flow).
 *
 * @requirement REQ-035 — accepts optional `tipAmount` for the closing
 * payment.
 * @requirement REQ-036 — accepts optional `tipPaymentMethod`,
 * independent of `paymentType`. Lets staff record a card-paid bill +
 * cash-paid tip on the same closing payment row.
 */
export async function expressCloseTabAction(params: {
  tabId: string;
  paymentType: 'cash' | 'transfer' | 'card';
  paymentReference?: string;
  businessDate?: Date;
  tipAmount?: number;
  tipPaymentMethod?: 'cash' | 'transfer' | 'card';
}): Promise<ActionResult<{ tab: ITab }>> {
  try {
    const session = await requireAdminSession();
    await connectDB();

    if (!params.tabId) {
      return { success: false, error: 'Tab ID is required' };
    }

    const tab = await TabService.completeTabPaymentManually({
      tabId: params.tabId,
      paymentType: params.paymentType,
      paymentReference: params.paymentReference || `EXPRESS-${Date.now()}`,
      processedBy: session.userId!,
      businessDate: params.businessDate,
      tipAmount: params.tipAmount,
      tipPaymentMethod: params.tipPaymentMethod,
    } as any);

    revalidatePath('/dashboard/orders');
    revalidatePath('/dashboard/orders/tabs');
    revalidatePath(`/dashboard/orders/tabs/${params.tabId}`);

    return {
      success: true,
      message: 'Tab closed and payment recorded',
      data: { tab: JSON.parse(JSON.stringify(tab)) },
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to close tab',
    };
  }
}
