import React, { useState, useEffect } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Receipt,
  AlertCircle,
  Lock,
  Copy,
  Check,
  Send,
  Smartphone,
  CreditCard,
  AlertTriangle
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BillResponse, PaymentMethod, SendPaymentLinkResponse, UserRole } from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { validateUtr } from '../lib/paymentValidation';

interface BillPaymentCardProps {
  requestId: string | number;
  viewerRole: UserRole;
  onUpdated?: () => void;
}

interface PaymentOption {
  id: PaymentMethod;
  label: string;
  badgeText: string;
  badgeClass: string;
  isCash?: boolean;
}

const PAYMENT_OPTIONS: PaymentOption[] = [
  {
    id: 'PHONEPE',
    label: 'PhonePe',
    badgeText: 'Pe',
    badgeClass: 'bg-white/10 text-accent border-accent/35',
  },
  {
    id: 'PAYTM',
    label: 'Paytm',
    badgeText: 'Py',
    badgeClass: 'bg-white/10 text-accent border-accent/35',
  },
  {
    id: 'GPAY',
    label: 'Google Pay',
    badgeText: 'G',
    badgeClass: 'bg-white/10 text-accent border-accent/35',
  },
  {
    id: 'BHIM',
    label: 'BHIM UPI',
    badgeText: 'BH',
    badgeClass: 'bg-white/10 text-accent border-accent/35',
  },
  {
    id: 'OTHER_UPI',
    label: 'Other UPI',
    badgeText: 'UPI',
    badgeClass: 'bg-white/10 text-accent border-accent/35',
  },
  {
    id: 'CASH',
    label: 'Cash',
    badgeText: '₹',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    isCash: true,
  },
];

export const formatPaymentMethodLabel = (method?: string | null): string => {
  switch (method) {
    case 'PHONEPE':
      return 'PhonePe';
    case 'PAYTM':
      return 'Paytm';
    case 'GPAY':
      return 'Google Pay';
    case 'BHIM':
      return 'BHIM UPI';
    case 'OTHER_UPI':
      return 'Other UPI';
    case 'CASH':
      return 'Cash';
    default:
      return method || 'UPI';
  }
};

export const formatPaymentStatusLabel = (status?: string | null): string => {
  switch (status) {
    case 'PAID':
      return 'Paid';
    case 'AWAITING_CONFIRMATION':
      return 'Awaiting Confirmation';
    case 'REQUESTED':
      return 'Requested';
    default:
      return 'Pending';
  }
};

