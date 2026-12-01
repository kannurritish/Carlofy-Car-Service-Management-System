import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Navigation, Phone, Clock, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { TrackingSnapshotDto } from '../types';

interface LiveTrackingMapCardProps {
  requestId: number | string;
  activeStatus: string;
}

const makePin = (color: string, text: string) =>
  L.divIcon({
    className: 'carlofy-track-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:${color};border:2px solid #08090c;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;color:#08090c;box-shadow:0 4px 12px rgba(0,0,0,0.6);">${text}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });

export const LiveTrackingMapCard: React.FC<LiveTrackingMapCardProps> = ({
  requestId,
  activeStatus,
}) => {
  const isTrackingStage = activeStatus === 'ON_THE_WAY_PICKUP' || activeStatus === 'ON_THE_WAY_DELIVERY';
  const [snapshot, setSnapshot] = useState<TrackingSnapshotDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const mechMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);

  useEffect(() => {
    if (!isTrackingStage) {
      setSnapshot(null);
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await api.get<TrackingSnapshotDto>(`/customer/requests/${requestId}/tracking`);
        if (!cancelled) {
          setSnapshot(res.data);
          setError(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.response?.data?.message || 'Unable to load live tracking.');
        }
      }
    };

    poll();
    const id = window.setInterval(poll, 7000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [requestId, isTrackingStage]);

  useEffect(() => {
    if (!isTrackingStage || !mapContainerRef.current) return;
    if (!mapRef.current) {
      const initLat = snapshot?.mechanicLat ?? snapshot?.destLat ?? 12.9716;
      const initLng = snapshot?.mechanicLng ?? snapshot?.destLng ?? 77.5946;
      const map = L.map(mapContainerRef.current, { center: [initLat, initLng], zoom: 14 });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);
      mapRef.current = map;
    }

    const map = mapRef.current;
    const points: [number, number][] = [];

    if (snapshot?.mechanicLat != null && snapshot?.mechanicLng != null) {
      const mPos: [number, number] = [snapshot.mechanicLat, snapshot.mechanicLng];
      points.push(mPos);
      if (!mechMarkerRef.current) {
        mechMarkerRef.current = L.marker(mPos, { icon: makePin('#c8ff00', 'M') }).addTo(map);
      } else {
        mechMarkerRef.current.setLatLng(mPos);
      }
    }

    if (snapshot?.destLat != null && snapshot?.destLng != null) {
      const dPos: [number, number] = [snapshot.destLat, snapshot.destLng];
      points.push(dPos);
      if (!destMarkerRef.current) {
        destMarkerRef.current = L.marker(dPos, { icon: makePin('#38bdf8', 'D') }).addTo(map);
      } else {
        destMarkerRef.current.setLatLng(dPos);
      }
    }

    if (points.length === 2) {
      if (!routeLineRef.current) {
        routeLineRef.current = L.polyline(points, { color: '#c8ff00', weight: 3, dashArray: '6 6' }).addTo(map);
      } else {
        routeLineRef.current.setLatLngs(points);
      }
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    } else if (points.length === 1) {
      map.setView(points[0], 15);
    }
  }, [snapshot, isTrackingStage]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      mechMarkerRef.current = null;
      destMarkerRef.current = null;
      routeLineRef.current = null;
    };
  }, []);

  if (!isTrackingStage) return null;

  return (
    <div className="p-5 rounded-2xl bg-white/[0.02] border border-accent/30 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Navigation className="w-4 h-4 text-accent animate-pulse" />
          <span className="text-xs font-black uppercase tracking-widest text-white">
            Live {snapshot?.leg || (activeStatus.includes('DELIVERY') ? 'DELIVERY' : 'PICKUP')} Tracking
          </span>
        </div>
        {snapshot?.etaMinutes != null && (
          <span className="px-3 py-1 rounded-full bg-accent/15 border border-accent/40 text-accent text-[10px] font-black uppercase tracking-widest">
            ETA ~{snapshot.etaMinutes} min
          </span>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">{error}</div>
      )}

      {snapshot?.stale && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          Location unavailable — no GPS update received in the last 60 seconds.
        </div>
      )}

      <div ref={mapContainerRef} className="h-56 w-full rounded-xl overflow-hidden border border-white/10 bg-black/50" />

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex items-center gap-3">
          <span className="font-bold text-white">{snapshot?.mechanicName || 'Assigned Mechanic'}</span>
          {snapshot?.mechanicPhone && (
            <a href={`tel:${snapshot.mechanicPhone}`} className="flex items-center gap-1 text-accent hover:underline">
              <Phone className="w-3.5 h-3.5" /> {snapshot.mechanicPhone}
            </a>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-slate-400">
          <Clock className="w-3.5 h-3.5" />
          {snapshot?.secondsSinceUpdate != null
            ? `Last updated ${snapshot.secondsSinceUpdate} seconds ago`
            : 'Waiting for first GPS ping...'}
        </div>
      </div>
    </div>
  );
};
