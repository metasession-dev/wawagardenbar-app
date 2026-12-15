'use server';

import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { revalidatePath } from 'next/cache';
import {
  sessionOptions,
  SessionData,
  hasAnyRole,
  getPrimaryRole,
} from '@/lib/session';
import { hasSessionPermission } from '@/lib/auth-middleware';
import { connectDB } from '@/lib/mongodb';
import MenuItemModel from '@/models/menu-item-model';
import InventoryModel from '@/models/inventory-model';
import StockMovementModel from '@/models/stock-movement-model';
import { AuditLogService } from '@/services/audit-log-service';
import { SystemSettingsService } from '@/services/system-settings-service';
import { SettingsService } from '@/services/settings-service';
import { PriceHistoryService } from '@/services/price-history-service';
import { priceDefaults } from '@/lib/menu-price-defaults';
import { Types } from 'mongoose';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { z } from '@/lib/zod';

// REQ-030: customizations validation for admin action boundary
const customizationOptionInputSchema = z.object({
  name: z.string(),
  price: z.number(),
  available: z.boolean(),
  inventoryId: z
    .union([
      z.literal('').transform(() => undefined),
      z
        .string()
        .regex(
          /^[0-9a-fA-F]{24}$/,
          'inventoryId must be a 24-character hex string'
        ),
    ])
    .optional(),
  inventoryDeduction: z
    .number()
    .finite({ message: 'inventoryDeduction must be a finite number' })
    .positive({ message: 'inventoryDeduction must be a positive number' })
    .optional(),
});

const customizationsInputSchema = z.array(
  z.object({
    name: z.string(),
    required: z.boolean(),
    options: z.array(customizationOptionInputSchema),
  })
);

export interface ActionResult<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

/**
 * Create menu item (admin only)
 * Supports optional inventory initialization
 */
