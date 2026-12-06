import { useState, useEffect, FormEvent } from 'react';
import { 
  ClipboardList, 
  CheckCircle2,
  Clock,
  Users,
  Filter,
  LayoutDashboard,
  LogOut,
  ChevronRight,
  Trash2,
  Calendar,
  BarChart3,
  Search,
  X,
  RotateCcw,
  Edit2,
  Wrench,
  UserPlus,
  ShieldCheck,
  Ban,
  Eye,
  Star,
  Smartphone,
  AlertTriangle,
  CalendarClock,
  ShieldAlert,
  LifeBuoy
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell,
  Legend
} from 'recharts';
import { 
  User, 
  ServiceRequest, 
  ServiceStatus,
  DailySlotLoad,
  AdminSosDashboardResponse,
  SosRequestItem,
  AdminTicketPageResponse
} from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { cn } from '../lib/utils';
import { Logo } from '../components/Logo';
import { api } from '../lib/api';
import { ServiceDetailModal } from '../components/ServiceDetailModal';
import { AdminPricingManager } from '../components/AdminPricingManager';
import { AdminPaymentsManager } from '../components/AdminPaymentsManager';
import { AdminUsersManager } from '../components/AdminUsersManager';
import { PickupDeliveryInfoCard } from '../components/PickupDeliveryInfoCard';
import { BillPaymentCard } from '../components/BillPaymentCard';
import { AdminSosDispatch } from '../components/AdminSosDispatch';
import { AdminSupportManager } from '../components/AdminSupportManager';
import { AdminVideoAndTrackingManager } from '../components/AdminVideoAndTrackingManager';
import { AdminPasswordRequestsManager } from '../components/AdminPasswordRequestsManager';
import { Video as VideoIcon, KeyRound } from 'lucide-react';

interface AdminDashboardProps {
  onLogout: () => void;
}

export const AdminDashboard = ({ onLogout }: AdminDashboardProps) => {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'sos' | 'requests' | 'mechanics' | 'users' | 'analytics' | 'pricing' | 'payments' | 'support' | 'video_tracking' | 'password_requests'>('dashboard');
  const [sosRequests, setSosRequests] = useState<SosRequestItem[]>([]);
  const [openSupportTicketsCount, setOpenSupportTicketsCount] = useState<number>(0);
  const [pendingPasswordRequestsCount, setPendingPasswordRequestsCount] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<ServiceStatus | 'ALL'>('ALL');
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [slotSummary, setSlotSummary] = useState<DailySlotLoad[]>([]);
  const [searchModel, setSearchModel] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Mechanics & Assignment state
  const [mechanics, setMechanics] = useState<User[]>([]);
  const [mechanicFilter, setMechanicFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'SUSPENDED'>('ALL');
  const [showCreateMechanic, setShowCreateMechanic] = useState(false);
  const [newMechanic, setNewMechanic] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    specialization: 'Engine & Drivetrain',
    experienceYears: 2,
  });
  const [detailRequestId, setDetailRequestId] = useState<string | null>(null);
  const [collectPaymentRequestId, setCollectPaymentRequestId] = useState<string | null>(null);

  const fetchSosQueue = async () => {
    try {
      const [sosRes, tktRes] = await Promise.all([
        api.get<AdminSosDashboardResponse>('/admin/sos-requests'),
        api.get<AdminTicketPageResponse>('/admin/tickets', { params: { page: 0, size: 1 } }).catch(() => null),
      ]);
      setSosRequests(sosRes.data?.requests || []);
      if (tktRes?.data) {
        setOpenSupportTicketsCount(tktRes.data.openCount ?? 0);
      }
    } catch (err) {
      console.error('Failed to fetch SOS requests summary', err);
    }
  };

  useEffect(() => {
    fetchRequests();
    fetchSlotSummary();
    fetchAnalytics();
    fetchMechanics();
    fetchSosQueue();
    const timer = setInterval(fetchSosQueue, 10000);
    return () => clearInterval(timer);
  }, []);

  const fetchMechanics = async () => {
    try {
      const res = await api.get('/admin/mechanics');
      setMechanics(res.data);
    } catch (err) {
      console.error('Failed to fetch mechanics', err);
    }
  };

  const handleApproveMechanic = async (id: string) => {
    try {
      await api.patch(`/admin/mechanics/${id}/approve`);
      await fetchMechanics();
      await fetchAnalytics();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to approve mechanic');
    }
  };

  const handleSuspendMechanic = async (id: string) => {
    try {
      await api.patch(`/admin/mechanics/${id}/suspend`);
      await fetchMechanics();
      await fetchAnalytics();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to suspend mechanic');
    }
  };

  const handleDeleteMechanic = async (id: string, name: string) => {
    if (!confirm(`Delete mechanic "${name}"? Any newly assigned jobs will return to REQUESTED.`)) {
      return;
    }
    try {
      await api.delete(`/admin/mechanics/${id}`);
      await fetchMechanics();
      await fetchRequests();
      await fetchAnalytics();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete mechanic');
    }
  };

  const handleCreateMechanic = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/admin/mechanics', {
        ...newMechanic,
        experienceYears: Number(newMechanic.experienceYears) || 0,
      });
      setShowCreateMechanic(false);
      setNewMechanic({
        name: '',
        email: '',
        phone: '',
        password: '',
        specialization: 'Engine & Drivetrain',
        experienceYears: 2,
      });
      await fetchMechanics();
      await fetchAnalytics();
      alert('Mechanic account created and approved!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to create mechanic');
    }
  };

  const handleAssignMechanic = async (requestId: string, mechanicId: string) => {
    if (!mechanicId) return;
    try {
      const res = await api.put(`/admin/services/${requestId}/assign`, {
        mechanicId: Number(mechanicId),
      });
      setRequests(prev => prev.map(r => (String(r.id) === String(requestId) ? res.data : r)));
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to assign mechanic');
    }
  };

