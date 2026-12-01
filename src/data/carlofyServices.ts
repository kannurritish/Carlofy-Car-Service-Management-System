import {
  AlertTriangle,
  Truck,
  Wrench,
  Activity,
  Clock,
  ShieldCheck,
  LucideIcon,
} from 'lucide-react';

export interface CarlofyServiceHighlight {
  title: string;
  desc: string;
  icon: LucideIcon;
}

export const CARLOFY_SERVICES: CarlofyServiceHighlight[] = [
  {
    title: '24/7 SOS Roadside Rescue',
    desc: 'Immediate emergency breakdown dispatch for jump-starts, flat tires, towing, and urgent roadside repairs.',
    icon: AlertTriangle,
  },
  {
    title: 'Free Pickup & Delivery',
    desc: 'Complimentary doorstep vehicle pickup and drop-off secured with verified OTP handoff at every step.',
    icon: Truck,
  },
  {
    title: 'Periodic & AC Service',
    desc: 'Complete scheduled maintenance, full AC service, battery care, brakes, and genuine OEM spare parts.',
    icon: Wrench,
  },
  {
    title: 'AI Visual Diagnostics',
    desc: 'Upload fault videos or photos for fast AI-assisted issue detection and mechanic inspection.',
    icon: Activity,
  },
  {
    title: 'Live Tracking & Estimates',
    desc: 'Real-time service progress, photo repair evidence, and transparent upfront estimate approval.',
    icon: Clock,
  },
  {
    title: 'Smart Slots & UPI Pay',
    desc: 'Book real-time workshop slots with easy rescheduling, one-click rebooking, and verified UPI payments.',
    icon: ShieldCheck,
  },
];