export async function createMenuItemAction(
  formData: FormData
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.userId || !hasAnyRole(session, ['admin', 'super-admin'])) {
      return { success: false, error: 'Unauthorized' };
    }

    await connectDB();

    // Extract menu item form data
    const name = formData.get('name') as string;
    const description = formData.get('description') as string;
    const mainCategory = formData.get('mainCategory') as string;
    const category = formData.get('category') as string;
    const price = parseFloat(formData.get('price') as string);
    const preparationTime = parseInt(formData.get('preparationTime') as string);
    const isAvailable = formData.get('isAvailable') === 'true';
    const halfPortionEnabled = formData.get('halfPortionEnabled') === 'true';
    const halfPortionSurcharge =
      parseFloat(formData.get('halfPortionSurcharge') as string) || 0;
    const quarterPortionEnabled =
      formData.get('quarterPortionEnabled') === 'true';
    const quarterPortionSurcharge =
      parseFloat(formData.get('quarterPortionSurcharge') as string) || 0;
    const allowManualPriceOverride =
      formData.get('allowManualPriceOverride') === 'true';
    const tags =
      (formData.get('tags') as string)
        ?.split(',')
        .map((t) => t.trim())
        .filter(Boolean) || [];

    // Extract inventory tracking data
    const trackInventory = formData.get('trackInventory') === 'true';
    const currentStock = formData.get('currentStock')
      ? parseFloat(formData.get('currentStock') as string)
      : undefined;
    const minimumStock = formData.get('minimumStock')
      ? parseFloat(formData.get('minimumStock') as string)
      : 10;
    const maximumStock = formData.get('maximumStock')
      ? parseFloat(formData.get('maximumStock') as string)
      : 100;
    const unit = (formData.get('unit') as string) || 'units';
    const costPerUnit = formData.get('costPerUnit')
      ? parseFloat(formData.get('costPerUnit') as string)
      : 0;
    const supplier = formData.get('supplier') as string;
    const preventOrdersWhenOutOfStock =
      formData.get('preventOrdersWhenOutOfStock') === 'true';
    const crateSize = formData.get('crateSize')
      ? parseInt(formData.get('crateSize') as string)
      : undefined;
    const packagingType =
      (formData.get('packagingType') as string) || undefined;

    // Validate required fields
    if (
      !name ||
      !mainCategory ||
      !category ||
      price === undefined ||
      price === null ||
      isNaN(price)
    ) {
      return { success: false, error: 'Missing required fields' };
    }

    // Validate inventory data if tracking is enabled
    if (trackInventory && currentStock === undefined) {
      return {
        success: false,
        error: 'Initial stock is required when tracking inventory',
      };
    }

    // Create menu item
    const menuItem = await MenuItemModel.create({
      name,
      description,
      mainCategory,
      category,
      price,
      // REQ-102 — new items start with show/happy-hour price equal to the
      // default price; adjusted afterward via Price Management if needed.
      showPrice: price,
      happyHourPrice: price,
      preparationTime: preparationTime || 15,
      isAvailable,
      portionOptions: {
        halfPortionEnabled,
        halfPortionSurcharge,
        quarterPortionEnabled,
        quarterPortionSurcharge,
      },
      allowManualPriceOverride,
      tags,
      images: [],
      trackInventory,
    } as any);

    // Create inventory record if tracking is enabled
    if (trackInventory && currentStock !== undefined) {
      const inventory = await InventoryModel.create({
        menuItemId: menuItem._id,
        currentStock,
        minimumStock,
        maximumStock,
        unit,
        costPerUnit,
        supplier: supplier || undefined,
        preventOrdersWhenOutOfStock,
        crateSize: crateSize || undefined,
        packagingType: packagingType || undefined,
        autoReorderEnabled: false,
        reorderQuantity: maximumStock - minimumStock,
        totalSales: 0,
        totalWaste: 0,
        totalRestocked: currentStock,
      });

      // Create normalized StockMovement record for initial stock
      await StockMovementModel.create({
        inventoryId: inventory._id,
        quantity: currentStock,
        type: 'addition',
        reason: 'Initial stock',
        category: 'restock',
        performedBy: new Types.ObjectId(session.userId),
        performedByName: session.email || 'Admin',
        timestamp: new Date(),
      });

      // Create audit log for inventory creation
      await AuditLogService.createLog({
        userId: session.userId,
        userEmail: session.email || '',
        userRole: getPrimaryRole(session) ?? 'unknown',
        action: 'inventory.update',
        resource: 'inventory',
        resourceId: inventory._id.toString(),
        details: {
          menuItemId: menuItem._id.toString(),
          currentStock,
          unit,
          action: 'initial_stock',
        },
      });
    }

    // Create audit log for menu item
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: session.email || '',
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'menu.create',
      resource: 'menu-item',
      resourceId: menuItem._id.toString(),
      details: { name, category, price, trackInventory },
    });

    revalidatePath('/dashboard/menu');
    revalidatePath('/dashboard/inventory');

    return {
      success: true,
      message: trackInventory
        ? 'Menu item created with inventory tracking'
        : 'Menu item created successfully',
      data: { id: menuItem._id.toString() },
    };
  } catch (error) {
    console.error('Error creating menu item:', error);
    return {
      success: false,
      error: 'Failed to create menu item',
    };
  }
}

/**
 * Update menu item (admin only)
 */
