/**
 * @requirement REQ-MENUMGT-012 (REQ-133 AC2, AC3, AC4) — defaults for missing show and happy hour prices
 */
import { describe, expect, it } from 'vitest';
import { missingPriceFields, priceDefaults } from '@/lib/menu-price-defaults';

describe('[AC2] missingPriceFields', () => {
  it('reports both when neither is stored', () => {
    expect(missingPriceFields({ price: 1000 })).toEqual([
      'showPrice',
      'happyHourPrice',
    ]);
  });
  it('reports only the one that is missing', () => {
    expect(missingPriceFields({ price: 1000, showPrice: 900 })).toEqual([
      'happyHourPrice',
    ]);
    expect(missingPriceFields({ price: 1000, happyHourPrice: 800 })).toEqual([
      'showPrice',
    ]);
  });
  it('treats null and NaN as missing', () => {
    expect(
      missingPriceFields({ price: 1, showPrice: null, happyHourPrice: NaN })
    ).toEqual(['showPrice', 'happyHourPrice']);
  });
});

describe('[AC3] stored prices are kept', () => {
  it('reports nothing when both are stored', () => {
    expect(
      missingPriceFields({ price: 1000, showPrice: 900, happyHourPrice: 800 })
    ).toEqual([]);
    expect(
      priceDefaults({ price: 1000, showPrice: 900, happyHourPrice: 800 })
    ).toEqual({});
  });
  it('treats a stored 0 as stored, not missing', () => {
    expect(
      missingPriceFields({ price: 1000, showPrice: 0, happyHourPrice: 0 })
    ).toEqual([]);
  });
});

describe('[AC2][AC4] priceDefaults', () => {
  it('sets each missing price to the item price and nothing else', () => {
    expect(priceDefaults({ price: 1500 })).toEqual({
      showPrice: 1500,
      happyHourPrice: 1500,
    });
    expect(priceDefaults({ price: 1500, showPrice: 1200 })).toEqual({
      happyHourPrice: 1500,
    });
  });
});