// Keep filterDate as a dependency for slots if needed, but requests now have their own filters



  const fetchAnalytics = async () => {
    try {
      const response = await api.get('/admin/analytics');
      setAnalyticsData(response.data);
    } catch (err) {
      console.error('Failed to fetch analytics', err);
    }
  };


  const fetchSlotSummary = async () => {
    try {
      const response = await api.get('/admin/slots/summary?days=4');
      setSlotSummary(response.data);
    } catch (err) {
      console.error('Failed to fetch slot load summary', err);
    }
  };

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (searchModel) params.append('carModel', searchModel);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const response = await api.get('/services/all?' + params.toString());
      setRequests(response.data);
    } catch (err) {
      console.error('Failed to fetch requests', err);
    } finally {
      setLoading(false);
    }
  };

  const clearFilters = () => {
    setStatusFilter('ALL');
    setSearchModel('');
    setStartDate('');
    setEndDate('');
    // The useEffect won't trigger if I just clear these unless I call fetchRequests
    // Actually, I'll add a trigger or just call it
  };
  
  useEffect(() => {
    fetchRequests();
  }, [statusFilter]); // statusFilter still triggers immediately

  const deleteRequest = async (id: number) => {
    if (confirm('Are you sure you want to delete this specific service record?')) {
      try {
        await api.delete(`/services/${id}`);
        setRequests(prev => prev.filter(r => r.id !== id));
      } catch (err) {
        alert('Failed to delete service record');
      }
    }
  };

  const filteredRequests = requests;
  const approvedMechanics = mechanics.filter(m => m.approvalStatus === 'APPROVED');
  const filteredMechanics = mechanicFilter === 'ALL'
    ? mechanics
    : mechanics.filter(m => m.approvalStatus === mechanicFilter);

  const SidebarItem = ({ id, icon: Icon, label }: { id: typeof activeTab, icon: any, label: string }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={cn(
        "w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all group",
        activeTab === id 
          ? "bg-accent text-black font-black shadow-[0_0_30px_rgba(217,255,63,0.3)]" 
          : "text-slate-500 hover:text-white hover:bg-white/[0.03]"

      )}
    >
      <div className="flex items-center space-x-4">
        <Icon className={cn("w-5 h-5", activeTab === id ? "text-black" : "text-slate-500 group-hover:text-accent")} />
        <span className="uppercase tracking-widest text-xs font-black italic">{label}</span>
      </div>
      {activeTab === id && <ChevronRight className="w-4 h-4" />}
    </button>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-transparent relative overflow-hidden">
      {/* Sidebar */}
      <aside className="w-80 border-r border-white/5 bg-[#08090c] p-8 hidden lg:flex flex-col relative z-20">
        <div className="mb-16">
          <Logo size="md" />
        </div>

        <nav className="flex-1 space-y-3">
          <button
            type="button"
            onClick={() => setActiveTab('sos')}
            className={cn(
              "w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all border",
              activeTab === 'sos'
                ? "bg-rose-500 text-white border-rose-400 font-black shadow-[0_0_24px_rgba(244,63,94,0.4)]"
                : "bg-rose-500/15 border-rose-500/35 text-rose-300 hover:bg-rose-500 hover:text-white"
            )}
          >
            <div className="flex items-center space-x-4">
              <ShieldAlert className="w-5 h-5" />
              <span className="uppercase tracking-widest text-xs font-black italic">SOS Dispatch</span>
            </div>
            {sosRequests.filter((s) => !['CLOSED', 'CANCELLED'].includes(s.status)).length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white text-rose-600 text-[10px] font-black">
                {sosRequests.filter((s) => !['CLOSED', 'CANCELLED'].includes(s.status)).length}
              </span>
            )}
          </button>
          <SidebarItem id="dashboard" icon={LayoutDashboard} label="Dashboard" />
          <SidebarItem id="requests" icon={ClipboardList} label="Service Requests" />
          <SidebarItem id="video_tracking" icon={VideoIcon} label="Video & Tracking" />
          <SidebarItem id="mechanics" icon={Wrench} label="Mechanics" />
          <SidebarItem id="users" icon={Users} label="Users" />
          <button
            type="button"
            onClick={() => setActiveTab('password_requests')}
            className={cn(
              "w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all group",
              activeTab === 'password_requests'
                ? "bg-accent text-black font-black shadow-[0_0_30px_rgba(217,255,63,0.3)]"
                : "text-slate-500 hover:text-white hover:bg-white/[0.03]"
            )}
          >
            <div className="flex items-center space-x-4">
              <KeyRound className={cn("w-5 h-5", activeTab === 'password_requests' ? "text-black" : "text-slate-500 group-hover:text-accent")} />
              <span className="uppercase tracking-widest text-xs font-black italic">Password Requests</span>
            </div>
            <div className="flex items-center gap-2">
              {pendingPasswordRequestsCount > 0 && (
                <span className={cn(
                  "px-2 py-0.5 rounded-full text-[10px] font-black",
                  activeTab === 'password_requests' ? "bg-black text-accent" : "bg-accent text-black"
                )}>
                  {pendingPasswordRequestsCount}
                </span>
              )}
              {activeTab === 'password_requests' && <ChevronRight className="w-4 h-4" />}
            </div>
          </button>
          <SidebarItem id="pricing" icon={BarChart3} label="Pricing Control" />
          <SidebarItem id="payments" icon={Smartphone} label="Payments & UPI" />
          <button
            type="button"
            onClick={() => setActiveTab('support')}
            className={cn(
              "w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all group",
              activeTab === 'support'
                ? "bg-accent text-black font-black shadow-[0_0_30px_rgba(217,255,63,0.3)]"
                : "text-slate-500 hover:text-white hover:bg-white/[0.03]"
            )}
          >
            <div className="flex items-center space-x-4">
              <LifeBuoy className={cn("w-5 h-5", activeTab === 'support' ? "text-black" : "text-slate-500 group-hover:text-accent")} />
              <span className="uppercase tracking-widest text-xs font-black italic">Support</span>
            </div>
            <div className="flex items-center gap-2">
              {openSupportTicketsCount > 0 && (
                <span className={cn(
                  "px-2 py-0.5 rounded-full text-[10px] font-black",
                  activeTab === 'support' ? "bg-black text-accent" : "bg-accent text-black"
                )}>
                  {openSupportTicketsCount}
                </span>
              )}
              {activeTab === 'support' && <ChevronRight className="w-4 h-4" />}
            </div>
          </button>
          <SidebarItem id="analytics" icon={BarChart3} label="Analytics" />
        </nav>

        <button 
          onClick={onLogout}
          className="mt-auto flex items-center space-x-4 px-6 py-4 text-slate-500 hover:text-red-500 transition-colors group"
        >
          <LogOut className="w-5 h-5 group-hover:rotate-12 transition-transform" />
          <span className="uppercase tracking-widest text-xs font-black italic">Logout</span>
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 lg:p-12 relative z-10 overflow-y-auto">
        {/* Top Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-12 gap-8">
          <div>
            <h1 className="text-4xl font-black text-white tracking-tight italic uppercase">
              {activeTab === 'dashboard'
                ? 'Coordinator Dashboard'
                : activeTab === 'sos'
                ? 'SOS Emergency Dispatch'
                : activeTab === 'payments'
                ? 'Payments & UPI Settings'
                : activeTab === 'mechanics'
                ? 'Mechanic Roster'
                : activeTab === 'analytics'
                ? 'Performance Analytics'
                : 'Service Operations'}
            </h1>
            <p className="text-slate-500 font-medium mt-2">Welcome back, Operations Coordinator</p>
          </div>
          
          <div className="flex items-center space-x-4">
            {sosRequests.filter((s) => !['CLOSED', 'CANCELLED'].includes(s.status)).length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('sos')}
                className="px-4 py-2.5 rounded-2xl bg-rose-500 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-[0_0_20px_rgba(244,63,94,0.35)] animate-pulse"
              >
                <ShieldAlert className="w-4 h-4" />
                {sosRequests.filter((s) => !['CLOSED', 'CANCELLED'].includes(s.status)).length} Active SOS
              </button>
            )}
            <div className="w-12 h-12 rounded-2xl bg-accent flex items-center justify-center shadow-[0_0_15px_rgba(217,255,63,0.3)]">
              <span className="text-black font-black italic">AD</span>
            </div>
          </div>
        </div>

        {/* Overdue Unpaid Delivered Alert */}
        {requests.some((r) => r.paymentOverdue) && (
          <div className="mb-8 p-5 rounded-3xl bg-rose-500/10 border border-rose-500/35 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-black text-rose-300 uppercase tracking-widest">
                  Payment Alert: {requests.filter((r) => r.paymentOverdue).length} Delivered Request(s) Unpaid &gt; {analyticsData?.unpaidDeliveredAlertHours ?? 24}h
                </p>
                <p className="text-xs text-rose-200/80 mt-1">
                  {requests
                    .filter((r) => r.paymentOverdue)
                    .map((r) => `SR-${r.id} (${r.user?.name || 'Customer'} • ₹${(r.finalAmount || r.cost || 0).toLocaleString()})`)
                    .join(', ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className="px-4 py-2 rounded-xl bg-rose-500 text-white text-[10px] font-black uppercase tracking-widest shrink-0"
            >
              Review Flagged Requests
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-12">
            {/* Priority SOS Emergency Queue above normal requests (oldest first) */}
            {sosRequests.filter((s) => !['CLOSED', 'CANCELLED'].includes(s.status)).length > 0 && (
              <div className="glass-card p-6 md:p-8 border-rose-500/45 bg-rose-500/[0.04] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-black text-white uppercase italic flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-rose-400" />
                    Urgent SOS Requests (Oldest First)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('sos')}
                    className="px-4 py-2 rounded-xl bg-rose-500 text-white text-[10px] font-black uppercase tracking-wider"
                  >
                    Open SOS Dispatch
                  </button>
                </div>
                <div className="space-y-3">
                  {sosRequests
                    .filter((s) => !['CLOSED', 'CANCELLED'].includes(s.status))
                    .map((sos) => (
                      <div
                        key={sos.id}
                        className={cn(
                          'p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 bg-black/35',
                          sos.unassignedOverdue || sos.unacceptedOverdue
                            ? 'border-rose-500'
                            : 'border-rose-500/25'
                        )}
                      >
                        <div>
                          <p className="text-sm font-black text-white italic">
                            SOS #{sos.id} • {sos.sosServiceName}{' '}
                            <span className="text-rose-300 text-xs font-bold not-italic">({sos.status})</span>
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {sos.customerName} ({sos.contactPhone}) • {sos.vehicleBrand} {sos.vehicleModel} •{' '}
                            {sos.addressText} • Waiting {sos.minutesWaiting}m
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('sos')}
                          className="px-3.5 py-1.5 rounded-xl bg-accent text-black text-[10px] font-black uppercase"
                        >
                          Manage
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Stats Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {[
                { label: 'Unassigned Requests', value: requests.filter(r => r.status === 'REQUESTED' || r.status === 'PENDING').length, icon: Clock, color: 'text-yellow-400', bg: 'bg-yellow-400/10' },
                { label: 'Active Pipeline', value: requests.filter(r => !['REQUESTED', 'PENDING', 'COMPLETED', 'CLOSED'].includes(r.status)).length, icon: Wrench, color: 'text-sky-400', bg: 'bg-sky-400/10' },
                { label: 'Completed / Closed', value: requests.filter(r => r.status === 'COMPLETED' || r.status === 'CLOSED').length, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-400/10' },
                { label: 'Pending Mechanics', value: mechanics.filter(m => m.approvalStatus === 'PENDING').length, icon: Users, color: 'text-accent', bg: 'bg-accent/10' },
              ].map((stat, i) => (
                <div key={i} className="glass-card p-8 group glass-card-hover">
                  <div className="flex items-center justify-between mb-8">
                    <div className={cn("p-5 rounded-2xl transition-transform group-hover:scale-110", stat.bg)}>
                      <stat.icon className={cn("w-7 h-7", stat.color)} />
                    </div>
                    <span className="text-5xl font-black text-white tracking-tighter italic text-glow-accent">{stat.value}</span>
                  </div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">{stat.label}</p>
                </div>
              ))}
            </div>

            {/* Read-Only Today & Upcoming Slot Load Summary */}
            <div className="glass-card p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-black text-white uppercase italic tracking-tight">
                    Today &amp; Upcoming Slot Load (Read-Only)
                  </h3>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">
                    5 Fixed Daily Windows • 30 Cars Capacity per Slot
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-accent/10 border border-accent/25 text-[10px] font-black text-accent uppercase tracking-widest">
                  Auto-Managed Daily
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {slotSummary.map((day, idx) => (
                  <div key={day.date} className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-2">
                      <span className="text-xs font-black text-white uppercase italic">
                        {idx === 0 ? 'Today' : idx === 1 ? 'Tomorrow' : day.date}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{day.date}</span>
                    </div>
                    <div className="space-y-2.5">
                      {day.slots.map((s) => {
                        const pct = Math.min(100, Math.round(((s.booked || 0) / (s.capacity || 30)) * 100));
                        return (
                          <div key={s.id} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-300 font-semibold truncate pr-2">{s.label}</span>
                              <span className={cn('font-black font-mono shrink-0', s.remaining === 0 ? 'text-rose-400' : 'text-accent')}>
                                {s.booked}/{s.capacity}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                              <div
                                className={cn('h-full rounded-full transition-all', s.remaining === 0 ? 'bg-rose-500' : 'bg-accent')}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card p-8">
              <h3 className="text-lg font-black text-white uppercase italic tracking-tight mb-8">Latest Requests</h3>
              <div className="space-y-4">
                {requests.slice(0, 5).map(req => (
                  <div key={req.id} className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                    <div className="flex items-center space-x-4">
                      <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center">
                        <ClipboardList className="w-5 h-5 text-slate-400" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">{req.serviceType}</p>
                        <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">
                          {req.requestDate} • {req.user?.name} {req.mechanic ? `• Mech: ${req.mechanic.name}` : '• Unassigned'}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={req.status} />
                  </div>
                ))}
                {requests.length === 0 && <p className="text-slate-500 text-center py-4">No requests found.</p>}
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'sos' && (
          <AdminSosDispatch
            onConvertedToServiceRequest={() => {
              fetchRequests();
              fetchAnalytics();
            }}
            onUpdated={fetchSosQueue}
            onGoToMechanics={() => setActiveTab('mechanics')}
          />
        )}

        {activeTab === 'support' && (
          <AdminSupportManager
            onOpenCountChange={setOpenSupportTicketsCount}
            onJumpToServiceRequest={() => setActiveTab('requests')}
          />
        )}

        {activeTab === 'video_tracking' && <AdminVideoAndTrackingManager />}

        {activeTab === 'password_requests' && (
          <AdminPasswordRequestsManager onPendingCountChange={setPendingPasswordRequestsCount} />
        )}

        {activeTab === 'requests' && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="glass-card overflow-hidden">
            <div className="p-8 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <h2 className="text-xl font-black text-white italic uppercase tracking-tight">Service Requests</h2>
              
              <div className="flex flex-col sm:flex-row flex-wrap gap-4 items-end">
                {/* Car Model Search */}
                <div className="space-y-1.5 min-w-[200px]">
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest ml-1">Car Model</label>
                  <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
                    <input 
                      type="text"
                      placeholder="Search model..."
                      value={searchModel}
                      onChange={(e) => setSearchModel(e.target.value)}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white font-bold focus:ring-2 focus:ring-accent/50 outline-none transition-all placeholder:text-slate-600"
                    />
                  </div>
                </div>

                {/* Status Filter */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest ml-1">Status</label>
                  <div className="relative">
                    <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
                    <select 
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as any)}
                      className="bg-white/[0.03] border border-white/10 rounded-xl pl-10 pr-10 py-3 text-sm text-white font-bold focus:ring-2 focus:ring-accent/50 outline-none appearance-none cursor-pointer transition-all"
                    >
                      <option value="ALL" className="bg-[#08090c] text-white">All Statuses</option>
                      <option value="REQUESTED" className="bg-[#08090c] text-white">Requested</option>
                      <option value="ASSIGNED" className="bg-[#08090c] text-white">Assigned</option>
                      <option value="PICKUP_SCHEDULED" className="bg-[#08090c] text-white">Pickup Scheduled</option>
                      <option value="PICKED_UP" className="bg-[#08090c] text-white">Picked Up</option>
                      <option value="INSPECTION" className="bg-[#08090c] text-white">Inspection</option>
                      <option value="ESTIMATE_SENT" className="bg-[#08090c] text-white">Estimate Sent</option>
                      <option value="ESTIMATE_APPROVED" className="bg-[#08090c] text-white">Estimate Approved</option>
                      <option value="ESTIMATE_REJECTED" className="bg-[#08090c] text-white">Estimate Rejected</option>
                      <option value="IN_PROGRESS" className="bg-[#08090c] text-white">In Progress</option>
                      <option value="COMPLETED" className="bg-[#08090c] text-white">Completed</option>
                      <option value="OUT_FOR_DELIVERY" className="bg-[#08090c] text-white">Out For Delivery</option>
                      <option value="DELIVERED" className="bg-[#08090c] text-white">Delivered</option>
                      <option value="CLOSED" className="bg-[#08090c] text-white">Closed</option>
                    </select>
                  </div>
                </div>

                {/* Date Range */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest ml-1">Date From</label>
                  <input 
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="bg-white/[0.03] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white font-bold focus:ring-2 focus:ring-accent/50 outline-none transition-all [color-scheme:dark]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest ml-1">Date To</label>
                  <input 
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="bg-white/[0.03] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white font-bold focus:ring-2 focus:ring-accent/50 outline-none transition-all [color-scheme:dark]"
                  />
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <button 
                    onClick={fetchRequests}
                    className="bg-accent text-black font-black uppercase italic text-[10px] px-6 py-3 rounded-xl shadow-[0_0_20px_rgba(217,255,63,0.2)] hover:shadow-[0_0_30px_rgba(217,255,63,0.4)] transition-all flex items-center gap-2"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Apply
                  </button>
                  <button 
                    onClick={() => {
                      clearFilters();
                      setTimeout(fetchRequests, 10);
                    }}
                    className="bg-white/5 border border-white/10 text-slate-400 font-black uppercase italic text-[10px] px-4 py-3 rounded-xl hover:bg-white/10 hover:text-white transition-all flex items-center gap-2"
                    title="Clear All Filters"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                    <th className="px-8 py-6 font-black">Customer</th>
                    <th className="px-8 py-6 font-black">Vehicle</th>
                    <th className="px-8 py-6 font-black">Service Type</th>
                    <th className="px-8 py-6 font-black">Date</th>
                    <th className="px-8 py-6 font-black">Status</th>
                    <th className="px-8 py-6 font-black">Assign Mechanic</th>
                    <th className="px-8 py-6 font-black text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredRequests.map(req => {
                    const canAssign = ['REQUESTED', 'ASSIGNED', 'PICKUP_SCHEDULED', 'INSPECTION'].includes(req.status);
                    const isPickup = Boolean(req.pickupRequired || req.dropoffType === 'PICKUP_DELIVERY');
                    const otp = req.otpSummary;
                    const canRegenerateOtp = isPickup && ['PICKUP_SCHEDULED', 'OUT_FOR_DELIVERY'].includes(req.status);
                    return (
                      <tr key={req.id} className="hover:bg-white/[0.02] transition-colors group">
                        <td className="px-8 py-7">
                          <div className="text-sm font-bold text-white group-hover:text-accent transition-colors">{req.user?.name}</div>
                          <div className="text-[10px] text-slate-500 font-medium mt-1">{req.user?.email}</div>
                        </td>
                        <td className="px-8 py-7">
                          <div className="text-sm text-slate-300 font-bold">{req.car?.brand} {req.car?.model}</div>
                          <div className="text-[10px] text-slate-500 font-mono tracking-widest">{req.car?.number}</div>
                        </td>
                        <td className="px-8 py-7 text-sm text-slate-300 font-bold tracking-tight">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{req.serviceType}</span>
                            {isPickup && (
                              <span className="px-2 py-0.5 rounded-full bg-accent/15 border border-accent/30 text-accent text-[9px] font-black uppercase tracking-widest">
                                Pickup
                              </span>
                            )}
                            {(req.rescheduleCount ?? 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[9px] font-black uppercase tracking-widest">
                                Rescheduled ({req.rescheduleCount})
                              </span>
                            )}
                            {req.rebookedFromRequestId && (
                              <span className="px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/35 text-purple-300 text-[9px] font-black uppercase tracking-widest">
                                Rebooked from #{req.rebookedFromRequestId}
                              </span>
                            )}
                          </div>
                          {(req.estimateAmount || req.cost) && (
                            <div className="text-[10px] text-accent font-black mt-1 italic">
                              ₹{(req.estimateAmount || req.cost)?.toLocaleString()}
                            </div>
                          )}
                          {req.declineReason && (
                            <div className="mt-1.5 text-[10px] text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1">
                              Declined: {req.declineReason}
                            </div>
                          )}
                          {req.customerUnavailableReason && (
                            <div className="mt-1.5 text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1">
                              Unavailable: {req.customerUnavailableReason}
                            </div>
                          )}
                          <PickupDeliveryInfoCard request={req} compact />
                        </td>
                        <td className="px-8 py-7">
                          <div className="text-sm text-slate-500 font-mono italic">{req.bookingDate}</div>
                          <div className="text-[10px] text-accent font-black uppercase italic tracking-widest mt-1">{req.bookingTime}</div>
                        </td>
                        <td className="px-8 py-7">
                          <div className="space-y-2">
                            <StatusBadge status={req.status} />
                            {['COMPLETED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CLOSED'].includes(req.status) && (() => {
                              const pStatus = req.paymentSummary?.status || req.paymentStatus || 'PENDING';
                              return (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={cn(
                                      'px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border',
                                      pStatus === 'PAID'
                                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                        : pStatus === 'AWAITING_CONFIRMATION'
                                        ? 'bg-accent/15 border-accent/40 text-accent'
                                        : pStatus === 'REQUESTED'
                                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                                        : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                    )}
                                  >
                                    Pay: {pStatus === 'AWAITING_CONFIRMATION' ? 'AWAITING CONFIRM' : pStatus}
                                    {req.finalAmount ? ` (₹${req.finalAmount.toLocaleString()})` : ''}
                                  </span>
                                  {req.paymentOverdue && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase tracking-widest">
                                      Unpaid &gt; {analyticsData?.unpaidDeliveredAlertHours ?? 24}h
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setCollectPaymentRequestId(String(req.id))}
                                    className="px-2.5 py-0.5 rounded-lg bg-accent text-black text-[9px] font-black uppercase tracking-wider"
                                  >
                                    {pStatus === 'PAID'
                                      ? 'Receipt'
                                      : pStatus === 'AWAITING_CONFIRMATION'
                                      ? 'Confirm Pay'
                                      : 'Collect Pay'}
                                  </button>
                                </div>
                              );
                            })()}
                            {isPickup && otp && otp.status !== 'NONE' && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    'px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border',
                                    otp.status === 'VERIFIED'
                                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                      : otp.status === 'LOCKED'
                                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                                      : otp.status === 'EXPIRED'
                                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                      : 'bg-accent/15 border-accent/30 text-accent'
                                  )}
                                >
                                  {otp.type} OTP: {otp.status}
                                </span>
                                {canRegenerateOtp && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const endpoint = req.customerUnavailableReason
                                          ? `/admin/requests/${req.id}/reschedule`
                                          : `/admin/requests/${req.id}/regenerate-otp`;
                                        await api.post(endpoint, {});
                                        await fetchRequests();
                                        alert('New OTP generated and sent to customer.');
                                      } catch (err: any) {
                                        alert(err.response?.data?.message || 'Failed to regenerate OTP');
                                      }
                                    }}
                                    className="px-2.5 py-0.5 rounded-lg bg-white/10 hover:bg-accent hover:text-black text-[9px] font-black uppercase tracking-wider text-white transition-all"
                                    title="Generate & send a new OTP to customer"
                                  >
                                    {req.customerUnavailableReason ? 'Reschedule & New OTP' : 'Regenerate OTP'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-8 py-7">
                          {canAssign ? (
                            <select
                              value={req.mechanic?.id ? String(req.mechanic.id) : ''}
                              onChange={(e) => handleAssignMechanic(String(req.id), e.target.value)}
                              className="bg-white/5 border border-white/10 text-[11px] font-bold text-white rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-accent/50 cursor-pointer max-w-[210px]"
                            >
                              <option value="" className="bg-[#08090c] text-slate-400">
                                {req.mechanic ? 'Reassign mechanic...' : 'Assign mechanic...'}
                              </option>
                              {approvedMechanics.map(m => (
                                <option key={m.id} value={m.id} className="bg-[#08090c] text-white">
                                  {m.name} ({m.specialization || 'General'})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs font-bold text-slate-300">
                              {req.mechanic ? req.mechanic.name : '—'}
                            </span>
                          )}
                        </td>
                        <td className="px-8 py-7 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            <button
                              onClick={() => setDetailRequestId(String(req.id))}
                              className="p-2 text-accent/70 hover:text-accent hover:bg-accent/10 rounded-xl transition-all"
                              title="View Job Details & Timeline"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => deleteRequest(Number(req.id))}
                              className="p-2 text-slate-500 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all"
                              title="Delete Record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRequests.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-10 py-12 text-center text-slate-600 text-xs font-black uppercase tracking-widest italic">
                        No service requests found matching your filter
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {activeTab === 'mechanics' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
            <div className="glass-card p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h2 className="text-2xl font-black text-white italic uppercase tracking-tight">Mechanics Management</h2>
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-2">
                  Approve Applications, Manage Roster & Create Mechanic Accounts
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {(['ALL', 'PENDING', 'APPROVED', 'SUSPENDED'] as const).map(st => (
                  <button
                    key={st}
                    onClick={() => setMechanicFilter(st)}
                    className={cn(
                      'px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all',
                      mechanicFilter === st
                        ? 'bg-accent text-black border-accent'
                        : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                    )}
                  >
                    {st}
                  </button>
                ))}
                <button
                  onClick={() => setShowCreateMechanic(true)}
                  className="btn-primary py-2.5 px-5 flex items-center gap-2"
                >
                  <UserPlus className="w-4 h-4" /> Add Mechanic
                </button>
              </div>
            </div>

            <div className="glass-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                      <th className="px-8 py-6">Mechanic</th>
                      <th className="px-8 py-6">Specialization</th>
                      <th className="px-8 py-6">Experience</th>
                      <th className="px-8 py-6">Availability</th>
                      <th className="px-8 py-6">Approval Status</th>
                      <th className="px-8 py-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredMechanics.map(m => (
                      <tr key={m.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="px-8 py-6">
                          <div className="text-sm font-bold text-white">{m.name}</div>
                          <div className="text-[10px] text-slate-500">{m.email} • {m.phone || 'No phone'}</div>
                        </td>
                        <td className="px-8 py-6 text-sm text-slate-300 font-semibold">
                          {m.specialization || 'General Maintenance'}
                        </td>
                        <td className="px-8 py-6 text-sm text-slate-300 font-mono">
                          {m.experienceYears ?? 0} yrs
                        </td>
                        <td className="px-8 py-6">
                          <span className={cn(
                            'px-3 py-1 rounded-full text-[10px] font-black uppercase border',
                            m.availability
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                              : 'bg-slate-500/10 border-white/10 text-slate-400'
                          )}>
                            {m.availability ? 'Available' : 'Busy'}
                          </span>
                        </td>
                        <td className="px-8 py-6">
                          <span className={cn(
                            'px-3 py-1 rounded-full text-[10px] font-black uppercase border',
                            m.approvalStatus === 'APPROVED'
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                              : m.approvalStatus === 'SUSPENDED'
                              ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                          )}>
                            {m.approvalStatus || 'PENDING'}
                          </span>
                        </td>
                        <td className="px-8 py-6 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {m.approvalStatus !== 'APPROVED' && (
                              <button
                                onClick={() => handleApproveMechanic(m.id)}
                                className="px-4 py-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-black uppercase tracking-widest hover:bg-emerald-500/25 flex items-center gap-1.5"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" /> Approve
                              </button>
                            )}
                            {m.approvalStatus !== 'SUSPENDED' && (
                              <button
                                onClick={() => handleSuspendMechanic(m.id)}
                                className="px-4 py-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/30 text-[10px] font-black uppercase tracking-widest hover:bg-rose-500/20 flex items-center gap-1.5"
                              >
                                <Ban className="w-3.5 h-3.5" /> Suspend
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteMechanic(m.id, m.name)}
                              className="px-3.5 py-2 rounded-xl bg-white/5 text-slate-400 border border-white/10 text-[10px] font-black uppercase tracking-widest hover:text-red-400 hover:bg-red-500/10 hover:border-red-500/30 flex items-center gap-1.5 transition-all"
                              title="Delete Mechanic"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredMechanics.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-8 py-14 text-center text-slate-600 text-xs font-black uppercase">
                          No mechanics found in this status
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}


        {activeTab === 'pricing' && <AdminPricingManager />}

        {activeTab === 'users' && (
          <AdminUsersManager
            currentAdminId={(() => {
              try {
                const raw = localStorage.getItem('user');
                return raw ? Number(JSON.parse(raw).id) : null;
              } catch {
                return null;
              }
            })()}
            onOpenMechanicsTab={() => setActiveTab('mechanics')}
            onOpenRequestsTab={() => setActiveTab('requests')}
          />
        )}

        {activeTab === 'payments' && (
          <AdminPaymentsManager
            onOpenCollect={(reqId) => setCollectPaymentRequestId(String(reqId))}
            onPaymentConfirmed={() => {
              fetchRequests();
              fetchAnalytics();
            }}
          />
        )}

        {activeTab === 'analytics' && analyticsData && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-12">
            {/* Analytics Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 gap-6">
              {[
                { label: 'Total Collected', value: `₹${(analyticsData.totalCollected ?? 0).toLocaleString()}`, icon: Smartphone, color: 'text-emerald-300', bg: 'bg-emerald-500/15' },
                { label: 'Total Volume', value: analyticsData.totalServices, icon: ClipboardList, color: 'text-accent', bg: 'bg-accent/10' },
                { label: 'Completion Rate', value: analyticsData.totalServices > 0 ? Math.round((analyticsData.completedServices / analyticsData.totalServices) * 100) + '%' : '0%', icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-400/10' },
                { label: 'Reschedules', value: analyticsData.totalReschedules ?? 0, icon: CalendarClock, color: 'text-sky-300', bg: 'bg-sky-500/15' },
                { label: 'Active Mechanics', value: analyticsData.activeMechanics ?? 0, icon: Wrench, color: 'text-sky-400', bg: 'bg-sky-400/10' },
                { label: 'Pending Approval', value: analyticsData.pendingMechanics ?? 0, icon: Users, color: 'text-amber-400', bg: 'bg-amber-400/10' },
                { label: 'Avg Review Score', value: analyticsData.averageRating ? `${analyticsData.averageRating}★` : '—', icon: Star, color: 'text-accent', bg: 'bg-accent/10' },
              ].map((stat, i) => (
                <div key={i} className="glass-card p-6 group glass-card-hover">
                  <div className="flex items-center justify-between mb-6">
                    <div className={cn("p-4 rounded-2xl transition-transform group-hover:scale-110", stat.bg)}>
                      <stat.icon className={cn("w-6 h-6", stat.color)} />
                    </div>
                    <span className="text-4xl font-black text-white tracking-tighter italic text-glow-accent">{stat.value}</span>
                  </div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em]">{stat.label}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Volume Chart */}
              <div className="glass-card p-8">
                <h3 className="text-lg font-black text-white uppercase italic tracking-tight mb-8">Monthly Service Volume</h3>
                <div className="h-[350px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsData.monthlyStats}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                      <XAxis 
                        dataKey="month" 
                        stroke="#64748b" 
                        fontSize={10} 
                        fontWeight="900" 
                        tickLine={false} 
                        axisLine={false} 
                      />
                      <YAxis 
                        stroke="#64748b" 
                        fontSize={10} 
                        fontWeight="900" 
                        tickLine={false} 
                        axisLine={false} 
                      />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#08090c', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '12px' }}
                        itemStyle={{ color: '#d9ff3f', fontWeight: 'bold' }}
                      />
                      <Bar 
                        dataKey="count" 
                        fill="#d9ff3f" 
                        radius={[6, 6, 0, 0]} 
                        barSize={30}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Service Distribution */}
              <div className="glass-card p-8">
                <h3 className="text-lg font-black text-white uppercase italic tracking-tight mb-8">Service Type Distribution</h3>
                <div className="h-[350px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analyticsData.serviceTypeStats}
                        cx="50%"
                        cy="50%"
                        innerRadius={80}
                        outerRadius={120}
                        paddingAngle={5}
                        dataKey="count"
                        nameKey="type"
                      >
                        {analyticsData.serviceTypeStats.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={[
                            '#d9ff3f', // Accent
                            '#34d399', // Emerald
                            '#60a5fa', // Blue
                            '#f472b6', // Pink
                            '#fbbf24', // Amber
                            '#818cf8', // Indigo
                          ][index % 6]} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#08090c', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '12px' }}
                        itemStyle={{ color: '#fff', fontSize: '12px' }}
                      />
                      <Legend 
                        verticalAlign="bottom" 
                        height={36} 
                        formatter={(value) => <span className="text-[10px] font-black text-slate-500 uppercase italic ml-2">{value}</span>}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Top Requested Services List */}
            <div className="glass-card p-8">
               <h3 className="text-lg font-black text-white uppercase italic tracking-tight mb-8">Service Demand Ranking</h3>
               <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {analyticsData.serviceTypeStats.slice(0, 8).map((item: any, i: number) => (
                    <div key={i} className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center justify-between">
                       <span className="text-[10px] font-black text-white uppercase italic truncate max-w-[150px]">{item.type}</span>
                       <span className="text-accent font-black italic">{item.count}</span>
                    </div>
                  ))}
               </div>
            </div>
          </motion.div>
        )}
      </main>

      {/* Create Mechanic Modal */}
      <AnimatePresence>
        {showCreateMechanic && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-card p-10 w-full max-w-lg"
            >
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-xl font-black text-white uppercase italic">Create Mechanic Account</h3>
                <button onClick={() => setShowCreateMechanic(false)} className="p-2 text-slate-500 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateMechanic} className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Full Name</label>
                    <input
                      required
                      className="input-field py-3"
                      value={newMechanic.name}
                      onChange={(e) => setNewMechanic({ ...newMechanic, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Phone</label>
                    <input
                      required
                      className="input-field py-3"
                      value={newMechanic.phone}
                      onChange={(e) => setNewMechanic({ ...newMechanic, phone: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Email</label>
                  <input
                    required
                    type="email"
                    className="input-field py-3"
                    value={newMechanic.email}
                    onChange={(e) => setNewMechanic({ ...newMechanic, email: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Specialization</label>
                    <select
                      className="input-field py-3"
                      value={newMechanic.specialization}
                      onChange={(e) => setNewMechanic({ ...newMechanic, specialization: e.target.value })}
                    >
                      <option value="Engine & Drivetrain">Engine & Drivetrain</option>
                      <option value="Brakes & Suspension">Brakes & Suspension</option>
                      <option value="Electrical & Diagnostics">Electrical & Diagnostics</option>
                      <option value="AC & Cooling Systems">AC & Cooling Systems</option>
                      <option value="General Maintenance">General Maintenance</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Experience (Years)</label>
                    <input
                      type="number"
                      min="0"
                      className="input-field py-3"
                      value={newMechanic.experienceYears}
                      onChange={(e) => setNewMechanic({ ...newMechanic, experienceYears: parseInt(e.target.value, 10) || 0 })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Initial Password</label>
                  <input
                    required
                    type="password"
                    className="input-field py-3"
                    placeholder="Min 8 chars, upper, lower, digit, special"
                    value={newMechanic.password}
                    onChange={(e) => setNewMechanic({ ...newMechanic, password: e.target.value })}
                  />
                </div>
                <div className="pt-4 flex gap-4">
                  <button type="submit" className="btn-primary flex-1 py-4">Create & Approve</button>
                  <button type="button" onClick={() => setShowCreateMechanic(false)} className="flex-1 py-4 bg-white/5 text-slate-400 rounded-2xl text-[10px] font-black uppercase">
                    Cancel
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Coordinator Service Detail Modal */}
      <AnimatePresence>
        {detailRequestId && (
          <ServiceDetailModal
            serviceId={detailRequestId}
            viewerRole="ADMIN"
            onClose={() => setDetailRequestId(null)}
          />
        )}
      </AnimatePresence>

      {/* Admin Collect Payment Modal */}
      <AnimatePresence>
        {collectPaymentRequestId && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-2xl overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-3xl relative my-auto"
            >
              <div className="flex justify-end mb-3">
                <button
                  type="button"
                  onClick={() => setCollectPaymentRequestId(null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black uppercase tracking-wider"
                  title="Close"
                >
                  <X className="w-4 h-4" /> Close
                </button>
              </div>
              <BillPaymentCard
                requestId={collectPaymentRequestId}
                viewerRole="ADMIN"
                onUpdated={() => {
                  fetchRequests();
                  fetchAnalytics();
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
