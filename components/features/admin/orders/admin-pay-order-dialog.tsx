'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  CreditCard,
  Banknote,
  Building2,
  ExternalLink,
  Info,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  completeOrderPaymentManuallyAction,
  getOrderPaymentLinesAction,
  recordPartialOrderPaymentAction,
} from '@/app/actions/admin/order-payment-actions';
import {
  PaymentItemPicker,
  selectionTotal,
  type PaymentLineView,
} from '@/components/features/admin/payments/payment-item-picker';
import { BusinessDayCheckbox } from '@/components/features/admin/business-day-checkbox';

interface AdminPayOrderDialogProps {
  orderId: string;
  orderNumber: string;
  totalAmount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function AdminPayOrderDialog({
  orderId,
  orderNumber,
  totalAmount,
  open,
  onOpenChange,
  onSuccess,
}: AdminPayOrderDialogProps) {
  const [paymentMethod, setPaymentMethod] = useState<
    'manual' | 'partial' | 'checkout'
  >('manual');
  // REQ-139 AC2 — items a partial payment covers; unchecked by default.
  const [paymentLines, setPaymentLines] = useState<PaymentLineView[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [itemError, setItemError] = useState<string | null>(null);
  const [paymentType, setPaymentType] = useState<'cash' | 'transfer' | 'card'>(
    'cash'
  );
  const [paymentReference, setPaymentReference] = useState('');
  const [comments, setComments] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [businessDate, setBusinessDate] = useState<Date | undefined>(undefined);
  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    if (!open || paymentMethod !== 'partial') return;
    let cancelled = false;
    (async () => {
      const res = await getOrderPaymentLinesAction(orderId);
      if (cancelled) return;
      if (res.success) {
        setPaymentLines(res.lines);
        setSelectedKeys([]);
        setItemError(null);
      } else {
        setItemError(res.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, paymentMethod, orderId]);

  async function handlePartialPayment() {
    if (selectedKeys.length === 0) {
      setItemError(
        'Partial payment selected: tick every menu item this payment is for.'
      );
      return;
    }
    // Every unpaid item ticked = the order is settled: use full payment.
    const unpaid = paymentLines.filter((l) => !l.paid).map((l) => l.key);
    if (unpaid.every((k) => selectedKeys.includes(k))) {
      setPaymentMethod('manual');
      toast({
        title: 'This settles the whole order',
        description:
          'Every unpaid item is ticked, so use Complete Payment for the full amount.',
      });
      return;
    }
    if (!paymentReference.trim() || paymentReference.trim().length < 3) {
      toast({
        title: 'Validation Error',
        description: 'Payment reference must be at least 3 characters',
        variant: 'destructive',
      });
      return;
    }
    if (!comments.trim()) {
      toast({
        title: 'Validation Error',
        description: 'A note is required for partial payments',
        variant: 'destructive',
      });
      return;
    }
    setIsProcessing(true);
    try {
      const refs = new Map(
        paymentLines.map((l) => [
          l.key,
          { orderId: l.orderId, lineIndex: l.lineIndex },
        ])
      );
      const result = await recordPartialOrderPaymentAction({
        orderId,
        selectedLines: selectedKeys.map(
          (k) => refs.get(k) as { orderId: string; lineIndex: number }
        ),
        amount: selectionTotal(paymentLines, selectedKeys),
        note: comments.trim(),
        paymentType,
        paymentReference: paymentReference.trim(),
      });
      if (result.success) {
        toast({
          title: 'Partial Payment Recorded',
          description: `Order ${orderNumber}: ${formatPrice(selectionTotal(paymentLines, selectedKeys))} recorded`,
        });
        handleClose();
        onSuccess?.();
        router.refresh();
      } else {
        setItemError(result.message);
        toast({
          title: 'Payment Failed',
          description: result.message,
          variant: 'destructive',
        });
      }
    } catch {
      toast({
        title: 'Error',
        description: 'An unexpected error occurred',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  }

  function formatPrice(price: number): string {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
    }).format(price);
  }

  function handleClose() {
    if (!isProcessing) {
      setPaymentMethod('manual');
      setPaymentType('cash');
      setPaymentReference('');
      setComments('');
      setSelectedKeys([]);
      setItemError(null);
      onOpenChange(false);
    }
  }

  async function handleManualPayment() {
    if (!paymentReference.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Please enter a payment reference',
        variant: 'destructive',
      });
      return;
    }

    if (paymentReference.trim().length < 3) {
      toast({
        title: 'Validation Error',
        description: 'Payment reference must be at least 3 characters',
        variant: 'destructive',
      });
      return;
    }

    setIsProcessing(true);

    try {
      const result = await completeOrderPaymentManuallyAction({
        orderId,
        paymentType,
        paymentReference: paymentReference.trim(),
        comments: comments.trim() || undefined,
        businessDate,
      });

      if (result.success) {
        toast({
          title: 'Payment Processed',
          description: `Order ${orderNumber} has been marked as paid`,
        });
        handleClose();
        onSuccess?.();
      } else {
        toast({
          title: 'Payment Failed',
          description: result.message || 'Failed to process payment',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'An unexpected error occurred',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  }

  function handleFullCheckout() {
    router.push(`/checkout?orderId=${orderId}`);
    handleClose();
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Process Order Payment</DialogTitle>
          <DialogDescription>
            Complete payment for Order #{orderNumber} -{' '}
            {formatPrice(totalAmount)}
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
              <div className="flex items-start space-x-3 rounded-lg border p-4">
                <RadioGroupItem value="manual" id="manual" className="mt-1" />
                <div className="flex-1 space-y-1">
                  <Label
                    htmlFor="manual"
                    className="flex items-center gap-2 font-medium cursor-pointer"
                  >
                    <CreditCard className="h-4 w-4" />
                    Manual Payment Entry
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Enter payment details for cash, bank transfer, or POS card
                    payments.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3 rounded-lg border p-4">
                <RadioGroupItem value="partial" id="partial" className="mt-1" />
                <div className="flex-1 space-y-1">
                  <Label
                    htmlFor="partial"
                    className="flex items-center gap-2 font-medium cursor-pointer"
                  >
                    <Banknote className="h-4 w-4" />
                    Partial Payment
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Take payment for some of the items now and leave the rest
                    unpaid.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3 rounded-lg border p-4">
                <RadioGroupItem
                  value="checkout"
                  id="checkout"
                  className="mt-1"
                />
                <div className="flex-1 space-y-1">
                  <Label
                    htmlFor="checkout"
                    className="flex items-center gap-2 font-medium cursor-pointer"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Full Checkout Process
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Complete checkout with payment gateway (Card, Transfer,
                    USSD).
                  </p>
                </div>
              </div>
            </RadioGroup>
          </div>

          {/* Manual Payment Form */}
          {(paymentMethod === 'manual' || paymentMethod === 'partial') && (
            <>
              {paymentMethod === 'partial' && (
                <PaymentItemPicker
                  lines={paymentLines}
                  selected={selectedKeys}
                  onChange={(k) => {
                    setSelectedKeys(k);
                    setItemError(null);
                  }}
                  error={itemError}
                  disabled={isProcessing}
                  idPrefix="order-pay-item"
                />
              )}
              <div className="space-y-3">
                <Label>Payment Type *</Label>
                <RadioGroup
                  value={paymentType}
                  onValueChange={(value) =>
                    setPaymentType(value as 'cash' | 'transfer' | 'card')
                  }
                >
                  <div className="flex gap-4">
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="cash" id="cash" />
                      <Label
                        htmlFor="cash"
                        className="flex items-center gap-2 cursor-pointer font-normal"
                      >
                        <Banknote className="h-4 w-4" />
                        Cash
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="transfer" id="transfer" />
                      <Label
                        htmlFor="transfer"
                        className="flex items-center gap-2 cursor-pointer font-normal"
                      >
                        <Building2 className="h-4 w-4" />
                        Bank Transfer
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="card" id="card" />
                      <Label
                        htmlFor="card"
                        className="flex items-center gap-2 cursor-pointer font-normal"
                      >
                        <CreditCard className="h-4 w-4" />
                        Card (POS)
                      </Label>
                    </div>
                  </div>
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label htmlFor="reference">Receipt Number *</Label>
                <Input
                  id="reference"
                  placeholder="Enter receipt or reference number..."
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  disabled={isProcessing}
                  maxLength={100}
                />
                <p className="text-xs text-muted-foreground">
                  Minimum 3 characters
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="comments">
                  {paymentMethod === 'partial'
                    ? 'Note * (mandatory)'
                    : 'Comments (Optional)'}
                </Label>
                <Textarea
                  id="comments"
                  placeholder="Add any additional notes about this payment..."
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  disabled={isProcessing}
                  rows={3}
                  maxLength={500}
                />
                <p className="text-xs text-muted-foreground">
                  {comments.length}/500 characters
                </p>
              </div>

              {paymentMethod === 'manual' && (
                <BusinessDayCheckbox onBusinessDateChange={setBusinessDate} />
              )}

              <Alert>
                <Info className="h-4 w-4" />
                <AlertDescription>
                  {paymentMethod === 'partial'
                    ? 'The order stays open; only the ticked items are marked paid.'
                    : 'This will mark the order as paid and trigger inventory deduction and reward calculation.'}
                </AlertDescription>
              </Alert>
            </>
          )}

          {/* Checkout Redirect Info */}
          {paymentMethod === 'checkout' && (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                You will be redirected to the customer checkout flow to process
                payment via Monnify/Paystack gateway.
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={handleClose}
            disabled={isProcessing}
          >
            Cancel
          </Button>
          {paymentMethod === 'manual' ? (
            <Button onClick={handleManualPayment} disabled={isProcessing}>
              {isProcessing ? 'Processing...' : 'Complete Payment'}
            </Button>
          ) : paymentMethod === 'partial' ? (
            <Button
              onClick={handlePartialPayment}
              disabled={isProcessing || selectedKeys.length === 0}
            >
              {isProcessing ? 'Processing...' : 'Record Partial Payment'}
            </Button>
          ) : (
            <Button onClick={handleFullCheckout}>Proceed to Checkout</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
