'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useToast } from '@/hooks/use-toast';
import {
  completeTabPaymentManuallyAction,
  recordPartialPaymentAction,
  getTabPaymentLinesAction,
} from '@/app/actions/tabs/tab-actions';
import {
  PaymentItemPicker,
  selectionTotal,
  type PaymentLineView,
} from '@/components/features/admin/payments/payment-item-picker';
import { BusinessDayCheckbox } from '@/components/features/admin/business-day-checkbox';
import { TipInputRow } from '@/components/features/orders/tip-input-row';
import {
  Loader2,
  CreditCard,
  Receipt,
  DollarSign,
  SplitSquareHorizontal,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

interface AdminPayTabDialogProps {
  tabId: string;
  tabNumber: string;
  tableNumber: string;
  total: number;
  outstandingBalance: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

/**
 * @requirement REQ-012 - Admin dialog for processing tab payments including partial payments
 */
export function AdminPayTabDialog({
  tabId,
  tabNumber,
  tableNumber,
  total,
  outstandingBalance,
  open,
  onOpenChange,
  onSuccess,
}: AdminPayTabDialogProps) {
  const [paymentMethod, setPaymentMethod] = useState<
    'manual' | 'partial' | 'checkout'
  >('manual');
  const [paymentType, setPaymentType] = useState<'cash' | 'transfer' | 'card'>(
    'cash'
  );
  const [paymentReference, setPaymentReference] = useState('');
  const [comments, setComments] = useState('');
  // REQ-139 — items this partial payment covers. Unchecked by default; the
  // payment amount is calculated from them, not typed.
  const [paymentLines, setPaymentLines] = useState<PaymentLineView[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [itemError, setItemError] = useState<string | null>(null);
  const partialTotal = selectionTotal(paymentLines, selectedKeys);
  const partialAmount = partialTotal > 0 ? String(partialTotal) : '';
  const [partialNote, setPartialNote] = useState('');
  const [partialPaymentType, setPartialPaymentType] = useState<
    'cash' | 'transfer' | 'card'
  >('cash');
  const [partialPaymentReference, setPartialPaymentReference] = useState('');
  // REQ-035 — tip capture for full and partial close-tab flows. The
  // closing payment becomes a partial-payment row carrying the tip;
  // partial payments carry the tip on their own row.
  // REQ-036 — tip method is now independently selectable per row.
  // Default = the row's bill paymentType (paymentType for full,
  // partialPaymentType for partial); staff can override via the
  // dropdown in <TipInputRow>.
  const [tipAmount, setTipAmount] = useState(0);
  const [tipPaymentMethod, setTipPaymentMethod] = useState<
    'cash' | 'transfer' | 'card'
  >('cash');
  const [tipMethodOverridden, setTipMethodOverridden] = useState(false);
  const effectiveTipMethod = tipMethodOverridden
    ? tipPaymentMethod
    : paymentType;

  const [partialTipAmount, setPartialTipAmount] = useState(0);
  const [partialTipPaymentMethod, setPartialTipPaymentMethod] = useState<
    'cash' | 'transfer' | 'card'
  >('cash');
  const [partialTipMethodOverridden, setPartialTipMethodOverridden] =
    useState(false);
  const partialEffectiveTipMethod = partialTipMethodOverridden
    ? partialTipPaymentMethod
    : partialPaymentType;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [businessDate, setBusinessDate] = useState<Date | undefined>(undefined);
  const { toast } = useToast();
  const router = useRouter();

  const hasPartialPayments = outstandingBalance < total;

  useEffect(() => {
    if (!open || paymentMethod !== 'partial') return;
    let cancelled = false;
    (async () => {
      const res = await getTabPaymentLinesAction(tabId);
      if (cancelled) return;
      if (res.success && res.data) {
        setPaymentLines(res.data.lines);
        setSelectedKeys([]);
        setItemError(null);
      } else {
        setItemError(res.error || 'Could not load the items on this tab');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, paymentMethod, tabId]);

  async function handleManualPayment() {
    if (!paymentReference.trim()) {
      toast({
        title: 'Error',
        description: 'Please enter a payment or transfer reference',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await completeTabPaymentManuallyAction({
        tabId,
        paymentType,
        paymentReference: paymentReference.trim(),
        comments: comments.trim(),
        businessDate,
        tipAmount: tipAmount > 0 ? tipAmount : undefined,
        // REQ-036 — only forward when the tip method differs from the
        // bill type (an explicit override). When effective = bill type,
        // omitting it lets the aggregator's `??` fallback do its job.
        tipPaymentMethod:
          tipAmount > 0 && tipMethodOverridden ? effectiveTipMethod : undefined,
      });

      if (result.success) {
        toast({
          title: 'Success',
          description: 'Tab payment completed successfully',
        });
        resetForm();
        onOpenChange(false);
        if (onSuccess) {
          onSuccess();
        }
        router.refresh();
      } else {
        toast({
          title: 'Error',
          description: result.error || 'Failed to complete payment',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to complete payment',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePartialPayment() {
    const amount = parseFloat(partialAmount);

    // REQ-139 AC4 — at least one item must be ticked; inline error.
    if (selectedKeys.length === 0) {
      setItemError(
        'Partial payment selected: tick every menu item this payment is for.'
      );
      return;
    }
    setItemError(null);

    // REQ-139 AC5 — ticking every unpaid item settles the tab: take the
    // full-payment route instead of a partial payment.
    const unpaidKeys = paymentLines.filter((l) => !l.paid).map((l) => l.key);
    if (unpaidKeys.every((k) => selectedKeys.includes(k))) {
      setPaymentMethod('manual');
      toast({
        title: 'This settles the whole tab',
        description:
          'Every unpaid item is ticked, so use Pay in full to close the tab.',
      });
      return;
    }

    if (!amount || amount <= 0) {
      setItemError('The selected items have no amount to pay.');
      return;
    }

    if (!partialNote.trim()) {
      toast({
        title: 'Error',
        description: 'A note is required for partial payments',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const keyToRef = new Map(
        paymentLines.map((l) => [
          l.key,
          { orderId: l.orderId, lineIndex: l.lineIndex },
        ])
      );
      const result = await recordPartialPaymentAction({
        tabId,
        selectedLines: selectedKeys.map(
          (k) => keyToRef.get(k) as { orderId: string; lineIndex: number }
        ),
        amount,
        note: partialNote.trim(),
        paymentType: partialPaymentType,
        paymentReference: partialPaymentReference.trim() || undefined,
        tipAmount: partialTipAmount > 0 ? partialTipAmount : undefined,
        // REQ-036 — explicit tip method when overridden.
        tipPaymentMethod:
          partialTipAmount > 0 && partialTipMethodOverridden
            ? partialEffectiveTipMethod
            : undefined,
      });

      if (result.success) {
        toast({
          title: 'Partial Payment Recorded',
          description: `₦${amount.toLocaleString()} recorded. Remaining balance: ₦${(outstandingBalance - amount).toLocaleString()}`,
        });
        resetForm();
        onOpenChange(false);
        if (onSuccess) {
          onSuccess();
        }
        router.refresh();
      } else {
        // REQ-139 — show validation problems next to the item list.
        setItemError(result.error || 'Failed to record partial payment');
        toast({
          title: 'Error',
          description: result.error || 'Failed to record partial payment',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to record partial payment',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleCheckoutRedirect() {
    onOpenChange(false);
    router.push(`/dashboard/orders/tabs/${tabId}/checkout`);
  }

  function resetForm() {
    setPaymentReference('');
    setComments('');
    setSelectedKeys([]);
    setItemError(null);
    setPartialNote('');
    setPartialPaymentReference('');
    setTipAmount(0);
    setPartialTipAmount(0);
    setTipMethodOverridden(false);
    setPartialTipMethodOverridden(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Process Tab Payment
          </DialogTitle>
          <DialogDescription>
            Tab #{tabNumber} (Table {tableNumber}) —{' '}
            {hasPartialPayments ? (
              <>
                Outstanding: ₦{outstandingBalance.toLocaleString()}{' '}
                <span className="text-muted-foreground">
                  (of ₦{total.toLocaleString()} total)
                </span>
              </>
            ) : (
              <>Total: ₦{total.toLocaleString()}</>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Payment Method Selection */}
          <div className="space-y-3">
            <Label>Payment Method</Label>
            <RadioGroup
              value={paymentMethod}
              onValueChange={(value) =>
                setPaymentMethod(value as 'manual' | 'partial' | 'checkout')
              }
            >
              <Card
                className={paymentMethod === 'manual' ? 'border-primary' : ''}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <RadioGroupItem
                      value="manual"
                      id="manual"
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <Label
                        htmlFor="manual"
                        className="cursor-pointer font-semibold"
                      >
                        Full Payment — Close Tab
                      </Label>
                      <p className="text-sm text-muted-foreground mt-1">
                        Pay the {hasPartialPayments ? 'remaining' : 'full'}{' '}
                        balance (₦{outstandingBalance.toLocaleString()}) and
                        close the tab
                      </p>
                    </div>
                    <Receipt className="h-5 w-5 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>

              <Card
                className={paymentMethod === 'partial' ? 'border-primary' : ''}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <RadioGroupItem
                      value="partial"
                      id="partial"
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <Label
                        htmlFor="partial"
                        className="cursor-pointer font-semibold"
                      >
                        Partial Payment
                      </Label>
                      <p className="text-sm text-muted-foreground mt-1">
                        Record a partial payment — the tab stays open with the
                        remaining balance
                      </p>
                    </div>
                    <SplitSquareHorizontal className="h-5 w-5 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>

              <Card
                className={paymentMethod === 'checkout' ? 'border-primary' : ''}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <RadioGroupItem
                      value="checkout"
                      id="checkout"
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <Label
                        htmlFor="checkout"
                        className="cursor-pointer font-semibold"
                      >
                        Full Checkout Process
                      </Label>
                      <p className="text-sm text-muted-foreground mt-1">
                        Complete checkout with payment gateway (card, transfer,
                        USSD)
                      </p>
                    </div>
                    <DollarSign className="h-5 w-5 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>
            </RadioGroup>
          </div>

          {/* Manual Full Payment Form */}
          {paymentMethod === 'manual' && (
            <div className="space-y-4 p-4 border rounded-lg bg-muted/50">
              <div className="space-y-2">
                <Label htmlFor="paymentType">Payment Type *</Label>
                <RadioGroup
                  value={paymentType}
                  onValueChange={(value) =>
                    setPaymentType(value as 'cash' | 'transfer' | 'card')
                  }
                >
                  <div className="flex gap-4">
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="cash" id="cash" />
                      <Label htmlFor="cash" className="cursor-pointer">
                        Cash
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="transfer" id="transfer" />
                      <Label htmlFor="transfer" className="cursor-pointer">
                        Bank Transfer
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="card" id="card" />
                      <Label htmlFor="card" className="cursor-pointer">
                        Card (POS)
                      </Label>
                    </div>
                  </div>
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label htmlFor="reference">
                  {paymentType === 'cash'
                    ? 'Receipt Number'
                    : 'Transfer/Transaction Reference'}{' '}
                  *
                </Label>
                <Input
                  id="reference"
                  placeholder={
                    paymentType === 'cash'
                      ? 'Enter receipt number...'
                      : 'Enter transfer or transaction reference...'
                  }
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="comments">Comments (Optional)</Label>
                <Textarea
                  id="comments"
                  placeholder="Add any additional notes about this payment..."
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  rows={3}
                  disabled={isSubmitting}
                />
              </div>

              {/* REQ-035 — tip on the closing payment.
                  REQ-036 — tip method dropdown is now independent of
                  the bill payment type (defaults to it but can be
                  overridden). */}
              <TipInputRow
                tipAmount={tipAmount}
                onTipAmountChange={setTipAmount}
                tipPaymentMethod={effectiveTipMethod}
                onTipPaymentMethodChange={(m) => {
                  setTipPaymentMethod(m);
                  setTipMethodOverridden(true);
                }}
                disabled={isSubmitting}
                id="tab-close-tip"
              />

              <BusinessDayCheckbox onBusinessDateChange={setBusinessDate} />

              <Button
                className="w-full"
                onClick={handleManualPayment}
                disabled={isSubmitting}
              >
                {isSubmitting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Pay ₦{outstandingBalance.toLocaleString()} & Close Tab
              </Button>
            </div>
          )}

          {/* Partial Payment Form */}
          {paymentMethod === 'partial' && (
            <div className="space-y-4 p-4 border rounded-lg bg-muted/50">
              <PaymentItemPicker
                lines={paymentLines}
                selected={selectedKeys}
                onChange={(k) => {
                  setSelectedKeys(k);
                  setItemError(null);
                }}
                error={itemError}
                disabled={isSubmitting}
                idPrefix="tab-pay-item"
              />
              <p className="text-xs text-muted-foreground">
                Outstanding balance: ₦{outstandingBalance.toLocaleString()}
              </p>

              <div className="space-y-2">
                <Label htmlFor="partialNote">
                  Note *{' '}
                  <span className="text-xs text-muted-foreground">
                    (mandatory)
                  </span>
                </Label>
                <Textarea
                  id="partialNote"
                  placeholder="e.g., Cash payment for drinks, Customer paid for first round..."
                  value={partialNote}
                  onChange={(e) => setPartialNote(e.target.value)}
                  rows={2}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-2">
                <Label>Payment Type *</Label>
                <RadioGroup
                  value={partialPaymentType}
                  onValueChange={(value) =>
                    setPartialPaymentType(value as 'cash' | 'transfer' | 'card')
                  }
                >
                  <div className="flex gap-4">
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="cash" id="partial-cash" />
                      <Label htmlFor="partial-cash" className="cursor-pointer">
                        Cash
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="transfer" id="partial-transfer" />
                      <Label
                        htmlFor="partial-transfer"
                        className="cursor-pointer"
                      >
                        Bank Transfer
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="card" id="partial-card" />
                      <Label htmlFor="partial-card" className="cursor-pointer">
                        Card (POS)
                      </Label>
                    </div>
                  </div>
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label htmlFor="partialReference">
                  {partialPaymentType === 'cash'
                    ? 'Receipt Number'
                    : 'Transfer/Transaction Reference'}{' '}
                  (Optional)
                </Label>
                <Input
                  id="partialReference"
                  placeholder={
                    partialPaymentType === 'cash'
                      ? 'Enter receipt number...'
                      : 'Enter transfer or transaction reference...'
                  }
                  value={partialPaymentReference}
                  onChange={(e) => setPartialPaymentReference(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>

              {/* REQ-035 — tip on this partial-payment row.
                  REQ-036 — tip method dropdown is independent of the
                  row's paymentType (defaults to it but can be overridden). */}
              <TipInputRow
                tipAmount={partialTipAmount}
                onTipAmountChange={setPartialTipAmount}
                tipPaymentMethod={partialEffectiveTipMethod}
                onTipPaymentMethodChange={(m) => {
                  setPartialTipPaymentMethod(m);
                  setPartialTipMethodOverridden(true);
                }}
                disabled={isSubmitting}
                id="tab-partial-tip"
              />

              {partialAmount && parseFloat(partialAmount) > 0 && (
                <div className="p-3 bg-background rounded-md border text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Payment amount:
                    </span>
                    <span className="font-medium">
                      ₦{parseFloat(partialAmount).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Remaining after payment:
                    </span>
                    <span className="font-semibold">
                      ₦
                      {(
                        outstandingBalance - parseFloat(partialAmount)
                      ).toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              <Button
                className="w-full"
                onClick={handlePartialPayment}
                disabled={
                  isSubmitting ||
                  !partialNote.trim() ||
                  selectedKeys.length === 0
                }
              >
                {isSubmitting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Record Partial Payment
              </Button>
            </div>
          )}

          {/* Checkout Process */}
          {paymentMethod === 'checkout' && (
            <div className="space-y-4 p-4 border rounded-lg bg-muted/50">
              <p className="text-sm text-muted-foreground">
                You will be redirected to the checkout page where you can
                complete the payment process with the customer using the payment
                gateway (card, transfer, USSD, or phone number).
              </p>
              <Button className="w-full" onClick={handleCheckoutRedirect}>
                <CreditCard className="mr-2 h-4 w-4" />
                Go to Checkout
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
