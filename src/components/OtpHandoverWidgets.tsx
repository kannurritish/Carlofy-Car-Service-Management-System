import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Copy,
  Check,
  RefreshCw,
  Clock,
  Phone,
  User as UserIcon,
  Lock,
  AlertCircle
} from 'lucide-react';
import { CustomerOtpDetails, ServiceRequest } from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

const PICKUP_TIMELINE_STEPS = [
  { key: 'PICKUP_SCHEDULED', label: 'Pickup scheduled' },
  { key: 'PICKED_UP', label: 'Picked up' },
  { key: 'IN_SERVICE', label: 'In service' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
] as const;

export const getPickupTimelineIndex = (status: string): number => {
  switch (status) {
    case 'PICKUP_SCHEDULED':
    case 'ON_THE_WAY_PICKUP':
    case 'ARRIVED_PICKUP':
    case 'VIDEO_PENDING_VERIFICATION':
    case 'VIDEO_VERIFIED':
    case 'DISPUTED':
      return 0;
    case 'PICKED_UP':
      return 1;
    case 'INSPECTION':
    case 'ESTIMATE_SENT':
    case 'ESTIMATE_APPROVED':
    case 'ESTIMATE_REJECTED':
    case 'IN_PROGRESS':
    case 'COMPLETED':
      return 2;
    case 'OUT_FOR_DELIVERY':
    case 'ON_THE_WAY_DELIVERY':
    case 'ARRIVED_DELIVERY':
      return 3;
    case 'DELIVERED':
    case 'CLOSED':
      return 4;
    default:
      return -1;
  }
};

export const PickupDeliveryTimeline: React.FC<{ status: string }> = ({ status }) => {
  const activeIdx = getPickupTimelineIndex(status);

  return (
    <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10">
      <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3">
        Doorstep Pickup & Delivery Progress
      </p>
      <div className="grid grid-cols-5 gap-2">
        {PICKUP_TIMELINE_STEPS.map((step, idx) => {
          const done = activeIdx >= idx;
          const current = activeIdx === idx;
          return (
            <div key={step.key} className="flex flex-col items-center text-center gap-1.5">
              <div
                className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black border',
                  current
                    ? 'bg-accent text-black border-accent shadow-[0_0_16px_rgba(217,255,63,0.45)]'
                    : done
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-white/5 text-slate-600 border-white/10'
                )}
              >
                {idx + 1}
              </div>
              <span
                className={cn(
                  'text-[9px] font-black uppercase tracking-wider leading-tight',
                  done ? 'text-white' : 'text-slate-600'
                )}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CustomerOtpCard: React.FC<{
  request: ServiceRequest;
  onUpdated?: () => void;
}> = ({ request, onUpdated }) => {
  const [otpData, setOtpData] = useState<CustomerOtpDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [copied, setCopied] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const shouldFetch =
    Boolean(request.pickupRequired || request.dropoffType === 'PICKUP_DELIVERY') &&
    ['VIDEO_VERIFIED', 'PICKED_UP', 'DELIVERED'].includes(request.status);

  const loadOtp = async () => {
    if (!shouldFetch) return;
    setLoading(true);
    setErrMsg('');
    try {
      const res = await api.get(`/customer/requests/${request.id}/otp`);
      setOtpData(res.data);
      setCooldown(res.data?.resendCooldownSeconds || 0);
    } catch (err: any) {
      setErrMsg(err.response?.data?.message || 'Unable to load OTP details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOtp();
  }, [request.id, request.status, request.otpSummary?.status, request.otpSummary?.attempts]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  if (!shouldFetch) return null;

  const isActiveHandover = request.status === 'VIDEO_VERIFIED';

  if (!otpData && loading) {
    return (
      <div className="p-4 rounded-2xl bg-accent/[0.04] border border-accent/20 text-xs text-slate-400">
        Loading handover verification code...
      </div>
    );
  }

  if (!otpData || otpData.status === 'NONE') return null;

  const handleCopy = () => {
    if (!otpData.otp) return;
    navigator.clipboard?.writeText(otpData.otp);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleResend = async () => {
    setResending(true);
    setErrMsg('');
    try {
      const res = await api.post(`/customer/requests/${request.id}/resend-otp`);
      setOtpData(res.data);
      setCooldown(res.data?.resendCooldownSeconds || 60);
      onUpdated?.();
    } catch (err: any) {
      setErrMsg(err.response?.data?.message || 'Failed to resend OTP');
    } finally {
      setResending(false);
    }
  };

  const label = otpData.type === 'DELIVERY' ? 'Delivery OTP' : 'Pickup OTP';

  return (
    <div
      className={cn(
        'p-5 rounded-2xl border space-y-3',
        otpData.status === 'LOCKED'
          ? 'bg-rose-500/10 border-rose-500/30'
          : otpData.status === 'VERIFIED'
          ? 'bg-emerald-500/10 border-emerald-500/30'
          : 'bg-accent/[0.08] border-accent/40 shadow-[0_0_24px_rgba(217,255,63,0.12)]'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className={cn(
              'w-4 h-4',
              otpData.status === 'LOCKED'
                ? 'text-rose-400'
                : otpData.status === 'VERIFIED'
                ? 'text-emerald-400'
                : 'text-accent'
            )}
          />
          <span className="text-xs font-black uppercase italic text-white">{label}</span>
          <span
            className={cn(
              'px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest',
              otpData.status === 'PENDING'
                ? 'bg-accent text-black'
                : otpData.status === 'VERIFIED'
                ? 'bg-emerald-500/20 text-emerald-300'
                : otpData.status === 'LOCKED'
                ? 'bg-rose-500/20 text-rose-300'
                : 'bg-amber-500/20 text-amber-300'
            )}
          >
            {otpData.status}
          </span>
        </div>

        {otpData.expiresAt && otpData.status === 'PENDING' && (
          <span className="text-[10px] font-mono text-slate-300 flex items-center gap-1">
            <Clock className="w-3 h-3 text-accent" />
            Expires {new Date(otpData.expiresAt).toLocaleString()}
          </span>
        )}
      </div>

      {otpData.status === 'PENDING' && otpData.otp && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-black/50 border border-accent/25">
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
              Share this 6-digit code with your mechanic
            </p>
            <p className="text-2xl md:text-3xl font-black text-accent tracking-[0.28em] font-mono mt-0.5">
              {otpData.otp}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            {isActiveHandover && (
              <button
                type="button"
                disabled={resending || cooldown > 0}
                onClick={handleResend}
                className="px-3.5 py-2 rounded-xl bg-accent/15 border border-accent/30 text-accent text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', resending && 'animate-spin')} />
                {cooldown > 0 ? `Resend (${cooldown}s)` : resending ? 'Sending...' : 'Resend OTP'}
              </button>
            )}
          </div>
        </div>
      )}

      {otpData.status === 'LOCKED' && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-200">
          <Lock className="w-4 h-4 shrink-0 text-rose-400" />
          <span>
            Verification locked after 5 incorrect attempts. Coordinator will regenerate a fresh OTP.
          </span>
        </div>
      )}

      {otpData.status === 'EXPIRED' && isActiveHandover && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
          <span>This OTP has expired. Request a new code now.</span>
          <button
            type="button"
            disabled={resending || cooldown > 0}
            onClick={handleResend}
            className="px-3.5 py-1.5 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-widest"
          >
            {cooldown > 0 ? `Wait ${cooldown}s` : 'Send New OTP'}
          </button>
        </div>
      )}

      {(otpData.mechanicName || otpData.pickupWindow) && (
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300 pt-1">
          {otpData.mechanicName && (
            <span className="flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-accent" />
              <strong>{otpData.mechanicName}</strong>
            </span>
          )}
          {otpData.mechanicPhone && (
            <span className="flex items-center gap-1.5 font-mono">
              <Phone className="w-3.5 h-3.5 text-emerald-400" />
              {otpData.mechanicPhone}
            </span>
          )}
          {otpData.pickupWindow && (
            <span className="text-slate-400 font-mono">Window: {otpData.pickupWindow}</span>
          )}
        </div>
      )}

      {errMsg && (
        <p className="text-xs text-rose-400 font-bold flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5" /> {errMsg}
        </p>
      )}
    </div>
  );
};

interface SixDigitOtpInputProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}

export const SixDigitOtpInput: React.FC<SixDigitOtpInputProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const setDigit = (index: number, char: string) => {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const nextArr = [...digits];
      nextArr[index] = '';
      onChange(nextArr.join(''));
      return;
    }
    if (clean.length > 1) {
      const sliced = clean.slice(0, 6);
      onChange(sliced);
      const focusIdx = Math.min(5, sliced.length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }
    const nextArr = [...digits];
    nextArr[index] = clean;
    onChange(nextArr.join(''));
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {digits.map((d, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          maxLength={6}
          disabled={disabled}
          value={d}
          onChange={(e) => setDigit(idx, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
              inputRefs.current[idx - 1]?.focus();
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            if (pasted) {
              onChange(pasted);
              inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
            }
          }}
          className="w-11 h-13 sm:w-12 sm:h-14 text-center text-xl font-black font-mono text-accent bg-black/60 border border-white/15 focus:border-accent rounded-xl outline-none transition-all disabled:opacity-50"
        />
      ))}
    </div>
  );
};