export async function updateMenuItemAction(
  id: string,
  formData: FormData
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.userId || !hasAnyRole(session, ['admin', 'super-admin'])) {
      return { success: false, error: 'Unauthorized' };
    }

    await connectDB();

    if (!Types.ObjectId.isValid(id)) {
      return { success: false, error: 'Invalid menu item ID' };
    }

    const menuItem = await MenuItemModel.findById(id);
    if (!menuItem) {
      return { success: false, error: 'Menu item not found' };
    }

    // Extract form data
    const name = formData.get('name') as string;
    const description = formData.get('description') as string;
    const mainCategory = formData.get('mainCategory') as string;
    const category = formData.get('category') as string;
    const price = parseFloat(formData.get('price') as string);
    const preparationTime = parseInt(formData.get('preparationTime') as string);
    const servingSize = formData.get('servingSize') as string;
    const isAvailable = formData.get('isAvailable') === 'true';
    const halfPortionEnabled = formData.get('halfPortionEnabled') === 'true';
    const halfPortionSurcharge =
      parseFloat(formData.get('halfPortionSurcharge') as string) || 0;
    const quarterPortionEnabled =
      formData.get('quarterPortionEnabled') === 'true';
    const quarterPortionSurcharge =
      parseFloat(formData.get('quarterPortionSurcharge') as string) || 0;
    const allowManualPriceOverride =
      formData.get('allowManualPriceOverride') === 'true';
    console.log(
      '🔍 allowManualPriceOverride from form:',
      formData.get('allowManualPriceOverride'),
      '-> parsed:',
      allowManualPriceOverride
    );
    const tags =
      (formData.get('tags') as string)
        ?.split(',')
        .map((t) => t.trim())
        .filter(Boolean) || [];
    const slug = formData.get('slug') as string;
    const metaDescription = formData.get('metaDescription') as string;

    // Customizations (REQ-030: validate shape + inventory link fields at this boundary)
    const customizationsStr = formData.get('customizations') as string;
    const customizationsRaw = customizationsStr
      ? JSON.parse(customizationsStr)
      : [];
    const parsedCustomizations =
      customizationsInputSchema.safeParse(customizationsRaw);
    if (!parsedCustomizations.success) {
      const issues = parsedCustomizations.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      return { success: false, error: `Invalid customizations: ${issues}` };
    }
    const customizations = parsedCustomizations.data;

    // Allergens and nutritional info
    const allergensStr = formData.get('allergens') as string;
    const allergens = allergensStr ? JSON.parse(allergensStr) : [];
    const spiceLevel = formData.get('spiceLevel') as string;
    const calories = formData.get('calories')
      ? parseInt(formData.get('calories') as string)
      : undefined;

    // Inventory tracking
    const trackInventory = formData.get('trackInventory') === 'true';
    const trackByLocation = formData.get('trackByLocation') === 'true';
    const initialLocation = formData.get('initialLocation') as string;
    const currentStock = formData.get('currentStock')
      ? parseFloat(formData.get('currentStock') as string)
      : undefined;
    const minimumStock = formData.get('minimumStock')
      ? parseFloat(formData.get('minimumStock') as string)
      : undefined;
    const maximumStock = formData.get('maximumStock')
      ? parseFloat(formData.get('maximumStock') as string)
      : undefined;
    const unit = formData.get('unit') as string;
    const costPerUnit = formData.get('costPerUnit')
      ? parseFloat(formData.get('costPerUnit') as string)
      : undefined;
    const supplier = formData.get('supplier') as string;
    const preventOrdersWhenOutOfStock =
      formData.get('preventOrdersWhenOutOfStock') === 'true';
    const crateSize = formData.get('crateSize')
      ? parseInt(formData.get('crateSize') as string)
      : undefined;
    const packagingType =
      (formData.get('packagingType') as string) || undefined;

    // Points redemption
    const pointsRedeemable = formData.get('pointsRedeemable') === 'true';
    const pointsValue = formData.get('pointsValue')
      ? parseFloat(formData.get('pointsValue') as string)
      : undefined;

    // REQ-038: Purchase unit override. Empty string from the form means
    // "Any" — clear the override field. Any non-empty UoM-registry id
    // sets the field, locking the Expense form's Unit field on restock
    // for this item.
    const expenseUnitOverrideRaw = formData.get('expenseUnitOverride');
    const expenseUnitOverride =
      typeof expenseUnitOverrideRaw === 'string' &&
      expenseUnitOverrideRaw.trim() !== ''
        ? expenseUnitOverrideRaw.trim()
        : undefined;

    // Update basic fields
    if (name) menuItem.name = name;
    if (description !== undefined) menuItem.description = description;
    // REQ-075 — `mainCategory` is now free-form; trust the form-bound slug.
    if (mainCategory) menuItem.mainCategory = mainCategory;
    if (category) menuItem.category = category as any;
    // Price is updated exclusively via PriceHistoryService.updatePrice()
    if (!isNaN(preparationTime)) menuItem.preparationTime = preparationTime;
    if (servingSize !== undefined) menuItem.servingSize = servingSize;
    menuItem.isAvailable = isAvailable;
    menuItem.portionOptions = {
      halfPortionEnabled,
      halfPortionSurcharge,
      quarterPortionEnabled,
      quarterPortionSurcharge,
    };
    console.log(
      '🔍 Before save - menuItem.allowManualPriceOverride:',
      menuItem.allowManualPriceOverride,
      '-> setting to:',
      allowManualPriceOverride
    );
    menuItem.allowManualPriceOverride = allowManualPriceOverride;
    console.log(
      '🔍 After assignment - menuItem.allowManualPriceOverride:',
      menuItem.allowManualPriceOverride
    );
    if (tags.length > 0) menuItem.tags = tags;
    if (slug) menuItem.slug = slug;
    if (metaDescription !== undefined)
      menuItem.metaDescription = metaDescription;
    if (customizations) menuItem.customizations = customizations;
    if (allergens) menuItem.allergens = allergens;

    // Update nutritional info
    if (!menuItem.nutritionalInfo) {
      menuItem.nutritionalInfo = {};
    }
    if (spiceLevel) menuItem.nutritionalInfo.spiceLevel = spiceLevel as any;
    if (calories !== undefined) menuItem.nutritionalInfo.calories = calories;

    // Update inventory tracking
    menuItem.trackInventory = trackInventory;

    // REQ-038: assign Purchase unit override. undefined clears the field
    // (operator-visible "Any" sentinel); a UoM-registry id locks the
    // Expense form's Unit field for this item.
    if (expenseUnitOverride === undefined) {
      menuItem.expenseUnitOverride = undefined;
    } else {
      menuItem.expenseUnitOverride = expenseUnitOverride;
    }

    // Update points redemption
    menuItem.pointsRedeemable = pointsRedeemable;
    if (pointsRedeemable && pointsValue !== undefined) {
      menuItem.pointsValue = pointsValue;
    } else if (!pointsRedeemable) {
      menuItem.pointsValue = undefined;
    }

    // Handle inventory record
    if (trackInventory) {
      // Canonical lookup: always use findOne({ menuItemId })
      let inventory = await InventoryModel.findOne({
        menuItemId: menuItem._id,
      });

      if (inventory) {
        // Update existing inventory
        if (currentStock !== undefined) inventory.currentStock = currentStock;
        if (minimumStock !== undefined) inventory.minimumStock = minimumStock;
        if (maximumStock !== undefined) inventory.maximumStock = maximumStock;
        if (unit) inventory.unit = unit;
        if (supplier !== undefined) inventory.supplier = supplier;
        inventory.preventOrdersWhenOutOfStock = preventOrdersWhenOutOfStock;
        if (crateSize !== undefined) inventory.crateSize = crateSize;
        if (packagingType !== undefined)
          inventory.packagingType = packagingType;
        inventory.trackByLocation = trackByLocation;

        // Initialize location tracking if enabled and initial location is provided
        if (
          trackByLocation &&
          initialLocation &&
          inventory.locations.length === 0
        ) {
          // Resolve location name from system config
          let locationName = initialLocation;
          try {
            const locConfig =
              await SystemSettingsService.getInventoryLocations();
            const cfg = locConfig.locations.find(
              (c: { id: string; name: string }) => c.id === initialLocation
            );
            if (cfg) locationName = cfg.name;
          } catch {
            /* fallback to ID */
          }
          inventory.locations = [
            {
              location: initialLocation,
              locationName,
              currentStock: inventory.currentStock,
              lastUpdated: new Date(),
            },
          ];
        }

        await inventory.save();
      } else {
        // Create new inventory record only if none exists
        const inventoryData: any = {
          menuItemId: menuItem._id,
          currentStock: currentStock || 0,
          minimumStock: minimumStock || 10,
          maximumStock: maximumStock || 100,
          unit: unit || 'units',
          costPerUnit: costPerUnit || 0,
          supplier: supplier || '',
          preventOrdersWhenOutOfStock: preventOrdersWhenOutOfStock || false,
          crateSize: crateSize || undefined,
          packagingType: packagingType || undefined,
          trackByLocation: trackByLocation || false,
          totalSales: 0,
          totalWaste: 0,
          totalRestocked: 0,
        };

        // Initialize location tracking if enabled
        if (trackByLocation && initialLocation) {
          // Resolve location name from system config
          let locationName = initialLocation;
          try {
            const locConfig =
              await SystemSettingsService.getInventoryLocations();
            const cfg = locConfig.locations.find(
              (c: { id: string; name: string }) => c.id === initialLocation
            );
            if (cfg) locationName = cfg.name;
          } catch {
            /* fallback to ID */
          }
          inventoryData.locations = [
            {
              location: initialLocation,
              locationName,
              currentStock: currentStock || 0,
              lastUpdated: new Date(),
            },
          ];
        }

        await InventoryModel.create(inventoryData);
      }
    }

    // REQ-133 (#1119) — an older item may have no stored show or happy hour
    // price, which fails validation; store the item's own price for any that
    // is missing (a stored price is never replaced).
    const priceFill = priceDefaults(menuItem);
    if (priceFill.showPrice !== undefined) {
      menuItem.showPrice = priceFill.showPrice;
    }
    if (priceFill.happyHourPrice !== undefined) {
      menuItem.happyHourPrice = priceFill.happyHourPrice;
    }

    await menuItem.save();

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: session.email || '',
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'menu.update',
      resource: 'menu-item',
      resourceId: id,
      details: { name: menuItem.name, changes: { price, isAvailable } },
    });

    revalidatePath('/dashboard/menu');
    revalidatePath(`/dashboard/menu/${id}/edit`);

    return {
      success: true,
      message: 'Menu item updated successfully',
    };
  } catch (error) {
    console.error('Error updating menu item:', error);
    return {
      success: false,
      error: 'Failed to update menu item',
    };
  }
}

