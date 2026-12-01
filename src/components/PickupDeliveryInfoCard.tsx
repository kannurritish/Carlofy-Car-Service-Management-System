import React from 'react';
import { MapPin, Phone, ExternalLink, Truck } from 'lucide-react';
import { ServiceRequest } from '../types';

interface PickupDeliveryInfoCardProps {
  request: ServiceRequest;
  compact?: boolean;
}

export const PickupDeliveryInfoCard: React.FC<PickupDeliveryInfoCardProps> = ({
  request,
  compact = false,
}) => {
  const isPickup =
    request.pickupRequired ||
    request.dropoffType === 'PICKUP_DELIVERY' ||
    Boolean(request.pickupAddressSnapshot || request.pickupAddress);

  if (!isPickup) {
    if (compact) return null;
    return (
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center justify-between">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
          <Truck className="w-3.5 h-3.5 text-slate-500" /> Handover Mode
        </span>
        <span className="text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300">
          Self Drop-off
        </span>
      </div>
    );
  }

  const pickupText = request.pickupAddressSnapshot || request.pickupAddress || '—';
  const deliveryText = request.deliveryAddressSnapshot || pickupText;
  const sameAddress =
    pickupText === deliveryText &&
    request.pickupContactPhone === request.deliveryContactPhone;

  if (compact) {
    return (
      <div className="mt-2 p-2.5 rounded-xl bg-accent/[0.06] border border-accent/20 space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px] font-black text-accent uppercase tracking-widest">
            Free Pickup & Delivery
          </span>
          {request.pickupLatitude != null && request.pickupLongitude != null && (
            <a
              href={`https://www.google.com/maps?q=${request.pickupLatitude},${request.pickupLongitude}`}
              target="_blank"
              rel="noreferrer"
              className="text-[9px] font-black text-accent uppercase flex items-center gap-1 hover:underline"
            >
              Open in Maps <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>
        <p className="text-slate-200 leading-snug">{pickupText}</p>
        {(request.pickupContactPhone || request.pickupInstructions) && (
          <p className="text-[10px] text-slate-400">
            {request.pickupContactName ? `${request.pickupContactName} • ` : ''}
            {request.pickupContactPhone || ''}
            {request.pickupInstructions ? ` • "${request.pickupInstructions}"` : ''}
          </p>
        )}
        {!sameAddress && (
          <p className="text-[10px] text-slate-300 pt-1 border-t border-white/5">
            <span className="text-slate-500 font-black uppercase text-[9px] mr-1">Deliver to:</span>
            {deliveryText}
            {request.deliveryLatitude != null && request.deliveryLongitude != null && (
              <a
                href={`https://www.google.com/maps?q=${request.deliveryLatitude},${request.deliveryLongitude}`}
                target="_blank"
                rel="noreferrer"
                className="ml-2 text-accent font-black uppercase hover:underline inline-flex items-center gap-0.5"
              >
                Maps <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="p-4 rounded-2xl bg-accent/[0.04] border border-accent/20 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-black text-accent uppercase tracking-widest flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" /> Pickup Address (Free)
          </span>
          {request.pickupLatitude != null && request.pickupLongitude != null && (
            <a
              href={`https://www.google.com/maps?q=${request.pickupLatitude},${request.pickupLongitude}`}
              target="_blank"
              rel="noreferrer"
              className="text-[10px] font-black text-accent uppercase tracking-widest flex items-center gap-1 hover:underline"
            >
              Open in Maps <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
        <p className="text-xs font-semibold text-white leading-relaxed">{pickupText}</p>
        {(request.pickupContactName || request.pickupContactPhone) && (
          <p className="text-[11px] text-slate-300 flex items-center gap-1.5">
            <Phone className="w-3 h-3 text-emerald-400" />
            <span>
              {request.pickupContactName ? `${request.pickupContactName} • ` : ''}
              <span className="font-mono">{request.pickupContactPhone}</span>
            </span>
          </p>
        )}
        {request.pickupInstructions && (
          <p className="text-[11px] text-slate-400 bg-black/30 rounded-xl px-3 py-2 border border-white/5">
            <span className="text-[9px] font-black uppercase text-slate-500 block">Instructions</span>
            {request.pickupInstructions}
          </p>
        )}
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5" /> Delivery Address (Free)
          </span>
          {request.deliveryLatitude != null && request.deliveryLongitude != null && (
            <a
              href={`https://www.google.com/maps?q=${request.deliveryLatitude},${request.deliveryLongitude}`}
              target="_blank"
              rel="noreferrer"
              className="text-[10px] font-black text-accent uppercase tracking-widest flex items-center gap-1 hover:underline"
            >
              Open in Maps <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
        <p className="text-xs font-semibold text-white leading-relaxed">
          {deliveryText}
          {sameAddress && (
            <span className="ml-2 text-[9px] font-black text-slate-400 uppercase">(Same as pickup)</span>
          )}
        </p>
        {(request.deliveryContactName || request.deliveryContactPhone) && (
          <p className="text-[11px] text-slate-300 flex items-center gap-1.5">
            <Phone className="w-3 h-3 text-emerald-400" />
            <span>
              {request.deliveryContactName ? `${request.deliveryContactName} • ` : ''}
              <span className="font-mono">{request.deliveryContactPhone}</span>
            </span>
          </p>
        )}
        {request.deliveryInstructions && (
          <p className="text-[11px] text-slate-400 bg-black/30 rounded-xl px-3 py-2 border border-white/5">
            <span className="text-[9px] font-black uppercase text-slate-500 block">Instructions</span>
            {request.deliveryInstructions}
          </p>
        )}
      </div>
    </div>
  );
};
