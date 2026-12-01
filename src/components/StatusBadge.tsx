import { Clock, Settings, CheckCircle2, AlertCircle, Wrench, Search, FileText, ThumbsUp, ThumbsDown, Archive, Truck, PackageCheck } from 'lucide-react';
import { ServiceStatus } from '../types';
import { cn } from '../lib/utils';

export const StatusBadge = ({ status }: { status: ServiceStatus }) => {
  const styles: Record<string, string> = {
    REQUESTED: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    PENDING: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    ASSIGNED: "bg-sky-500/10 text-sky-400 border-sky-500/20",
    PICKUP_SCHEDULED: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
    ON_THE_WAY_PICKUP: "bg-accent/15 text-accent border-accent/40",
    ARRIVED_PICKUP: "bg-cyan-500/20 text-cyan-200 border-cyan-400/40",
    VIDEO_PENDING_VERIFICATION: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    VIDEO_VERIFIED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
    DISPUTED: "bg-rose-500/20 text-rose-300 border-rose-500/40",
    PICKED_UP: "bg-teal-500/10 text-teal-300 border-teal-500/30",
    INSPECTION: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
    ESTIMATE_SENT: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    ESTIMATE_APPROVED: "bg-lime-500/10 text-lime-400 border-lime-500/20",
    ESTIMATE_REJECTED: "bg-rose-500/10 text-rose-400 border-rose-500/20",
    IN_PROGRESS: "bg-accent/10 text-accent border-accent/20",
    COMPLETED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    OUT_FOR_DELIVERY: "bg-purple-500/10 text-purple-300 border-purple-500/30",
    ON_THE_WAY_DELIVERY: "bg-accent/15 text-accent border-accent/40",
    ARRIVED_DELIVERY: "bg-purple-500/20 text-purple-200 border-purple-400/40",
    DELIVERED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    CLOSED: "bg-slate-500/10 text-slate-300 border-slate-500/20",
    CANCELLED: "bg-rose-500/10 text-rose-400 border-rose-500/20",
  };

  const icons: Record<string, any> = {
    REQUESTED: <Clock className="w-3 h-3 mr-1" />,
    PENDING: <Clock className="w-3 h-3 mr-1" />,
    ASSIGNED: <Wrench className="w-3 h-3 mr-1" />,
    PICKUP_SCHEDULED: <Truck className="w-3 h-3 mr-1" />,
    ON_THE_WAY_PICKUP: <Truck className="w-3 h-3 mr-1 animate-pulse" />,
    ARRIVED_PICKUP: <Truck className="w-3 h-3 mr-1" />,
    VIDEO_PENDING_VERIFICATION: <Clock className="w-3 h-3 mr-1" />,
    VIDEO_VERIFIED: <CheckCircle2 className="w-3 h-3 mr-1" />,
    DISPUTED: <AlertCircle className="w-3 h-3 mr-1" />,
    PICKED_UP: <PackageCheck className="w-3 h-3 mr-1" />,
    INSPECTION: <Search className="w-3 h-3 mr-1" />,
    ESTIMATE_SENT: <FileText className="w-3 h-3 mr-1" />,
    ESTIMATE_APPROVED: <ThumbsUp className="w-3 h-3 mr-1" />,
    ESTIMATE_REJECTED: <ThumbsDown className="w-3 h-3 mr-1" />,
    IN_PROGRESS: <Settings className="w-3 h-3 mr-1 animate-spin-slow" />,
    COMPLETED: <CheckCircle2 className="w-3 h-3 mr-1" />,
    OUT_FOR_DELIVERY: <Truck className="w-3 h-3 mr-1" />,
    ON_THE_WAY_DELIVERY: <Truck className="w-3 h-3 mr-1 animate-pulse" />,
    ARRIVED_DELIVERY: <Truck className="w-3 h-3 mr-1" />,
    DELIVERED: <CheckCircle2 className="w-3 h-3 mr-1" />,
    CLOSED: <Archive className="w-3 h-3 mr-1" />,
    CANCELLED: <AlertCircle className="w-3 h-3 mr-1" />,
  };

  const style = styles[status] || "bg-white/5 text-slate-300 border-white/10";
  const icon = icons[status] || <Clock className="w-3 h-3 mr-1" />;

  return (
    <span className={cn("px-3 py-1 rounded-full text-[10px] uppercase tracking-widest font-black border flex items-center w-fit whitespace-nowrap", style)}>
      {icon}
      {status.replace(/_/g, ' ')}
    </span>
  );
};
