/**
 * @requirement REQ-139 AC13 — half/quarter portion cost is computed from the
 * full-portion cost; no setting.
 */
import { describe, it, expect } from 'vitest';
import {
  portionFraction,
  scaledPortionCost,
  reportLineCostPerUnit,
} from '@/lib/portion-cost';

describe('portionFraction', () => {
  it('maps sizes to fractions, defaulting to full', () => {
    expect(portionFraction('full')).toBe(1);
    expect(portionFraction('half')).toBe(0.5);
    expect(portionFraction('quarter')).toBe(0.25);
    expect(portionFraction(undefined)).toBe(1);
    expect(portionFraction('weird')).toBe(1);
  });
});

describe('scaledPortionCost', () => {
  it('Beef: full cost ₦850 → half ₦425, quarter ₦212.50', () => {
    expect(scaledPortionCost(850, 'full')).toBe(850);
    expect(scaledPortionCost(850, 'half')).toBe(425);
    expect(scaledPortionCost(850, 'quarter')).toBe(212.5);
  });

  it('rounds to kobo and tolerates bad input', () => {
    expect(scaledPortionCost(33.33, 'quarter')).toBe(8.33);
    expect(scaledPortionCost(Number.NaN, 'half')).toBe(0);
  });
});

describe('reportLineCostPerUnit', () => {
  it('scales a legacy stored full-portion cost for a half line', () => {
    expect(
      reportLineCostPerUnit({ costPerUnit: 850, portionSize: 'half' })
    ).toBe(425);
  });

  it('uses a stored cost already scaled to the portion as is', () => {
    expect(
      reportLineCostPerUnit({
        costPerUnit: 425,
        costBasis: 'portion',
        portionSize: 'half',
      })
    ).toBe(425);
  });

  it('falls back to the menu item full cost, scaled', () => {
    expect(
      reportLineCostPerUnit({ portionSize: 'half', menuCostPerUnit: 850 })
    ).toBe(425);
    expect(
      reportLineCostPerUnit({ portionSize: 'full', menuCostPerUnit: 850 })
    ).toBe(850);
  });

  it('leaves full portions unchanged and returns 0 with no data', () => {
    expect(
      reportLineCostPerUnit({ costPerUnit: 850, portionSize: 'full' })
    ).toBe(850);
    expect(reportLineCostPerUnit({})).toBe(0);
  });
});
