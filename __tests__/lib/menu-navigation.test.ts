/**
 * @requirement REQ-147 — /menu navigation helpers.
 */
import { describe, expect, it } from 'vitest';
import {
  formatCategoryLabel,
  parentMainOf,
  resolveMenuQuery,
  type MenuMainCategory,
} from '@/lib/menu-navigation';

const mains: MenuMainCategory[] = [
  { slug: 'food', label: 'Food', subCategories: ['rice', 'soups'] },
  { slug: 'drinks', label: 'Drinks', subCategories: ['beer', 'wine'] },
];
const knownMains = mains.map((m) => m.slug);

describe('resolveMenuQuery — REQ-147', () => {
  it('[REQ-147][AC1] a known main category lists that main', () => {
    expect(resolveMenuQuery({ mainCategory: 'drinks', knownMains })).toEqual({
      kind: 'main',
      value: 'drinks',
    });
  });

  it('[REQ-147][AC1] an unknown main category lists everything', () => {
    expect(resolveMenuQuery({ mainCategory: 'unknown', knownMains })).toEqual({
      kind: 'all',
    });
  });

  it('no filters lists everything', () => {
    expect(resolveMenuQuery({ knownMains })).toEqual({ kind: 'all' });
  });

  it('[REQ-147][AC2] a search wins over category and main', () => {
    expect(
      resolveMenuQuery({
        search: ' rice ',
        category: 'beer',
        mainCategory: 'drinks',
        knownMains,
      })
    ).toEqual({ kind: 'search', value: 'rice' });
  });

  it('a blank search is ignored', () => {
    expect(
      resolveMenuQuery({ search: '   ', category: 'beer', knownMains })
    ).toEqual({ kind: 'category', value: 'beer' });
  });

  it('a category wins over the main category', () => {
    expect(
      resolveMenuQuery({
        category: 'beer',
        mainCategory: 'drinks',
        knownMains,
      })
    ).toEqual({ kind: 'category', value: 'beer' });
  });
});

describe('parentMainOf — REQ-147', () => {
  it('[REQ-147][AC5] finds the main that lists a category', () => {
    expect(parentMainOf('beer', mains)).toBe('drinks');
    expect(parentMainOf('rice', mains)).toBe('food');
  });

  it('returns null for an unknown, empty or missing category', () => {
    expect(parentMainOf('tea', mains)).toBeNull();
    expect(parentMainOf('', mains)).toBeNull();
    expect(parentMainOf(undefined, mains)).toBeNull();
  });
});

describe('formatCategoryLabel — REQ-147', () => {
  it('[REQ-147][AC8] uses the label map when it has the slug', () => {
    expect(
      formatCategoryLabel('small-chops', { 'small-chops': 'Small Bites' })
    ).toBe('Small Bites');
  });

  it('[REQ-147][AC8] falls back to a Title Case slug', () => {
    expect(formatCategoryLabel('main-course')).toBe('Main Course');
    expect(formatCategoryLabel('beer', {})).toBe('Beer');
  });
});
