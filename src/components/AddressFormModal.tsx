import React, { useState, useRef } from 'react';
import { motion } from 'motion/react';
import {
  MapPin,
  Navigation,
  X,
  AlertCircle,
  Check,
  ExternalLink,
  Home,
  Briefcase,
  Tag
} from 'lucide-react';
import { Address } from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

interface AddressFormModalProps {
  initialAddress?: Address | null;
  defaultContactName?: string;
  defaultContactPhone?: string;
  onClose: () => void;
  onSaved: (saved: Address) => void;
}

const PRESET_LABELS = ['Home', 'Office', 'Other'] as const;

export const formatAddressText = (a: Partial<Address>) => {
  const parts: string[] = [];
  if (a.house?.trim()) parts.push(a.house.trim());
  if (a.street?.trim()) parts.push(a.street.trim());
  if (a.area?.trim()) parts.push(a.area.trim());
  if (a.landmark?.trim()) parts.push(`Near ${a.landmark.trim()}`);
  const cityState = [a.city?.trim(), a.state?.trim()].filter(Boolean).join(', ');
  if (cityState) {
    parts.push(a.pincode?.trim() ? `${cityState} - ${a.pincode.trim()}` : cityState);
  } else if (a.pincode?.trim()) {
    parts.push(a.pincode.trim());
  }
  return parts.join(', ');
};

