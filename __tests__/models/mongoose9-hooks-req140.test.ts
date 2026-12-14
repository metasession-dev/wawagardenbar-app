/**
 * @requirement REQ-140 — Mongoose 9 removes `next()` from middleware. These
 * tests run each migrated hook through the real schema middleware, so a hook
 * that stopped firing, or stopped rejecting, would fail here.
 *
 * `save()` is exercised without a database: the model's collection write is
 * stubbed after the pre-save hooks run, so the hooks see the same document
 * state they would on a real save.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import InventoryModel from '@/models/inventory-model';
import OrderModel from '@/models/order-model';
import UserModel from '@/models/user-model';
import TabModel from '@/models/tab-model';

function stubWrite(model: mongoose.Model<any>) {
  const coll = model.collection as any;
  vi.spyOn(coll, 'insertOne').mockResolvedValue({
    acknowledged: true,
    insertedId: new mongoose.Types.ObjectId(),
  } as never);
  vi.spyOn(coll, 'updateOne').mockResolvedValue({
    acknowledged: true,
    matchedCount: 1,
    modifiedCount: 1,
    upsertedCount: 0,
    upsertedId: null,
  } as never);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('REQ-140 AC2 — inventory pre-save', () => {
  const base = {
    name: 'Test item',
    unit: 'bottles',
    category: 'beer-local',
    kind: 'menu-item',
    menuItemId: new mongoose.Types.ObjectId(),
    minimumStock: 5,
    maximumStock: 50,
    costPerUnit: 100,
  };

  it('derives out-of-stock, low-stock and in-stock from currentStock', async () => {
    stubWrite(InventoryModel);
    const out = new InventoryModel({ ...base, currentStock: 0 });
    await out.save();
    expect(out.status).toBe('out-of-stock');

    const low = new InventoryModel({ ...base, currentStock: 3 });
    await low.save();
    expect(low.status).toBe('low-stock');

    const ok = new InventoryModel({ ...base, currentStock: 20 });
    await ok.save();
    expect(ok.status).toBe('in-stock');
  });

  it('sums location stock when tracking by location', async () => {
    stubWrite(InventoryModel);
    const doc = new InventoryModel({
      ...base,
      trackByLocation: true,
      currentStock: 0,
      locations: [
        { location: 'bar', currentStock: 4 },
        { location: 'store', currentStock: 8 },
      ],
    });
    await doc.save();
    expect(doc.currentStock).toBe(12);
    expect(doc.status).toBe('in-stock');
  });
});

describe('REQ-140 AC2 — user pre-save', () => {
  it('builds the computed name from first and last name', async () => {
    stubWrite(UserModel);
    const u = new UserModel({
      email: 'a@example.com',
      phone: '08011111111',
      role: 'customer',
      firstName: 'Ada',
      lastName: 'Obi',
    });
    await u.save();
    expect(u.name).toBe('Ada Obi');
  });

  it('falls back to the first name when there is no last name', async () => {
    stubWrite(UserModel);
    const u = new UserModel({
      email: 'b@example.com',
      phone: '08022222222',
      role: 'customer',
      firstName: 'Ada',
    });
    await u.save();
    expect(u.name).toBe('Ada');
  });
});

describe('REQ-140 AC2 — tab pre-save', () => {
  it('recomputes tipAmount from the partial payments', async () => {
    stubWrite(TabModel);
    const tab = new TabModel({
      partialPayments: [{ tipAmount: 100 }, { tipAmount: 250 }, {}],
    });
    // Only the hook is under test; other required fields are not validated.
    await tab.validate().catch(() => undefined);
    const hooks = (TabModel.schema as any).s.hooks;
    await hooks.execPre('save', tab, []);
    expect(tab.tipAmount).toBe(350);
  });
});

describe('REQ-140 AC2 — order hooks', () => {
  it('rejects a tip without a tip payment method with the REQ-035 error', async () => {
    const order = new OrderModel({ tipAmount: 500 });
    await expect(order.validate()).rejects.toThrow(
      /tipPaymentMethod is required when tipAmount > 0 \(REQ-035\)/
    );
  });

  it('does not raise the tip error when the tip is zero or has a method', async () => {
    const zero = new OrderModel({ tipAmount: 0 });
    await zero.validate().catch((e: Error) => {
      expect(e.message).not.toMatch(/REQ-035/);
    });
    const withMethod = new OrderModel({
      tipAmount: 500,
      tipPaymentMethod: 'cash',
    });
    await withMethod.validate().catch((e: Error) => {
      expect(e.message).not.toMatch(/REQ-035/);
    });
  });

  it('seeds statusHistory and an idempotency key on a new order', async () => {
    const order = new OrderModel({ status: 'pending' });
    const hooks = (OrderModel.schema as any).s.hooks;
    await hooks.execPre('save', order, []);
    expect(order.idempotencyKey).toMatch(/^checkout-\d+-[0-9a-f]{16}$/);
    expect(order.statusHistory).toHaveLength(1);
    expect(order.statusHistory[0].status).toBe('pending');
  });
});
