/**
 * @requirement REQ-122 - Needs-attention panel
 * @requirement REQ-143 - Each item is shown as an action for staff
 * @srs REQ-DASH-005, REQ-DASH-004
 *
 * Unacknowledged items the caller can see, oldest first, with the minutes each
 * has waited.
 */
'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useStaffNotifications } from '@/hooks/use-staff-notifications';

export function NeedsAttentionPanel() {
  const { data, isLoading } = useStaffNotifications({ oldestFirst: true });
  const items = data?.items ?? [];

  if (!isLoading && items.length === 0) return null;

  return (
    <Card data-testid="needs-attention">
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-4 py-2"
            >
              <div className="min-w-0">
                <span
                  className="mr-2 inline-block rounded bg-destructive px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-destructive-foreground"
                  data-testid="needs-attention-action-badge"
                >
                  Action needed
                </span>
                <span
                  className="text-sm font-semibold"
                  data-testid="needs-attention-action"
                >
                  {item.action}
                </span>
                <Link
                  href={item.link}
                  className="block truncate text-xs text-muted-foreground hover:underline"
                >
                  {item.title}
                </Link>
              </div>
              <span
                className="shrink-0 text-xs text-muted-foreground"
                data-testid="needs-attention-wait"
              >
                {item.minutesWaiting} min waiting
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
