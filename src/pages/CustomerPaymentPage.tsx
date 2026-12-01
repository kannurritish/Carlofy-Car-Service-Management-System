import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Lock,
  Smartphone,
  Banknote,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  ExternalLink
} from 'lucide-react';
import { BillResponse, PaymentMethod } from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

interface UpiAppOption {
  id: Exclude<PaymentMethod, 'CASH'>;
  label: string;
  subtitle: string;
  initial: string;
  schemePrefix: string;
  isGeneric?: boolean;
}

const UPI_OPTIONS: UpiAppOption[] = [
  {
    id: 'PHONEPE',
    label: 'PhonePe',
    subtitle: 'Pay using PhonePe UPI app',
    initial: 'Pe',
    schemePrefix: 'phonepe://pay?',
  },
  {
    id: 'PAYTM',
    label: 'Paytm',
    subtitle: 'Pay using Paytm UPI app',
    initial: 'Py',
    schemePrefix: 'paytmmp://pay?',
  },
  {
    id: 'GPAY',
    label: 'Google Pay',
    subtitle: 'Pay using Google Pay UPI',
    initial: 'G',
    schemePrefix: 'tez://upi/pay?',
  },
  {
    id: 'BHIM',
    label: 'BHIM UPI',
    subtitle: 'Pay with BHIM via system UPI chooser',
    initial: 'BH',
    schemePrefix: 'upi://pay?',
    isGeneric: true,
  },
  {
    id: 'OTHER_UPI',
    label: 'Pay with other UPI apps',
    subtitle: 'Open any installed UPI app on your phone',
    initial: 'UPI',
    schemePrefix: 'upi://pay?',
    isGeneric: true,
  },
];

const formatMethodName = (method?: string | null) => {
  switch (method) {
    case 'PHONEPE': return 'PhonePe';
    case 'PAYTM': return 'Paytm';
    case 'GPAY': return 'Google Pay';
    case 'BHIM': return 'BHIM UPI';
    case 'OTHER_UPI': return 'Other UPI';
    case 'CASH': return 'Cash';
    default: return method || 'UPI';
  }
};

