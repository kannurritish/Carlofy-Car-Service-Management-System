import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  History,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Address, RescheduleOptions, RescheduleResponse, ServiceSlot } from '../types';
import { AddressFormModal, formatAddressText } from './AddressFormModal';

interface RescheduleModalProps {
  requestId: number;
  serviceLabel?: string;
  vehicleLabel?: string;
  defaultContactName?: string;
  defaultContactPhone?: string;
  onClose: () => void;
  onRescheduled: (res: RescheduleResponse) => void;
}

const toIsoDate = (raw: unknown): string => {
  if (!raw) return '';
  if (Array.isArray(raw) && raw.length >= 3) {
    const [y, m, d] = raw;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const s = String(raw).trim();
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : s;
};

export const RescheduleModal: React.FC<RescheduleModalProps> = ({
  requestId,
  serviceLabel,
  vehicleLabel,
  defaultContactName,
  defaultContactPhone,
  onClose,
  onRescheduled,
}) => {
  const [options, setOptions] = useState<RescheduleOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [error, setError] = useState('');
  const [toastError, setToastError] = useState('');

  const [selectedDate, setSelectedDate] = useState('');
  const [slots, setSlots] = useState<ServiceSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [reason, setReason] = useState('');

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [pickupAddressId, setPickupAddressId] = useState<string>('');
  const [deliveryAddressId, setDeliveryAddressId] = useState<string>('');
  const [sameDelivery, setSameDelivery] = useState(true);
  const [showAddAddressFor, setShowAddAddressFor] = useState<'pickup' | 'delivery' | null>(null);

  const [confirmStep, setConfirmStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!toastError) return;
    const t = setTimeout(() => setToastError(''), 5500);
    return () => clearTimeout(t);
  }, [toastError]);

  const fetchSlotsForDate = async (rawDate: string) => {
    const isoDate = toIsoDate(rawDate);
    if (!isoDate) {
      setSlots([]);
      return;
    }
    setSlotsLoading(true);
    setSlotsError('');
    try {
      const res = await api.get<ServiceSlot[] | { date: string; slots: ServiceSlot[] }>('/slots', {
        params: { date: isoDate },
      });
      const list = Array.isArray(res.data) ? res.data : res.data?.slots || [];
      setSlots(list);
    } catch (err: any) {
      setSlotsError(err.response?.data?.message || 'Failed to load time slots for the selected date.');
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  };

  const loadInitial = async () => {
    setLoading(true);
    setError('');
    setSlotsError('');
    try {
      const [optRes, addrRes] = await Promise.all([
        api.get<RescheduleOptions>(`/customer/requests/${requestId}/reschedule-options`),
        api.get<Address[]>('/addresses').catch(() => ({ data: [] as Address[] })),
      ]);
      const opt = optRes.data;
      setOptions(opt);

      const initialDate = toIsoDate(
        opt.selectedDate || opt.currentSlotDate || opt.bookingConfig?.minDate || ''
      );
      setSelectedDate(initialDate);

      const addrList = Array.isArray(addrRes.data) ? addrRes.data : [];
      setAddresses(addrList);

      const pId = opt.currentPickupAddressId ? String(opt.currentPickupAddressId) : '';
      const dId = opt.currentDeliveryAddressId ? String(opt.currentDeliveryAddressId) : pId;
      setPickupAddressId(pId || (addrList[0]?.id ? String(addrList[0].id) : ''));
      setDeliveryAddressId(dId || pId || (addrList[0]?.id ? String(addrList[0].id) : ''));
      setSameDelivery(!dId || dId === pId);

      if (initialDate) {
        await fetchSlotsForDate(initialDate);
      } else {
        setSlots(opt.slots || []);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not load reschedule options for this booking.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, [requestId]);

  const handleDateChange = async (nextDate: string) => {
    const isoDate = toIsoDate(nextDate);
    setSelectedDate(isoDate);
    setSelectedSlotId(null);
    setConfirmStep(false);
    setError('');
    await fetchSlotsForDate(isoDate);
  };

  const dateBlockReason = useMemo(() => {
    if (!options?.bookingConfig || !selectedDate) return '';
    const d = new Date(selectedDate + 'T00:00:00');
    if (options.bookingConfig.blockSundays && d.getDay() === 0) {
      return 'Workshop is closed on Sundays. Please pick another date.';
    }
    if (options.bookingConfig.blockedDates?.includes(selectedDate)) {
      return 'Selected date is blocked (holiday/unavailable). Please pick another date.';
    }
    return '';
  }, [options, selectedDate]);

  const selectedSlot = useMemo(
    () => slots.find(s => s.id === selectedSlotId) || null,
    [slots, selectedSlotId]
  );

  const isSameAsCurrent = useMemo(() => {
    if (!options || !selectedSlot) return false;
    const sameSchedule =
      selectedDate === options.currentSlotDate && selectedSlot.id === options.currentSlotId;
    if (!options.pickupRequired) return sameSchedule;
    const effectiveDeliveryId = sameDelivery ? pickupAddressId : deliveryAddressId;
    const samePickup =
      !pickupAddressId || String(options.currentPickupAddressId || '') === pickupAddressId;
    const sameDel =
      !effectiveDeliveryId || String(options.currentDeliveryAddressId || '') === effectiveDeliveryId;
    return sameSchedule && samePickup && sameDel;
  }, [options, selectedDate, selectedSlot, pickupAddressId, deliveryAddressId, sameDelivery]);

  const canProceedToConfirm = Boolean(
    options?.allowed &&
      selectedDate &&
      !dateBlockReason &&
      selectedSlot &&
      selectedSlot.available &&
      !isSameAsCurrent &&
      (!options.pickupRequired || (pickupAddressId && (sameDelivery || deliveryAddressId)))
  );

  const handleConfirmReschedule = async () => {
    if (!options || !selectedSlot) return;
    setSubmitting(true);
    setError('');
    try {
      const effectiveDelivery = sameDelivery ? pickupAddressId : deliveryAddressId;
      const res = await api.post<RescheduleResponse>(`/customer/requests/${requestId}/reschedule`, {
        slotDate: selectedDate,
        slotId: selectedSlot.id,
        pickupAddressId: options.pickupRequired && pickupAddressId ? Number(pickupAddressId) : null,
        deliveryAddressId:
          options.pickupRequired && effectiveDelivery ? Number(effectiveDelivery) : null,
        reason: reason.trim() || null,
      });
      onRescheduled(res.data);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        'Failed to reschedule. The chosen slot may have just filled up—please pick another slot.';
      setError(msg);
      setToastError(msg);
      setConfirmStep(false);
      // Refresh slot capacity immediately after a concurrency/capacity error
      if (selectedDate) {
        fetchSlotsForDate(selectedDate);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 md:p-6 bg-black/90 backdrop-blur-xl overflow-y-auto">
      {toastError && (
        <div className="fixed top-6 right-6 z-[200] max-w-sm px-5 py-3.5 rounded-2xl border border-rose-500/50 bg-rose-500/20 text-rose-200 shadow-2xl backdrop-blur-xl text-xs font-bold flex items-center gap-3">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{toastError}</span>
          <button
            type="button"
            onClick={() => setToastError('')}
            className="ml-auto text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 14 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 14 }}
        className="glass-card w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border-accent/25 my-auto"
      >
        {/* Header */}
        <div className="p-6 border-b border-white/10 flex items-center justify-between gap-4 bg-[#08090c]/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center">
              <CalendarClock className="w-5 h-5 text-accent" />
            </div>
            <div>
              <p className="text-[10px] font-black text-accent uppercase tracking-[0.25em]">
                Booking SR-{requestId}
                {vehicleLabel ? ` • ${vehicleLabel}` : ''}
              </p>
              <h2 className="text-lg md:text-2xl font-black text-white italic uppercase tracking-tight">
                Reschedule Service
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-16 text-center text-xs font-black uppercase tracking-widest text-slate-400 animate-pulse">
              Checking reschedule eligibility & slot availability...
            </div>
          ) : !options ? (
            <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error || 'Unable to load reschedule details.'}
            </div>
          ) : (
            <>
              {/* Current schedule summary */}
              <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Current Schedule {serviceLabel ? `• ${serviceLabel}` : ''}
                  </p>
                  <p className="text-base font-black text-white italic mt-1 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-accent" />
                    {options.currentSlotDate} •{' '}
                    <span className="text-accent">{options.currentSlotLabel}</span>
                  </p>
                </div>
                <div className="text-right">
                  <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-black uppercase tracking-widest text-slate-300">
                    Reschedules Used: {options.rescheduleCount} / {options.maxReschedules}
                  </span>
                </div>
              </div>

              {/* Package lock notice */}
              <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 text-[11px] font-medium text-slate-400 flex items-center gap-2.5">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                Packages cannot be edited during reschedule. Use &quot;Book again&quot; after completion if you want different packages.
              </div>

              {!options.allowed && (
                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="uppercase tracking-wider font-black">Reschedule Unavailable</p>
                    <p className="text-rose-200/80 font-medium mt-1">
                      {options.blockedReason || 'This booking is no longer eligible for rescheduling.'}
                    </p>
                  </div>
                </div>
              )}

              {options.allowed && options.mechanicAssigned && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-black uppercase tracking-wider text-amber-300">
                      Mechanic Re-acceptance Required
                    </p>
                    <p className="text-amber-100/80 mt-0.5">
                      {options.assignedMechanicName
                        ? `${options.assignedMechanicName} is currently assigned. `
                        : 'A mechanic is currently assigned. '}
                      Rescheduling will invalidate any active pickup OTP and ask the mechanic to re-accept the new time (or return the job to dispatch if they decline).
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-3">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {options.allowed && !confirmStep && (
                <div className="space-y-6">
                  {/* New Date Picker */}
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-2">
                      Select New Date
                    </label>
                    <input
                      type="date"
                      value={selectedDate}
                      min={options.bookingConfig?.minDate}
                      max={options.bookingConfig?.maxDate}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="w-full sm:w-72 bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-accent/50"
                    />
                    {dateBlockReason && (
                      <p className="text-xs text-rose-400 font-bold mt-2">{dateBlockReason}</p>
                    )}
                  </div>

                  {/* 5 Service Slots */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                        Select Time Slot {options.pickupRequired ? '& Pickup Window' : ''}
                      </label>
                      {slotsLoading && (
                        <span className="text-[10px] font-black text-accent uppercase tracking-widest animate-pulse">
                          Refreshing...
                        </span>
                      )}
                    </div>
                    {slotsLoading ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <div
                            key={i}
                            className="h-24 rounded-2xl border border-white/10 bg-white/[0.03] animate-pulse"
                          />
                        ))}
                      </div>
                    ) : slotsError ? (
                      <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-xs text-rose-200 font-bold">
                          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>{slotsError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => fetchSlotsForDate(selectedDate)}
                          className="px-4 py-2 rounded-xl bg-rose-500 text-white text-[10px] font-black uppercase inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Retry
                        </button>
                      </div>
                    ) : slots.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 text-center space-y-2">
                        <p className="text-xs font-bold text-slate-300">
                          No time slots available for {selectedDate || 'this date'}.
                        </p>
                        <button
                          type="button"
                          onClick={() => fetchSlotsForDate(selectedDate)}
                          className="px-4 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black uppercase text-accent inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh Slots
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {slots.map((slot) => {
                          const isCurrentSlot =
                            toIsoDate(selectedDate) === toIsoDate(options.currentSlotDate) &&
                            slot.id === options.currentSlotId;
                          const disabled = !slot.available || Boolean(dateBlockReason) || isCurrentSlot;
                          const isSelected = selectedSlotId === slot.id;
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => setSelectedSlotId(slot.id)}
                              className={cn(
                                'p-4 rounded-2xl border text-left transition-all relative',
                                disabled
                                  ? 'bg-white/[0.02] border-white/5 text-slate-600 cursor-not-allowed opacity-60'
                                  : isSelected
                                  ? 'bg-accent/15 border-accent text-white shadow-[0_0_20px_rgba(217,255,63,0.12)]'
                                  : 'bg-white/[0.03] border-white/10 text-slate-200 hover:border-accent/40'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <Clock className={cn('w-4 h-4', isSelected ? 'text-accent' : 'text-slate-400')} />
                                {isCurrentSlot && (
                                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[8px] font-black uppercase tracking-widest text-slate-300">
                                    Current
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-black italic uppercase tracking-tight mt-2">
                                {slot.label}
                              </p>
                              <p className="text-[10px] font-bold mt-1">
                                {isCurrentSlot ? (
                                  <span className="text-slate-400">Current booking slot</span>
                                ) : slot.available ? (
                                  <span className="text-emerald-400">
                                    {slot.remaining} spots left
                                  </span>
                                ) : (
                                  <span className="text-rose-400">
                                    {slot.blockedReason || (slot.past ? 'Already started' : 'Full')}
                                  </span>
                                )}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Pickup & Delivery Addresses when pickup is active */}
                  {options.pickupRequired && (
                    <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Truck className="w-4 h-4 text-accent" />
                          <p className="text-[11px] font-black text-white uppercase tracking-wider">
                            Pickup &amp; Delivery Addresses
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAddAddressFor('pickup')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent/15 border border-accent/30 text-accent text-[10px] font-black uppercase tracking-wider hover:bg-accent hover:text-black transition-all"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Address
                        </button>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1.5">
                          Pickup Address
                        </label>
                        <select
                          value={pickupAddressId}
                          onChange={(e) => {
                            setPickupAddressId(e.target.value);
                            if (sameDelivery) setDeliveryAddressId(e.target.value);
                          }}
                          className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-xs font-bold text-white outline-none focus:ring-2 focus:ring-accent/50"
                        >
                          {addresses.map(a => (
                            <option key={a.id} value={String(a.id)} className="bg-[#0f131b]">
                              {a.label} — {formatAddressText(a)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <label className="flex items-center gap-2.5 text-xs font-bold text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sameDelivery}
                          onChange={(e) => {
                            setSameDelivery(e.target.checked);
                            if (e.target.checked) setDeliveryAddressId(pickupAddressId);
                          }}
                          className="accent-[#d9ff3f] w-4 h-4"
                        />
                        Deliver back to the same address
                      </label>

                      {!sameDelivery && (
                        <div>
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1.5">
                            Delivery Address
                          </label>
                          <select
                            value={deliveryAddressId}
                            onChange={(e) => setDeliveryAddressId(e.target.value)}
                            className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-xs font-bold text-white outline-none focus:ring-2 focus:ring-accent/50"
                          >
                            {addresses.map(a => (
                              <option key={a.id} value={String(a.id)} className="bg-[#0f131b]">
                                {a.label} — {formatAddressText(a)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Optional Reason */}
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-2">
                      Reason (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g., Work meeting overlap, away from home during morning slot"
                      className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-xs font-medium text-white placeholder:text-slate-600 outline-none focus:ring-2 focus:ring-accent/50"
                    />
                  </div>
                </div>
              )}

              {/* Confirmation Step */}
              {options.allowed && confirmStep && selectedSlot && (
                <div className="p-6 rounded-2xl bg-accent/[0.06] border border-accent/35 space-y-4">
                  <p className="text-xs font-black text-accent uppercase tracking-[0.2em]">
                    Confirm New Schedule
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 rounded-xl bg-black/40 border border-white/10">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                        Previous Slot
                      </p>
                      <p className="font-bold text-slate-300 mt-1 line-through">
                        {options.currentSlotDate} • {options.currentSlotLabel}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-accent/15 border border-accent/40">
                      <p className="text-[10px] font-black text-accent uppercase tracking-widest">
                        New Slot
                      </p>
                      <p className="font-black text-white mt-1">
                        {selectedDate} • {selectedSlot.label}
                      </p>
                    </div>
                  </div>
                  {options.pickupRequired && (
                    <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-2 text-xs text-slate-300">
                      <p className="text-[10px] font-black text-accent uppercase tracking-widest flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5" /> Pickup &amp; Delivery Window &amp; Addresses
                      </p>
                      <p>
                        Time Window: <strong className="text-white">{selectedDate} • {selectedSlot.label}</strong>
                      </p>
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                        <span>
                          Pickup:{' '}
                          <strong className="text-white">
                            {(() => {
                              const addr = addresses.find(a => String(a.id) === pickupAddressId);
                              return addr ? `${addr.label} — ${formatAddressText(addr)}` : options.currentPickupAddressSnapshot || 'Selected address';
                            })()}
                          </strong>
                          <br />
                          Delivery:{' '}
                          <strong className="text-white">
                            {sameDelivery
                              ? 'Same as pickup address'
                              : (() => {
                                  const dAddr = addresses.find(a => String(a.id) === deliveryAddressId);
                                  return dAddr ? `${dAddr.label} — ${formatAddressText(dAddr)}` : options.currentDeliveryAddressSnapshot || 'Selected address';
                                })()}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                  {reason.trim() && (
                    <p className="text-xs text-slate-400">
                      Reason: <span className="text-slate-200">{reason.trim()}</span>
                    </p>
                  )}
                </div>
              )}

              {/* Earlier Reschedule History */}
              {options.history && options.history.length > 0 && (
                <div className="pt-2 space-y-2.5">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-accent" /> Earlier Schedule Changes
                  </p>
                  <div className="space-y-2">
                    {options.history.map((h) => (
                      <div
                        key={h.id}
                        className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="text-slate-400">
                            {h.oldDate} ({h.oldSlotLabel || 'Previous'})
                          </span>{' '}
                          <span className="text-accent font-black mx-1">→</span>{' '}
                          <span className="text-white font-bold">
                            {h.newDate} ({h.newSlotLabel || 'New'})
                          </span>
                          {h.reason && (
                            <p className="text-[11px] text-slate-500 mt-0.5">Reason: {h.reason}</p>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {new Date(h.rescheduledAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        {options && (
          <div className="p-5 border-t border-white/10 bg-[#08090c]/80 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={confirmStep ? () => setConfirmStep(false) : onClose}
              className="px-5 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-black uppercase tracking-widest text-slate-300 hover:text-white transition-all"
            >
              {confirmStep ? 'Edit Selection' : 'Close'}
            </button>

            {options.allowed && !confirmStep && (
              <div className="flex items-center gap-3">
                {!canProceedToConfirm && (
                  <span className="text-[11px] font-bold text-slate-400">
                    Select a time slot to continue
                  </span>
                )}
                <button
                  type="button"
                  disabled={!canProceedToConfirm}
                  onClick={() => setConfirmStep(true)}
                  className="btn-primary px-6 py-3 text-xs font-black uppercase tracking-widest disabled:opacity-40"
                >
                  Review &amp; Confirm
                </button>
              </div>
            )}

            {options.allowed && confirmStep && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmReschedule}
                className="btn-primary px-7 py-3 text-xs font-black uppercase tracking-widest inline-flex items-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Rescheduling...' : 'Confirm Reschedule'}
              </button>
            )}
          </div>
        )}
      </motion.div>

      {showAddAddressFor && (
        <AddressFormModal
          defaultContactName={defaultContactName}
          defaultContactPhone={defaultContactPhone}
          onClose={() => setShowAddAddressFor(null)}
          onSaved={(saved) => {
            setAddresses(prev => [...prev, saved]);
            const idStr = String(saved.id);
            if (showAddAddressFor === 'pickup') {
              setPickupAddressId(idStr);
              if (sameDelivery) setDeliveryAddressId(idStr);
            } else {
              setDeliveryAddressId(idStr);
            }
            setShowAddAddressFor(null);
          }}
        />
      )}
    </div>
  );
};
