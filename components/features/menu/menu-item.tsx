'use client';

import { useState } from 'react';
import Image from 'next/image';
import { MenuItemWithStock } from '@/services/category-service';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, AlertCircle } from 'lucide-react';
import { MenuItemDetailModal } from './menu-item-detail-modal';

interface MenuItemProps {
  item: MenuItemWithStock;
  /** REQ-147 — the item's category label, shown in the detail dialog. */
  categoryLabel?: string;
}

/**
 * @requirement REQ-147 — one element per item: a compact row (thumbnail, name,
 * price, Add to Cart) below `sm`, an image card from `sm` up.
 */
export function MenuItem({ item, categoryLabel }: MenuItemProps) {
  const [showDetail, setShowDetail] = useState(false);

  const isOutOfStock = item.stockStatus === 'out-of-stock';
  const isLowStock = item.stockStatus === 'low-stock';

  function formatPrice(price: number): string {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
    }).format(price);
  }

  return (
    <>
      <Card
        className={`group flex cursor-pointer flex-row overflow-hidden transition-all hover:shadow-lg sm:flex-col ${
          isOutOfStock ? 'opacity-60' : ''
        }`}
        data-testid={`menu-item-${item.slug ?? item._id}`}
        onClick={() => !isOutOfStock && setShowDetail(true)}
      >
        {/* Image */}
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-l-lg sm:aspect-square sm:h-auto sm:w-full sm:rounded-l-none sm:rounded-t-lg">
          {item.images && item.images.length > 0 ? (
            <Image
              src={item.images[0]}
              alt={item.name}
              fill
              sizes="(max-width: 640px) 96px, (max-width: 1024px) 50vw, 25vw"
              className="object-cover transition-transform group-hover:scale-105"
              priority={false}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-muted">
              {/* REQ-075 — Per-main-category icon will land alongside
                  the registry `icon` plumbing; for now keep the two
                  legacy emojis with food as default. */}
              <span className="text-3xl sm:text-6xl">
                {item.mainCategory === 'drinks' ? '🥤' : '🍽️'}
              </span>
            </div>
          )}

          {/* Stock Status Badge */}
          {isOutOfStock && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60">
              <Badge variant="destructive" className="text-xs sm:text-lg">
                Out of Stock
              </Badge>
            </div>
          )}
          {isLowStock && !isOutOfStock && (
            <Badge
              variant="secondary"
              className="absolute right-1 top-1 hidden sm:inline-flex"
            >
              <AlertCircle className="mr-1 h-3 w-3" />
              Low Stock
            </Badge>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <CardHeader className="p-3 pb-1 sm:p-6 sm:pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="line-clamp-2 text-base sm:line-clamp-1 sm:text-lg">
                {item.name}
              </CardTitle>
              <Badge variant="outline" className="shrink-0">
                {/* REQ-075 — Drop the `mainCategory === 'food'` gate; the
                  item's own `portionOptions` flags are authoritative.
                  The admin form already gates portion-enablement on the
                  registry's `portionsEnabled`, so a non-food main with
                  portions enabled (e.g. a future "snacks") now reads
                  through here without code change. */}
                {item.portionOptions?.halfPortionEnabled ||
                item.portionOptions?.quarterPortionEnabled
                  ? `from ${formatPrice(
                      item.portionOptions?.quarterPortionEnabled
                        ? Math.round(item.displayPrice * 0.25) +
                            (item.portionOptions?.quarterPortionSurcharge || 0)
                        : Math.round(item.displayPrice * 0.5) +
                            (item.portionOptions?.halfPortionSurcharge || 0)
                    )}`
                  : formatPrice(item.displayPrice)}
              </Badge>
            </div>
            <CardDescription className="line-clamp-1 text-xs sm:line-clamp-2 sm:text-sm">
              {item.description}
            </CardDescription>
          </CardHeader>

          <CardContent className="hidden pb-3 sm:block">
            {/* Tags */}
            {item.tags && item.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {item.tags.slice(0, 3).map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-xs">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}

            {/* Allergens Warning */}
            {item.allergens && item.allergens.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                <AlertCircle className="mr-1 inline h-3 w-3" />
                Contains: {item.allergens.join(', ')}
              </p>
            )}
          </CardContent>

          <CardFooter className="mt-auto p-3 pt-0 sm:p-6 sm:pt-0">
            <Button
              size="sm"
              className="w-full sm:h-10 sm:px-4 sm:py-2"
              disabled={isOutOfStock}
              onClick={(e) => {
                e.stopPropagation();
                setShowDetail(true);
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
            </Button>
          </CardFooter>
        </div>
      </Card>

      {/* Detail Modal */}
      <MenuItemDetailModal
        item={item}
        categoryLabel={categoryLabel}
        open={showDetail}
        onOpenChange={setShowDetail}
      />
    </>
  );
}