/**
 * Delete menu item (admin only)
 */
export async function deleteMenuItemAction(id: string): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.userId || !hasAnyRole(session, ['admin', 'super-admin'])) {
      return { success: false, error: 'Unauthorized' };
    }

    await connectDB();

    if (!Types.ObjectId.isValid(id)) {
      return { success: false, error: 'Invalid menu item ID' };
    }

    const menuItem = await MenuItemModel.findById(id);
    if (!menuItem) {
      return { success: false, error: 'Menu item not found' };
    }

    const itemName = menuItem.name;
    await menuItem.deleteOne();

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: session.email || '',
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'menu.delete',
      resource: 'menu-item',
      resourceId: id,
      details: { name: itemName },
    });

    revalidatePath('/dashboard/menu');

    return {
      success: true,
      message: 'Menu item deleted successfully',
    };
  } catch (error) {
    console.error('Error deleting menu item:', error);
    return {
      success: false,
      error: 'Failed to delete menu item',
    };
  }
}

/**
 * Upload menu item image (admin only)
 */
export async function uploadMenuImageAction(
  menuItemId: string,
  formData: FormData
): Promise<ActionResult<{ imageUrl: string }>> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.userId || !hasAnyRole(session, ['admin', 'super-admin'])) {
      return { success: false, error: 'Unauthorized' };
    }

    const file = formData.get('image') as File;
    if (!file) {
      return { success: false, error: 'No image provided' };
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      return {
        success: false,
        error: 'Invalid file type. Only JPEG, PNG, and WebP are allowed',
      };
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      return { success: false, error: 'File size exceeds 5MB limit' };
    }

    await connectDB();

    if (!Types.ObjectId.isValid(menuItemId)) {
      return { success: false, error: 'Invalid menu item ID' };
    }

    const menuItem = await MenuItemModel.findById(menuItemId);
    if (!menuItem) {
      return { success: false, error: 'Menu item not found' };
    }

    // Create uploads directory if it doesn't exist
    const uploadsDir = join(process.cwd(), 'public', 'uploads', 'menu');
    await mkdir(uploadsDir, { recursive: true });

    // Generate unique filename — derive extension from validated MIME type, not user input
    const timestamp = Date.now();
    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const extension = extMap[file.type] || 'jpg';
    const filename = `${menuItemId}-${timestamp}.${extension}`;
    // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal — filename is menuItemId (validated ObjectId) + timestamp + MIME-derived extension; no user input
    const filepath = join(uploadsDir, filename);

    // Save file
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(filepath, buffer);

    // Update menu item with image URL
    const imageUrl = `/uploads/menu/${filename}`;
    menuItem.images.push(imageUrl);
    await menuItem.save();

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: session.email || '',
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'menu.update',
      resource: 'menu-item',
      resourceId: menuItemId,
      details: { action: 'image-upload', imageUrl },
    });

    revalidatePath('/dashboard/menu');

    return {
      success: true,
      message: 'Image uploaded successfully',
      data: { imageUrl },
    };
  } catch (error) {
    console.error('Error uploading image:', error);
    return {
      success: false,
      error: 'Failed to upload image',
    };
  }
}

