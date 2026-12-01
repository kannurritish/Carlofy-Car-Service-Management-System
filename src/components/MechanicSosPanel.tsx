import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  Crosshair,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  Plus,
  ShieldAlert,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { validateUtr } from '../lib/paymentValidation';
import { SosRequestItem } from '../types';
import { LeafletSosMap } from './LeafletSosMap';
import { SosServiceIcon } from './SosServiceIcon';

interface MechanicSosPanelProps {
  availability: boolean;
  onToggleAvailability: () => void;
  onSosCountChange?: (activeCount: number) => void;
}

export const MechanicSosPanel: React.FC<MechanicSosPanelProps> = ({
  availability,
  onToggleAvailability,
  onSosCountChange,
}) => {
  const [sosJobs, setSosJobs] = useState<SosRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [declineTarget, setDeclineTarget] = useState<SosRequestItem | null>(null);
  const [declineReason, setDeclineReason] = useState('');

  const [extraTarget, setExtraTarget] = useState<SosRequestItem | null>(null);
  const [extraDesc, setExtraDesc] = useState('');
  const [extraCost, setExtraCost] = useState('');

  const [confirmPayTarget, setConfirmPayTarget] = useState<SosRequestItem | null>(null);
  const [confirmMethod, setConfirmMethod] = useState('CASH');
  const [confirmUtr, setConfirmUtr] = useState('');
  const [confirmUtrError, setConfirmUtrError] = useState<string | null>(null);

  const [sharingGps, setSharingGps] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadJobs = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get<SosRequestItem[]>('/mechanic/sos-requests');
      const list = res.data || [];
      setSosJobs(list);
      onSosCountChange?.(list.filter((j) => !['CLOSED', 'CANCELLED'].includes(j.status)).length);
    } catch (err: any) {
      if (!silent) setError(err.response?.data?.message || 'Failed to load SOS jobs.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
    const timer = setInterval(() => loadJobs(true), 10000);
    return () => clearInterval(timer);
  }, []);

  const handleShareLocation = () => {
    setError('');
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setSharingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api.patch('/mechanic/location', {
            availability,
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
          });
          setNotice('Your live location has been shared with dispatch & active SOS customers.');
          await loadJobs(true);
        } catch (err: any) {
          setError(err.response?.data?.message || 'Failed to update location.');
        } finally {
          setSharingGps(false);
        }
      },
      () => {
        setSharingGps(false);
        setError('Unable to read GPS location. Allow browser location access.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleAccept = async (job: SosRequestItem) => {
    setBusyId(job.id);
    setError('');
    try {
      await api.patch(`/mechanic/sos-requests/${job.id}/accept`, {});
      setNotice(`Accepted SOS #${job.id}.`);
      await loadJobs(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not accept SOS job.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeclineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declineTarget || !declineReason.trim()) return;
    setBusyId(declineTarget.id);
    setError('');
    try {
      await api.patch(`/mechanic/sos-requests/${declineTarget.id}/decline`, {
        reason: declineReason.trim(),
      });
      setDeclineTarget(null);
      setDeclineReason('');
      setNotice('SOS job declined and returned to dispatch.');
      await loadJobs(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not decline SOS job.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusOrFlag = async (
    job: SosRequestItem,
    payload: { status?: string; needsTowing?: boolean; needsGarage?: boolean; note?: string }
  ) => {
    setBusyId(job.id);
    setError('');
    try {
      await api.patch(`/mechanic/sos-requests/${job.id}/status`, payload);
      setNotice(`Updated SOS #${job.id}.`);
      await loadJobs(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not update SOS status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadEvidence = async (jobId: number, files: FileList | null) => {
    if (!files || !files[0]) return;
    setBusyId(jobId);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', files[0]);
      await api.post(`/mechanic/sos-requests/${jobId}/media`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setNotice(`Uploaded evidence media for SOS #${jobId}.`);
      await loadJobs(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to upload evidence photo.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddExtraWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraTarget || !extraDesc.trim() || !extraCost) return;
    setBusyId(extraTarget.id);
    setError('');
    try {
      await api.post(`/mechanic/sos-requests/${extraTarget.id}/extra-work`, {
        description: extraDesc.trim(),
        cost: Number(extraCost),
      });
      setExtraTarget(null);
      setExtraDesc('');
      setExtraCost('');
      setNotice('Additional work submitted to customer for in-app approval.');
      await loadJobs(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to submit extra work.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestPayment = async (job: SosRequestItem) => {
    setBusyId(job.id);
    setError('');
    try {
      await api.post(`/mechanic/sos-requests/${job.id}/request-payment`);
      setNotice(`Payment request sent to customer for SOS #${job.id}.`);
      await loadJobs(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not request payment.');
    } finally {
      setBusyId(null);
    }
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
    setBusyId(confirmPayTarget.id);
    setError('');
    try {
      await api.post(`/mechanic/sos-requests/${confirmPayTarget.id}/confirm-payment`, {
        method: confirmMethod,
        upiReference: confirmMethod !== 'CASH' ? confirmUtr.trim() : null,
      });
      setConfirmPayTarget(null);
      setConfirmUtr('');
      setConfirmUtrError(null);
      setNotice('Payment confirmed and SOS request closed!');
      await loadJobs(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not confirm payment.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="glass-card p-14 text-center text-xs font-black uppercase tracking-widest text-slate-400 animate-pulse">
        Loading Urgent SOS Assignments...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top SOS Action & GPS Location Bar */}
      <div className="glass-card p-6 md:p-8 border-rose-500/30 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="px-3 py-1 rounded-full bg-rose-500 text-white text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" /> Urgent Roadside Dispatch
          </span>
          <h2 className="text-2xl font-black text-white italic uppercase tracking-tight mt-2">
            My SOS Jobs
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleAvailability}
            className={cn(
              'px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition-all',
              availability
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : 'bg-slate-500/15 border-white/10 text-slate-300'
            )}
          >
            {availability ? '● Available' : '○ Busy / Offline'}
          </button>

          <button
            type="button"
            disabled={sharingGps}
            onClick={handleShareLocation}
            className="btn-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
          >
            <Crosshair className="w-4 h-4" />
            {sharingGps ? 'Sharing Location...' : 'Share Live Location'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-4 rounded-2xl bg-accent/15 border border-accent/35 text-accent text-xs font-bold flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-bold">
          {error}
        </div>
      )}

      {/* SOS Job Cards */}
      <div className="space-y-6">
        {sosJobs.map((job) => {
          const isActive = !['CLOSED', 'CANCELLED'].includes(job.status);
          const pStatus = job.paymentSummary?.status || job.paymentStatus || 'PENDING';
          const isBusy = busyId === job.id;

          return (
            <div
              key={job.id}
              className={cn(
                'glass-card p-6 md:p-8 space-y-6',
                isActive ? 'border-rose-500/40' : 'border-white/10 opacity-85'
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center shrink-0">
                    <SosServiceIcon iconUrl={job.sosServiceIcon} name={job.sosServiceName} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black uppercase">
                        URGENT SOS #{job.id}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-black uppercase text-accent">
                        {job.status}
                      </span>
                      {job.needsTowing && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase">
                          Needs Towing
                        </span>
                      )}
                      {job.needsGarage && (
                        <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-black uppercase">
                          Needs Garage Visit
                        </span>
                      )}
                    </div>
                    <h3 className="text-xl font-black text-white italic uppercase mt-1.5">
                      {job.sosServiceName} • ₹{job.basePrice.toLocaleString()}
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      Customer: <strong>{job.customerName}</strong> • Vehicle: {job.vehicleBrand}{' '}
                      {job.vehicleModel} ({job.vehicleNumber}) • Callback: <strong>{job.callbackPreference}</strong>
                    </p>
                  </div>
                </div>

                {/* Call Button (shown only while SOS job is active!) */}
                {job.contactPhone && isActive && (
                  <a
                    href={`tel:${job.contactPhone}`}
                    className="px-4 py-2.5 rounded-xl bg-accent text-black text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <Phone className="w-4 h-4" /> Call {job.contactPhone}
                  </a>
                )}
              </div>

              {/* Location, Map, Notes & Photos */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-rose-400" /> Breakdown Location
                    </span>
                    {job.latitude != null && job.longitude != null && isActive && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${job.latitude},${job.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] font-black text-accent uppercase inline-flex items-center gap-1 hover:underline"
                      >
                        Open in Maps <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-slate-200 bg-white/[0.02] border border-white/10 rounded-xl p-3">
                    {job.addressText}
                  </p>
                  {job.latitude != null && job.longitude != null && isActive && (
                    <LeafletSosMap
                      latitude={job.latitude}
                      longitude={job.longitude}
                      mechanicLat={job.mechanicLatitude}
                      mechanicLng={job.mechanicLongitude}
                      heightClass="h-48"
                    />
                  )}
                </div>

                <div className="space-y-4 text-xs">
                  {job.notes && (
                    <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                        Customer Notes
                      </p>
                      <p className="text-slate-200">{job.notes}</p>
                    </div>
                  )}

                  {job.extraWorkCost != null && job.extraWorkCost > 0 && (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                      <p className="text-[10px] font-black text-amber-300 uppercase tracking-widest">
                        Additional Work &amp; Cost
                      </p>
                      <p className="text-white font-bold mt-1">
                        {job.extraWorkDescription} — +₹{job.extraWorkCost.toLocaleString()} (
                        {job.extraWorkApproved ? 'Approved by Customer' : 'Awaiting Approval'})
                      </p>
                    </div>
                  )}

                  {job.media && job.media.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                        Photos / Evidence ({job.media.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {job.media.map((m) =>
                          m.type === 'VIDEO' ? (
                            <video
                              key={m.id}
                              src={m.fileUrl}
                              controls
                              className="w-24 h-20 rounded-xl border border-white/10 object-cover bg-black"
                            />
                          ) : (
                            <a key={m.id} href={m.fileUrl} target="_blank" rel="noreferrer">
                              <img
                                src={m.fileUrl}
                                alt="SOS evidence"
                                className="w-20 h-20 rounded-xl border border-white/10 object-cover"
                              />
                            </a>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Controls */}
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-3">
                {job.status === 'ASSIGNED' && (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAccept(job)}
                      className="btn-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider"
                    >
                      Accept SOS Job
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setDeclineTarget(job);
                        setDeclineReason('');
                      }}
                      className="px-5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500 hover:text-white text-xs font-black uppercase tracking-wider"
                    >
                      Decline (Return to Admin)
                    </button>
                  </>
                )}

                {job.status === 'ACCEPTED' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleStatusOrFlag(job, { status: 'ON_THE_WAY' })}
                    className="btn-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <Navigation className="w-4 h-4" /> On the way
                  </button>
                )}

                {job.status === 'ON_THE_WAY' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleStatusOrFlag(job, { status: 'ARRIVED' })}
                    className="btn-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <MapPin className="w-4 h-4" /> Arrived at Location
                  </button>
                )}

                {job.status === 'ARRIVED' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleStatusOrFlag(job, { status: 'COMPLETED' })}
                    className="btn-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Mark Completed
                  </button>
                )}

                {['ACCEPTED', 'ON_THE_WAY', 'ARRIVED'].includes(job.status) && (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusOrFlag(job, { needsTowing: !job.needsTowing })}
                      className={cn(
                        'px-4 py-2.5 rounded-xl border text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5',
                        job.needsTowing
                          ? 'bg-amber-500 text-black border-amber-400'
                          : 'bg-white/5 border-white/15 text-amber-300'
                      )}
                    >
                      <Truck className="w-4 h-4" /> {job.needsTowing ? 'Needs Towing ✓' : 'Needs Towing'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusOrFlag(job, { needsGarage: !job.needsGarage })}
                      className={cn(
                        'px-4 py-2.5 rounded-xl border text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5',
                        job.needsGarage
                          ? 'bg-sky-500 text-black border-sky-400'
                          : 'bg-white/5 border-white/15 text-sky-300'
                      )}
                    >
                      <Wrench className="w-4 h-4" /> {job.needsGarage ? 'Needs Garage ✓' : 'Needs Garage Visit'}
                    </button>

                    <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 hover:border-accent/40 text-xs font-black uppercase tracking-wider text-white inline-flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-accent" /> Upload Evidence
                      <input
                        type="file"
                        accept="image/*,video/*"
                        onChange={(e) => handleUploadEvidence(job.id, e.target.files)}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setExtraTarget(job);
                        setExtraDesc(job.extraWorkDescription || '');
                        setExtraCost(job.extraWorkCost ? String(job.extraWorkCost) : '');
                      }}
                      className="px-4 py-2.5 rounded-xl bg-accent/15 border border-accent/35 text-accent text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" /> Extra Work / Cost
                    </button>
                  </>
                )}

                {job.status === 'COMPLETED' && !job.convertedRequestId && (
                  <>
                    {pStatus === 'PENDING' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRequestPayment(job)}
                        className="btn-primary px-5 py-2.5 text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
                      >
                        <CreditCard className="w-4 h-4" /> Request Payment (₹{(job.finalAmount ?? job.basePrice).toLocaleString()})
                      </button>
                    )}
                    {['REQUESTED', 'AWAITING_CONFIRMATION'].includes(pStatus) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setConfirmPayTarget(job);
                          setConfirmMethod(job.paymentSummary?.method || 'CASH');
                          setConfirmUtr(job.paymentSummary?.upiReference || '');
                        }}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 text-black text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Confirm Payment Received ({pStatus})
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}

        {sosJobs.length === 0 && (
          <div className="glass-card p-14 text-center text-slate-500 text-xs font-black uppercase tracking-widest italic">
            No SOS emergency requests assigned to you right now.
          </div>
        )}
      </div>

      {/* Decline Reason Modal */}
      {declineTarget && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
          <form onSubmit={handleDeclineSubmit} className="glass-card w-full max-w-md p-6 space-y-4 border-rose-500/35">
            <h3 className="text-lg font-black text-white uppercase italic">Decline SOS #{declineTarget.id}</h3>
            <p className="text-xs text-slate-400">
              Provide a clear reason so Admin can immediately dispatch another mechanic:
            </p>
            <textarea
              required
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="e.g., Currently stuck on another job 18 km away"
              className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeclineTarget(null)}
                className="px-4 py-2 rounded-xl bg-white/5 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-500 text-white text-xs font-black uppercase"
              >
                Confirm Decline
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Extra Work Modal */}
      {extraTarget && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
          <form onSubmit={handleAddExtraWork} className="glass-card w-full max-w-md p-6 space-y-4 border-accent/35">
            <h3 className="text-lg font-black text-white uppercase italic">
              Add Extra Work • SOS #{extraTarget.id}
            </h3>
            <p className="text-xs text-slate-400">
              Customer will approve or decline this charge inside their app before final billing.
            </p>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Description*</label>
              <input
                required
                value={extraDesc}
                onChange={(e) => setExtraDesc(e.target.value)}
                placeholder="e.g., 5L Coolant flush & upper radiator hose"
                className="input-field py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Additional Cost (₹)*</label>
              <input
                required
                type="number"
                min={1}
                value={extraCost}
                onChange={(e) => setExtraCost(e.target.value)}
                placeholder="e.g. 650"
                className="input-field py-2.5 text-xs"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setExtraTarget(null)}
                className="px-4 py-2 rounded-xl bg-white/5 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary px-5 py-2 text-xs font-black uppercase">
                Send to Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Payment Modal */}
      {confirmPayTarget && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
          <form onSubmit={handleConfirmPaymentSubmit} className="glass-card w-full max-w-md p-6 space-y-4 border-emerald-500/35">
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
                <option value="CASH">Cash</option>
                <option value="PHONEPE">PhonePe</option>
                <option value="PAYTM">Paytm</option>
                <option value="GPAY">Google Pay</option>
                <option value="BHIM">BHIM UPI</option>
                <option value="OTHER_UPI">Other UPI</option>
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
                disabled={busyId === confirmPayTarget.id || Boolean(validateUtr(confirmMethod, confirmUtr))}
                className="px-5 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black uppercase disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Confirm &amp; Close SOS
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