export const AddressFormModal: React.FC<AddressFormModalProps> = ({
  initialAddress,
  defaultContactName = '',
  defaultContactPhone = '',
  onClose,
  onSaved,
}) => {
  const isPreset = initialAddress
    ? PRESET_LABELS.includes(initialAddress.label as (typeof PRESET_LABELS)[number])
    : true;

  const [labelType, setLabelType] = useState<'Home' | 'Office' | 'Other' | 'Custom'>(
    initialAddress
      ? isPreset
        ? (initialAddress.label as 'Home' | 'Office' | 'Other')
        : 'Custom'
      : 'Home'
  );
  const [customLabel, setCustomLabel] = useState(
    initialAddress && !isPreset ? initialAddress.label : ''
  );

  const [contactName, setContactName] = useState(
    initialAddress?.contactName || defaultContactName
  );
  const [contactPhone, setContactPhone] = useState(
    initialAddress?.contactPhone || defaultContactPhone
  );
  const [house, setHouse] = useState(initialAddress?.house || '');
  const [street, setStreet] = useState(initialAddress?.street || '');
  const [area, setArea] = useState(initialAddress?.area || '');
  const [landmark, setLandmark] = useState(initialAddress?.landmark || '');
  const [city, setCity] = useState(initialAddress?.city || '');
  const [state, setState] = useState(initialAddress?.state || '');
  const [pincode, setPincode] = useState(initialAddress?.pincode || '');
  const [instructions, setInstructions] = useState(initialAddress?.instructions || '');
  const [isDefault, setIsDefault] = useState<boolean>(initialAddress?.isDefault ?? false);

  const [latitude, setLatitude] = useState<number | null>(
    initialAddress?.latitude ?? null
  );
  const [longitude, setLongitude] = useState<number | null>(
    initialAddress?.longitude ?? null
  );

  const [showPinMap, setShowPinMap] = useState<boolean>(
    initialAddress?.latitude != null && initialAddress?.longitude != null
  );
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  // Draggable interactive map pin surface state
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [draggingPin, setDraggingPin] = useState(false);
  const [centerCoords, setCenterCoords] = useState<{ lat: number; lng: number }>({
    lat: initialAddress?.latitude ?? 12.9716,
    lng: initialAddress?.longitude ?? 77.5946,
  });

  const resolvedLabel = labelType === 'Custom' ? customLabel.trim() : labelType;

  const handleUseCurrentLocation = () => {
    setGeoNotice(null);
    if (!navigator.geolocation) {
      setGeoNotice('Browser geolocation is unavailable. You can still type your address or drop a pin manually.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);
        setCenterCoords({ lat, lng });
        setShowPinMap(true);
        setGeoNotice(`GPS coordinates captured (${lat}, ${lng}). Drag the pin to fine-tune if needed.`);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setGeoNotice(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enter your address fields manually or adjust the pin.'
            : 'Could not detect GPS location. Enter your address fields manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Interactive draggable pin mapping (+/- 0.025 deg viewport around centerCoords)
  const SPAN = 0.03;
  const updatePinFromPointer = (clientX: number, clientY: number) => {
    if (!mapRef.current) return;
    const rect = mapRef.current.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const nextLat = Number((centerCoords.lat + (0.5 - ry) * SPAN).toFixed(6));
    const nextLng = Number((centerCoords.lng + (rx - 0.5) * SPAN).toFixed(6));
    setLatitude(nextLat);
    setLongitude(nextLng);
  };

  const pinOffsetPercent = () => {
    if (latitude == null || longitude == null) return { x: 50, y: 50 };
    const x = 50 + ((longitude - centerCoords.lng) / SPAN) * 100;
    const y = 50 - ((latitude - centerCoords.lat) / SPAN) * 100;
    return {
      x: Math.max(6, Math.min(94, x)),
      y: Math.max(8, Math.min(92, y)),
    };
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!resolvedLabel) next.label = 'Address label is required';
    if (!contactName.trim()) next.contactName = 'Contact name is required';
    if (!contactPhone.trim() || contactPhone.replace(/\D/g, '').length < 10) {
      next.contactPhone = 'Enter a valid phone number (at least 10 digits)';
    }
    if (!house.trim()) next.house = 'House / flat number is required';
    if (!street.trim()) next.street = 'Street / road name is required';
    if (!area.trim()) next.area = 'Area / locality is required';
    if (!city.trim()) next.city = 'City is required';
    if (!state.trim()) next.state = 'State is required';
    if (!/^[0-9]{6}$/.test(pincode.trim())) {
      next.pincode = 'Pincode must be a valid 6-digit number';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = {
        label: resolvedLabel,
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        house: house.trim(),
        street: street.trim(),
        area: area.trim(),
        landmark: landmark.trim() || null,
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        latitude,
        longitude,
        instructions: instructions.trim() || null,
        isDefault,
      };

      const res = initialAddress
        ? await api.put(`/addresses/${initialAddress.id}`, payload)
        : await api.post('/addresses', payload);
      onSaved(res.data);
    } catch (err: any) {
      setServerError(
        err.response?.data?.message ||
          (typeof err.response?.data === 'string' ? err.response.data : null) ||
          'Failed to save address'
      );
    } finally {
      setSaving(false);
    }
  };

  const pinPos = pinOffsetPercent();

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl overflow-y-auto">
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 12 }}
        className="glass-card w-full max-w-2xl border-accent/25 p-6 md:p-8 my-auto max-h-[92vh] overflow-y-auto custom-scrollbar"
      >
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-accent/15 border border-accent/30 text-accent">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-black text-white italic uppercase tracking-tight">
                {initialAddress ? 'Edit Saved Address' : 'Add New Address'}
              </h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Used for Free Doorstep Pickup & Delivery
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 mt-6">
          {serverError && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Label Selection */}
          <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Address Label*
            </label>
            <div className="flex flex-wrap gap-2">
              {(['Home', 'Office', 'Other', 'Custom'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setLabelType(opt)}
                  className={cn(
                    'px-4 py-2 rounded-xl border text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all',
                    labelType === opt
                      ? 'bg-accent text-black border-accent'
                      : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/30'
                  )}
                >
                  {opt === 'Home' && <Home className="w-3.5 h-3.5" />}
                  {opt === 'Office' && <Briefcase className="w-3.5 h-3.5" />}
                  {(opt === 'Other' || opt === 'Custom') && <Tag className="w-3.5 h-3.5" />}
                  {opt}
                </button>
              ))}
            </div>
            {labelType === 'Custom' && (
              <input
                type="text"
                placeholder="e.g. Mom's House, Garage, Apartment 2..."
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                className="input-field py-3 text-sm mt-2"
              />
            )}
            {errors.label && <p className="text-xs text-rose-400 font-bold">{errors.label}</p>}
          </div>

          {/* Geolocation + Draggable Pin Map Toggle */}
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={locating}
                  className="px-4 py-2 rounded-xl bg-accent/15 border border-accent/30 text-accent text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-accent hover:text-black transition-all disabled:opacity-50"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  {locating ? 'Locating...' : 'Use my current location'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (latitude == null || longitude == null) {
                      setLatitude(centerCoords.lat);
                      setLongitude(centerCoords.lng);
                    }
                    setShowPinMap((s) => !s);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-[10px] font-black uppercase tracking-widest hover:border-white/30"
                >
                  {showPinMap ? 'Hide Pin Map' : 'Adjust Pin on Map'}
                </button>
              </div>
              {latitude != null && longitude != null && (
                <a
                  href={`https://www.google.com/maps?q=${latitude},${longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] font-black text-accent uppercase tracking-widest flex items-center gap-1 hover:underline"
                >
                  Maps Preview <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {geoNotice && <p className="text-[11px] text-amber-300">{geoNotice}</p>}

            {showPinMap && (
              <div className="space-y-2">
                <div
                  ref={mapRef}
                  onPointerDown={(e) => {
                    setDraggingPin(true);
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updatePinFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (draggingPin) updatePinFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => setDraggingPin(false)}
                  className="relative h-40 w-full rounded-xl overflow-hidden border border-accent/30 bg-[#0b0f17] cursor-crosshair select-none touch-none"
                >
                  {/* Stylized coordinate grid overlay */}
                  <div
                    className="absolute inset-0 opacity-25"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(217,255,63,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(217,255,63,0.18) 1px, transparent 1px)',
                      backgroundSize: '28px 28px',
                    }}
                  />
                  <div className="absolute top-2 left-3 text-[9px] font-black text-slate-400 uppercase tracking-widest bg-black/60 px-2 py-1 rounded">
                    Click or drag pin to set pickup coordinates
                  </div>
                  <div
                    className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
                    style={{ left: `${pinPos.x}%`, top: `${pinPos.y}%` }}
                  >
                    <div className="w-8 h-8 rounded-full bg-accent text-black flex items-center justify-center shadow-[0_0_20px_rgba(217,255,63,0.65)] border-2 border-black">
                      <MapPin className="w-4 h-4" />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase">Latitude</label>
                    <input
                      type="number"
                      step="0.000001"
                      value={latitude ?? ''}
                      onChange={(e) => setLatitude(e.target.value ? Number(e.target.value) : null)}
                      placeholder="e.g. 12.971600"
                      className="input-field py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase">Longitude</label>
                    <input
                      type="number"
                      step="0.000001"
                      value={longitude ?? ''}
                      onChange={(e) => setLongitude(e.target.value ? Number(e.target.value) : null)}
                      placeholder="e.g. 77.594600"
                      className="input-field py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Contact Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Contact Name*
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Full name"
                className="input-field py-3 text-sm"
              />
              {errors.contactName && <p className="text-xs text-rose-400 font-bold">{errors.contactName}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Contact Phone*
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="input-field py-3 text-sm"
              />
              {errors.contactPhone && <p className="text-xs text-rose-400 font-bold">{errors.contactPhone}</p>}
            </div>
          </div>

          {/* Structured Address */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                House / Flat No.*
              </label>
              <input
                type="text"
                value={house}
                onChange={(e) => setHouse(e.target.value)}
                placeholder="Flat 402, Green View Apts"
                className="input-field py-3 text-sm"
              />
              {errors.house && <p className="text-xs text-rose-400 font-bold">{errors.house}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Street / Road*
              </label>
              <input
                type="text"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="100 Feet Road"
                className="input-field py-3 text-sm"
              />
              {errors.street && <p className="text-xs text-rose-400 font-bold">{errors.street}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Area / Locality*
              </label>
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Indiranagar"
                className="input-field py-3 text-sm"
              />
              {errors.area && <p className="text-xs text-rose-400 font-bold">{errors.area}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Landmark
              </label>
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="Opposite Metro Station"
                className="input-field py-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                City*
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                className="input-field py-3 text-sm"
              />
              {errors.city && <p className="text-xs text-rose-400 font-bold">{errors.city}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                State*
              </label>
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="Karnataka"
                className="input-field py-3 text-sm"
              />
              {errors.state && <p className="text-xs text-rose-400 font-bold">{errors.state}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Pincode (6 digits)*
              </label>
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="560038"
                className="input-field py-3 text-sm font-mono"
              />
              {errors.pincode && <p className="text-xs text-rose-400 font-bold">{errors.pincode}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Pickup / Delivery Instructions (Optional)
            </label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. Call gate security, basement parking slot B2-14..."
              className="input-field py-3 text-sm min-h-[76px]"
            />
          </div>

          <label className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="w-4 h-4 accent-[#d9ff3f]"
            />
            <span className="text-xs font-bold text-slate-200">
              Set as default address for Free Pickup & Delivery
            </span>
          </label>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3.5 rounded-2xl bg-white/5 border border-white/10 text-slate-300 font-black uppercase text-[10px] tracking-widest hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 btn-primary py-3.5 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Address'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
