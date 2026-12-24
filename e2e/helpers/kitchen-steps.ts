/**
 * @requirement REQ-148 - Orders are processed only on the Kitchen Display
 *
 * Specs used to press the order-level Start Preparing, Mark Ready and Complete
 * Order buttons. Those buttons are gone: every item step is now taken by
 * ticking items and pressing Start / Ready / Complete selected. This helper
 * takes the whole card (all items) through one step, so a spec that is about
 * something else (inventory, alerts, messages) keeps its lifecycle shape.
 */
import { expect, type Locator } from '@playwright/test';

export type KitchenStep = 'Start Preparing' | 'Mark Ready' | 'Complete Order';

const STEP: Record<KitchenStep, { testId: string; badge: RegExp }> = {
  'Start Preparing': { testId: 'kitchen-items-start', badge: /^Preparing$/ },
  'Mark Ready': { testId: 'kitchen-items-ready', badge: /^Ready$/ },
  'Complete Order': { testId: 'kitchen-items-complete', badge: /^Completed$/ },
};

/** Legacy button label -> the item step that replaces it. */
export function isKitchenStep(label: string): label is KitchenStep {
  return label in STEP;
}

/**
 * Tick every item (Select all) and press the step's "selected" button on a
 * Kitchen Display card. Resolves once the click is sent; callers keep their own
 * wait on the order status or the badges.
 */
export async function pressKitchenStep(
  card: Locator,
  step: KitchenStep
): Promise<void> {
  const { testId } = STEP[step];
  await card.getByTestId('kitchen-items-select-all').click();
  const btn = card.getByTestId(testId);
  await expect(btn).toBeEnabled({ timeout: 15000 });
  await btn.click();
}

/** Wait until every item badge on the card shows the step's resulting status. */
export async function expectAllItemsAt(
  card: Locator,
  step: KitchenStep
): Promise<void> {
  const badges = card.locator('[data-testid^="kitchen-item-status-"]');
  const n = await badges.count();
  for (let i = 0; i < n; i++) {
    await expect(badges.nth(i)).toHaveText(STEP[step].badge, {
      timeout: 20000,
    });
  }
}

/** The Kitchen Display card for an order number (the card holds the h2). */
export function kitchenCard(
  page: import('@playwright/test').Page,
  orderNumber: string
): Locator {
  return page
    .getByRole('heading', { name: orderNumber, level: 2 })
    .locator('xpath=ancestor::div[contains(@class, "border-2")][1]');
}
