/**
 * @requirement REQ-147 — /menu navigation on small screens.
 * @requirement REQ-MENU-002 — the item list follows the URL filters.
 *
 * Pure helpers so the filter rules and labels can be unit tested.
 */

export interface MenuMainCategory {
  slug: string;
  label: string;
  subCategories: string[];
}

export type MenuQuery =
  | { kind: 'search'; value: string }
  | { kind: 'category'; value: string }
  | { kind: 'main'; value: string }
  | { kind: 'all' };

export interface MenuQueryInput {
  search?: string | null;
  category?: string | null;
  mainCategory?: string | null;
  /** Slugs of the enabled main categories. */
  knownMains: readonly string[];
}

/**
 * Which items to list. Order: a non-blank search, then a category, then a
 * main category that is one of `knownMains`; anything else lists every item.
 */
export function resolveMenuQuery(input: MenuQueryInput): MenuQuery {
  const search = input.search?.trim();
  if (search) return { kind: 'search', value: search };
  const category = input.category?.trim();
  if (category) return { kind: 'category', value: category };
  const main = input.mainCategory?.trim();
  if (main && input.knownMains.includes(main)) {
    return { kind: 'main', value: main };
  }
  return { kind: 'all' };
}

/** The main category that lists `category`, or null. */
export function parentMainOf(
  category: string | null | undefined,
  mains: readonly MenuMainCategory[]
): string | null {
  if (!category) return null;
  return mains.find((m) => m.subCategories.includes(category))?.slug ?? null;
}

/** A category's label from the label map, else its slug in Title Case. */
export function formatCategoryLabel(
  slug: string,
  labels: Record<string, string> = {}
): string {
  return (
    labels[slug] ||
    slug
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
  );
}
