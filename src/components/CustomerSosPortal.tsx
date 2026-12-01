import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Crosshair,
  ExternalLink,
  History,
  ImagePlus,
  MapPin,
  Phone,
  ShieldAlert,
  Truck,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Address, Car, SosRequestItem, SosServiceItem, User } from '../types';
import { LeafletSosMap } from './LeafletSosMap';
import { SosServiceIcon } from './SosServiceIcon';

interface CustomerSosPortalProps {
  user: User;
  cars: Car[];
  onNeedAddVehicle: () => void;
}

const CALLBACK_CHIPS = ['10 mins', '15 mins', '30 mins', '1 hour'] as const;

const SOS_TIMELINE: { key: string; label: string }[] = [
  { key: 'SOS_REQUESTED', label: 'Requested' },
  { key: 'ASSIGNED', label: 'Assigned' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'ON_THE_WAY', label: 'On the way' },
  { key: 'ARRIVED', label: 'Arrived' },
  { key: 'COMPLETED', label: 'Completed' },
];

const parseInclusions = (raw?: string | null) => {
  if (!raw) return { covered: '', extra: '' };
  const parts = raw.split('|');
  let covered = '';
  let extra = '';
  for (const p of parts) {
    const trimmed = p.trim();
    if (trimmed.toUpperCase().startsWith('COVERED:')) {
      covered = trimmed.slice(8).trim();
    } else if (trimmed.toUpperCase().startsWith('EXTRA:')) {
      extra = trimmed.slice(6).trim();
    } else if (!covered) {
      covered = trimmed;
    }
  }
  return { covered, extra };
};

