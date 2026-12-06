'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

/**
 * @requirement REQ-139 AC1, AC2, AC4 — checkbox per item line for a partial
 * payment (tabs and single orders). Checkboxes start unchecked; items already
 * paid by an earlier partial payment are disabled and labelled "Already paid".
 */
export interface PaymentLineView {
  key: string;
  orderId: string;
  orderNumber?: string;
  lineIndex: number;
  name: string;
  quantity: number;
  portionSize?: string;
  amount: number;
  paid: boolean;
}

export function selectionTotal(
  lines: PaymentLineView[],
  selected: string[]
): number {
  const chosen = new Set(selected);
  // Sum in kobo to avoid float drift, then convert back.
  const kobo = lines
    .filter((l) => chosen.has(l.key) && !l.paid)
    .reduce((s, l) => s + Math.round(l.amount * 100), 0);
  return kobo / 100;
}

interface Props {
  lines: PaymentLineView[];
  selected: string[];
  onChange: (selected: string[]) => void;
  error?: string | null;
  disabled?: boolean;
  idPrefix?: string;
}

export function PaymentItemPicker({
  lines,
  selected,
  onChange,
  error,
  disabled,
  idPrefix = 'pay-item',
}: Props) {
  const chosen = new Set(selected);
  const toggle = (key: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(key);
    else next.delete(key);
    onChange(Array.from(next));
  };
  const total = selectionTotal(lines, selected);

  return (
    <div className="space-y-2" data-testid="payment-item-picker">
      <Label>Menu items this payment is for *</Label>
      <div
        className={`max-h-56 space-y-1 overflow-y-auto rounded-md border bg-background p-2 ${
          error ? 'border-destructive' : ''
        }`}
      >
        {lines.length === 0 && (
          <p className="text-sm text-muted-foreground">No items found.</p>
        )}
        {lines.map((l) => {
          const id = `${idPrefix}-${l.key.replace(/[^a-zA-Z0-9]/g, '-')}`;
          return (
            <div
              key={l.key}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <div className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={!l.paid && chosen.has(l.key)}
                  disabled={disabled || l.paid}
                  onCheckedChange={(v) => toggle(l.key, v === true)}
                  data-testid={`payment-item-${l.key}`}
                />
                <label
                  htmlFor={id}
                  className={
                    l.paid ? 'text-muted-foreground' : 'cursor-pointer'
                  }
                >
                  {l.quantity} × {l.name}
                  {l.portionSize && l.portionSize !== 'full'
                    ? ` (${l.portionSize})`
                    : ''}
                  {l.orderNumber ? (
                    <span className="text-xs text-muted-foreground">
                      {' '}
                      · {l.orderNumber}
                    </span>
                  ) : null}
                </label>
              </div>
              <div className="flex items-center gap-2">
                {l.paid && (
                  <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                    Already paid
                  </span>
                )}
                <span className="tabular-nums">
                  ₦{l.amount.toLocaleString()}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {error && (
        <p
          className="text-sm text-destructive"
          role="alert"
          data-testid="payment-item-error"
        >
          {error}
        </p>
      )}
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">
          Payment total (from selected items)
        </span>
        <span className="font-semibold" data-testid="payment-item-total">
          ₦{total.toLocaleString()}
        </span>
      </div>
    </div>
  );
}