export const BillPaymentCard: React.FC<BillPaymentCardProps> = ({
  requestId,
  viewerRole,
  onUpdated,
}) => {
  const navigate = useNavigate();
  const [bill, setBill] = useState<BillResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // Mechanic / Admin collection state
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('PHONEPE');
  const [upiRef, setUpiRef] = useState('');
  const [utrError, setUtrError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [requestingPayment, setRequestingPayment] = useState(false);

  const loadBill = async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint =
        viewerRole === 'CUSTOMER'
          ? `/customer/requests/${requestId}/bill`
          : `/services/${requestId}/bill`;
      const res = await api.get(endpoint);
      const data: BillResponse = res.data;
      setBill(data);
      if (data.payment?.method && (data.payment.status === 'PAID' || data.payment.status === 'AWAITING_CONFIRMATION')) {
        setSelectedMethod(data.payment.method);
      }
      if (data.payment?.upiReference) {
        setUpiRef(data.payment.upiReference);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to load bill');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBill();
  }, [requestId, viewerRole]);

  if (loading && !bill) {
    return (
      <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 text-xs text-slate-400">
        Loading service bill...
      </div>
    );
  }

  if (error && !bill) {
    return (
      <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
        {error}
      </div>
    );
  }

  if (!bill) return null;

  const pStatus = bill.payment?.status || 'PENDING';
  const isPaid = pStatus === 'PAID';
  const isRequested = pStatus === 'REQUESTED';
  const isAwaitingConfirmation = pStatus === 'AWAITING_CONFIRMATION';
  const isStaff = viewerRole === 'MECHANIC' || viewerRole === 'ADMIN';
  const isCashSelected = selectedMethod === 'CASH';
  const canShowCollectCard =
    isStaff &&
    !isPaid &&
    (bill.pickupRequired ? bill.status === 'DELIVERED' : bill.status === 'COMPLETED');

  const handleCopyUpi = async () => {
    if (!bill.garageUpiId) return;
    try {
      await navigator.clipboard.writeText(bill.garageUpiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setError('Could not copy UPI ID to clipboard.');
    }
  };

  const handleRequestPayment = async () => {
    setRequestingPayment(true);
    setError('');
    setActionMsg('');
    try {
      const endpoint =
        viewerRole === 'MECHANIC'
          ? `/mechanic/requests/${bill.requestId}/request-payment`
          : `/admin/requests/${bill.requestId}/request-payment`;
      const res = await api.post<SendPaymentLinkResponse>(endpoint);
      await loadBill();
      onUpdated?.();
      const channelsText = res.data.channelsNotified?.length
        ? ` (${res.data.channelsNotified.join(', ')})`
        : '';
      setActionMsg(`Payment requested from customer${channelsText}! Customer now sees "Pay now".`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to request payment');
    } finally {
      setRequestingPayment(false);
    }
  };

  const handleConfirmReceived = async () => {
    const validationErr = validateUtr(selectedMethod, upiRef);
    if (validationErr) {
      setUtrError(validationErr);
      return;
    }
    setUtrError(null);
    setConfirming(true);
    setError('');
    setActionMsg('');
    try {
      const endpoint =
        viewerRole === 'MECHANIC'
          ? `/mechanic/requests/${bill.requestId}/confirm-payment`
          : `/admin/requests/${bill.requestId}/confirm-payment`;
      await api.post(endpoint, {
        method: selectedMethod,
        upiReference: isCashSelected ? undefined : upiRef.trim(),
      });
      await loadBill();
      onUpdated?.();
      setActionMsg(
        `${formatPaymentMethodLabel(selectedMethod)} payment confirmed as PAID! Service request closed.`
      );
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to confirm payment');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className={cn(
        'p-6 md:p-7 rounded-3xl border space-y-6',
        isPaid
          ? 'bg-emerald-500/[0.06] border-emerald-500/30'
          : 'bg-accent/[0.05] border-accent/30 shadow-[0_0_30px_rgba(217,255,63,0.08)]'
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Receipt className="w-4 h-4 text-accent" />
            <span className="text-[10px] font-black text-accent uppercase tracking-widest">
              {isStaff && !isPaid ? 'Collect Payment' : 'Final Service Bill'} • SR-{bill.requestId}
            </span>
            {bill.amountLocked && (
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-300 text-[9px] font-black uppercase tracking-widest inline-flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" /> Amount Locked
              </span>
            )}
          </div>
          <h3 className="text-xl font-black text-white italic uppercase tracking-tight mt-1">
            {bill.vehicleLabel} {bill.vehiclePlate ? `(${bill.vehiclePlate})` : ''}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Date: {bill.bookingDate} {bill.bookingTime} • Mechanic:{' '}
            <strong className="text-white">{bill.mechanicName || 'Assigned Technician'}</strong>
            {bill.mechanicPhone ? ` (${bill.mechanicPhone})` : ''}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <span
            className={cn(
              'px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border flex items-center gap-1.5',
              isPaid
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : isAwaitingConfirmation
                ? 'bg-accent/15 border-accent/40 text-accent'
                : isRequested
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
            )}
          >
            {isPaid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
            {formatPaymentStatusLabel(pStatus)}
          </span>
          {!bill.pickupRequired && bill.status === 'COMPLETED' && (
            <span className="text-[10px] font-black text-accent uppercase tracking-widest">
              Ready for Collection
            </span>
          )}
        </div>
      </div>

      {/* Itemized Bill Summary */}
      <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2.5 text-xs">
        {bill.packages.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="text-slate-200 font-semibold">
              {item.name}
              {item.quantity > 1 && <span className="text-accent ml-1.5">×{item.quantity}</span>}
            </span>
            <span className="font-bold text-white">₹{item.lineTotal.toLocaleString()}</span>
          </div>
        ))}

        {bill.approvedExtraWork > 0 && (
          <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/5">
            <div>
              <span className="text-amber-300 font-semibold">Approved Extra Work (Mechanic Estimate)</span>
              {bill.extraWorkNote && <p className="text-[10px] text-slate-400">{bill.extraWorkNote}</p>}
            </div>
            <span className="font-bold text-amber-300">₹{bill.approvedExtraWork.toLocaleString()}</span>
          </div>
        )}

        {bill.pickupRequired && (
          <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/5">
            <span className="text-emerald-300 font-semibold">Pickup & Delivery</span>
            <span className="font-black text-emerald-400 uppercase text-[10px]">Free</span>
          </div>
        )}

        <div className="pt-3 border-t border-white/10 flex items-center justify-between">
          <span className="text-xs font-black text-white uppercase italic">Final Amount</span>
          <span className="text-2xl md:text-3xl font-black text-accent italic">
            ₹{Number(bill.finalAmount || 0).toLocaleString()}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {actionMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* PAID Receipt Info (Visible to Customer, Mechanic & Admin) */}
      {isPaid ? (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <p className="font-black text-emerald-300 uppercase tracking-widest flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Payment Received
            </p>
            <p className="text-slate-200">
              Method: <strong>{formatPaymentMethodLabel(bill.payment.method)}</strong>
              {bill.payment.upiReference ? ` • UTR: ${bill.payment.upiReference}` : ''}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-300">
            {bill.payment.confirmedByName && (
              <p>
                Confirmed by <strong>{bill.payment.confirmedByName}</strong> ({bill.payment.confirmedByRole})
              </p>
            )}
            {bill.payment.confirmedAt && (
              <p className="font-mono text-slate-400">{new Date(bill.payment.confirmedAt).toLocaleString()}</p>
            )}
          </div>
        </div>
      ) : viewerRole === 'CUSTOMER' ? (
        /* CUSTOMER READ-ONLY BILL & PAY NOW LINK WHEN REQUESTED */
        <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
          <p className="leading-relaxed max-w-md">
            {isAwaitingConfirmation
              ? 'Your payment claim has been sent to the mechanic for verification.'
              : isRequested
              ? 'Your mechanic has requested payment. Tap Pay now to open the Payments checkout screen.'
              : 'Your mechanic will request payment once handover/completion is ready.'}
          </p>
          {(isRequested || isAwaitingConfirmation) && (
            <button
              type="button"
              onClick={() => navigate(`/customer/requests/${bill.requestId}/pay`)}
              className="px-4 py-2.5 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1.5"
            >
              <CreditCard className="w-3.5 h-3.5" />
              {isAwaitingConfirmation ? 'View Payment Status' : 'Pay now'}
            </button>
          )}
        </div>
      ) : canShowCollectCard ? (
        /* MECHANIC / ADMIN COLLECT PAYMENT WITH REQUEST PAYMENT & CONFIRM PAYMENT RECEIVED */
        <div className="p-5 md:p-6 rounded-2xl bg-black/50 border border-accent/25 space-y-5">
          {/* Request Payment Bar + Garage UPI Handle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="space-y-1">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-accent" />
                Garage UPI ID ({bill.garageName || 'Carlofy Garage'})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <code className="px-3 py-1.5 rounded-xl bg-black/70 border border-white/10 text-sm font-mono font-bold text-accent">
                  {bill.garageUpiId || 'Not configured'}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  disabled={!bill.garageUpiId}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRequestPayment}
              disabled={requestingPayment || !bill.garageUpiId}
              className="px-4 py-3 rounded-xl bg-accent text-black hover:bg-accent-hover text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {requestingPayment
                ? 'Requesting...'
                : isRequested || isAwaitingConfirmation
                ? 'Resend Payment Request'
                : 'Request Payment'}
            </button>
          </div>

          {/* Highlighted Customer Claim Banner */}
          {isAwaitingConfirmation && (
            <div className="p-4 rounded-2xl bg-accent/10 border border-accent/40 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-accent uppercase tracking-widest flex items-center gap-1.5">
                  <Clock className="w-4 h-4" /> Customer Marked Paid — Verify & Confirm
                </span>
                {bill.payment.awaitingConfirmationOverdue && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase tracking-widest inline-flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Overdue Confirmation
                  </span>
                )}
              </div>
              <p className="text-slate-200">
                Customer selected <strong>{formatPaymentMethodLabel(bill.payment.method)}</strong>
                {bill.payment.upiReference ? ` • Submitted UTR: ${bill.payment.upiReference}` : ' (no UTR entered)'}.
                {bill.payment.paidClaimedAt ? ` Claimed at ${new Date(bill.payment.paidClaimedAt).toLocaleString()}.` : ''}
              </p>
            </div>
          )}

          {/* Payment Method Chips */}
          <div className="space-y-2.5">
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Verified Payment Method*
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {PAYMENT_OPTIONS.map((opt) => {
                const active = selectedMethod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedMethod(opt.id);
                      setError('');
                      setUtrError(opt.id === 'CASH' ? null : validateUtr(opt.id, upiRef));
                    }}
                    className={cn(
                      'p-2.5 rounded-2xl border text-left transition-all flex items-center gap-2',
                      active
                        ? 'bg-accent/15 border-accent text-white shadow-[0_0_16px_rgba(217,255,63,0.18)]'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/[0.06]'
                    )}
                  >
                    <span
                      className={cn(
                        'w-7 h-7 rounded-xl border text-[10px] font-black flex items-center justify-center shrink-0',
                        opt.badgeClass
                      )}
                    >
                      {opt.isCash ? <Banknote className="w-3.5 h-3.5" /> : opt.badgeText}
                    </span>
                    <span className="text-[11px] font-black tracking-tight leading-tight">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* UTR Input (Required for UPI, hidden for Cash) */}
          {!isCashSelected && (
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                UPI Reference / UTR <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={upiRef}
                onChange={(e) => {
                  const val = e.target.value;
                  setUpiRef(val);
                  setUtrError(validateUtr(selectedMethod, val));
                }}
                placeholder="Enter 12-digit UTR"
                className={cn(
                  'input-field py-3 text-sm font-mono',
                  utrError && 'border-rose-500/70 focus:border-rose-500'
                )}
              />
              {utrError && (
                <p className="text-xs text-rose-400 font-bold">{utrError}</p>
              )}
            </div>
          )}

          {/* Confirm Payment Received Button */}
          <button
            type="button"
            disabled={confirming || Boolean(validateUtr(selectedMethod, upiRef))}
            onClick={handleConfirmReceived}
            className="btn-primary w-full py-4 flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            {confirming
              ? 'Confirming Payment...'
              : `Confirm Payment Received (${formatPaymentMethodLabel(selectedMethod)})`}
          </button>
        </div>
      ) : null}
    </div>
  );
};
