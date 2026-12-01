import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

interface LeafletSosMapProps {
  latitude: number;
  longitude: number;
  mechanicLat?: number | null;
  mechanicLng?: number | null;
  draggable?: boolean;
  heightClass?: string;
  onLocationChange?: (coords: { lat: number; lng: number }) => void;
}

const createPinIcon = (bgColor: string, ringColor: string, label: string) =>
  L.divIcon({
    className: 'carlofy-sos-pin',
    html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:32px;height:32px;">
      <span style="position:absolute;inset:-4px;border-radius:9999px;background:${ringColor};opacity:0.45;"></span>
      <span style="position:relative;width:24px;height:24px;border-radius:9999px;background:${bgColor};border:2px solid #08090c;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:10px;color:#08090c;box-shadow:0 4px 12px rgba(0,0,0,0.6);">${label}</span>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });

export const LeafletSosMap: React.FC<LeafletSosMapProps> = ({
  latitude,
  longitude,
  mechanicLat,
  mechanicLng,
  draggable = false,
  heightClass = 'h-64',
  onLocationChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);
  const mechanicMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([latitude, longitude], {
      draggable,
      icon: createPinIcon('#ef4444', 'rgba(239,68,68,0.45)', 'SOS'),
    }).addTo(map);

    if (draggable) {
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onLocationChange?.({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        });
      });

      map.on('click', (e: L.LeafletMouseEvent) => {
        marker.setLatLng(e.latlng);
        onLocationChange?.({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      });
    }

    mapRef.current = map;
    customerMarkerRef.current = marker;

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
      customerMarkerRef.current = null;
      mechanicMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = customerMarkerRef.current;
    if (!map || !marker) return;
    marker.setLatLng([latitude, longitude]);
    map.setView([latitude, longitude], map.getZoom(), { animate: true });
  }, [latitude, longitude]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (mechanicLat != null && mechanicLng != null) {
      if (!mechanicMarkerRef.current) {
        mechanicMarkerRef.current = L.marker([mechanicLat, mechanicLng], {
          draggable: false,
          icon: createPinIcon('#d9ff3f', 'rgba(217,255,63,0.45)', 'M'),
        })
          .bindTooltip('Assigned Mechanic', { permanent: false })
          .addTo(map);
      } else {
        mechanicMarkerRef.current.setLatLng([mechanicLat, mechanicLng]);
      }
    } else if (mechanicMarkerRef.current) {
      mechanicMarkerRef.current.remove();
      mechanicMarkerRef.current = null;
    }
  }, [mechanicLat, mechanicLng]);

  return (
    <div
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-white/10 bg-[#0b0e16] relative z-0`}
    >
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
