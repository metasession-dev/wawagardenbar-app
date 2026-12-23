import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/auth-middleware';
import { getRoles } from '@/lib/session';
import {
  DashboardNav,
  DashboardMobileNav,
} from '@/components/features/admin/dashboard-nav';
import { Breadcrumb } from '@/components/shared/breadcrumb';
import { StaffNotificationBell } from '@/components/features/admin/staff-notification-bell';
import { OnShiftToggle } from '@/components/features/admin/on-shift-toggle';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Admin Dashboard | Wawa Garden Bar',
  description: 'Manage your restaurant operations',
};

/**
 * Admin dashboard layout
 * Requires admin or super-admin role
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Any staff role may enter the dashboard; routes narrow it further
  // (proxy.ts route allowlists, page and action gates).
  const session = await requireStaff();

  if (!session.userId) {
    redirect('/login');
  }

  // Debug logging
  console.log(`[DashboardLayout] Access granted to user: ${session.email}`);
  console.log(`[DashboardLayout] User Roles: ${getRoles(session).join(',')}`);
  if (session.permissions) {
    console.log(
      `[DashboardLayout] Permissions:`,
      JSON.stringify(session.permissions, null, 2)
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <DashboardNav
        userEmail={session.email}
        userRoles={getRoles(session)}
        permissions={session.permissions}
      />

      {/* Main Content */}
      {/* REQ-147: min-w-0 lets the column shrink instead of pushing content off the screen */}
      <div className="flex min-w-0 flex-1 flex-col min-h-0 overflow-hidden">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card px-3 sm:h-16 sm:px-6">
          {/* REQ-147: below lg the sidebar is a drawer opened from here */}
          <DashboardMobileNav
            userEmail={session.email}
            userRoles={getRoles(session)}
            permissions={session.permissions}
          />
          <h2 className="min-w-0 truncate text-lg font-bold sm:text-2xl">
            Dashboard
          </h2>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
            {/* REQ-122 — on-shift toggle and the staff notification bell */}
            <OnShiftToggle />
            <StaffNotificationBell />
          </div>
        </header>

        {/* Page Content. overflow-x-hidden is a safety net only: pages must fit. */}
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-background">
          <div className="p-3 sm:p-4 lg:p-6">
            {/* Breadcrumb Navigation */}
            <div className="mb-4 sm:mb-6">
              <Breadcrumb />
            </div>

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
