/**
 * @requirement REQ-148 - the item kitchen status enum accepts `completed`.
 * The action tests mock the model, so only the real schema catches a missing
 * enum value (found by e2e: the last item completed but the order save failed).
 */
import { describe, it, expect } from 'vitest';
import OrderModel from '@/models/order-model';

describe('[REQ-148] Order item kitchenStatus schema', () => {
  it('accepts every item step including completed', () => {
    const itemPath = (OrderModel.schema.path('items') as any).schema.path(
      'kitchenStatus'
    );
    expect(itemPath.enumValues).toEqual([
      'pending',
      'preparing',
      'ready',
      'completed',
    ]);
  });
});