/**
 * Toggle menu item availability (admin only)
 */
export async function toggleMenuItemAvailabilityAction(
  id: string
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.userId || !hasAnyRole(session, ['admin', 'super-admin'])) {
      return { success: false, error: 'Unauthorized' };
    }

    await connectDB();

    if (!Types.ObjectId.isValid(id)) {
      return { success: false, error: 'Invalid menu item ID' };
    }

    // REQ-133 (#1119) — change ONLY the availability flag. A full-document
    // `save()` re-validates every required field, which older items (no stored
    // show or happy hour price) fail, so the switch did nothing for them.
    const current = await MenuItemModel.findById(id)
      .select('name isAvailable')
      .lean<{ name: string; isAvailable: boolean } | null>();
    if (!current) {
      return { success: false, error: 'Menu item not found' };
    }

    const isAvailable = !current.isAvailable;
    await MenuItemModel.findByIdAndUpdate(id, { $set: { isAvailable } });

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: session.email || '',
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'menu.update',
      resource: 'menu-item',
      resourceId: id,
      details: {
        name: current.name,
        isAvailable,
      },
    });

    revalidatePath('/dashboard/menu');

    return {
      success: true,
      message: `Menu item ${isAvailable ? 'enabled' : 'disabled'}`,
    };
  } catch (error) {
    console.error('Error toggling menu item availability:', error);
    return {
      success: false,
      error: 'Failed to toggle menu item availability',
    };
  }
}

