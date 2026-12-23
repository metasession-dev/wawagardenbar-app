'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { formatCategoryLabel, parentMainOf } from '@/lib/menu-navigation';

/**
 * REQ-075 — `categories` now exposes the configurable main-category
 * registry envelope from `/api/public/menu/categories`. The hardcoded
 * Food / Drinks tabs are replaced by an iteration over every enabled
 * main category.
 *
 * @requirement REQ-147 — one sticky bar: search box, a scrolling row of
 * main-category pills and, once a main category is chosen, a scrolling row of
 * its subcategory chips. Filters live in the URL (?mainCategory, ?category,
 * ?search). Rows scroll sideways on phones and wrap from `lg`.
 */
export interface CategoryNavigationCategories {
  mainCategories: Array<{
    slug: string;
    label: string;
    order: number;
    subCategories: string[];
  }>;
}

interface CategoryNavigationProps {
  categories: CategoryNavigationCategories;
  selectedCategory?: string;
  categoryLabels?: Record<string, string>;
}

const PILL_BASE =
  'min-h-10 shrink-0 snap-start whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors';
const CHIP_BASE =
  'min-h-9 shrink-0 snap-start whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition-colors';
const ROW =
  'no-scrollbar flex snap-x gap-2 overflow-x-auto lg:flex-wrap lg:overflow-visible';

export function CategoryNavigation({
  categories,
  selectedCategory,
  categoryLabels = {},
}: CategoryNavigationProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeChipRef = useRef<HTMLButtonElement | null>(null);

  const mains = categories.mainCategories;
  const knownSlugs = new Set(mains.map((m) => m.slug));

  const urlSearch = searchParams?.get('search') ?? '';
  const [searchValue, setSearchValue] = useState(urlSearch);
  useEffect(() => {
    setSearchValue(urlSearch);
  }, [urlSearch]);

  // The active main category: the URL's, else the parent of a bare ?category=
  // (older links such as /menu?category=beer).
  const rawMain = searchParams?.get('mainCategory') ?? null;
  const mainCategory =
    rawMain && knownSlugs.has(rawMain)
      ? rawMain
      : parentMainOf(selectedCategory, mains);

  const subcategories = mainCategory
    ? (mains.find((m) => m.slug === mainCategory)?.subCategories ?? [])
    : [];
  const mainLabel = mains.find((m) => m.slug === mainCategory)?.label ?? '';

  useEffect(() => {
    activeChipRef.current?.scrollIntoView?.({
      inline: 'center',
      block: 'nearest',
    });
  }, [selectedCategory, mainCategory]);

  function go(params: URLSearchParams) {
    const query = params.toString();
    router.push(query ? `/menu?${query}` : '/menu');
  }

  function handleMainCategoryChange(slug: string) {
    const params = new URLSearchParams(searchParams?.toString() ?? '');
    params.delete('category');
    params.delete('search');
    if (slug === 'all') {
      params.delete('mainCategory');
    } else {
      params.set('mainCategory', slug);
    }
    go(params);
  }

  function handleCategoryChange(category: string) {
    const params = new URLSearchParams(searchParams?.toString() ?? '');
    params.delete('search');
    if (category === 'all') {
      params.delete('category');
    } else {
      params.set('category', category);
      if (mainCategory) params.set('mainCategory', mainCategory);
    }
    go(params);
  }

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams(searchParams?.toString() ?? '');
    const term = searchValue.trim();
    params.delete('category');
    params.delete('mainCategory');
    if (term) {
      params.set('search', term);
    } else {
      params.delete('search');
    }
    go(params);
  }

  function clearSearch() {
    setSearchValue('');
    const params = new URLSearchParams(searchParams?.toString() ?? '');
    params.delete('search');
    go(params);
  }

  return (
    <div
      data-testid="menu-category-nav"
      className="sticky top-16 z-40 -mx-4 space-y-2 border-b bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80"
    >
      <form role="search" onSubmit={submitSearch} className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          name="search"
          data-testid="menu-search"
          aria-label="Search the menu"
          placeholder="Search the menu…"
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          className="h-10 pl-9 pr-9"
        />
        {searchValue && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={clearSearch}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </form>

      <div
        role="tablist"
        aria-label="Menu sections"
        data-testid="menu-main-categories"
        className={ROW}
      >
        <button
          type="button"
          role="tab"
          aria-selected={!mainCategory}
          onClick={() => handleMainCategoryChange('all')}
          className={cn(
            PILL_BASE,
            !mainCategory
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground hover:bg-muted/80'
          )}
        >
          All Items
        </button>
        {mains.map((m) => {
          const active = mainCategory === m.slug;
          return (
            <button
              key={m.slug}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleMainCategoryChange(m.slug)}
              className={cn(
                PILL_BASE,
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              )}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {mainCategory && (
        <div data-testid="menu-subcategories" className={ROW}>
          <button
            type="button"
            ref={!selectedCategory ? activeChipRef : undefined}
            aria-pressed={!selectedCategory}
            onClick={() => handleCategoryChange('all')}
            className={cn(
              CHIP_BASE,
              !selectedCategory
                ? 'border-primary bg-primary/10 text-primary'
                : 'bg-background hover:bg-muted'
            )}
          >
            All {mainLabel}
          </button>
          {subcategories.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                ref={active ? activeChipRef : undefined}
                aria-pressed={active}
                onClick={() => handleCategoryChange(category)}
                className={cn(
                  CHIP_BASE,
                  active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'bg-background hover:bg-muted'
                )}
              >
                {formatCategoryLabel(category, categoryLabels)}
              </button>
            );
          })}
        </div>
      )}

      {searchParams?.get('search') && (
        <p className="text-sm text-muted-foreground">
          Results for &ldquo;{searchParams.get('search')}&rdquo;{' '}
          <button
            type="button"
            onClick={clearSearch}
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            Clear
          </button>
        </p>
      )}
    </div>
  );
}
