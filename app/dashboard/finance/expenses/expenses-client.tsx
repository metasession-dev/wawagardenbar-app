'use client';

import { useState, useEffect, useMemo } from 'react';
import { startOfMonth, endOfMonth, subDays } from 'date-fns';
import {
  Plus,
  Download,
  TrendingUp,
  TrendingDown,
  DollarSign,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePickerWithRange } from '@/components/ui/date-range-picker';
import { ExpenseForm } from '@/components/features/finance/expense-form';
import {
  ExpenseList,
  type Expense,
} from '@/components/features/finance/expense-list';
import { EditExpenseDialog } from '@/components/features/finance/edit-expense-dialog';
import { CSVImportButton } from '@/components/features/admin/expenses/csv-import-button';
import { getExpensesAction } from '@/app/actions/finance/expense-actions';
import { toast } from '@/hooks/use-toast';
import { DateRange } from 'react-day-picker';
import Link from 'next/link';
import { mapExpensesToLineItems } from '@/lib/expense-to-line-item';
import type { IExpenseLineItem } from '@/interfaces/pending-expense-group.interface';

interface ExpensesPageClientProps {
  userRole?: string;
}

export function ExpensesPageClient({ userRole }: ExpensesPageClientProps) {
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date()),
  });
  const [expenses, setExpenses] = useState<any[]>([]);
  // REQ-107 — the subset ExpenseList currently has filtered/displayed;
  // summary totals are computed from this, not a separate unfiltered
  // date-range-only server query, so filtering the table also updates
  // the totals shown above it.
  const [filteredExpenses, setFilteredExpenses] = useState<Expense[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [editExpense, setEditExpense] = useState<any | null>(null);
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(
    new Set()
  );
  const [prefillItems, setPrefillItems] = useState<
    IExpenseLineItem[] | undefined
  >(undefined);

  useEffect(() => {
    if (dateRange?.from && dateRange?.to) {
      fetchData();
    }
  }, [dateRange]);

  const fetchData = async () => {
    if (!dateRange?.from || !dateRange?.to) return;

    setIsLoading(true);
    try {
      // Ensure end date includes the full day (23:59:59.999)
      const endOfDay = new Date(dateRange.to);
      endOfDay.setHours(23, 59, 59, 999);

      const expensesResult = await getExpensesAction(dateRange.from, endOfDay);

      if (expensesResult.success && expensesResult.expenses) {
        setExpenses(expensesResult.expenses);
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to fetch expenses',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormClose = () => {
    setShowExpenseForm(false);
    setPrefillItems(undefined);
  };

  const handleFormSuccess = () => {
    fetchData();
  };

  // REQ-032: open the Add Expense dialog pre-populated from the selected rows
  const handleCreatePendingFromSelected = () => {
    const selected = expenses.filter((e) => selectedExpenseIds.has(e._id));
    if (selected.length === 0) return;
    setPrefillItems(mapExpensesToLineItems(selected));
    setShowExpenseForm(true);
    setSelectedExpenseIds(new Set());
  };

  const handleQuickDateRange = (days: number) => {
    const to = new Date();
    const from = subDays(to, days - 1);
    setDateRange({ from, to });
  };

  // REQ-107 — recomputed from filteredExpenses (what ExpenseList actually
  // shows), so applying a search/category/tag/type filter updates these
  // totals the same way it updates the table beneath them.
  const displaySummary = useMemo(() => {
    let totalDirectCosts = 0;
    let totalOperatingExpenses = 0;
    for (const expense of filteredExpenses) {
      if (expense.expenseType === 'direct-cost') {
        totalDirectCosts += expense.amount;
      } else {
        totalOperatingExpenses += expense.amount;
      }
    }
    return {
      totalDirectCosts,
      totalOperatingExpenses,
      totalExpenses: totalDirectCosts + totalOperatingExpenses,
      expenseCount: filteredExpenses.length,
    };
  }, [filteredExpenses]);

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Direct Costs
            </CardTitle>
            <TrendingDown className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div
              className="break-words text-2xl font-bold"
              data-testid="expense-summary-direct-costs"
            >
              ₦
              {displaySummary.totalDirectCosts?.toLocaleString('en-NG', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }) || '0.00'}
            </div>
            <p className="text-xs text-muted-foreground">
              Cost of goods sold (COGS)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Operating Expenses
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div
              className="break-words text-2xl font-bold"
              data-testid="expense-summary-operating-expenses"
            >
              ₦
              {displaySummary.totalOperatingExpenses?.toLocaleString('en-NG', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }) || '0.00'}
            </div>
            <p className="text-xs text-muted-foreground">
              Business running costs
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Expenses
            </CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div
              className="break-words text-2xl font-bold"
              data-testid="expense-summary-total-expenses"
            >
              ₦
              {displaySummary.totalExpenses?.toLocaleString('en-NG', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }) || '0.00'}
            </div>
            <p className="text-xs text-muted-foreground">
              {displaySummary.expenseCount} expense
              {displaySummary.expenseCount !== 1 ? 's' : ''}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Actions Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <DatePickerWithRange value={dateRange} onChange={setDateRange} />
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleQuickDateRange(7)}
            >
              7D
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleQuickDateRange(30)}
            >
              30D
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setDateRange({
                  from: startOfMonth(new Date()),
                  to: endOfMonth(new Date()),
                })
              }
            >
              MTD
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <CSVImportButton />
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/expenses/uploaded">View Uploaded</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/finance/expenses/pending">
              Pending Expenses
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/finance/deposits">Cash Deposits</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/finance/cash-position">Cash Position</Link>
          </Button>
          <Button variant="outline" size="sm" disabled>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
          <Button onClick={() => setShowExpenseForm(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Expense
          </Button>
        </div>
      </div>

      {/* Expenses List */}
      <Card>
        <CardHeader>
          <CardTitle>Expense Records</CardTitle>
        </CardHeader>
        <CardContent>
          {selectedExpenseIds.size > 0 && (
            <div className="mb-4 flex flex-col gap-2 rounded-md border bg-muted/50 px-4 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm font-medium">
                {selectedExpenseIds.size} expense
                {selectedExpenseIds.size === 1 ? '' : 's'} selected
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedExpenseIds(new Set())}
                >
                  Clear selection
                </Button>
                <Button size="sm" onClick={handleCreatePendingFromSelected}>
                  Create pending group from selected ({selectedExpenseIds.size})
                </Button>
              </div>
            </div>
          )}
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="text-muted-foreground">Loading expenses...</div>
            </div>
          ) : (
            <ExpenseList
              expenses={expenses}
              onEdit={(expense) => setEditExpense(expense)}
              onRefresh={fetchData}
              userRole={userRole}
              selectedIds={selectedExpenseIds}
              onSelectionChange={setSelectedExpenseIds}
              onFilteredChange={setFilteredExpenses}
            />
          )}
        </CardContent>
      </Card>

      {/* Expense Form Dialog */}
      <ExpenseForm
        open={showExpenseForm}
        onOpenChange={handleFormClose}
        onSuccess={handleFormSuccess}
        prefill={prefillItems ? { items: prefillItems } : undefined}
      />

      {/* Edit Expense Dialog */}
      <EditExpenseDialog
        expense={editExpense}
        open={editExpense !== null}
        onOpenChange={(open) => {
          if (!open) setEditExpense(null);
        }}
        onSuccess={fetchData}
      />
    </div>
  );
}