/**
 * Delete menu item image (admin only)
 */
export async function deleteMenuItemImageAction(
  menuItemId: string,
  imageUrl: string
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.userId || !hasAnyRole(session, ['admin', 'super-admin'])) {
      return { success: false, error: 'Unauthorized' };
    }

    await connectDB();

    if (!Types.ObjectId.isValid(menuItemId)) {
      return { success: false, error: 'Invalid menu item ID' };
    }

    const menuItem = await MenuItemModel.findById(menuItemId);
    if (!menuItem) {
      return { success: false, error: 'Menu item not found' };
    }

    // Remove image from array
    menuItem.images = menuItem.images.filter((img) => img !== imageUrl);
    await menuItem.save();

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: session.email || '',
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'menu.update',
      resource: 'menu-item',
      resourceId: menuItemId,
      details: {
        name: menuItem.name,
        action: 'delete_image',
        imageUrl,
      },
    });

    revalidatePath('/dashboard/menu');
    revalidatePath(`/dashboard/menu/${menuItemId}/edit`);

    return {
      success: true,
      message: 'Image deleted successfully',
    };
  } catch (error) {
    console.error('Error deleting menu item image:', error);
    return {
      success: false,
      error: 'Failed to delete image',
    };
  }
}

/**
 * Duplicate menu item (admin only)
 */