export const CustomerSosPortal: React.FC<CustomerSosPortalProps> = ({
  user,
  cars,
  onNeedAddVehicle,
}) => {
  const navigate = useNavigate();

  const [services, setServices] = useState<SosServiceItem[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [myRequests, setMyRequests] = useState<SosRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Screen selection
  const [selectedService, setSelectedService] = useState<SosServiceItem | null>(null);
  const [activeSosView, setActiveSosView] = useState<SosRequestItem | null>(null);
  const [showInclusions, setShowInclusions] = useState(true);

  // Screen 1 location & vehicle
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(cars[0]?.id ? String(cars[0].id) : '');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 12.9716, lng: 77.5946 });
  const [hasGpsFix, setHasGpsFix] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoDeniedMsg, setGeoDeniedMsg] = useState('');
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState('');
  const [addressText, setAddressText] = useState('');

  // Screen 2 details
  const [callbackPreference, setCallbackPreference] = useState<string>('15 mins');
  const [contactPhone, setContactPhone] = useState(user.phone || '');
  const [notes, setNotes] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Cancel / extra work actions
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (cars.length > 0 && !selectedVehicleId) {
      setSelectedVehicleId(String(cars[0].id));
    }
  }, [cars]);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [srvRes, addrRes, reqRes] = await Promise.all([
        api.get<SosServiceItem[]>('/sos/services'),
        api.get<Address[]>('/addresses').catch(() => ({ data: [] as Address[] })),
        api.get<SosRequestItem[]>('/customer/sos-requests/my'),
      ]);
      setServices(srvRes.data || []);
      const addrList = Array.isArray(addrRes.data) ? addrRes.data : [];
      setAddresses(addrList);

      const reqList = reqRes.data || [];
      setMyRequests(reqList);

      const openOne = reqList.find((r) => !['CLOSED', 'CANCELLED'].includes(r.status)) || null;
      if (openOne) {
        setActiveSosView(openOne);
      } else if (activeSosView) {
        const refreshed = reqList.find((r) => r.id === activeSosView.id) || null;
        setActiveSosView(refreshed);
      }
    } catch (err: any) {
      if (!silent) {
        setError(err.response?.data?.message || 'Failed to load Emergency SOS services.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Poll active SOS every 8 seconds while customer is waiting/tracking
  useEffect(() => {
    if (!activeSosView || ['CLOSED', 'CANCELLED'].includes(activeSosView.status)) return;
    const timer = setInterval(() => {
      loadData(true);
    }, 8000);
    return () => clearInterval(timer);
  }, [activeSosView?.id, activeSosView?.status]);

  const activeOpenRequest = useMemo(
    () => myRequests.find((r) => !['CLOSED', 'CANCELLED'].includes(r.status)) || null,
    [myRequests]
  );

  const pastRequests = useMemo(
    () => myRequests.filter((r) => ['CLOSED', 'CANCELLED'].includes(r.status)),
    [myRequests]
  );

  const selectedCar = useMemo(
    () => cars.find((c) => String(c.id) === String(selectedVehicleId)) || null,
    [cars, selectedVehicleId]
  );

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`
      );
      if (!resp.ok) return;
      const data = await resp.json();
      if (data?.display_name) {
        setAddressText(data.display_name);
      }
    } catch {
      // Offline/rate-limit fallback: coordinates remain preserved
    }
  };

  const handleUseCurrentLocation = () => {
    setGeoDeniedMsg('');
    if (!navigator.geolocation) {
      setGeoDeniedMsg('Browser geolocation is unavailable. Please select a saved address or type your location below.');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setCoords(next);
        setHasGpsFix(true);
        setSelectedSavedAddressId('');
        if (!addressText.trim()) {
          setAddressText(`GPS Pin (${next.lat}, ${next.lng})`);
        }
        reverseGeocode(next.lat, next.lng);
        setGeoLoading(false);
      },
      () => {
        setGeoLoading(false);
        setGeoDeniedMsg(
          'Location permission denied or unavailable. Please choose a saved address or type your breakdown address manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePickSavedAddress = (addrId: string) => {
    setSelectedSavedAddressId(addrId);
    const addr = addresses.find((a) => String(a.id) === addrId);
    if (!addr) return;
    const formatted = [addr.house, addr.street, addr.area, addr.landmark, addr.city, addr.state, addr.pincode]
      .filter(Boolean)
      .join(', ');
    setAddressText(formatted);
    if (addr.latitude != null && addr.longitude != null) {
      setCoords({ lat: addr.latitude, lng: addr.longitude });
      setHasGpsFix(true);
    }
  };

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    setSelectedFiles((prev) => [...prev, ...incoming].slice(0, 6));
  };

  const handleSubmitSos = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedService) return;
    if (!selectedCar) {
      setError('Please add and select a vehicle first.');
      return;
    }
    if (!contactPhone.trim()) {
      setError('Contact phone number is required.');
      return;
    }
    if (!addressText.trim() && !hasGpsFix) {
      setError('Please provide your breakdown location using GPS, saved address, or address input.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('vehicleId', String(selectedCar.id));
      formData.append('sosServiceId', String(selectedService.id));
      formData.append('latitude', String(coords.lat));
      formData.append('longitude', String(coords.lng));
      formData.append(
        'addressText',
        addressText.trim() || `GPS Pin (${coords.lat}, ${coords.lng})`
      );
      formData.append('contactPhone', contactPhone.trim());
      formData.append('callbackPreference', callbackPreference);
      if (notes.trim()) {
        formData.append('notes', notes.trim());
      }
      for (const file of selectedFiles) {
        formData.append('files', file);
      }

      const res = await api.post<SosRequestItem>('/customer/sos-requests', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setNotice('Emergency SOS request submitted! Our dispatch team has been alerted.');
      setSelectedService(null);
      setSelectedFiles([]);
      setNotes('');
      setActiveSosView(res.data);
      await loadData(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not submit SOS request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelSos = async () => {
    if (!activeSosView) return;
    setActionLoading(true);
    setError('');
    try {
      const res = await api.patch<SosRequestItem>(
        `/customer/sos-requests/${activeSosView.id}/cancel`,
        { reason: cancelReason.trim() || 'Cancelled by customer' }
      );
      setShowCancelConfirm(false);
      setCancelReason('');
      setNotice(`SOS #${res.data.id} was cancelled.`);
      setActiveSosView(null);
      await loadData(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to cancel this SOS request.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExtraWorkDecision = async (approve: boolean) => {
    if (!activeSosView) return;
    setActionLoading(true);
    setError('');
    try {
      const res = await api.post<SosRequestItem>(
        `/customer/sos-requests/${activeSosView.id}/extra-work/${approve ? 'approve' : 'reject'}`
      );
      setActiveSosView(res.data);
      setNotice(approve ? 'Extra work approved.' : 'Extra work declined.');
      await loadData(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update extra work decision.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="glass-card p-16 text-center text-xs font-black uppercase tracking-widest text-slate-400 animate-pulse">
        Loading Emergency SOS Assist...
      </div>
    );
  }

  // ------------------------------------------------------------------
  // SCREEN 3: ACTIVE / TRACKED SOS STATUS PAGE
  // ------------------------------------------------------------------
  const displaySos = activeOpenRequest || activeSosView;
  if (displaySos) {
    const currentStepIdx = Math.max(
      0,
      SOS_TIMELINE.findIndex((s) => s.key === displaySos.status)
    );
    const pStatus = displaySos.paymentSummary?.status || displaySos.paymentStatus || 'PENDING';
    const hasCoords = displaySos.latitude != null && displaySos.longitude != null;

    return (
      <div className="space-y-8">
        {notice && (
          <div className="p-4 rounded-2xl bg-accent/15 border border-accent/35 text-accent text-xs font-bold flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
            </span>
            <button type="button" onClick={() => setNotice('')}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-bold flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="glass-card p-8 border-rose-500/30 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black uppercase tracking-widest">
                  SOS #{displaySos.id}
                </span>
                {displaySos.needsTowing && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase tracking-widest">
                    Needs Towing
                  </span>
                )}
                {displaySos.needsGarage && (
                  <span className="px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-black uppercase tracking-widest">
                    Garage Visit Recommended
                  </span>
                )}
              </div>
              <h2 className="text-2xl md:text-3xl font-black text-white italic uppercase tracking-tight mt-3">
                {displaySos.sosServiceName}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {displaySos.vehicleBrand} {displaySos.vehicleModel} ({displaySos.vehicleNumber}) • Callback:{' '}
                <strong className="text-white">{displaySos.callbackPreference}</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {['CLOSED', 'CANCELLED'].includes(displaySos.status) && (
                <button
                  type="button"
                  onClick={() => setActiveSosView(null)}
                  className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-black uppercase tracking-wider text-slate-300 hover:text-white"
                >
                  Back to SOS Services
                </button>
              )}
              {displaySos.canCancel && (
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(true)}
                  className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500 hover:text-white text-xs font-black uppercase tracking-wider transition-all"
                >
                  Cancel SOS
                </button>
              )}
            </div>
          </div>

          {/* Primary Status Callout */}
          {displaySos.status === 'SOS_REQUESTED' && (
            <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 flex items-center justify-center shrink-0 animate-pulse">
                <ShieldAlert className="w-6 h-6 text-rose-400" />
              </div>
              <div>
                <p className="text-sm font-black text-white uppercase italic">
                  Request sent, waiting for a mechanic to be assigned
                </p>
                <p className="text-xs text-slate-300 mt-1">
                  Our dispatch center has received your emergency coordinates and vehicle info. Keep your phone handy on{' '}
                  <strong className="text-accent">{displaySos.contactPhone}</strong>.
                </p>
              </div>
            </div>
          )}

          {displaySos.convertedRequestId && (
            <div className="p-5 rounded-2xl bg-sky-500/15 border border-sky-500/35 text-xs text-sky-200 flex items-center justify-between gap-3">
              <span>
                Converted to normal garage service booking <strong>SR-{displaySos.convertedRequestId}</strong>. You can track it in Service Status.
              </span>
            </div>
          )}

          {/* Assigned Mechanic Details + ETA */}
          {displaySos.assignedMechanicName && (
            <div className="p-6 rounded-2xl bg-white/[0.03] border border-accent/30 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-accent/15 border border-accent/35 flex items-center justify-center">
                  <UserIcon className="w-6 h-6 text-accent" />
                </div>
                <div>
                  <p className="text-[10px] font-black text-accent uppercase tracking-widest">
                    Assigned Roadside Mechanic
                  </p>
                  <p className="text-lg font-black text-white italic">
                    {displaySos.assignedMechanicName}
                  </p>
                  {displaySos.etaMinutes != null && !['COMPLETED', 'CLOSED', 'CANCELLED'].includes(displaySos.status) && (
                    <p className="text-xs text-emerald-300 font-bold mt-0.5">
                      Estimated Arrival: ~{displaySos.etaMinutes} mins
                    </p>
                  )}
                </div>
              </div>
              {displaySos.assignedMechanicPhone && (
                <a
                  href={`tel:${displaySos.assignedMechanicPhone}`}
                  className="px-5 py-3 rounded-xl bg-accent text-black text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
                >
                  <Phone className="w-4 h-4" /> Call {displaySos.assignedMechanicPhone}
                </a>
              )}
            </div>
          )}

          {/* 6-Step SOS Timeline */}
          {displaySos.status !== 'CANCELLED' ? (
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">
                Live SOS Progress
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {SOS_TIMELINE.map((step, idx) => {
                  const done = displaySos.status === 'CLOSED' || idx <= currentStepIdx;
                  const active = displaySos.status !== 'CLOSED' && idx === currentStepIdx;
                  return (
                    <div
                      key={step.key}
                      className={cn(
                        'p-3.5 rounded-xl border text-center transition-all',
                        active
                          ? 'bg-accent/15 border-accent text-white shadow-[0_0_15px_rgba(217,255,63,0.18)]'
                          : done
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-white/[0.02] border-white/5 text-slate-600'
                      )}
                    >
                      <p className="text-[9px] font-black uppercase tracking-widest">Step {idx + 1}</p>
                      <p className="text-xs font-black italic uppercase mt-1">{step.label}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-black uppercase tracking-wider">
              This SOS request was cancelled.
            </div>
          )}

          {/* Extra work customer approval */}
          {displaySos.extraWorkCost != null && displaySos.extraWorkCost > 0 && (
            <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black text-amber-300 uppercase tracking-widest">
                    Mechanic Additional Work Estimate
                  </p>
                  <p className="text-sm font-bold text-white mt-1">
                    {displaySos.extraWorkDescription} —{' '}
                    <span className="text-accent font-black">+₹{displaySos.extraWorkCost.toLocaleString()}</span>
                  </p>
                </div>
                {displaySos.extraWorkApproved === true ? (
                  <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-[10px] font-black uppercase">
                    Approved
                  </span>
                ) : displaySos.extraWorkApproved === false && ['COMPLETED', 'CLOSED'].includes(displaySos.status) ? (
                  <span className="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/35 text-rose-300 text-[10px] font-black uppercase">
                    Declined
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleExtraWorkDecision(true)}
                      className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-black uppercase tracking-wider"
                    >
                      Approve ₹{displaySos.extraWorkCost.toLocaleString()}
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleExtraWorkDecision(false)}
                      className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-black uppercase tracking-wider"
                    >
                      Decline
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Post-Completion Payment Section */}
          {['COMPLETED', 'CLOSED'].includes(displaySos.status) && !displaySos.convertedRequestId && (
            <div className="p-6 rounded-2xl bg-white/[0.03] border border-accent/35 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-black text-accent uppercase tracking-widest">
                  Final SOS Settlement
                </p>
                <p className="text-2xl font-black text-white italic mt-1">
                  ₹{(displaySos.finalAmount ?? displaySos.basePrice).toLocaleString()}{' '}
                  <span className="text-xs not-italic font-bold text-slate-400">({pStatus})</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {pStatus === 'PENDING' && 'Waiting for mechanic to tap "Request payment". Do not pay before service completion.'}
                  {pStatus === 'REQUESTED' && 'Mechanic requested payment. Tap "Pay now" to choose PhonePe, Paytm, GPay, BHIM, or Cash.'}
                  {pStatus === 'AWAITING_CONFIRMATION' && 'Payment claimed. Awaiting mechanic/admin verification.'}
                  {pStatus === 'PAID' && 'Payment confirmed and verified.'}
                </p>
              </div>
              {['REQUESTED', 'AWAITING_CONFIRMATION'].includes(pStatus) && (
                <button
                  type="button"
                  onClick={() => navigate(`/customer/sos-requests/${displaySos.id}/pay`)}
                  className="btn-primary px-6 py-3 text-xs font-black uppercase tracking-widest inline-flex items-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />
                  {pStatus === 'REQUESTED' ? 'Pay now' : 'View Payment Status'}
                </button>
              )}
            </div>
          )}

          {/* Location Map + Media + History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-400" /> Breakdown Pin
                </p>
                {hasCoords && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${displaySos.latitude},${displaySos.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] font-black text-accent uppercase tracking-wider inline-flex items-center gap-1 hover:underline"
                  >
                    Open in Maps <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              {hasCoords && (
                <LeafletSosMap
                  latitude={displaySos.latitude!}
                  longitude={displaySos.longitude!}
                  mechanicLat={displaySos.mechanicLatitude}
                  mechanicLng={displaySos.mechanicLongitude}
                  heightClass="h-56"
                />
              )}
              <p className="text-xs text-slate-300 bg-white/[0.02] border border-white/10 rounded-xl p-3">
                {displaySos.addressText}
              </p>
            </div>

            <div className="space-y-4">
              {displaySos.media && displaySos.media.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Uploaded Media ({displaySos.media.length})
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {displaySos.media.map((m) =>
                      m.type === 'VIDEO' ? (
                        <video
                          key={m.id}
                          src={m.fileUrl}
                          controls
                          className="w-full h-24 object-cover rounded-xl border border-white/10 bg-black"
                        />
                      ) : (
                        <img
                          key={m.id}
                          src={m.fileUrl}
                          alt="SOS upload"
                          className="w-full h-24 object-cover rounded-xl border border-white/10"
                        />
                      )
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-accent" /> Audit Timeline
                </p>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {displaySos.history.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-xl bg-white/[0.02] border border-white/10 text-xs flex items-start justify-between gap-2"
                    >
                      <div>
                        <span className="text-[10px] font-black text-accent uppercase">{h.status}</span>
                        <p className="text-slate-300 mt-0.5">{h.note}</p>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono shrink-0">
                        {new Date(h.changedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {showCancelConfirm && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 backdrop-blur-lg">
            <div className="glass-card w-full max-w-md p-6 space-y-4 border-rose-500/35">
              <h3 className="text-lg font-black text-white uppercase italic">Cancel SOS Request?</h3>
              <p className="text-xs text-slate-400">
                You can cancel before the mechanic goes on the way. Optionally tell us why:
              </p>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason (optional)"
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white"
              />
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-xs font-black text-slate-300 uppercase"
                >
                  Keep Active
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleCancelSos}
                  className="px-5 py-2 rounded-xl bg-rose-500 text-white text-xs font-black uppercase"
                >
                  {actionLoading ? 'Cancelling...' : 'Confirm Cancel'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------------
  // SCREEN 2: SERVICE DETAILS & REQUEST SUBMISSION
  // ------------------------------------------------------------------
  if (selectedService) {
    const parsed = parseInclusions(selectedService.inclusions);
    return (
      <form onSubmit={handleSubmitSos} className="space-y-6 pb-24">
        <div className="glass-card p-6 md:p-8 border-accent/25 space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedService(null);
                  setError('');
                }}
                className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="w-11 h-11 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center">
                <SosServiceIcon iconUrl={selectedService.iconUrl} name={selectedService.name} />
              </div>
              <div>
                <p className="text-[10px] font-black text-rose-400 uppercase tracking-[0.25em]">
                  Emergency Dispatch
                </p>
                <h2 className="text-xl md:text-2xl font-black text-white italic uppercase">
                  {selectedService.name}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowInclusions((v) => !v)}
              className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-black uppercase tracking-wider text-accent inline-flex items-center gap-1.5"
            >
              {showInclusions ? (
                <>
                  Hide Details <ChevronUp className="w-4 h-4" />
                </>
              ) : (
                <>
                  Show Details <ChevronDown className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-bold">
              {error}
            </div>
          )}

          {/* Availability Hours Notice */}
          <div
            className={cn(
              'p-4 rounded-2xl border text-xs flex items-center gap-3',
              selectedService.currentlyWithinHours
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            )}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              Service Hours: <strong>{selectedService.availableFrom} – {selectedService.availableTo}</strong>
              {!selectedService.currentlyWithinHours &&
                ' • Currently outside standard hours; dispatch response time may be slightly longer.'}
            </span>
          </div>

          {/* Toggleable Inclusions */}
          {showInclusions && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 rounded-2xl bg-white/[0.02] border border-white/10 text-xs">
              <div>
                <p className="text-[10px] font-black text-accent uppercase tracking-widest">Estimated Time</p>
                <p className="font-bold text-white mt-1">{selectedService.durationText || '25 - 45 mins'}</p>
              </div>
              <div>
                <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">What Is Covered</p>
                <p className="text-slate-300 mt-1">{parsed.covered || selectedService.description}</p>
              </div>
              <div>
                <p className="text-[10px] font-black text-amber-300 uppercase tracking-widest">What Costs Extra</p>
                <p className="text-slate-300 mt-1">
                  {parsed.extra || 'Spare parts, fuel/consumables, or extra towing distance if needed.'}
                </p>
              </div>
            </div>
          )}

          {/* Callback Preference Chips */}
          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-2.5">
              Preferred Callback Time
            </label>
            <div className="flex flex-wrap gap-2.5">
              {CALLBACK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setCallbackPreference(chip)}
                  className={cn(
                    'px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all',
                    callbackPreference === chip
                      ? 'bg-accent text-black border-accent'
                      : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-accent/40'
                  )}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Photo / Video Upload */}
          <div className="space-y-3">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block">
              Optional Photo / Video of Issue (Up to 6)
            </label>
            <div className="flex flex-wrap gap-3">
              <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 hover:border-accent/40 text-xs font-black uppercase tracking-wider text-white inline-flex items-center gap-2">
                <Camera className="w-4 h-4 text-accent" /> Take Photo / Video
                <input
                  type="file"
                  accept="image/*,video/*"
                  capture="environment"
                  onChange={(e) => handleAddFiles(e.target.files)}
                  className="hidden"
                />
              </label>
              <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 hover:border-accent/40 text-xs font-black uppercase tracking-wider text-white inline-flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-accent" /> Choose from Gallery
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={(e) => handleAddFiles(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>
            {selectedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {selectedFiles.map((f, idx) => (
                  <span
                    key={`${f.name}-${idx}`}
                    className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 inline-flex items-center gap-2"
                  >
                    <span className="truncate max-w-[160px]">{f.name}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-400 hover:text-rose-300"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Contact Phone & Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-2">
                Contact Number *
              </label>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-accent/50"
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-2">
                Breakdown Location
              </label>
              <input
                type="text"
                required
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="Landmark / street / highway milestone"
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-accent/50"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-2">
              Notes for Mechanic (Optional)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mention landmarks, tyre size, underground basement level, warning indicators..."
              className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-accent/50"
            />
          </div>

          {/* Life-threatening emergency notice */}
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs font-bold flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>In a life-threatening emergency call 112 immediately.</span>
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="glass-card p-5 border-accent/35 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Inspection / Visit Base Price (Pay after service)
            </p>
            <p className="text-2xl font-black text-accent italic">
              ₹{selectedService.basePrice.toLocaleString()}
            </p>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary px-8 py-4 text-xs font-black uppercase tracking-widest disabled:opacity-50"
          >
            {submitting ? 'Sending SOS...' : 'Request Help'}
          </button>
        </div>
      </form>
    );
  }

  // ------------------------------------------------------------------
  // SCREEN 1: CHOOSE YOUR EMERGENCY SERVICE
  // ------------------------------------------------------------------
  return (
    <div className="space-y-8">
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

      {/* Top Bar: Vehicle & Location Picker + Draggable Leaflet Map */}
      <div className="glass-card p-6 md:p-8 border-rose-500/25 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-black text-rose-400 uppercase tracking-[0.25em] flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" /> 24x7 Roadside Assistance
            </p>
            <h2 className="text-2xl md:text-3xl font-black text-white italic uppercase tracking-tight mt-1">
              Choose your Emergency Service
            </h2>
          </div>

          <div className="w-full sm:w-auto flex flex-wrap items-center gap-3">
            {cars.length > 0 ? (
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-xs font-black text-white uppercase outline-none focus:ring-2 focus:ring-accent/50"
              >
                {cars.map((c) => (
                  <option key={c.id} value={String(c.id)} className="bg-[#0f131b]">
                    {c.brand} {c.model} ({c.numberPlate || c.number})
                  </option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                onClick={onNeedAddVehicle}
                className="px-4 py-2.5 rounded-xl bg-accent text-black text-xs font-black uppercase tracking-wider"
              >
                + Add Vehicle First
              </button>
            )}
          </div>
        </div>

        {/* Location Controls & Draggable Map */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
          <div className="lg:col-span-3 space-y-3">
            <LeafletSosMap
              latitude={coords.lat}
              longitude={coords.lng}
              draggable
              heightClass="h-64"
              onLocationChange={(next) => {
                setCoords(next);
                setHasGpsFix(true);
                reverseGeocode(next.lat, next.lng);
              }}
            />
            <p className="text-[10px] text-slate-400 font-bold">
              Drag the red SOS pin or tap anywhere on the map to adjust your exact breakdown point ({coords.lat}, {coords.lng}).
            </p>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={geoLoading}
              className="w-full px-4 py-3 rounded-xl bg-accent text-black text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 hover:opacity-90 transition-all"
            >
              <Crosshair className="w-4 h-4" />
              {geoLoading ? 'Detecting GPS Location...' : 'Use my current location'}
            </button>

            {geoDeniedMsg && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px]">
                {geoDeniedMsg}
              </div>
            )}

            {addresses.length > 0 && (
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                  Or Pick Saved Address
                </label>
                <select
                  value={selectedSavedAddressId}
                  onChange={(e) => handlePickSavedAddress(e.target.value)}
                  className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white outline-none focus:ring-2 focus:ring-accent/50"
                >
                  <option value="">Choose saved address...</option>
                  {addresses.map((a) => (
                    <option key={a.id} value={String(a.id)} className="bg-[#0f131b]">
                      {a.label} — {a.house}, {a.area}, {a.city}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                Current Location / Address *
              </label>
              <textarea
                rows={3}
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="Type street name, highway exit, or nearby landmark..."
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:ring-2 focus:ring-accent/50"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 8 Emergency Services Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {services.map((srv) => (
          <button
            key={srv.id}
            type="button"
            onClick={() => {
              setError('');
              setSelectedService(srv);
              setShowInclusions(true);
            }}
            className="glass-card p-6 text-left group hover:border-accent/45 transition-all flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-12 h-12 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center group-hover:scale-105 transition-transform">
                <SosServiceIcon iconUrl={srv.iconUrl} name={srv.name} />
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-black text-accent">
                ₹{srv.basePrice.toLocaleString()}
              </span>
            </div>
            <div>
              <h3 className="text-base font-black text-white italic uppercase group-hover:text-accent transition-colors">
                {srv.name}
              </h3>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{srv.description}</p>
            </div>
            <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-400">
              <span>{srv.durationText || '25 - 45 mins'}</span>
              <span className="text-accent">Select →</span>
            </div>
          </button>
        ))}
      </div>

      {/* Past SOS Requests */}
      {pastRequests.length > 0 && (
        <div className="glass-card p-6 space-y-4">
          <h3 className="text-sm font-black text-white uppercase italic">Past SOS Requests</h3>
          <div className="space-y-2.5">
            {pastRequests.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-black text-white uppercase italic">
                    SOS #{r.id} • {r.sosServiceName}
                  </p>
                  <p className="text-slate-400 text-[11px] mt-0.5">
                    {r.vehicleBrand} {r.vehicleModel} • {new Date(r.createdAt).toLocaleString()} • Status:{' '}
                    <strong className="text-accent">{r.status}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSosView(r)}
                  className="px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black uppercase text-slate-200 hover:text-accent"
                >
                  View Details
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
