/**
 * @requirement REQ-135 - Admin success and error messages are shown (#1043)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const baseToast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ toast: baseToast }));

import { toast } from '@/lib/admin-toast';

describe('[REQ-135][AC3] admin toast reaches the mounted toast system', () => {
  beforeEach(() => baseToast.mockClear());

  it('success shows a default toast with the message', () => {
    toast.success('Password changed successfully');
    expect(baseToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Password changed successfully',
        variant: 'default',
      })
    );
  });

  it('error shows a destructive toast', () => {
    toast.error('Failed to revoke key');
    expect(baseToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Failed to revoke key',
        variant: 'destructive',
      })
    );
  });

  it('warning shows a toast and passes a description through', () => {
    toast.warning('Alert number not saved', { description: 'Add it later' });
    expect(baseToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Alert number not saved',
        description: 'Add it later',
      })
    );
  });
});
