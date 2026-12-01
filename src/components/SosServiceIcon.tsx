import React, { useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CircleDot,
  Droplet,
  Fuel,
  KeyRound,
  Truck,
  Wrench,
  Zap,
} from 'lucide-react';
import { cn } from '../lib/utils';

interface SosServiceIconProps {
  iconUrl?: string | null;
  name: string;
  className?: string;
}

export const SosServiceIcon: React.FC<SosServiceIconProps> = ({ iconUrl, name, className }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (iconUrl && (iconUrl.startsWith('http') || iconUrl.startsWith('data:')) && !imgFailed) {
    return (
      <img
        src={iconUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className={cn('w-8 h-8 rounded-xl object-contain', className)}
      />
    );
  }

  const key = (iconUrl || name || '').toLowerCase();
  let Icon = AlertTriangle;
  if (key.includes('tyre') || key.includes('tire') || key.includes('puncture')) Icon = CircleDot;
  else if (key.includes('fuel') || key.includes('petrol') || key.includes('diesel')) Icon = Fuel;
  else if (key.includes('battery') || key.includes('jump')) Icon = BatteryCharging;
  else if (key.includes('fluid') || key.includes('leak') || key.includes('coolant')) Icon = Droplet;
  else if (key.includes('engine')) Icon = Wrench;
  else if (key.includes('tow')) Icon = Truck;
  else if (key.includes('breakdown') || key.includes('start')) Icon = Zap;
  else if (key.includes('lock') || key.includes('key')) Icon = KeyRound;

  return <Icon className={cn('w-6 h-6 text-accent', className)} />;
};
