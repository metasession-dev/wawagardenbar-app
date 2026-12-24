import { Suspense } from 'react';
import { ExpensesPageClient } from '@/app/dashboard/finance/expenses/expenses-client';
import { getCurrentSession } from '@/lib/auth-middleware';

import { getPrimaryRole } from '@/lib/session';
export const metadata = {
  title: 'Expenses | Wawa Garden Bar',
  description: 'Manage business expenses',
};

export default async function ExpensesPage() {
  const session = await getCurrentSession();
  const userRole = getPrimaryRole(session) || 'admin';

  return (
    <div className="flex-1 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Expenses
          </h2>
          <p className="text-muted-foreground">
            Track and manage your business expenses
          </p>
        </div>
      </div>

      <Suspense fallback={<div>Loading...</div>}>
        <ExpensesPageClient userRole={userRole} />
      </Suspense>
    </div>
  );
}
