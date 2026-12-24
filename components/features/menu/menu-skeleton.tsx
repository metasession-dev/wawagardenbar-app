import { Skeleton } from '@/components/ui/skeleton';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/ui/card';

export function MenuSkeleton() {
  return (
    <div className="space-y-8">
      {/* Header Skeleton */}
      <div className="space-y-2">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-5 w-96" />
      </div>

      {/* Category bar skeleton (search, main pills, sub chips) */}
      <div className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24 rounded-full" />
          <Skeleton className="h-10 w-20 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
      </div>

      {/* Menu list skeleton: compact rows on phones, cards from sm */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Card key={i} className="flex flex-row overflow-hidden sm:flex-col">
            <Skeleton className="h-24 w-24 shrink-0 rounded-none sm:aspect-square sm:h-auto sm:w-full" />
            <div className="flex min-w-0 flex-1 flex-col">
              <CardHeader className="p-3 pb-1 sm:p-6 sm:pb-3">
                <div className="flex items-start justify-between gap-2">
                  <Skeleton className="h-6 w-32" />
                  <Skeleton className="h-6 w-16" />
                </div>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="hidden h-4 w-3/4 sm:block" />
              </CardHeader>
              <CardContent className="hidden pb-3 sm:block">
                <div className="flex gap-1">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-5 w-20" />
                </div>
              </CardContent>
              <CardFooter className="mt-auto p-3 pt-0 sm:p-6 sm:pt-0">
                <Skeleton className="h-9 w-full sm:h-10" />
              </CardFooter>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
