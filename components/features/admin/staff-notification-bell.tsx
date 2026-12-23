/**
 * @requirement REQ-122 - Dashboard bell, sound, toast and acknowledge
 * @requirement REQ-143 - The only alert sound; rings until acknowledged
 * @srs REQ-DASH-004, REQ-DASH-009
 *
 * Bell in the dashboard top bar: the caller's unread count, a live list, a
 * toast for an alert that is new to this user, the count in the tab title, and
 * Acknowledge / Acknowledge all. Opening an item acknowledges it.
 *
 * REQ-143: this is the ONLY place that makes an alert sound. The sound repeats
 * until every alert is acknowledged (also in a hidden tab), can be silenced for
 * this tab, and stops after the maximum ring time set in Settings. Each alert
 * is shown as an action for staff, with the existing title as secondary text.
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, VolumeX } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAlertRing } from '@/hooks/use-alert-ring';
import { ToastAction } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  STAFF_NOTIFICATIONS_KEY,
  useStaffNotificationSignal,
  useStaffNotifications,
} from '@/hooks/use-staff-notifications';
import {
  acknowledgeAllNotificationsAction,
  acknowledgeNotificationAction,
} from '@/app/actions/staff-notifications/staff-notification-actions';

function ageLabel(minutes: number): string {
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
}

export function StaffNotificationBell() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data } = useStaffNotifications();
  const [open, setOpen] = useState(false);
  const known = useRef<Set<string> | null>(null);
  const baseTitle = useRef<string | null>(null);
  const count = data?.count ?? 0;
  const items = data?.items ?? [];
  const ring = useAlertRing(items, data?.maxRingMinutes ?? 0);
  const ringing = ring.state === 'ringing';

  useStaffNotificationSignal();

  // Sound and toast only for an item that is new to THIS user: the signal is
  // broadcast to every staff member, but the list is filtered to their roles.
  useEffect(() => {
    if (!data) return;
    const ids = new Set(data.items.map((i) => i.id));
    if (known.current !== null) {
      const fresh = data.items.filter((i) => !known.current!.has(i.id));
      if (fresh.length > 0) {
        // The sound is not played here any more: `useAlertRing` rings until acknowledged.
        toast({
          title: fresh[0].title,
          description:
            fresh.length > 1 ? `and ${fresh.length - 1} more` : undefined,
          action: (
            <ToastAction
              altText="Open the item"
              onClick={() => window.location.assign(fresh[0].link)}
            >
              Open
            </ToastAction>
          ),
        });
      }
    }
    known.current = ids;
  }, [data, toast]);

  // The unread count in the browser tab title.
  useEffect(() => {
    if (baseTitle.current === null) {
      baseTitle.current = document.title.replace(/^\(\d+\)\s*/, '');
    }
    // REQ-143 — a static bell while ringing (a blinking title would need a timer,
    // which a hidden tab throttles).
    const bell = ringing ? '🔔 ' : '';
    document.title =
      count > 0 ? `${bell}(${count}) ${baseTitle.current}` : baseTitle.current;
    return () => {
      if (baseTitle.current !== null) document.title = baseTitle.current;
    };
  }, [count, ringing]);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: STAFF_NOTIFICATIONS_KEY });

  return (
    <div
      className="flex items-center gap-2"
      data-testid="staff-bell-wrapper"
      data-ring-state={ring.state}
      data-audio-permission={ring.audio}
    >
      {ring.state === 'blocked' && (
        <Button
          variant="outline"
          size="sm"
          onClick={ring.enable}
          data-testid="staff-bell-enable-sound"
          className="border-destructive text-destructive"
        >
          <BellOff className="h-4 w-4 sm:mr-1" />
          <span className="hidden sm:inline">
            Alert sound off — click to enable
          </span>
          <span className="sr-only sm:hidden">
            Alert sound off — click to enable
          </span>
        </Button>
      )}
      {ringing && (
        <Button
          variant="outline"
          size="sm"
          onClick={ring.silence}
          data-testid="staff-bell-silence"
        >
          <VolumeX className="h-4 w-4 sm:mr-1" />
          <span className="hidden sm:inline">Silence</span>
          <span className="sr-only sm:hidden">Silence</span>
        </Button>
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={`Notifications, ${count} unread`}
            data-testid="staff-bell"
            data-ring-state={ring.state}
          >
            <Bell className="h-5 w-5" />
            {count > 0 && (
              <span
                data-testid="staff-bell-count"
                className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-medium text-destructive-foreground"
              >
                {count > 99 ? '99+' : count}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-[calc(100vw-1.5rem)] max-w-96 p-0"
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <p className="text-sm font-medium">Notifications</p>
            {count > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await acknowledgeAllNotificationsAction();
                  await refresh();
                }}
              >
                Acknowledge all
              </Button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Nothing needs your attention.
            </p>
          ) : (
            <ul
              className="max-h-96 divide-y overflow-y-auto"
              data-testid="staff-bell-list"
            >
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start gap-3 border-l-4 border-l-destructive bg-destructive/5 px-4 py-3"
                  data-testid="staff-bell-item"
                >
                  <div className="min-w-0 flex-1">
                    <span
                      className="mb-1 inline-block rounded bg-destructive px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-destructive-foreground"
                      data-testid="staff-bell-action-badge"
                    >
                      Action needed
                    </span>
                    <p
                      className="text-sm font-semibold"
                      data-testid="staff-bell-action"
                    >
                      {item.action}
                    </p>
                    <Link
                      href={item.link}
                      className="block truncate text-xs text-muted-foreground hover:underline"
                      onClick={async () => {
                        // Opening the linked item acknowledges it.
                        setOpen(false);
                        await acknowledgeNotificationAction(item.id);
                        void refresh();
                      }}
                    >
                      {item.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      Waiting {ageLabel(item.minutesWaiting)}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await acknowledgeNotificationAction(item.id);
                      await refresh();
                    }}
                  >
                    Acknowledge
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
