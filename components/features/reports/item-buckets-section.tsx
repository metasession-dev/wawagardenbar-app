import Link from 'next/link';
import type { DailySummaryReport } from '@/services/financial-report-service';
import type { DocumentTotal } from '@/lib/report-item-buckets';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * @requirement REQ-139 AC7–AC11 — report sections for unpaid items, revenue
 * from prior-day sales (one line per tab/order, linked) and legacy
 * unallocated payments.
 */
const money = (amount: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(
    amount
  );

export const documentHref = (d: Pick<DocumentTotal, 'kind' | 'docId'>) =>
  d.kind === 'tab'
    ? `/dashboard/orders/tabs/${d.docId}`
    : `/dashboard/orders/${d.docId}`;

function DocLine({ d }: { d: DocumentTotal }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <Link
        href={documentHref(d)}
        className="underline-offset-2 hover:underline"
        data-testid="report-doc-link"
      >
        - {d.kind === 'tab' ? 'Tab' : 'Order'} {d.docNumber}
      </Link>
      <span>{money(d.amount)}</span>
    </div>
  );
}

/** P&L: lines under Total Revenue (kept apart from received revenue). */
export function PnlItemBuckets({ report }: { report: DailySummaryReport }) {
  const b = report.itemBuckets;
  if (!b) return null;
  const hasUnpaid = b.unpaid.categories.length > 0;
  const hasPrior = b.priorDays.documents.length > 0;
  const hasUnalloc = b.unallocatedPayments.documents.length > 0;
  const hasEarlier = b.receivedEarlier.documents.length > 0;
  if (!hasUnpaid && !hasPrior && !hasUnalloc && !hasEarlier) return null;
  return (
    <div className="space-y-3" data-testid="pnl-item-buckets">
      {hasPrior && (
        <div className="space-y-1 pl-4 text-sm" data-testid="pnl-prior-days">
          <div className="font-medium">
            Revenue from partial payments for sales on other days
          </div>
          {b.priorDays.documents.map((d) => (
            <DocLine key={`${d.kind}:${d.docId}`} d={d} />
          ))}
          <div className="flex justify-between border-t pt-1 font-semibold">
            <span>Sub-total (included in Total Revenue)</span>
            <span data-testid="pnl-prior-subtotal">
              {money(b.priorDays.subtotal)}
            </span>
          </div>
        </div>
      )}
      {hasUnalloc && (
        <div className="space-y-1 pl-4 text-sm" data-testid="pnl-unallocated">
          <div className="font-medium">
            Unallocated payments (taken before items were recorded)
          </div>
          {b.unallocatedPayments.documents.map((d) => (
            <DocLine key={`${d.kind}:${d.docId}`} d={d} />
          ))}
          <div className="flex justify-between border-t pt-1 font-semibold">
            <span>Sub-total (included in Total Revenue)</span>
            <span>{money(b.unallocatedPayments.total)}</span>
          </div>
        </div>
      )}
      {hasEarlier && (
        <div
          className="space-y-1 pl-4 text-sm"
          data-testid="pnl-received-earlier"
        >
          <div className="font-medium">
            Received on earlier days (already counted in those days&apos; Total
            Revenue)
          </div>
          {b.receivedEarlier.documents.map((d) => (
            <DocLine key={`${d.kind}:${d.docId}`} d={d} />
          ))}
          <div className="flex justify-between border-t pt-1 font-semibold">
            <span>Deducted from the lines above</span>
            <span>-{money(b.receivedEarlier.total)}</span>
          </div>
        </div>
      )}
      {hasUnpaid && (
        <div className="space-y-1 pl-4 text-sm" data-testid="pnl-unpaid">
          <div className="font-medium">
            Unpaid menu items (not included in Total Revenue)
          </div>
          {b.unpaid.categories.map((c) => (
            <div
              key={c.slug}
              className="flex justify-between text-muted-foreground"
            >
              <span>- {c.label} unpaid</span>
              <span>{money(c.totalRevenue)}</span>
            </div>
          ))}
          <div className="flex justify-between border-t pt-1 font-semibold">
            <span>Total unpaid</span>
            <span data-testid="pnl-unpaid-total">
              {money(b.unpaid.totalRevenue)}
            </span>
          </div>
        </div>
      )}
      {Math.abs(b.reconciliation.difference) >= 1 && (
        <p className="pl-4 text-xs text-muted-foreground">
          Total Revenue is {money(b.reconciliation.received)}; the lines above
          account for {money(b.reconciliation.accounted)}. The{' '}
          {money(b.reconciliation.difference)} difference is service fees, tax,
          discounts or rounding.
        </p>
      )}
    </div>
  );
}

/** Net profit note: how much of it relates to unpaid items. */
export function UnpaidNetProfitNote({
  report,
}: {
  report: DailySummaryReport;
}) {
  const b = report.itemBuckets;
  if (!b || b.unpaid.totalCost <= 0) return null;
  return (
    <p
      className="mt-1 text-xs text-muted-foreground"
      data-testid="net-profit-unpaid-note"
    >
      Includes {money(b.unpaid.totalCost)} of cost for unpaid menu items (
      {money(b.unpaid.totalRevenue)} still to be collected).
    </p>
  );
}

/** Cost line suffix: unpaid cost inside a category's costs. */
export function unpaidCostSuffix(unpaidCost?: number): string {
  return unpaidCost && unpaidCost > 0
    ? ` (incl. ${money(unpaidCost)} unpaid)`
    : '';
}

/** Revenue section: unpaid list and "Revenue from prior days" by category. */
export function RevenueItemBuckets({ report }: { report: DailySummaryReport }) {
  const b = report.itemBuckets;
  if (!b) return null;
  return (
    <>
      {b.priorDays.categories.length > 0 && (
        <div className="space-y-2" data-testid="revenue-prior-days">
          <h3 className="text-lg font-semibold">Revenue from prior days</h3>
          {b.priorDays.categories.map((c) => (
            <div key={c.slug} className="rounded-md border p-3">
              <div className="mb-2 flex justify-between font-medium">
                <span>{c.label}</span>
                <span>{money(c.total)}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {c.items.map((i, idx) => (
                    <TableRow key={`${i.name}-${idx}`}>
                      <TableCell>{i.name}</TableCell>
                      <TableCell className="text-right">
                        {money(i.price)}
                      </TableCell>
                      <TableCell className="text-right">{i.quantity}</TableCell>
                      <TableCell className="text-right">
                        {money(i.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ))}
          <div className="flex justify-between font-semibold">
            <span>Total revenue from prior days</span>
            <span>{money(b.priorDays.subtotal)}</span>
          </div>
        </div>
      )}
      {b.unpaid.lines.length > 0 && (
        <div className="space-y-2" data-testid="revenue-unpaid-list">
          <h3 className="text-lg font-semibold">
            Unpaid menu items (not included in revenue)
          </h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Tab</TableHead>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Category</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {b.unpaid.lines.map((l, idx) => (
                <TableRow key={`${l.orderId}-${idx}`}>
                  <TableCell>
                    <Link
                      href={`/dashboard/orders/${l.orderId}`}
                      className="underline-offset-2 hover:underline"
                    >
                      {l.orderNumber}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {l.tabId ? (
                      <Link
                        href={`/dashboard/orders/tabs/${l.tabId}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {l.tabNumber}
                      </Link>
                    ) : (
                      ''
                    )}
                  </TableCell>
                  <TableCell>{l.name}</TableCell>
                  <TableCell className="text-right">{l.quantity}</TableCell>
                  <TableCell className="text-right">
                    {money(l.amount)}
                  </TableCell>
                  <TableCell>{l.mainCategory}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