export async function duplicateMenuItemAction(
  id: string
): Promise<ActionResult<{ itemId: string }>> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.userId || !hasAnyRole(session, ['admin', 'super-admin'])) {
      return { success: false, error: 'Unauthorized' };
    }

    await connectDB();

    if (!Types.ObjectId.isValid(id)) {
      return { success: false, error: 'Invalid menu item ID' };
    }

    const originalItem = await MenuItemModel.findById(id);
    if (!originalItem) {
      return { success: false, error: 'Menu item not found' };
    }

    // Create duplicate with modified name
    const {
      _id: _itemId,
      createdAt: _itemCreatedAt,
      updatedAt: _itemUpdatedAt,
      ...duplicateData
    } = originalItem.toObject();
    duplicateData.name = `${duplicateData.name} (Copy)`;
    duplicateData.isAvailable = false; // Set to unavailable by default

    // Generate unique slug for the duplicate
    if (duplicateData.slug) {
      const timestamp = Date.now();
      duplicateData.slug = `${duplicateData.slug}-copy-${timestamp}`;
    }

    const newItem = await MenuItemModel.create(duplicateData);

    // If original has inventory tracking, create new inventory record
    if (originalItem.trackInventory) {
      const originalInventory = await InventoryModel.findOne({
        menuItemId: originalItem._id,
      });
      if (originalInventory) {
        const {
          _id: _invId,
          createdAt: _invCreatedAt,
          updatedAt: _invUpdatedAt,
          ...inventoryData
        } = originalInventory.toObject();
        inventoryData.menuItemId = newItem._id as unknown as Types.ObjectId;
        inventoryData.currentStock = 0; // Start with 0 stock
        inventoryData.totalSales = 0;
        inventoryData.totalWaste = 0;
        inventoryData.totalRestocked = 0;

        await InventoryModel.create(inventoryData);
      }
    }

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: session.email || '',
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'menu.create',
      resource: 'menu-item',
      resourceId: newItem._id.toString(),
      details: {
        name: newItem.name,
        duplicatedFrom: originalItem.name,
      },
    });

    revalidatePath('/dashboard/menu');

    return {
      success: true,
      message: 'Menu item duplicated successfully',
      data: { itemId: newItem._id.toString() },
    };
  } catch (error) {
    console.error('Error duplicating menu item:', error);
    return {
      success: false,
      error: 'Failed to duplicate menu item',
    };
  }
}

interface UpdateMenuItemRowParams {
  menuItemId: string;
  name: string;
  mainCategory: string;
  category: string;
  costPerUnit: number;
  price: number;
  showPrice: number;
  happyHourPrice: number;
}

/**
 * REQ-102 — bulk "Edit All" page row save.
 *
 * Only touches the fields the bulk table exposes (name, main category,
 * category, cost/default/show/happy-hour price) — never the full
 * `updateMenuItemAction` FormData contract, which would blank out fields
 * (description, preparationTime, etc.) the bulk table doesn't carry.
 * Price fields go through `PriceHistoryService.updatePrice` — the same
 * audited snapshot convention as the single-item Price Management form —
 * so a bulk edit is fully reconstructable from price history like any
 * other price change (R-026 mitigation).
 */
