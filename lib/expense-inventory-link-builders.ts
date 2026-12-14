/**
 * Server-side builders for the expense -> inventory link (REQ-034 AC6).
 *
 * Split out of lib/expense-inventory-link.ts (REQ-140): these construct
 * runtime ObjectIds and so import mongoose, which must not be reachable
 * from client components (mongoose 9 no longer bundles for the browser).
 */
import { Types } from 'mongoose';
import { resolveExpenseQuantity } from '@/lib/expense-inventory-link';

export interface ExpenseLinkPayload {
  expenseId: string | Types.ObjectId;
  linkedInventoryId: string | Types.ObjectId;
  quantity: number;
  amount: number;
  supplier?: string;
  notes?: string;
  date: Date;
  performedBy: string | Types.ObjectId;
  performedByName?: string;
}

export interface RestockMovementInput {
  inventoryId: Types.ObjectId;
  quantity: number;
  type: 'addition';
  reason: string;
  performedBy: Types.ObjectId;
  performedByName?: string;
  timestamp: Date;
  category: 'restock';
  costPerUnit: number;
  totalCost: number;
  supplier?: string;
  notes?: string;
}

/**
 * AC6: build the StockMovement payload that mirrors an Expense restocking
 * a kitchen-ingredient inventory row. Caller passes the payload to
 * `StockMovementModel.create`.
 */
export function buildStockMovementFromExpense(
  payload: ExpenseLinkPayload
): RestockMovementInput {
  const quantity = resolveExpenseQuantity(payload.quantity);
  const costPerUnit = payload.amount / quantity;
  return {
    inventoryId:
      typeof payload.linkedInventoryId === 'string'
        ? new Types.ObjectId(payload.linkedInventoryId)
        : payload.linkedInventoryId,
    quantity,
    type: 'addition',
    reason: `Expense restock (${payload.expenseId})`,
    performedBy:
      typeof payload.performedBy === 'string'
        ? new Types.ObjectId(payload.performedBy)
        : payload.performedBy,
    performedByName: payload.performedByName,
    timestamp: payload.date,
    category: 'restock',
    costPerUnit,
    totalCost: payload.amount,
    supplier: payload.supplier,
    notes: payload.notes,
  };
}

export interface CostHistoryRowInput {
  inventoryItemId: Types.ObjectId;
  costPerUnit: number;
  supplier?: string;
  purchaseDate: Date;
  effectiveFrom: Date;
  changedBy: Types.ObjectId;
}

/**
 * AC6: build the new InventoryItemCostHistory row to insert when an
 * expense link is applied. Caller is responsible for closing the previously
 * open row (`effectiveTo = now`) in the same write sequence.
 */
export function buildCostHistoryRowFromExpense(
  payload: ExpenseLinkPayload
): CostHistoryRowInput {
  const quantity = resolveExpenseQuantity(payload.quantity);
  return {
    inventoryItemId:
      typeof payload.linkedInventoryId === 'string'
        ? new Types.ObjectId(payload.linkedInventoryId)
        : payload.linkedInventoryId,
    costPerUnit: payload.amount / quantity,
    supplier: payload.supplier,
    purchaseDate: payload.date,
    effectiveFrom: payload.date,
    changedBy:
      typeof payload.performedBy === 'string'
        ? new Types.ObjectId(payload.performedBy)
        : payload.performedBy,
  };
}
