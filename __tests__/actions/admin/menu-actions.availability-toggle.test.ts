/**
 * @requirement REQ-MENUMGT-012 (REQ-133 AC1, AC3) — the availability switch changes only the availability flag
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const findById = vi.hoisted(() => vi.fn());
const findByIdAndUpdate = vi.hoisted(() => vi.fn());
const save = vi.hoisted(() => vi.fn());
const createLog = vi.hoisted(() => vi.fn());
const getIronSession = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn(), default: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({})) }));
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('iron-session', () => ({ getIronSession }));
vi.mock('@/models/menu-item-model', () => ({
  default: { findById, findByIdAndUpdate },
}));
vi.mock('@/models/inventory-model', () => ({ default: {} }));
vi.mock('@/models/stock-movement-model', () => ({ default: {} }));
vi.mock('@/services/audit-log-service', () => ({
  AuditLogService: { createLog },
}));
vi.mock('@/services/system-settings-service', () => ({
  SystemSettingsService: {},
}));
vi.mock('@/services/settings-service', () => ({ SettingsService: {} }));
vi.mock('@/services/price-history-service', () => ({
  PriceHistoryService: {},
}));

const { toggleMenuItemAvailabilityAction } = await import(
  '@/app/actions/admin/menu-actions'
);

const ID = '65f0c0ffee65f0c0ffee0001';
// A lean read: an old item has only these fields, no show or happy hour price.
const lean = (value: unknown) => ({
  select: () => ({ lean: async () => value }),
});

beforeEach(() => {
  vi.clearAllMocks();
  getIronSession.mockResolvedValue({
    userId: 'admin-1',
    email: 'a@x.com',
    role: 'admin',
    roles: ['admin'],
  });
});

describe('[AC1] toggleMenuItemAvailabilityAction on an item with no stored show or happy hour price', () => {
  it('switches it unavailable by updating only the availability flag', async () => {
    findById.mockReturnValue(lean({ name: 'Fearless', isAvailable: true }));
    const result = await toggleMenuItemAvailabilityAction(ID);

    expect(result).toMatchObject({
      success: true,
      message: 'Menu item disabled',
    });
    expect(findByIdAndUpdate).toHaveBeenCalledWith(ID, {
      $set: { isAvailable: false },
    });
    // No full-document save, so no re-validation of showPrice or happyHourPrice.
    expect(save).not.toHaveBeenCalled();
    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'menu.update',
        resourceId: ID,
        details: { name: 'Fearless', isAvailable: false },
      })
    );
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/menu');
  });

  it('switches it back available', async () => {
    findById.mockReturnValue(lean({ name: 'Fearless', isAvailable: false }));
    const result = await toggleMenuItemAvailabilityAction(ID);
    expect(result).toMatchObject({
      success: true,
      message: 'Menu item enabled',
    });
    expect(findByIdAndUpdate).toHaveBeenCalledWith(ID, {
      $set: { isAvailable: true },
    });
  });
});

describe('[AC3] unchanged checks', () => {
  it('refuses a role that is not admin or super-admin', async () => {
    getIronSession.mockResolvedValue({
      userId: 'csr-1',
      role: 'csr',
      roles: ['csr'],
    });
    expect(await toggleMenuItemAvailabilityAction(ID)).toEqual({
      success: false,
      error: 'Unauthorized',
    });
    expect(findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('refuses an invalid id and an unknown item', async () => {
    expect(await toggleMenuItemAvailabilityAction('nope')).toEqual({
      success: false,
      error: 'Invalid menu item ID',
    });
    findById.mockReturnValue(lean(null));
    expect(await toggleMenuItemAvailabilityAction(ID)).toEqual({
      success: false,
      error: 'Menu item not found',
    });
    expect(findByIdAndUpdate).not.toHaveBeenCalled();
  });
});
