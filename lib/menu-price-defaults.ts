/**
 * @requirement REQ-133 — Menu items without a stored show or happy hour price (#1119)
 * @srs REQ-MENUMGT-012
 *
 * Older menu items predate `showPrice` and `happyHourPrice`, so they have
 * neither stored; any save that validates the whole item then fails. This pure
 * helper says which of the two are missing and what to store (the item's own
 * price, which is what is charged today). A stored price, including 0, is
 * never replaced. No I/O.
 */

export interface PricedItem {
  price: number;
  showPrice?: number | null;
  happyHourPrice?: number | null;
}

export type PriceField = 'showPrice' | 'happyHourPrice';

function isMissing(value: number | null | undefined): boolean {
  return value === undefined || value === null || Number.isNaN(value);
}

/** Which of the two prices are not stored on this item. */
export function missingPriceFields(item: PricedItem): PriceField[] {
  const missing: PriceField[] = [];
  if (isMissing(item.showPrice)) missing.push('showPrice');
  if (isMissing(item.happyHourPrice)) missing.push('happyHourPrice');
  return missing;
}

/** The values to store for the missing prices: the item's price, nothing else. */
export function priceDefaults(
  item: PricedItem
): Partial<Record<PriceField, number>> {
  const out: Partial<Record<PriceField, number>> = {};
  for (const field of missingPriceFields(item)) out[field] = item.price;
  return out;
}