export const CustomerPaymentPage: React.FC<{ mode?: 'service' | 'sos' }> = ({ mode = 'service' }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const baseApiPath = mode === 'sos' ? `/customer/sos-requests/${id}` : `/customer/requests/${id}`;
  const upiNotePrefix = mode === 'sos' ? `Carlofy-SOS-${id}` : `Carlofy-${id}`;

  const [bill, setBill] = useState<BillResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Accordion state
  const [billExpanded, setBillExpanded] = useState(false);
  const [upiExpanded, setUpiExpanded] = useState(true);
  const [cashExpanded, setCashExpanded] = useState(false);

  // Checkout selection state
  const [selectedUpi, setSelectedUpi] = useState<Exclude<PaymentMethod, 'CASH'>>('PHONEPE');
  const [payTapped, setPayTapped] = useState(false);
  const [fallbackShown, setFallbackShown] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  const loadPaymentInfo = async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get<BillResponse>(`${baseApiPath}/payment-info`);
      setBill(res.data);
      if (res.data.payment?.upiReference) {
        setUtrInput(res.data.payment.upiReference);
      }
      if (
        res.data.payment?.method &&
        res.data.payment.method !== 'CASH'
      ) {
        setSelectedUpi(res.data.payment.method as Exclude<PaymentMethod, 'CASH'>);
      }
      if (res.data.payment?.status === 'AWAITING_CONFIRMATION') {
        setPayTapped(true);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to load payment details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPaymentInfo();
  }, [id]);

  const buildUpiQueryParams = (info: BillResponse) => {
    const amountFormatted = Number(info.finalAmount || 0).toFixed(2);
    const params = new URLSearchParams({
      pa: info.garageUpiId || '',
      pn: info.garageName || 'Carlofy Garage',
      am: amountFormatted,
      cu: 'INR',
      tn: upiNotePrefix,
    });
    return params.toString();
  };

  const handleTapPay = (option: UpiAppOption) => {
    if (!bill || !isMobile) return;
    setError('');
    setFallbackShown(false);
    setPayTapped(true);

    const query = buildUpiQueryParams(bill);
    const genericUpiUrl = `upi://pay?${query}`;
    const targetUrl = `${option.schemePrefix}${query}`;

    if (option.isGeneric) {
      window.location.href = genericUpiUrl;
      return;
    }

    // Attempt app-specific deep link, fall back to generic upi:// chooser if app didn't open
    let appOpened = false;
    const onBlurOrHide = () => {
      appOpened = true;
    };
    window.addEventListener('blur', onBlurOrHide, { once: true });
    document.addEventListener('visibilitychange', onBlurOrHide, { once: true });

    window.location.href = targetUrl;

    setTimeout(() => {
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
      if (!appOpened && !document.hidden) {
        setFallbackShown(true);
        window.location.href = genericUpiUrl;
      }
    }, 1350);
  };

  const submitClaim = async (method: PaymentMethod, upiReference?: string) => {
    if (!bill) return;
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      await api.post(`${baseApiPath}/payment-claim`, {
        method,
        upiReference: upiReference?.trim() || undefined,
      });
      await loadPaymentInfo();
      setSuccessMsg(
        method === 'CASH'
          ? 'Cash payment option selected. Your mechanic will confirm once cash is collected.'
          : 'Payment claim submitted! Awaiting confirmation from your mechanic.'
      );
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not submit payment confirmation claim.');
    } finally {
      setSubmitting(false);
    }
  };

  const paymentStatus = bill?.payment?.status || 'PENDING';
  const isPaid = paymentStatus === 'PAID';
  const isAwaitingConfirmation = paymentStatus === 'AWAITING_CONFIRMATION';
  const amountText = Number(bill?.finalAmount || 0).toLocaleString('en-IN');
  const genericUpiLink = bill ? `upi://pay?${buildUpiQueryParams(bill)}` : '#';

  return (
    <div className="min-h-screen bg-[#07080b] text-slate-100 pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#07080b]/90 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/customer-portal')}
              className="p-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-white transition-colors"
              aria-label="Back to Customer Portal"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-black text-white italic uppercase tracking-tight">
                Payments
              </h1>
              {bill && (
                <p className="text-[11px] font-bold text-slate-400">
                  SR-{bill.requestId} • {bill.vehicleLabel} {bill.vehiclePlate ? `(${bill.vehiclePlate})` : ''}
                </p>
              )}
            </div>
          </div>

          {bill && (
            <span
              className={cn(
                'px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border inline-flex items-center gap-1.5',
                isPaid
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : isAwaitingConfirmation
                  ? 'bg-accent/15 border-accent/40 text-accent'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
              )}
            >
              {isPaid ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
              {isPaid
                ? 'Paid'
                : isAwaitingConfirmation
                ? 'Awaiting confirmation'
                : paymentStatus === 'REQUESTED'
                ? 'Payment Requested'
                : 'Pending'}
            </span>
          )}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-6 space-y-5">
        {loading && !bill ? (
          <div className="glass-card p-8 text-center text-sm text-slate-400">
            Loading checkout details...
          </div>
        ) : error && !bill ? (
          <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/30 text-sm text-red-300 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : bill ? (
          <>
            {/* Total Amount Bar (Tap to Expand Bill Breakdown) */}
            <div className="rounded-3xl bg-white/[0.04] border border-accent/30 shadow-[0_0_24px_rgba(217,255,63,0.08)] overflow-hidden">
              <button
                type="button"
                onClick={() => setBillExpanded((v) => !v)}
                className="w-full p-5 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-widest text-slate-300">
                      Total Amount
                    </span>
                    {bill.amountLocked && (
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-[9px] font-black uppercase tracking-widest text-slate-300 inline-flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5 text-accent" /> Locked
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {billExpanded ? 'Tap to hide bill details' : 'Tap to view packages & bill breakdown'}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-2xl md:text-3xl font-black text-accent italic">
                    ₹{amountText}
                  </span>
                  {billExpanded ? (
                    <ChevronUp className="w-5 h-5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  )}
                </div>
              </button>

              {billExpanded && (
                <div className="px-5 pb-5 pt-3 border-t border-white/10 bg-black/40 space-y-2.5 text-xs">
                  {bill.packages.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-4">
                      <span className="text-slate-200 font-semibold">
                        {item.name}
                        {item.quantity > 1 && <span className="text-accent ml-1">×{item.quantity}</span>}
                      </span>
                      <span className="font-bold text-white">₹{item.lineTotal.toLocaleString('en-IN')}</span>
                    </div>
                  ))}

                  {bill.approvedExtraWork > 0 && (
                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/5">
                      <div>
                        <span className="text-amber-300 font-semibold">Approved Extra Work</span>
                        {bill.extraWorkNote && <p className="text-[10px] text-slate-400">{bill.extraWorkNote}</p>}
                      </div>
                      <span className="font-bold text-amber-300">
                        ₹{bill.approvedExtraWork.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {bill.pickupRequired && (
                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/5">
                      <span className="text-emerald-300 font-semibold">Pickup & Delivery</span>
                      <span className="font-black text-emerald-400 uppercase text-[10px]">Free</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-white/10 font-black">
                    <span className="text-white uppercase">Final Amount</span>
                    <span className="text-accent">₹{amountText}</span>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Confirmed Paid State */}
            {isPaid ? (
              <div className="glass-card p-6 border-emerald-500/30 bg-emerald-500/[0.06] space-y-3">
                <div className="flex items-center gap-2 text-emerald-300 font-black uppercase text-xs tracking-widest">
                  <ShieldCheck className="w-5 h-5" /> Payment Confirmed Received
                </div>
                <p className="text-sm text-slate-200">
                  Paid ₹{amountText} via <strong>{formatMethodName(bill.payment.method)}</strong>
                  {bill.payment.upiReference ? ` • UTR: ${bill.payment.upiReference}` : ''}.
                </p>
                {bill.payment.confirmedByName && (
                  <p className="text-xs text-slate-400">
                    Confirmed by {bill.payment.confirmedByName} ({bill.payment.confirmedByRole})
                    {bill.payment.confirmedAt ? ` on ${new Date(bill.payment.confirmedAt).toLocaleString()}` : ''}
                  </p>
                )}
              </div>
            ) : (
              <>
                {/* Status chip + instructions when awaiting confirmation */}
                {isAwaitingConfirmation && (
                  <div className="p-5 rounded-3xl bg-accent/10 border border-accent/35 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="px-3 py-1 rounded-full bg-accent text-black text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" /> Awaiting confirmation
                      </span>
                      <span className="text-xs font-bold text-white">
                        Method: {formatMethodName(bill.payment.method)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Your payment notification has been sent to{' '}
                      <strong className="text-white">{bill.mechanicName || 'your mechanic'}</strong>. Only the assigned
                      mechanic or an admin can verify receipt and close this service.
                      {bill.payment.upiReference ? ` Submitted UTR: ${bill.payment.upiReference}` : ''}
                    </p>
                  </div>
                )}

                {/* Collapsible UPI Section (Expanded by Default) */}
                <div className="glass-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setUpiExpanded((v) => !v)}
                    className="w-full p-5 flex items-center justify-between text-left border-b border-white/10"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-accent/15 border border-accent/30 text-accent">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm font-black text-white uppercase italic tracking-wide">
                          UPI
                        </h2>
                        <p className="text-[11px] text-slate-400">
                          Pay directly to {bill.garageName || 'Carlofy Garage'} ({bill.garageUpiId || 'UPI'})
                        </p>
                      </div>
                    </div>
                    {upiExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </button>

                  {upiExpanded && (
                    <div className="divide-y divide-white/10">
                      {UPI_OPTIONS.map((option) => {
                        const isSelected = selectedUpi === option.id;
                        return (
                          <div
                            key={option.id}
                            className={cn(
                              'p-4 transition-colors',
                              isSelected ? 'bg-accent/[0.06]' : 'hover:bg-white/[0.02]'
                            )}
                          >
                            <label className="flex items-center justify-between gap-3 cursor-pointer">
                              <div className="flex items-center gap-3.5">
                                <input
                                  type="radio"
                                  name="upiAppOption"
                                  value={option.id}
                                  checked={isSelected}
                                  onChange={() => {
                                    setSelectedUpi(option.id);
                                    setError('');
                                  }}
                                  className="w-4 h-4 accent-[#d9ff3f] cursor-pointer"
                                />
                                <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-xs font-black text-accent shrink-0">
                                  {option.initial}
                                </div>
                                <div>
                                  <div className="text-sm font-bold text-white">{option.label}</div>
                                  <div className="text-[11px] text-slate-400">{option.subtitle}</div>
                                </div>
                              </div>
                            </label>

                            {/* Pay Button moves directly under the selected row */}
                            {isSelected && (
                              <div className="mt-4 pl-7 space-y-2">
                                <button
                                  type="button"
                                  disabled={!isMobile || !bill.garageUpiId}
                                  onClick={() => handleTapPay(option)}
                                  className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  Pay ₹{amountText}
                                </button>
                                {!isMobile && (
                                  <p className="text-[11px] text-amber-300 font-semibold text-center">
                                    Open this page on your phone to pay
                                  </p>
                                )}
                                {isMobile && fallbackShown && (
                                  <a
                                    href={genericUpiLink}
                                    className="inline-flex items-center justify-center gap-1.5 w-full py-2 text-[11px] font-bold text-accent hover:underline"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" /> App didn&apos;t open? Tap for UPI app chooser
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Claim Card shown after Pay is tapped (or while customer wants to submit UTR/claim) */}
                {(payTapped || !isMobile || isAwaitingConfirmation) && (
                  <div className="glass-card p-5 border-accent/25 space-y-4">
                    <div className="space-y-1">
                      <h3 className="text-sm font-black text-white uppercase italic">
                        Paid? Enter the UPI reference (UTR) and tap I have paid
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Selected method: <strong className="text-accent">{formatMethodName(selectedUpi)}</strong>
                      </p>
                    </div>

                    <input
                      type="text"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="Optional UPI Reference / 12-digit UTR (e.g. 432198765432)"
                      className="input-field py-3 text-sm font-mono"
                    />

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitClaim(selectedUpi, utrInput)}
                      className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {submitting
                        ? 'Submitting...'
                        : isAwaitingConfirmation
                        ? 'Update UTR / Resubmit Claim'
                        : 'I have paid'}
                    </button>
                  </div>
                )}

                {/* Collapsible Cash Section */}
                <div className="glass-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setCashExpanded((v) => !v)}
                    className="w-full p-5 flex items-center justify-between text-left"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                        <Banknote className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm font-black text-white uppercase italic tracking-wide">
                          Cash
                        </h2>
                        <p className="text-[11px] text-slate-400">Pay the mechanic in cash</p>
                      </div>
                    </div>
                    {cashExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </button>

                  {cashExpanded && (
                    <div className="px-5 pb-5 pt-2 border-t border-white/10 space-y-3">
                      <p className="text-xs text-slate-300">
                        Pay the mechanic in cash at delivery or workshop collection. Your mechanic will confirm receipt.
                      </p>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => submitClaim('CASH')}
                        className="w-full py-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500 hover:text-black font-black uppercase text-xs tracking-widest transition-all disabled:opacity-50"
                      >
                        {submitting ? 'Submitting...' : "I'll pay in cash"}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
};
