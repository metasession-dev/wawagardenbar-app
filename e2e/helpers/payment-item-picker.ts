/**
 * @requirement REQ-139 — helpers for the item-level partial-payment picker
 * (tabs and single orders). Checkboxes start unticked; the payment total is
 * computed from the ticked items.
 */
import { expect, type Locator } from '@playwright/test';

export function parseNaira(text: string | null): number {
  const m = (text ?? '').match(/₦\s*([\d,]+(?:\.\d+)?)/);
  return m ? parseFloat(m[1].replace(/,/g, '')) : 0;
}

/** Ticks the first not-yet-paid item and returns the computed payment total. */
export async function tickFirstUnpaidItem(dialog: Locator): Promise<number> {
  const picker = dialog.getByTestId('payment-item-picker');
  await expect(picker).toBeVisible();
  const box = picker.getByRole('checkbox', { disabled: false }).first();
  await expect(box).not.toBeChecked();
  await box.click();
  await expect(box).toBeChecked();
  return parseNaira(
    await dialog.getByTestId('payment-item-total').textContent()
  );
}
