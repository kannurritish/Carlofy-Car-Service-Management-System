import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Video,
  Navigation,
  AlertTriangle,
  ThumbsUp,
  ThumbsDown,
  Clock,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api';
import { HandoverVideoDto, TrackingSnapshotDto } from '../types';
import { HandoverVideoReviewCard } from './HandoverVideoReviewCard';

const makeFleetPin = (color: string, label: string) =>
  L.divIcon({
    className: 'carlofy-fleet-pin',
    html: `<div style="padding:2px 7px;border-radius:9999px;background:${color};border:2px solid #08090c;color:#08090c;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.6);">${label}</div>`,
    iconSize: [44, 24],
    iconAnchor: [22, 12],
  });

export const AdminVideoAndTrackingManager: React.FC = () => {
  const [queue, setQueue] = useState<HandoverVideoDto[]>([]);
  const [activeTrips, setActiveTrips] = useState<TrackingSnapshotDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [disputeNote, setDisputeNote] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mapRef = useRef<L.Map | null>(null);
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const loadAll = async () => {
    try {
      const [qRes, tRes] = await Promise.all([
        api.get<HandoverVideoDto[]>('/admin/videos/queue'),
        api.get<TrackingSnapshotDto[]>('/admin/tracking/active'),
      ]);
      setQueue(qRes.data || []);
      setActiveTrips(tRes.data || []);
      setError(null);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load video queue & live tracking.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    const id = window.setInterval(loadAll, 7000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!mapDivRef.current) return;
    if (!mapRef.current) {
      const map = L.map(mapDivRef.current, { center: [12.9716, 77.5946], zoom: 12 });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }

    const layer = markersLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    const bounds: [number, number][] = [];

    activeTrips.forEach((t) => {
      if (t.mechanicLat != null && t.mechanicLng != null) {
        const pos: [number, number] = [t.mechanicLat, t.mechanicLng];
        bounds.push(pos);
        L.marker(pos, {
          icon: makeFleetPin(t.stale ? '#f59e0b' : '#c8ff00', `SR-${t.requestId}`),
        })
          .bindPopup(
            `<strong>SR-${t.requestId} (${t.leg})</strong><br/>${t.mechanicName || 'Mechanic'}<br/>Updated ${t.secondsSinceUpdate ?? '?'}s ago`
          )
          .addTo(layer);
      }
      if (t.destLat != null && t.destLng != null) {
        const dPos: [number, number] = [t.destLat, t.destLng];
        bounds.push(dPos);
        L.marker(dPos, { icon: makeFleetPin('#38bdf8', `DEST-${t.requestId}`) }).addTo(layer);
      }
    });

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40], maxZoom: 15 });
    }
  }, [activeTrips]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const handleVerify = async (videoId: number, decision: 'APPROVED' | 'REJECTED') => {
    if (decision === 'REJECTED' && !rejectReason.trim()) {
      setError('Rejection reason is required.');
      return;
    }
    setBusyId(videoId);
    setError(null);
    try {
      await api.post(`/admin/videos/${videoId}/verify`, {
        decision,
        reason: decision === 'REJECTED' ? rejectReason.trim() : null,
      });
      setRejectingId(null);
      setRejectReason('');
      showToast(`Video #${videoId} marked ${decision}.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveDispute = async (
    requestId: number,
    action: 'APPROVE_AND_GENERATE_OTP' | 'REQUIRE_RE_RECORD'
  ) => {
    setBusyId(requestId);
    setError(null);
    try {
      await api.post(`/admin/requests/${requestId}/dispute/resolve`, {
        action,
        reason: disputeNote[requestId] || null,
      });
      showToast(`Dispute for SR-${requestId} resolved (${action.replace(/_/g, ' ')}).`);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to resolve dispute.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingQueue = queue.filter((v) => v.status === 'PENDING_VERIFICATION');
  const disputes = queue.filter((v) => v.status === 'CONFLICT' || v.status === 'DISPUTED');

  return (
    <div className="space-y-8">
      {toast && (
        <div className="p-4 rounded-2xl bg-accent/15 border border-accent/40 text-accent text-xs font-black uppercase tracking-wider">
          {toast}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          {error}
        </div>
      )}

      {/* Live Fleet Tracking Map */}
      <div className="glass-card p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-black text-accent uppercase tracking-widest">Live GPS Dispatch</span>
            <h2 className="text-xl font-black text-white italic uppercase mt-1 flex items-center gap-2">
              <Navigation className="w-5 h-5 text-accent" /> Active Mechanic Trips ({activeTrips.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 hover:text-white flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div ref={mapDivRef} className="h-72 w-full rounded-2xl overflow-hidden border border-white/10 bg-black/50" />

        {activeTrips.length === 0 ? (
          <p className="text-xs text-slate-400">No mechanics are currently on an active pickup or delivery trip.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeTrips.map((t) => (
              <div
                key={`${t.requestId}-${t.leg}`}
                className={`p-4 rounded-2xl border space-y-1.5 ${
                  t.stale ? 'bg-amber-500/10 border-amber-500/40' : 'bg-white/[0.02] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white">
                    SR-{t.requestId} · {t.leg}
                  </span>
                  {t.stale ? (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black uppercase">
                      Stale (&gt;60s)
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-[10px] font-black uppercase">
                      Live · ETA {t.etaMinutes ?? '--'}m
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300">{t.mechanicName} · {t.carLabel}</p>
                <p className="text-[11px] text-slate-400">
                  Last update: {t.secondsSinceUpdate != null ? `${t.secondsSinceUpdate}s ago` : 'pending'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Video Verification Queue */}
      <div className="glass-card p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-accent uppercase tracking-widest">Dual Approval Gate</span>
            <h2 className="text-xl font-black text-white italic uppercase mt-1 flex items-center gap-2">
              <Video className="w-5 h-5 text-accent" /> Video Verification Queue ({pendingQueue.length})
            </h2>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400">Loading verification queue...</p>
        ) : pendingQueue.length === 0 ? (
          <p className="text-xs text-slate-400">No pending handover videos awaiting review.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {pendingQueue.map((v) => (
              <div key={v.id} className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-black text-white">
                      SR-{v.requestId} · {v.leg} (Attempt #{v.attemptNo})
                    </span>
                    <p className="text-[11px] text-slate-400">
                      {v.carLabel} · Customer: {v.customerName} · Mechanic: {v.mechanicName}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {v.waitingAlert && (
                      <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black uppercase flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Waiting {v.waitingMinutes}m
                      </span>
                    )}
                    {v.distanceWarning && (
                      <span className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-black uppercase flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> {Math.round(v.distanceMeters || 0)}m from address
                      </span>
                    )}
                  </div>
                </div>

                {v.signedUrl && (
                  <video src={v.signedUrl} controls playsInline className="w-full max-h-60 rounded-xl bg-black border border-white/10" />
                )}

                <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                  <span>Customer: <strong className="text-white">{v.customerDecision}</strong></span>
                  <span>Admin: <strong className="text-white">{v.adminDecision}</strong></span>
                  <span>Duration: {v.durationSeconds}s</span>
                </div>

                {v.adminDecision === 'PENDING' && (
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === v.id}
                        onClick={() => handleVerify(v.id, 'APPROVED')}
                        className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === v.id}
                        onClick={() => setRejectingId(rejectingId === v.id ? null : v.id)}
                        className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                    {rejectingId === v.id && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Rejection reason (required)..."
                          className="input-field py-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleVerify(v.id, 'REJECTED')}
                          className="px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-black uppercase tracking-wider"
                        >
                          Submit Rejection
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Disputes & Conflicts */}
      <div className="glass-card p-6 sm:p-8 space-y-5 border-rose-500/25">
        <div>
          <span className="text-[10px] font-black text-rose-400 uppercase tracking-widest">Escalations</span>
          <h2 className="text-xl font-black text-white italic uppercase mt-1 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-400" /> Video Disputes &amp; Conflicts ({disputes.length})
          </h2>
        </div>

        {disputes.length === 0 ? (
          <p className="text-xs text-slate-400">No disputed or conflicting handover videos.</p>
        ) : (
          <div className="space-y-6">
            {disputes.map((d) => (
              <div key={d.id} className="p-5 rounded-2xl bg-rose-500/5 border border-rose-500/25 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-black text-white">
                    SR-{d.requestId} · {d.carLabel} · {d.status}
                  </span>
                  <span className="text-xs text-slate-400">
                    Customer: {d.customerDecision} | Admin: {d.adminDecision}
                  </span>
                </div>

                {/* Side-by-side Pickup vs Delivery comparison */}
                <HandoverVideoReviewCard requestId={d.requestId} viewerRole="ADMIN" sideBySide onUpdated={loadAll} />

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <input
                    type="text"
                    value={disputeNote[d.requestId] || ''}
                    onChange={(e) => setDisputeNote((p) => ({ ...p, [d.requestId]: e.target.value }))}
                    placeholder="Admin resolution note..."
                    className="input-field py-2.5 text-xs flex-1 min-w-[220px]"
                  />
                  <button
                    type="button"
                    disabled={busyId === d.requestId}
                    onClick={() => handleResolveDispute(d.requestId, 'APPROVE_AND_GENERATE_OTP')}
                    className="px-4 py-2.5 rounded-xl bg-accent text-black text-xs font-black uppercase tracking-wider"
                  >
                    Approve &amp; Generate OTP
                  </button>
                  <button
                    type="button"
                    disabled={busyId === d.requestId}
                    onClick={() => handleResolveDispute(d.requestId, 'REQUIRE_RE_RECORD')}
                    className="px-4 py-2.5 rounded-xl bg-white/10 text-white text-xs font-black uppercase tracking-wider"
                  >
                    Require Re-Record
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
