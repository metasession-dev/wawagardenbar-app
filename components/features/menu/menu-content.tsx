import { CategoryService } from '@/services/category-service';
import {
  CategoryNavigation,
  type CategoryNavigationCategories,
} from './category-navigation';
import { MenuGrid } from './menu-grid';
import { PageHeader } from '@/components/shared/ui';
import { resolveMenuQuery } from '@/lib/menu-navigation';

interface MenuContentProps {
  // REQ-075 — Categories envelope now keyed by the configurable
  // main-category registry. See `CategoryNavigationCategories`.
  initialCategories: CategoryNavigationCategories;
  selectedCategory?: string;
  /** REQ-147 — `?mainCategory=`; only an enabled main category filters. */
  selectedMainCategory?: string;
  searchQuery?: string;
  categoryLabels?: Record<string, string>;
}

export async function MenuContent({
  initialCategories,
  selectedCategory,
  selectedMainCategory,
  searchQuery,
  categoryLabels,
}: MenuContentProps) {
  // Fetch menu items based on filters (REQ-MENU-002, REQ-147)
  const query = resolveMenuQuery({
    search: searchQuery,
    category: selectedCategory,
    mainCategory: selectedMainCategory,
    knownMains: initialCategories.mainCategories.map((m) => m.slug),
  });

  let items;
  if (query.kind === 'search') {
    items = await CategoryService.searchItems(query.value);
  } else if (query.kind === 'category') {
    items = await CategoryService.getItemsByCategory(query.value);
  } else if (query.kind === 'main') {
    items = await CategoryService.getItemsByMainCategory(query.value);
  } else {
    items = await CategoryService.getAllMenuItems();
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Menu"
        description="Browse our delicious food and drinks"
      />

      <CategoryNavigation
        categories={initialCategories}
        selectedCategory={selectedCategory}
        categoryLabels={categoryLabels}
      />

      <MenuGrid
        items={items}
        searchQuery={searchQuery}
        categoryLabels={categoryLabels}
        groupByCategory={query.kind === 'all' || query.kind === 'main'}
      />
    </div>
  );
}
