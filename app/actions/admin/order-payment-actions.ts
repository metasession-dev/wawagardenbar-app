'use server';

import { requireAdmin } from '@/lib/auth-middleware';
import { OrderService } from '@/services/order-service';
import { revalidatePath } from 'next/cache';
import { emitOrderUpdated } from '@/lib/socket-server';

export interface CompleteOrderPaymentManuallyInput {
  orderId: string;
  paymentType: 'cash' | 'transfer' | 'card';
  paymentReference: string;
  comments?: string;
  businessDate?: Date;
}

export async function completeOrderPaymentManuallyAction(
  input: CompleteOrderPaymentManuallyInput
) {
  try {
    const session = await requireAdmin();

    if (!session.userId) {
      return {
        success: false,
        message: 'User session invalid',
      };
    }

    const order = await OrderService.completeOrderPaymentManually({
      orderId: input.orderId,
      paymentType: input.paymentType,
      paymentReference: input.paymentReference,
      comments: input.comments,
      processedByAdminId: session.userId,
      businessDate: input.businessDate,
    } as any);

    revalidatePath(`/dashboard/orders/${input.orderId}`);
    revalidatePath('/dashboard/orders');

    emitOrderUpdated({
      orderId: order._id.toString(),
      updates: {
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        paymentReference: order.paymentReference,
        paidAt: order.paidAt,
      },
      action: 'manual_payment',
      status: order.status,
      updatedBy: session.userId,
    });

    return {
      success: true,
      message: 'Payment processed successfully',
      order: JSON.parse(JSON.stringify(order)),
    };
  } catch (error) {
    console.error('Error processing manual payment:', error);
    return {
      success: false,
      message:
        error instanceof Error ? error.message : 'Failed to process payment',
    };
  }
}

/**
 * @requirement REQ-139 AC2 — payable item lines of a single order.
 */
export async function getOrderPaymentLinesAction(orderId: string) {
  try {
    await requireAdmin();
    const lines = await OrderService.getPaymentLines(orderId);
    return { success: true as const, lines };
  } catch (error) {
    return {
      success: false as const,
      message: error instanceof Error ? error.message : 'Failed to load items',
    };
  }
}

export interface RecordPartialOrderPaymentInput {
  orderId: string;
  /** REQ-139 — the item lines this payment covers; required. */
  selectedLines: Array<{ orderId: string; lineIndex: number }>;
  amount: number;
  note: string;
  paymentType: 'cash' | 'transfer' | 'card';
  paymentReference?: string;
  tipAmount?: number;
  tipPaymentMethod?: 'cash' | 'transfer' | 'card';
}

/**
 * @requirement REQ-139 AC2, AC4 — partial payment on a single order. The
 * server recomputes the amount from the selected items and rejects a mismatch.
 */
export async function recordPartialOrderPaymentAction(
  input: RecordPartialOrderPaymentInput
) {
  try {
    const session = await requireAdmin();
    if (!session.userId) {
      return { success: false as const, message: 'User session invalid' };
    }
    if (
      !Array.isArray(input.selectedLines) ||
      input.selectedLines.length === 0
    ) {
      return {
        success: false as const,
        message:
          'Partial payment selected: tick every menu item this payment is for.',
      };
    }
    const order = await OrderService.recordPartialOrderPayment({
      ...input,
      processedBy: session.userId,
    });
    revalidatePath(`/dashboard/orders/${input.orderId}`);
    revalidatePath('/dashboard/orders');
    return {
      success: true as const,
      message: 'Partial payment recorded',
      order,
    };
  } catch (error) {
    return {
      success: false as const,
      message:
        error instanceof Error
          ? error.message
          : 'Failed to record partial payment',
    };
  }
}
