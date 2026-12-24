import { MenuItemWithStock } from '@/services/category-service';
import { MenuItem } from './menu-item';
import { EmptyState } from '@/components/shared/ui';
import { UtensilsCrossed } from 'lucide-react';
import { formatCategoryLabel } from '@/lib/menu-navigation';

interface MenuGridProps {
  items: MenuItemWithStock[];
  searchQuery?: string;
  categoryLabels?: Record<string, string>;
  /**
   * REQ-147 — list the items under a heading per category (used for the full
   * menu and for a main category). Items already arrive sorted by category.
   */
  groupByCategory?: boolean;
}

// Phones get a single column of compact rows; from `sm` they are image cards.
const GRID =
  'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4';

/** Consecutive items that share a category, in the order they arrive. */
function groupConsecutive(items: MenuItemWithStock[]) {
  const groups: Array<{ category: string; items: MenuItemWithStock[] }> = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.category === item.category) {
      last.items.push(item);
    } else {
      groups.push({ category: item.category, items: [item] });
    }
  }
  return groups;
}

export function MenuGrid({
  items,
  searchQuery,
  categoryLabels,
  groupByCategory = false,
}: MenuGridProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={UtensilsCrossed}
        title={searchQuery ? 'No items found' : 'No items available'}
        description={
          searchQuery
            ? `No menu items match "${searchQuery}". Try a different search.`
            : 'There are no items available in this category at the moment.'
        }
      />
    );
  }

  const label = (category: string) =>
    formatCategoryLabel(category, categoryLabels);

  if (!groupByCategory) {
    return (
      <div className={GRID}>
        {items.map((item) => (
          <MenuItem
            key={item._id}
            item={item}
            categoryLabel={label(item.category)}
          />
        ))}
      </div>
    );
  }

  return (
    <div>
      {groupConsecutive(items).map((group) => (
        <section key={group.category} aria-label={label(group.category)}>
          <h2 className="mb-3 mt-6 text-lg font-semibold first:mt-0">
            {label(group.category)}
          </h2>
          <div className={GRID}>
            {group.items.map((item) => (
              <MenuItem
                key={item._id}
                item={item}
                categoryLabel={label(group.category)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
