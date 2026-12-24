/**
 * @requirement REQ-148 — Orders are processed only on the Kitchen Display
 * @srs REQ-ORDMGT-023
 *
 * A server-side marker (ADR-022). The Kitchen Display server actions run the
 * order status change inside `runAsKitchenProcessing`; the client-callable
 * `updateOrderStatusAction` refuses a processing status outside it. A client
 * cannot set this: it lives in the server request's async context.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage<true>();

export function runAsKitchenProcessing<T>(fn: () => Promise<T>): Promise<T> {
  return storage.run(true, fn);
}

export function inKitchenProcessing(): boolean {
  return storage.getStore() === true;
}

/** Statuses only the Kitchen Display may set. */
export const PROCESSING_STATUSES = [
  'preparing',
  'ready',
  'out-for-delivery',
  'delivered',
  'completed',
] as const;

export const KITCHEN_ONLY_ERROR =
  'Orders are processed from the Kitchen Display';
