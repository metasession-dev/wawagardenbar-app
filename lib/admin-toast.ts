'use client';

/**
 * @requirement REQ-135 - Admin success and error messages are shown (#1043)
 *
 * The app mounts only the `use-toast` Toaster, so messages raised through
 * `sonner` were never shown. This keeps the `toast.success / error / warning`
 * call shape those components use and routes them to the mounted system.
 */
import { toast as baseToast } from '@/hooks/use-toast';

type Options = { description?: string; duration?: number };

function show(
  title: string | undefined,
  variant: 'default' | 'destructive',
  options?: Options
) {
  return baseToast({
    title: title ?? '',
    description: options?.description,
    variant,
    ...(options?.duration ? { duration: options.duration } : {}),
  });
}

export const toast = {
  success: (message: string | undefined, options?: Options) =>
    show(message, 'default', options),
  error: (message: string | undefined, options?: Options) =>
    show(message, 'destructive', options),
  warning: (message: string | undefined, options?: Options) =>
    show(message, 'default', options),
};