export async function updateMenuItemRowAction(
  params: UpdateMenuItemRowParams
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    // REQ-103: was hard-coded to `role !== 'super-admin'`, rejecting the
    // whole row save (not just price fields) for any menuManagement-permitted
    // admin — contradicting the permission's own UI description ("Manage
    // menu items, categories, and pricing").
    if (!session.userId || !hasSessionPermission(session, 'menuManagement')) {
      return {
        success: false,
        error: 'You do not have permission to update menu items',
      };
    }

    await connectDB();

    if (!Types.ObjectId.isValid(params.menuItemId)) {
      return { success: false, error: 'Invalid menu item ID' };
    }

    if (!params.name?.trim()) {
      return { success: false, error: 'Name is required' };
    }

    if (!params.mainCategory || !params.category) {
      return {
        success: false,
        error: 'Main category and category are required',
      };
    }

    if (
      params.price < 0 ||
      params.costPerUnit < 0 ||
      params.showPrice < 0 ||
      params.happyHourPrice < 0
    ) {
      return { success: false, error: 'Prices must be positive numbers' };
    }

    const menuItem = await MenuItemModel.findById(params.menuItemId);
    if (!menuItem) {
      return { success: false, error: 'Menu item not found' };
    }

    const fieldsChanged =
      menuItem.name !== params.name ||
      menuItem.mainCategory !== params.mainCategory ||
      menuItem.category !== params.category;

    if (fieldsChanged) {
      await MenuItemModel.findByIdAndUpdate(params.menuItemId, {
        name: params.name,
        mainCategory: params.mainCategory,
        category: params.category,
      });
    }

    const pricesChanged =
      menuItem.price !== params.price ||
      menuItem.costPerUnit !== params.costPerUnit ||
      menuItem.showPrice !== params.showPrice ||
      menuItem.happyHourPrice !== params.happyHourPrice;

    if (pricesChanged) {
      await PriceHistoryService.updatePrice(
        params.menuItemId,
        params.price,
        params.costPerUnit,
        'manual_adjustment',
        session.userId,
        params.showPrice,
        params.happyHourPrice
      );
    }

    revalidatePath('/dashboard/menu');
    revalidatePath('/dashboard/menu/edit-all');
    revalidatePath(`/dashboard/menu/${params.menuItemId}/edit`);
    revalidatePath('/menu');

    return { success: true, message: 'Menu item updated successfully' };
  } catch (error) {
    console.error('Error updating menu item row:', error);
    return {
      success: false,
      error: 'Failed to update menu item',
    };
  }
}

interface PricingWindow {
  enabled: boolean;
  start: string;
  end: string;
}

interface UpdatePricingWindowsParams {
  showPriceWindow: PricingWindow;
  happyHourWindow: PricingWindow;
}

/**
 * REQ-103 — dedicated save action for `/dashboard/menu/pricing-windows`.
 *
 * Replaces the form's prior dependency on the generic `PUT /api/settings`
 * endpoint (super-admin-only, and shared with unrelated settings like
 * business hours/fees). This action is gated by the same `menuManagement`
 * permission as the other menu-management save paths, and — by construction
 * of its typed parameter list — can only ever write `showPriceWindow` /
 * `happyHourWindow`; no other `Settings` field is reachable through it.
 */
export async function updatePricingWindowsAction(
  params: UpdatePricingWindowsParams
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.userId || !hasSessionPermission(session, 'menuManagement')) {
      return {
        success: false,
        error: 'You do not have permission to update pricing windows',
      };
    }

    await SettingsService.updateSettings(
      {
        showPriceWindow: params.showPriceWindow,
        happyHourWindow: params.happyHourWindow,
      },
      session.userId,
      session.email
    );

    revalidatePath('/dashboard/menu/pricing-windows');
    revalidatePath('/menu');

    return { success: true, message: 'Pricing windows updated successfully' };
  } catch (error) {
    console.error('Error updating pricing windows:', error);
    return {
      success: false,
      error: 'Failed to update pricing windows',
    };
  }
}
