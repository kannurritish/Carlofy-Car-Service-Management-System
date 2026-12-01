import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  History,
  MapPin,
  Phone,
  ShieldAlert,
  UserPlus,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { validateUtr } from '../lib/paymentValidation';
import { AdminSosDashboardResponse, SosMechanicOption, SosRequestItem } from '../types';
import { LeafletSosMap } from './LeafletSosMap';
import { SosServiceIcon } from './SosServiceIcon';

interface AdminSosDispatchProps {
  onConvertedToServiceRequest?: () => void;
  onUpdated?: () => void;
  onGoToMechanics?: () => void;
}

const playAlertChime = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.08, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.25);
    });
  } catch {
    // Ignore browser autoplay restrictions
  }
};

export const AdminSosDispatch: React.FC<AdminSosDispatchProps> = ({
  onConvertedToServiceRequest,
  onUpdated,
  onGoToMechanics,
}) => {
  const [data, setData] = useState<AdminSosDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [filterMode, setFilterMode] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [selectedForAssign, setSelectedForAssign] = useState<SosRequestItem | null>(null);
  const [distanceSortedMechanics, setDistanceSortedMechanics] = useState<SosMechanicOption[]>([]);
  const [chosenMechanicId, setChosenMechanicId] = useState('');
  const [etaInput, setEtaInput] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);
  const [mapPreviewId, setMapPreviewId] = useState<number | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'error' | 'success' } | null>(null);
  const [overrideConfirm, setOverrideConfirm] = useState<SosMechanicOption | null>(null);
  const [confirmPayTarget, setConfirmPayTarget] = useState<SosRequestItem | null>(null);
  const [confirmMethod, setConfirmMethod] = useState('PHONEPE');
  const [confirmUtr, setConfirmUtr] = useState('');
  const [confirmUtrError, setConfirmUtrError] = useState<string | null>(null);

  const seenPendingIdsRef = useRef<Set<number>>(new Set());
  const firstLoadRef = useRef(true);

  // Auto-dismiss toast after 5s
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 5000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const fetchDispatch = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get<AdminSosDashboardResponse>('/admin/sos-requests');
      const incoming = res.data;
      setData(incoming);

      const pendingIds = (incoming.requests || [])
        .filter((r) => r.status === 'SOS_REQUESTED')
        .map((r) => r.id);

      if (!firstLoadRef.current) {
        const hasNewPending = pendingIds.some((id) => !seenPendingIdsRef.current.has(id));
        if (hasNewPending && soundEnabled) {
          playAlertChime();
        }
      }
      seenPendingIdsRef.current = new Set(pendingIds);
      firstLoadRef.current = false;
    } catch (err) {
      console.error('Failed to load SOS dispatch queue', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDispatch();
    const timer = setInterval(() => {
      fetchDispatch(true);
      onUpdated?.();
    }, 10000);
    return () => clearInterval(timer);
  }, [soundEnabled]);

  const openAssignModal = async (sos: SosRequestItem) => {
    setSelectedForAssign(sos);
    setChosenMechanicId(sos.assignedMechanicId ? String(sos.assignedMechanicId) : '');
    setEtaInput(sos.etaMinutes ? String(sos.etaMinutes) : '');
    setOverrideConfirm(null);
    // Always fetch fresh data when opening the modal — no stale cache
    try {
      const res = await api.get<AdminSosDashboardResponse>('/admin/sos-requests', {
        params: { referenceSosId: sos.id },
      });
      const list = res.data.availableMechanics || [];
      setDistanceSortedMechanics(list);
      // Auto-select the first selectable mechanic
      const firstSelectable = list.find((m) => m.selectable);
      if (!sos.assignedMechanicId && firstSelectable) {
        setChosenMechanicId(String(firstSelectable.id));
        if (firstSelectable.estimatedEtaMinutes) setEtaInput(String(firstSelectable.estimatedEtaMinutes));
      }
    } catch {
      // Fallback: never use stale cached data — show empty with error
      setDistanceSortedMechanics([]);
      setToastMsg({ text: 'Failed to load mechanics list. Close and retry.', type: 'error' });
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedForAssign || !chosenMechanicId) return;
    const etaNum = Number(etaInput);
    if (!etaInput || isNaN(etaNum) || etaNum < 1) {
      setToastMsg({ text: 'Please enter a valid ETA (minimum 1 minute).', type: 'error' });
      return;
    }

    // Check if the chosen mechanic is unavailable (admin override flow)
    const chosenMech = distanceSortedMechanics.find((m) => String(m.id) === chosenMechanicId);
    if (chosenMech && !chosenMech.availability && !overrideConfirm) {
      setOverrideConfirm(chosenMech);
      return;
    }

    setActionBusy(true);
    try {
      await api.patch(`/admin/sos-requests/${selectedForAssign.id}/assign`, {
        mechanicId: Number(chosenMechanicId),
        etaMinutes: etaNum,
        override: overrideConfirm ? true : undefined,
      });
      setSelectedForAssign(null);
      setOverrideConfirm(null);
      setToastMsg({ text: 'Mechanic dispatched successfully!', type: 'success' });
      await fetchDispatch(true);
      onUpdated?.();
    } catch (err: any) {
      setToastMsg({
        text: err.response?.data?.message || 'Failed to assign mechanic. Please try again.',
        type: 'error',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConvert = async (sos: SosRequestItem) => {
    if (!confirm(`Convert SOS #${sos.id} (${sos.sosServiceName}) into a standard garage Service Request?`)) {
      return;
    }
    setActionBusy(true);
    try {
      const res = await api.post(`/admin/sos-requests/${sos.id}/convert`);
      setToastMsg({ text: res.data?.message || 'Converted to standard service request.', type: 'success' });
      await fetchDispatch(true);
      onConvertedToServiceRequest?.();
      onUpdated?.();
    } catch (err: any) {
      setToastMsg({ text: err.response?.data?.message || 'Could not convert SOS request', type: 'error' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRequestPayment = async (sos: SosRequestItem) => {
    try {
      await api.post(`/admin/sos-requests/${sos.id}/request-payment`);
      await fetchDispatch(true);
      setToastMsg({ text: 'Payment requested & customer notified.', type: 'success' });
    } catch (err: any) {
      setToastMsg({ text: err.response?.data?.message || 'Failed to request SOS payment', type: 'error' });
    }
  };

  const handleConfirmPayment = (sos: SosRequestItem) => {
    const initialMethod = sos.paymentSummary?.method || 'PHONEPE';
    const initialUtr = sos.paymentSummary?.upiReference || '';
    setConfirmPayTarget(sos);
    setConfirmMethod(initialMethod);
    setConfirmUtr(initialUtr);
    setConfirmUtrError(null);
  };

  const handleConfirmPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmPayTarget) return;
    const utrErr = validateUtr(confirmMethod, confirmUtr);
    if (utrErr) {
      setConfirmUtrError(utrErr);
      return;
    }
    setConfirmUtrError(null);
    setActionBusy(true);
    try {
      await api.post(`/admin/sos-requests/${confirmPayTarget.id}/confirm-payment`, {
        method: confirmMethod,
        upiReference: confirmMethod !== 'CASH' ? confirmUtr.trim() : null,
      });
      setConfirmPayTarget(null);
      setConfirmUtr('');
      setConfirmUtrError(null);
      setToastMsg({ text: 'Payment confirmed and SOS closed!', type: 'success' });
      await fetchDispatch(true);
      onUpdated?.();
    } catch (err: any) {
      setToastMsg({ text: err.response?.data?.message || 'Failed to confirm SOS payment', type: 'error' });
    } finally {
      setActionBusy(false);
    }
  };

  const visibleRequests = useMemo(() => {
    const all = data?.requests || [];
    if (filterMode === 'ACTIVE') {
      return all.filter((r) => !['CLOSED', 'CANCELLED'].includes(r.status));
    }
    return all;
  }, [data, filterMode]);

  if (loading) {
    return (
      <div className="glass-card p-14 text-center text-xs font-black uppercase tracking-widest text-slate-400 animate-pulse">
        Loading SOS Dispatch Queue...
      </div>
    );
  }

  const unassignedCount = (data?.requests || []).filter((r) => r.status === 'SOS_REQUESTED').length;
  const overdueCount = (data?.requests || []).filter((r) => r.unassignedOverdue || r.unacceptedOverdue).length;

  return (
    <div className="space-y-8">
      {/* Header Bar */}
      <div className="glass-card p-6 md:p-8 border-rose-500/30 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-rose-500 text-white text-[10px] font-black uppercase tracking-widest">
              Live Emergency Queue
            </span>
            <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-black uppercase text-slate-300">
              Oldest First • Poll 10s
            </span>
            {unassignedCount > 0 && (
              <span className="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black uppercase animate-pulse">
                {unassignedCount} Unassigned
              </span>
            )}
            {overdueCount > 0 && (
              <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase">
                {overdueCount} SLA Overdue (&gt;{data?.unassignedAlertMinutes ?? 5}m)
              </span>
            )}
          </div>
          <h2 className="text-2xl font-black text-white italic uppercase tracking-tight mt-2">
            SOS Emergency Dispatch Console
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl overflow-hidden border border-white/10">
            {(['ACTIVE', 'ALL'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterMode(tab)}
                className={cn(
                  'px-4 py-2 text-[10px] font-black uppercase tracking-wider',
                  filterMode === tab ? 'bg-accent text-black' : 'bg-white/5 text-slate-400 hover:text-white'
                )}
              >
                {tab === 'ACTIVE' ? 'Open Queue' : 'All SOS'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className={cn(
              'px-4 py-2 rounded-xl border text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5',
              soundEnabled
                ? 'bg-accent/15 border-accent/35 text-accent'
                : 'bg-white/5 border-white/10 text-slate-400'
            )}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {soundEnabled ? 'Sound On' : 'Muted'}
          </button>
        </div>
      </div>

      {/* Queue List */}
      <div className="space-y-5">
        {visibleRequests.map((sos) => {
          const isOverdue = sos.unassignedOverdue || sos.unacceptedOverdue;
          const canAssign = ['SOS_REQUESTED', 'ASSIGNED', 'ACCEPTED'].includes(sos.status);
          const canConvert = !sos.convertedRequestId && !['CLOSED', 'CANCELLED'].includes(sos.status);
          const pStatus = sos.paymentSummary?.status || sos.paymentStatus || 'PENDING';

          return (
            <div
              key={sos.id}
              className={cn(
                'glass-card p-6 md:p-7 space-y-5 transition-all',
                isOverdue
                  ? 'border-rose-500 shadow-[0_0_25px_rgba(244,63,94,0.2)]'
                  : sos.status === 'SOS_REQUESTED'
                  ? 'border-rose-500/45'
                  : 'border-white/10'
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center shrink-0">
                    <SosServiceIcon iconUrl={sos.sosServiceIcon} name={sos.sosServiceName} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black uppercase">
                        SOS #{sos.id}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-black uppercase text-white">
                        {sos.status}
                      </span>
                      {sos.unassignedOverdue && (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase animate-pulse">
                          Unassigned &gt;{data?.unassignedAlertMinutes ?? 5}m
                        </span>
                      )}
                      {sos.unacceptedOverdue && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black uppercase animate-pulse">
                          Unaccepted &gt;{data?.unacceptedTimeoutMinutes ?? 5}m
                        </span>
                      )}
                      {sos.needsTowing && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase">
                          NEEDS_TOWING
                        </span>
                      )}
                      {sos.needsGarage && (
                        <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-black uppercase">
                          NEEDS_GARAGE
                        </span>
                      )}
                    </div>

                    <h3 className="text-xl font-black text-white italic uppercase mt-1.5">
                      {sos.sosServiceName} •{' '}
                      <span className="text-accent">₹{sos.basePrice.toLocaleString()}</span>
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      Customer: <strong>{sos.customerName}</strong> •{' '}
                      <a href={`tel:${sos.contactPhone}`} className="text-accent underline">
                        {sos.contactPhone}
                      </a>{' '}
                      • Callback: <strong>{sos.callbackPreference}</strong> • Waiting{' '}
                      <strong>{sos.minutesWaiting}m</strong>
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Vehicle: {sos.vehicleBrand} {sos.vehicleModel} ({sos.vehicleNumber})
                      {sos.assignedMechanicName && (
                        <span className="text-emerald-300 font-bold">
                          {' '}
                          • Assigned: {sos.assignedMechanicName}{' '}
                          {sos.etaMinutes ? `(ETA ~${sos.etaMinutes}m)` : ''}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Admin Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {canAssign && (
                    <button
                      type="button"
                      onClick={() => openAssignModal(sos)}
                      className="btn-primary px-4 py-2 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {sos.assignedMechanicId ? 'Reassign Mechanic' : 'Assign Mechanic'}
                    </button>
                  )}
                  {canConvert && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleConvert(sos)}
                      className="px-4 py-2 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 hover:bg-sky-500 hover:text-black text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" /> Convert to Service Request
                    </button>
                  )}
                  {sos.status === 'COMPLETED' && !sos.convertedRequestId && pStatus === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handleRequestPayment(sos)}
                      className="px-4 py-2 rounded-xl bg-accent/15 border border-accent/35 text-accent text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5"
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Request Payment
                    </button>
                  )}
                  {sos.status === 'COMPLETED' && !sos.convertedRequestId && ['REQUESTED', 'AWAITING_CONFIRMATION'].includes(pStatus) && (
                    <button
                      type="button"
                      onClick={() => handleConfirmPayment(sos)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-black text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Payment
                    </button>
                  )}
                </div>
              </div>

              {/* Location, Notes & Media */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 bg-white/[0.02] border border-white/10 rounded-2xl p-4 text-xs">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-rose-400" /> Location
                    </span>
                    <div className="flex items-center gap-3">
                      {sos.latitude != null && sos.longitude != null && (
                        <>
                          <button
                            type="button"
                            onClick={() => setMapPreviewId(mapPreviewId === sos.id ? null : sos.id)}
                            className="text-[10px] font-black text-sky-300 uppercase hover:underline"
                          >
                            {mapPreviewId === sos.id ? 'Hide Map' : 'Preview Pin'}
                          </button>
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${sos.latitude},${sos.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10px] font-black text-accent uppercase inline-flex items-center gap-1 hover:underline"
                          >
                            Open in Maps <ExternalLink className="w-3 h-3" />
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-slate-200">{sos.addressText}</p>
                  {sos.notes && (
                    <p className="text-slate-400">
                      <strong className="text-slate-200">Notes:</strong> {sos.notes}
                    </p>
                  )}
                  {sos.extraWorkCost != null && sos.extraWorkCost > 0 && (
                    <p className="text-amber-300 font-bold">
                      Extra work: {sos.extraWorkDescription} (+₹{sos.extraWorkCost.toLocaleString()}) •{' '}
                      {sos.extraWorkApproved ? 'Approved' : 'Pending Customer'}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  {sos.media && sos.media.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {sos.media.map((m) =>
                        m.type === 'VIDEO' ? (
                          <video
                            key={m.id}
                            src={m.fileUrl}
                            controls
                            className="w-24 h-20 object-cover rounded-xl border border-white/10 bg-black"
                          />
                        ) : (
                          <a key={m.id} href={m.fileUrl} target="_blank" rel="noreferrer">
                            <img
                              src={m.fileUrl}
                              alt="SOS media"
                              className="w-20 h-20 object-cover rounded-xl border border-white/10 hover:border-accent"
                            />
                          </a>
                        )
                      )}
                    </div>
                  ) : (
                    <p className="text-slate-500 italic">No photos or videos attached.</p>
                  )}
                </div>
              </div>

              {mapPreviewId === sos.id && sos.latitude != null && sos.longitude != null && (
                <LeafletSosMap
                  latitude={sos.latitude}
                  longitude={sos.longitude}
                  mechanicLat={sos.mechanicLatitude}
                  mechanicLng={sos.mechanicLongitude}
                  heightClass="h-52"
                />
              )}

              {/* History Toggle */}
              <div>
                <button
                  type="button"
                  onClick={() => setExpandedHistoryId(expandedHistoryId === sos.id ? null : sos.id)}
                  className="text-[10px] font-black text-slate-400 hover:text-accent uppercase tracking-widest inline-flex items-center gap-1.5"
                >
                  <History className="w-3.5 h-3.5" />
                  {expandedHistoryId === sos.id ? 'Hide Status History' : `Show Status History (${sos.history.length})`}
                </button>
                {expandedHistoryId === sos.id && (
                  <div className="mt-2.5 space-y-1.5">
                    {sos.history.map((h) => (
                      <div
                        key={h.id}
                        className="px-3.5 py-2 rounded-xl bg-white/[0.02] border border-white/5 text-xs flex justify-between gap-2"
                      >
                        <span className="text-slate-300">
                          <strong className="text-accent">{h.status}</strong> — {h.note}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono shrink-0">
                          {new Date(h.changedAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {visibleRequests.length === 0 && (
          <div className="glass-card p-14 text-center text-slate-500 text-xs font-black uppercase tracking-widest italic">
            No {filterMode === 'ACTIVE' ? 'open ' : ''}SOS emergency requests right now.
          </div>
        )}
      </div>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={cn(
            'fixed top-6 right-6 z-[200] max-w-sm px-5 py-3.5 rounded-2xl border shadow-2xl backdrop-blur-xl text-sm font-bold flex items-center gap-3 animate-in slide-in-from-right',
            toastMsg.type === 'error'
              ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
              : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
          )}
        >
          {toastMsg.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <span>{toastMsg.text}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="ml-auto text-xs font-black uppercase text-slate-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Override Confirmation Dialog */}
      {overrideConfirm && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/95 backdrop-blur-xl">
          <div className="glass-card w-full max-w-md p-7 space-y-5 border-amber-500/40">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white italic uppercase">Admin Override</h3>
                <p className="text-xs text-slate-400">Assign unavailable mechanic</p>
              </div>
            </div>
            <p className="text-sm text-slate-300">
              <strong className="text-amber-300">{overrideConfirm.name}</strong> is currently marked{' '}
              <strong className="text-rose-300">unavailable</strong>. Are you sure you want to override
              and dispatch them for this SOS emergency?
            </p>
            <p className="text-xs text-slate-500">
              This action will be recorded in the audit log.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setOverrideConfirm(null)}
                className="px-4 py-2.5 rounded-xl bg-white/5 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={(e) => handleAssignSubmit(e as any)}
                disabled={actionBusy}
                className="px-6 py-2.5 rounded-xl bg-amber-500 text-black text-xs font-black uppercase disabled:opacity-40"
              >
                {actionBusy ? 'Dispatching...' : 'Confirm Override & Dispatch'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign / Reassign Mechanic Modal */}
      {selectedForAssign && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
          <form
            onSubmit={handleAssignSubmit}
            className="glass-card w-full max-w-lg p-7 space-y-5 border-accent/30"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-accent uppercase tracking-widest">
                  SOS #{selectedForAssign.id} • {selectedForAssign.sosServiceName}
                </p>
                <h3 className="text-xl font-black text-white italic uppercase mt-1">
                  {selectedForAssign.assignedMechanicId ? 'Reassign Mechanic' : 'Assign Mechanic'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => { setSelectedForAssign(null); setOverrideConfirm(null); }}
                className="text-slate-400 hover:text-white text-xs font-black uppercase"
              >
                Close
              </button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {distanceSortedMechanics.map((m) => {
                const selected = chosenMechanicId === String(m.id);
                const isSelectable = m.selectable !== false;
                const isApprovedButUnavailable =
                  m.approvalStatus === 'APPROVED' && !m.availability;

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (!isSelectable && !isApprovedButUnavailable) return; // non-approved can't be selected at all
                      setChosenMechanicId(String(m.id));
                      if (m.estimatedEtaMinutes) setEtaInput(String(m.estimatedEtaMinutes));
                    }}
                    disabled={!isSelectable && !isApprovedButUnavailable}
                    className={cn(
                      'w-full p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all',
                      !isSelectable && !isApprovedButUnavailable
                        ? 'opacity-40 cursor-not-allowed bg-white/[0.02] border-white/5 text-slate-500'
                        : selected
                        ? 'bg-accent/15 border-accent text-white'
                        : !isSelectable && isApprovedButUnavailable
                        ? 'bg-amber-500/5 border-amber-500/20 text-slate-400 hover:border-amber-500/40'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-accent/40'
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-black italic uppercase truncate">{m.name}</p>
                        {m.reasonLabel && (
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0',
                              m.reasonLabel === 'UNAVAILABLE'
                                ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300'
                                : m.reasonLabel === 'SUSPENDED'
                                ? 'bg-rose-500/20 border border-rose-500/40 text-rose-300'
                                : 'bg-slate-500/20 border border-slate-500/40 text-slate-400'
                            )}
                          >
                            {m.reasonLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {m.specialization || 'General'} • {m.experienceYears ?? 0} yrs • {m.phone || 'No phone'}
                      </p>
                      {(m.openJobCount ?? 0) > 0 && (
                        <p className="text-[10px] text-amber-300 mt-0.5">
                          <Wrench className="w-3 h-3 inline mr-1" />
                          {m.openJobCount} open job{m.openJobCount !== 1 ? 's' : ''}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      {m.distanceKm != null ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-black">
                          {m.distanceKm} km away
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500 font-bold">GPS unknown</span>
                      )}
                      {m.estimatedEtaMinutes != null && (
                        <p className="text-[10px] text-accent font-black mt-1">~{m.estimatedEtaMinutes} min ETA</p>
                      )}
                    </div>
                  </button>
                );
              })}
              {distanceSortedMechanics.length === 0 && (
                <div className="text-xs text-rose-300 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                  <p>No mechanics found. Add or approve mechanics first.</p>
                  {onGoToMechanics && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedForAssign(null);
                        setOverrideConfirm(null);
                        onGoToMechanics();
                      }}
                      className="inline-flex items-center gap-1.5 text-accent font-black uppercase hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" /> Go to Mechanics
                    </button>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                Estimated Arrival (minutes) <span className="text-rose-400">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={480}
                step={1}
                value={etaInput}
                onChange={(e) => setEtaInput(e.target.value)}
                placeholder="e.g. 20"
                required
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm font-bold text-white"
              />
              {etaInput && (Number(etaInput) < 1 || isNaN(Number(etaInput))) && (
                <p className="text-[10px] text-rose-300 mt-1">ETA must be at least 1 minute.</p>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setSelectedForAssign(null); setOverrideConfirm(null); }}
                className="px-4 py-2.5 rounded-xl bg-white/5 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  actionBusy ||
                  !chosenMechanicId ||
                  !etaInput ||
                  isNaN(Number(etaInput)) ||
                  Number(etaInput) < 1
                }
                className="btn-primary px-6 py-2.5 text-xs font-black uppercase disabled:opacity-40"
              >
                {actionBusy ? 'Dispatching...' : 'Dispatch Mechanic'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Payment Modal */}
      {confirmPayTarget && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
          <form
            onSubmit={handleConfirmPaymentSubmit}
            className="glass-card w-full max-w-md p-6 space-y-4 border-emerald-500/35"
          >
            <h3 className="text-lg font-black text-white uppercase italic">
              Confirm Payment • SOS #{confirmPayTarget.id}
            </h3>
            <p className="text-xs text-slate-300">
              Verify UPI alert or Cash received for{' '}
              <strong className="text-accent">
                ₹{(confirmPayTarget.finalAmount ?? confirmPayTarget.basePrice).toLocaleString()}
              </strong>
              . Confirming closes this SOS case.
            </p>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Payment Method</label>
              <select
                value={confirmMethod}
                onChange={(e) => {
                  const next = e.target.value;
                  setConfirmMethod(next);
                  setConfirmUtrError(next === 'CASH' ? null : validateUtr(next, confirmUtr));
                }}
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
              >
                <option value="PHONEPE">PhonePe</option>
                <option value="PAYTM">Paytm</option>
                <option value="GPAY">Google Pay</option>
                <option value="BHIM">BHIM UPI</option>
                <option value="OTHER_UPI">Other UPI</option>
                <option value="CASH">Cash</option>
              </select>
            </div>
            {confirmMethod !== 'CASH' && (
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">
                  UPI Reference / UTR <span className="text-rose-400">*</span>
                </label>
                <input
                  value={confirmUtr}
                  onChange={(e) => {
                    const val = e.target.value;
                    setConfirmUtr(val);
                    setConfirmUtrError(validateUtr(confirmMethod, val));
                  }}
                  placeholder="Enter 12-digit UTR"
                  className={cn(
                    'input-field py-2.5 text-xs font-mono',
                    confirmUtrError && 'border-rose-500/70 focus:border-rose-500'
                  )}
                />
                {confirmUtrError && (
                  <p className="text-xs text-rose-400 font-bold">{confirmUtrError}</p>
                )}
              </div>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setConfirmPayTarget(null);
                  setConfirmUtrError(null);
                }}
                className="px-4 py-2 rounded-xl bg-white/5 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy || Boolean(validateUtr(confirmMethod, confirmUtr))}
                className="px-5 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black uppercase disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {actionBusy ? 'Confirming...' : 'Confirm & Close SOS'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
