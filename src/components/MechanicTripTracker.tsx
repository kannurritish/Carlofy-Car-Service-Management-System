import React, { useEffect, useRef, useState } from 'react';
import { Navigation, Radio, MapPinOff, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';

interface MechanicTripTrackerProps {
  requestId: number | string;
  status: string;
  onUpdated: () => void;
}

export const MechanicTripTracker: React.FC<MechanicTripTrackerProps> = ({
  requestId,
  status,
  onUpdated,
}) => {
  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<any>(null);
  const lastSentRef = useRef<number>(0);

  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [lastCoords, setLastCoords] = useState<{ lat: number; lng: number; at: string } | null>(null);

  const isTripActive = status === 'ON_THE_WAY_PICKUP' || status === 'ON_THE_WAY_DELIVERY';
  const canStartTrip = status === 'PICKUP_SCHEDULED' || status === 'OUT_FOR_DELIVERY';
  const activeLeg = status.includes('DELIVERY') ? 'DELIVERY' : 'PICKUP';

  const stopTracking = async () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {}
      wakeLockRef.current = null;
    }
    setSharing(false);
  };

  useEffect(() => {
    if (!isTripActive) {
      stopTracking();
      return;
    }

    if (!window.isSecureContext && window.location.hostname !== 'localhost') {
      setGeoError('HTTPS is required for live GPS geolocation. Open Carlofy over HTTPS.');
      return;
    }
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by this browser.');
      return;
    }

    // Request screen wake lock during active trip
    if ('wakeLock' in navigator) {
      (navigator as any).wakeLock.request('screen').then((lock: any) => {
        wakeLockRef.current = lock;
      }).catch(() => {});
    }

    setGeoError(null);
    setSharing(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - lastSentRef.current < 5000) return; // Send every 5-10 seconds
        lastSentRef.current = now;

        try {
          await api.post('/mechanic/location', {
            requestId: Number(requestId),
            leg: activeLeg,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            speed: pos.coords.speed,
            heading: pos.coords.heading,
          });
          setLastCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            at: new Date().toLocaleTimeString(),
          });
        } catch {}
      },
      (err) => {
        setSharing(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission denied. Please enable GPS location in browser settings so the customer can track arrival.');
        } else {
          setGeoError(err.message || 'Unable to acquire GPS location.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => {
      stopTracking();
    };
  }, [isTripActive, requestId, activeLeg]);

  const handleStartTrip = async () => {
    setBusy(true);
    setGeoError(null);
    try {
      await api.post(`/mechanic/jobs/${requestId}/trip/start`);
      onUpdated();
    } catch (err: any) {
      setGeoError(err?.response?.data?.message || 'Failed to start trip.');
    } finally {
      setBusy(false);
    }
  };

  const handleArrived = async () => {
    setBusy(true);
    try {
      await stopTracking();
      await api.post(`/mechanic/jobs/${requestId}/trip/arrived`);
      onUpdated();
    } catch (err: any) {
      setGeoError(err?.response?.data?.message || 'Failed to mark arrived.');
    } finally {
      setBusy(false);
    }
  };

  if (!canStartTrip && !isTripActive) return null;

  return (
    <div className="glass-card p-6 sm:p-8 space-y-4 lg:col-span-2 border-accent/30">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-accent">
            {activeLeg} Trip Controls
          </span>
          <h3 className="text-lg font-black text-white uppercase italic mt-1">
            {canStartTrip ? `Ready to Start ${activeLeg} Trip` : `En Route (${activeLeg})`}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {canStartTrip
              ? 'Tap Start Trip to enable live GPS sharing with the customer and admin.'
              : 'Tap "I\'ve Arrived" when you reach the location to stop tracking and record the condition video.'}
          </p>
        </div>

        {sharing && (
          <div className="px-4 py-2 rounded-full bg-accent/15 border border-accent/40 text-accent text-xs font-black uppercase tracking-widest flex items-center gap-2">
            <Radio className="w-4 h-4 animate-pulse" />
            Location sharing is ON
          </div>
        )}
      </div>

      {geoError && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
          <MapPinOff className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{geoError}</span>
        </div>
      )}

      {lastCoords && isTripActive && (
        <div className="text-xs text-slate-400 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-accent hidden" />
          <CheckCircle2 className="w-3.5 h-3.5 text-accent" />
          Last GPS ping: {lastCoords.lat.toFixed(5)}, {lastCoords.lng.toFixed(5)} at {lastCoords.at}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {canStartTrip && (
          <button
            type="button"
            disabled={busy}
            onClick={handleStartTrip}
            className="btn-primary py-3.5 px-8 flex items-center gap-2 disabled:opacity-50"
          >
            <Navigation className="w-4 h-4" />
            {busy ? 'Starting...' : `Start ${activeLeg === 'PICKUP' ? 'Pickup' : 'Delivery'} Trip`}
          </button>
        )}

        {isTripActive && (
          <button
            type="button"
            disabled={busy}
            onClick={handleArrived}
            className="btn-primary py-3.5 px-8 flex items-center gap-2 disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {busy ? 'Updating...' : "I've Arrived"}
          </button>
        )}
      </div>
    </div>
  );
};
