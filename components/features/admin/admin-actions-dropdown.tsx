'use client';

import { useState } from 'react';
import {
  resetAdminPasswordAction,
  updateAdminStatusAction,
  deleteAdminAction,
} from '@/app/actions/admin/admin-management-actions';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  MoreHorizontal,
  Key,
  UserX,
  UserCheck,
  Trash2,
  Copy,
  Shield,
  Bell,
} from 'lucide-react';
import { toast } from '@/lib/admin-toast';
import { useRouter } from 'next/navigation';
import { getRoles } from '@/lib/roles';
import type { StaffRole } from '@/interfaces/user.interface';
import { EditRolesDialog } from './edit-roles-dialog';
import { EditAlertNumberDialog } from './edit-alert-number-dialog';

interface AdminActionsDropdownProps {
  admin: any;
  onUpdate: () => void;
  /** REQ-119 — true when the signed-in actor is a super-admin (this page is super-admin only). */
  canGrantPrivileged?: boolean;
}

export function AdminActionsDropdown({
  admin,
  onUpdate,
  canGrantPrivileged = true,
}: AdminActionsDropdownProps) {
  const router = useRouter();
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [showRolesDialog, setShowRolesDialog] = useState(false);
  const [showAlertDialog, setShowAlertDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleResetPassword = async () => {
    try {
      setIsLoading(true);
      const result = await resetAdminPasswordAction(admin._id);

      console.log('Reset password result:', result);

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      if (!result.tempPassword) {
        console.error('No temp password in result:', result);
        toast.error(
          'Password reset succeeded but temporary password was not returned'
        );
        return;
      }

      setTempPassword(result.tempPassword);
      toast.success('Password reset successfully');
    } catch (error) {
      console.error('Reset password error:', error);
      toast.error('Failed to reset password');
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    try {
      setIsLoading(true);
      const newStatus =
        admin.accountStatus === 'active' ? 'suspended' : 'active';

      const result = await updateAdminStatusAction({
        adminId: admin._id,
        status: newStatus,
      });

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      onUpdate();
    } catch (error) {
      toast.error('Failed to update admin status');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    try {
      setIsLoading(true);
      const result = await deleteAdminAction(admin._id);

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      toast.success('Admin deleted successfully');
      setShowDeleteDialog(false);
      onUpdate();
    } catch (error) {
      toast.error('Failed to delete admin');
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Actions</DropdownMenuLabel>
          <DropdownMenuSeparator />

          {!getRoles(admin).includes('super-admin') && (
            <DropdownMenuItem
              onClick={() =>
                router.push(
                  `/dashboard/settings/admins/${admin._id}/permissions`
                )
              }
            >
              <Shield className="mr-2 h-4 w-4" />
              Manage Permissions
            </DropdownMenuItem>
          )}

          <DropdownMenuItem onClick={() => setShowRolesDialog(true)}>
            <Shield className="mr-2 h-4 w-4" />
            Edit Roles
          </DropdownMenuItem>

          <DropdownMenuItem onClick={() => setShowAlertDialog(true)}>
            <Bell className="mr-2 h-4 w-4" />
            WhatsApp Alert Number
          </DropdownMenuItem>

          <DropdownMenuItem onClick={() => setShowResetDialog(true)}>
            <Key className="mr-2 h-4 w-4" />
            Reset Password
          </DropdownMenuItem>

          <DropdownMenuItem onClick={handleToggleStatus}>
            {admin.accountStatus === 'active' ? (
              <>
                <UserX className="mr-2 h-4 w-4" />
                Suspend Account
              </>
            ) : (
              <>
                <UserCheck className="mr-2 h-4 w-4" />
                Activate Account
              </>
            )}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => setShowDeleteDialog(true)}
            className="text-destructive"
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Delete Admin
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Reset Password Dialog */}
      <EditRolesDialog
        key={showRolesDialog ? 'open' : 'closed'}
        open={showRolesDialog}
        onOpenChange={setShowRolesDialog}
        adminId={admin._id}
        username={admin.username}
        currentRoles={getRoles(admin) as StaffRole[]}
        canGrantPrivileged={canGrantPrivileged}
        onUpdated={onUpdate}
      />

      {/* REQ-122 — alert number, saved unverified */}
      <EditAlertNumberDialog
        key={showAlertDialog ? 'open' : 'closed'}
        open={showAlertDialog}
        onOpenChange={setShowAlertDialog}
        adminId={admin._id}
        username={admin.username}
        currentPhone={admin.alertPhone}
        onUpdated={onUpdate}
      />

      <AlertDialog open={showResetDialog} onOpenChange={setShowResetDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset Admin Password</AlertDialogTitle>
            <AlertDialogDescription asChild>
              {tempPassword ? (
                <div className="space-y-4 pt-2">
                  <p className="text-sm text-muted-foreground">
                    Password has been reset successfully. Please share this
                    temporary password with the admin:
                  </p>
                  <div className="bg-muted p-4 rounded-md flex items-center justify-between">
                    <code className="text-lg font-mono font-bold">
                      {tempPassword}
                    </code>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyToClipboard(tempPassword)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    The admin will be required to change this password on their
                    next login.
                  </p>
                </div>
              ) : (
                <span>
                  This will generate a new temporary password for the admin.
                  They will be required to change it on their next login.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {tempPassword ? (
              <AlertDialogAction
                onClick={() => {
                  setTempPassword(null);
                  setShowResetDialog(false);
                }}
              >
                Done
              </AlertDialogAction>
            ) : (
              <>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Button
                  onClick={async (e) => {
                    e.preventDefault();
                    await handleResetPassword();
                  }}
                  disabled={isLoading}
                >
                  {isLoading ? 'Resetting...' : 'Reset Password'}
                </Button>
              </>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Admin User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{admin.username}</strong>?
              This action cannot be undone. The admin will no longer be able to
              access the dashboard.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isLoading ? 'Deleting...' : 'Delete Admin'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
