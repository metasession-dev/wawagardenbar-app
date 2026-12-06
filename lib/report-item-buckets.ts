/**
 * @requirement REQ-139 AC7–AC11 — report line classification (ADR-017).
 *
 * Every order line is put in AT MOST ONE bucket for a report period, so an
 * item is never counted twice:
 *   - sold_paid   — sold in the period and paid by the end of it
 *   - sold_unpaid — sold in the period and still unpaid at the end of it
 *   - prior_paid  — sold BEFORE the period and paid inside it
 * Anything else (sold before and paid before, or sold after) is not part of
 * this period. Days are business-day labels `YYYY-MM-DD` (compare as strings).
 */

export interface BucketLine {
  /** 'tab' when the order belongs to a tab, else a standalone 'order'. */
  kind: 'tab' | 'order';
  /** Tab id for tab orders, order id otherwise (the link target). */
  docId: string;
  /** Tab number or order number (what staff read). */
  docNumber: string;
  orderId: string;
  orderNumber: string;
  tabId?: string;
  tabNumber?: string;
  lineIndex: number;
  menuItemId: string;
  name: string;
  portionSize?: string;
  quantity: number;
  /** Unit price as sold (line amount ÷ quantity). */
  price: number;
  /** Line amount as sold (order line subtotal). */
  amount: number;
  /** Cost per unit already scaled to the portion (REQ-139 AC13). */
  costPerUnit: number;
  mainCategory: string;
  soldDay: string;
  payDay: string | null;
}

export type ItemBucket = 'sold_paid' | 'sold_unpaid' | 'prior_paid' | 'none';

export function classifyLine(
  line: Pick<BucketLine, 'soldDay' | 'payDay'>,
  startDay: string,
  endDay: string
): ItemBucket {
  const soldInPeriod = line.soldDay >= startDay && line.soldDay <= endDay;
  if (soldInPeriod) {
    return line.payDay !== null && line.payDay <= endDay
      ? 'sold_paid'
      : 'sold_unpaid';
  }
  if (
    line.soldDay < startDay &&
    line.payDay !== null &&
    line.payDay >= startDay &&
    line.payDay <= endDay
  ) {
    return 'prior_paid';
  }
  return 'none';
}

export function bucketLines(
  lines: BucketLine[],
  startDay: string,
  endDay: string
): {
  soldPaid: BucketLine[];
  soldUnpaid: BucketLine[];
  priorPaid: BucketLine[];
} {
  const out = {
    soldPaid: [] as BucketLine[],
    soldUnpaid: [] as BucketLine[],
    priorPaid: [] as BucketLine[],
  };
  for (const line of lines) {
    const b = classifyLine(line, startDay, endDay);
    if (b === 'sold_paid') out.soldPaid.push(line);
    else if (b === 'sold_unpaid') out.soldUnpaid.push(line);
    else if (b === 'prior_paid') out.priorPaid.push(line);
  }
  return out;
}

export interface DocumentTotal {
  kind: 'tab' | 'order';
  docId: string;
  docNumber: string;
  amount: number;
}

/** One entry per tab (or per order not on a tab), plus the sub-total. */
export function groupByDocument(lines: BucketLine[]): {
  documents: DocumentTotal[];
  subtotal: number;
} {
  const map = new Map<string, DocumentTotal>();
  for (const l of lines) {
    const key = `${l.kind}:${l.docId}`;
    const d = map.get(key);
    if (d) d.amount += l.amount;
    else
      map.set(key, {
        kind: l.kind,
        docId: l.docId,
        docNumber: l.docNumber,
        amount: l.amount,
      });
  }
  const documents = Array.from(map.values());
  return {
    documents,
    subtotal: documents.reduce((s, d) => s + d.amount, 0),
  };
}

export interface CategoryItems {
  mainCategory: string;
  items: Array<{
    name: string;
    price: number;
    quantity: number;
    total: number;
    cost: number;
  }>;
  total: number;
  cost: number;
}

/** Group lines by main category, merging identical item+portion rows. */
export function groupByCategory(lines: BucketLine[]): CategoryItems[] {
  const cats = new Map<
    string,
    {
      rows: Map<
        string,
        { name: string; quantity: number; total: number; cost: number }
      >;
    }
  >();
  for (const l of lines) {
    const cat = cats.get(l.mainCategory) ?? { rows: new Map() };
    cats.set(l.mainCategory, cat);
    const suffix =
      l.portionSize === 'half'
        ? ' (Half)'
        : l.portionSize === 'quarter'
          ? ' (Quarter)'
          : '';
    const rowKey = `${l.menuItemId}:${l.portionSize ?? 'full'}:${l.price}`;
    const row = cat.rows.get(rowKey) ?? {
      name: `${l.name}${l.name.endsWith(suffix) ? '' : suffix}`,
      quantity: 0,
      total: 0,
      cost: 0,
    };
    row.quantity += l.quantity;
    row.total += l.amount;
    row.cost += l.costPerUnit * l.quantity;
    cat.rows.set(rowKey, row);
  }
  return Array.from(cats.entries()).map(([mainCategory, { rows }]) => {
    const items = Array.from(rows.values()).map((r) => ({
      name: r.name,
      quantity: r.quantity,
      price: r.quantity > 0 ? r.total / r.quantity : 0,
      total: r.total,
      cost: r.cost,
    }));
    return {
      mainCategory,
      items,
      total: items.reduce((s, i) => s + i.total, 0),
      cost: items.reduce((s, i) => s + i.cost, 0),
    };
  });
}
