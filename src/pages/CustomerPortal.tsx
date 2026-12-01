import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Car as CarIcon,
  Plus,
  History,
  LayoutDashboard,
  LogOut,
  ChevronRight,
  Settings,
  PlusCircle,
  Clock,
  CheckCircle2,
  Trash2,
  User as UserIcon,
  Mail,
  Phone,
  Camera,
  Shield,
  Lock,
  Menu,
  X,
  Edit2,
  Zap,
  Film,
  Video,
  Eye,
  ThumbsUp,
  ThumbsDown,
  Star,
  CreditCard,
  CalendarClock,
  RotateCcw,
  ShieldAlert,
  HelpCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { User, Car, ServiceRequest, Notification } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { cn } from '../lib/utils';
import { Logo } from '../components/Logo';
import { api } from '../lib/api';
import { VehicleTwin } from '../components/VehicleTwin';
import { VideoDiagnostic } from '../components/VideoDiagnostic';
import { RepairProofGallery } from '../components/RepairProofGallery';
import { ServiceDetailModal } from '../components/ServiceDetailModal';
import { AddVehicleWizard, BrandImage } from '../components/AddVehicleWizard';
import { ServiceRequestWizard } from '../components/ServiceRequestWizard';
import { AddressManager } from '../components/AddressManager';
import { PickupDeliveryInfoCard } from '../components/PickupDeliveryInfoCard';
import { PickupDeliveryTimeline, CustomerOtpCard } from '../components/OtpHandoverWidgets';
import { LiveTrackingMapCard } from '../components/LiveTrackingMapCard';
import { HandoverVideoReviewCard } from '../components/HandoverVideoReviewCard';
import { RescheduleModal } from '../components/RescheduleModal';
import { CustomerSosPortal } from '../components/CustomerSosPortal';
import { CustomerSupportPortal } from '../components/CustomerSupportPortal';

const getExpiryBadge = (label: string, dateStr?: string) => {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(dateStr + 'T00:00:00');
  const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return (
      <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30">
        {label}: Expired
      </span>
    );
  }
  if (diffDays <= 30) {
    return (
      <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
        {label}: {diffDays}d left
      </span>
    );
  }
  return (
    <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
      {label}: Valid
    </span>
  );
};


const getRescheduleClientState = (req: ServiceRequest): { allowed: boolean; reason?: string } => {
  if (!['REQUESTED', 'ASSIGNED', 'PICKUP_SCHEDULED'].includes(req.status)) {
    return { allowed: false };
  }
  if (req.pickedUpAt || (req.otpSummary?.type === 'PICKUP' && req.otpSummary?.status === 'VERIFIED')) {
    return { allowed: false, reason: 'Already picked up' };
  }
  if ((req.rescheduleCount ?? 0) >= 2) {
    return { allowed: false, reason: 'Reschedule limit reached (2/2)' };
  }
  if (req.bookingDate && req.bookingTime) {
    const startPart = req.bookingTime.split(/[-–]/)[0]?.trim() || '09:00 AM';
    const match = startPart.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const mins = parseInt(match[2], 10);
      const mer = match[3].toUpperCase();
      if (mer === 'PM' && hours !== 12) hours += 12;
      if (mer === 'AM' && hours === 12) hours = 0;
      const slotStart = new Date(`${req.bookingDate}T${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00`);
      const hoursLeft = (slotStart.getTime() - Date.now()) / (1000 * 60 * 60);
      if (!Number.isNaN(hoursLeft) && hoursLeft < 2) {
        return { allowed: false, reason: 'Too close to the slot time' };
      }
    }
  }
  return { allowed: true };
};

interface CustomerPortalProps {
  user: User;
  onLogout: () => void;
}

export const CustomerPortal = ({ user, onLogout }: CustomerPortalProps) => {
  const navigate = useNavigate();
  const [cars, setCars] = useState<Car[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'cars' | 'sos' | 'support' | 'garrage' | 'history' | 'profile' | 'settings' | 'visual'>('dashboard');
  const [settingsSubTab, setSettingsSubTab] = useState<'profile' | 'security'>('profile');

  const [showAddCar, setShowAddCar] = useState(false);
  const [showRequest, setShowRequest] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showEditCar, setShowEditCar] = useState(false);
  const [editingCar, setEditingCar] = useState<Car | null>(null);
  const [showTwin, setShowTwin] = useState(false);
  const [selectedCarForTwin, setSelectedCarForTwin] = useState<Car | null>(null);
  const [selectedServiceForProof, setSelectedServiceForProof] = useState<string | null>(null);
  const [selectedServiceForDetails, setSelectedServiceForDetails] = useState<string | null>(null);
  const [rescheduleTargetRequest, setRescheduleTargetRequest] = useState<ServiceRequest | null>(null);
  const [rebookSourceRequestId, setRebookSourceRequestId] = useState<number | null>(null);
  const [portalNotice, setPortalNotice] = useState<string | null>(null);

  // Profile State
  const [profile, setProfile] = useState({ 
    name: user.name, 
    phone: user.phone || '', 
    email: user.email, 
    password: '',
    oldPassword: '',
    confirmPassword: '',
    profileImage: user.profileImage || '' 
  });

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchNotifications, 30000); // Poll every 30s
    return () => clearInterval(interval);
  }, []);

  const fetchNotifications = async () => {
    try {
      const response = await api.get('/notifications/my');
      setNotifications(response.data);
    } catch (err) {
      console.error('Failed to fetch notifications', err);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [carsRes, requestsRes, notificationsRes] = await Promise.all([
        api.get('/vehicles'),
        api.get('/services/my'),
        api.get('/notifications/my')
      ]);
      setCars(carsRes.data);
      setRequests(requestsRes.data);
      setNotifications(notificationsRes.data);
    } catch (err) {
      console.error('Failed to fetch data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.put('/notifications/mark-all-read');
      setNotifications(notifications.map(n => ({ ...n, isRead: true })));
    } catch (err) {
      console.error('Failed to mark all read', err);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Delete all notifications permanently?')) return;
    try {
      await api.delete('/notifications/clear-all');
      setNotifications([]);
    } catch (err) {
      console.error('Failed to clear notifications', err);
    }
  };

  const handleEditClick = (car: Car) => {
    setEditingCar({ ...car });
    setShowEditCar(true);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfile(prev => ({ ...prev, profileImage: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const validatePassword = (password: string) => {
    const minLength = 8;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
    
    return password.length >= minLength && hasUpperCase && hasLowerCase && hasNumber && hasSpecialChar;
  };

  const deleteCar = async (id: string | number) => {
    if (confirm('Are you sure you want to remove this vehicle?')) {
      try {
        await api.delete(`/vehicles/${id}`);
        setCars(prev => prev.filter(c => String(c.id) !== String(id)));
        setRequests(prev => prev.filter(r => String(r.car?.id) !== String(id)));
      } catch (err) {
        alert('Failed to delete vehicle');
      }
    }
  };

  const deleteRequest = async (id: string) => {
    if (confirm('Are you sure you want to delete this service record?')) {
      try {
        await api.delete(`/services/${id}`);
        setRequests(prev => prev.filter(r => r.id !== id));
      } catch (err: any) {
        alert(err.response?.data?.message || 'Failed to delete service record');
      }
    }
  };

  const handleUpdateProfile = async () => {
    try {
      const payload: any = { 
        name: profile.name, 
        phone: profile.phone, 
        email: profile.email,
        profileImage: profile.profileImage 
      };
      if (profile.password) {
        if (!validatePassword(profile.password)) {
          alert('Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one number, and one special character.');
          return;
        }
        if (profile.password !== profile.confirmPassword) {
          alert('New passwords do not match!');
          return;
        }
        payload.password = profile.password;
        payload.oldPassword = profile.oldPassword;
      }
      
      const response = await api.put('/users/profile', payload);
      
      // Update session seamlessly
      localStorage.setItem('user', JSON.stringify(response.data));
      alert('Profile updated successfully!');
      setProfile(prev => ({ ...prev, password: '', oldPassword: '', confirmPassword: '' }));
      
      // Force UI sync
      window.location.reload();
    } catch (err: any) {
      alert(err.response?.data || 'Failed to update profile');
    }
  };

  const SidebarItem = ({ id, icon: Icon, label, onClick }: { id?: string, icon: any, label: string, onClick?: () => void }) => (
    <button
      onClick={() => onClick ? onClick() : id && setActiveTab(id as any)}
      className={cn(
        "w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all group",
        id && activeTab === id
          ? "bg-accent text-black font-black shadow-[0_0_20px_rgba(217,255,63,0.2)]"
          : "text-slate-500 hover:text-white hover:bg-white/5"
      )}
    >
      <div className="flex items-center space-x-4">
        <Icon className={cn("w-5 h-5", id && activeTab === id ? "text-black" : "text-slate-500 group-hover:text-accent")} />
        <span className="uppercase tracking-widest text-xs font-black italic">{label}</span>
      </div>
      {id && activeTab === id && <ChevronRight className="w-4 h-4" />}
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
    <div className="flex min-h-screen bg-transparent relative">
      {/* Mobile Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-[70] w-80 bg-[#08090c] border-r border-white/5 p-8 flex flex-col transition-transform duration-500 lg:relative lg:translate-x-0 lg:z-20",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex items-center justify-between mb-12 lg:block">
          <Logo size="md" />
          <button 
            onClick={() => setIsSidebarOpen(false)}
            className="lg:hidden p-2 text-slate-500 hover:text-white"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <button 
          onClick={() => setActiveTab('profile')}
          className="mb-10 w-full p-6 rounded-[32px] bg-white/[0.01] border border-white/5 flex items-center gap-4 group hover:bg-white/[0.03] transition-all text-left cursor-pointer cyber-glow"
        >

          <div className="relative">
            <div className="absolute -inset-1 bg-gradient-to-r from-accent to-emerald-500 rounded-full blur opacity-20 group-hover:opacity-40 transition-opacity" />
            <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-white/10 bg-[#08090c] flex items-center justify-center">
              {profile.profileImage ? (
                <img src={profile.profileImage} alt="User Profile" className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-6 h-6 text-slate-700" />
              )}
            </div>
          </div>
          <div className="overflow-hidden">
            <p className="text-xs font-black text-white italic uppercase truncate">{user.name}</p>
            <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest truncate">{user.email}</p>
          </div>
        </button>

        <nav className="flex-1 space-y-3">
          <button
            type="button"
            onClick={() => { setActiveTab('sos'); setIsSidebarOpen(false); }}
            className={cn(
              "w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all border",
              activeTab === 'sos'
                ? "bg-rose-500 text-white border-rose-400 font-black shadow-[0_0_24px_rgba(244,63,94,0.4)]"
                : "bg-rose-500/15 border-rose-500/35 text-rose-300 hover:bg-rose-500 hover:text-white"
            )}
          >
            <div className="flex items-center space-x-4">
              <ShieldAlert className="w-5 h-5" />
              <span className="uppercase tracking-widest text-xs font-black italic">SOS Emergency</span>
            </div>
            <span className="w-2 h-2 rounded-full bg-current animate-ping" />
          </button>
          <SidebarItem id="dashboard" icon={LayoutDashboard} label="Dashboard" onClick={() => { setActiveTab('dashboard'); setIsSidebarOpen(false); }} />
          <SidebarItem id="cars" icon={CarIcon} label="My Vehicles" onClick={() => { setActiveTab('cars'); setIsSidebarOpen(false); }} />
          <SidebarItem onClick={() => { setRebookSourceRequestId(null); setShowRequest(true); setIsSidebarOpen(false); }} icon={PlusCircle} label="Request for Service" />
          <SidebarItem id="visual" icon={Video} label="Visual Diagnostics" onClick={() => { setActiveTab('visual'); setIsSidebarOpen(false); }} />
          <SidebarItem id="profile" icon={UserIcon} label="Profile" onClick={() => { setActiveTab('profile'); setIsSidebarOpen(false); }} />
          <SidebarItem id="history" icon={History} label="Service Status" onClick={() => { setActiveTab('history'); setIsSidebarOpen(false); }} />
          <SidebarItem id="support" icon={HelpCircle} label="Help & Support" onClick={() => { setActiveTab('support'); setIsSidebarOpen(false); }} />
          <SidebarItem id="settings" icon={Settings} label="Settings" onClick={() => { setActiveTab('settings'); setIsSidebarOpen(false); }} />
        </nav>

          <button
            onClick={onLogout}
            className="mt-auto flex items-center space-x-4 px-6 py-4 text-slate-500 hover:text-red-500 transition-colors group w-full"
          >
            <LogOut className="w-5 h-5 group-hover:rotate-12 transition-transform" />
            <span className="uppercase tracking-widest text-xs font-black italic">Logout</span>
          </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-6 md:p-8 lg:p-12 relative z-10 overflow-y-auto">
        {/* Mobile Header */}
        <div className="lg:hidden flex items-center justify-between mb-10 bg-white/[0.02] border border-white/5 p-4 rounded-3xl backdrop-blur-md sticky top-0 z-40">
          <Logo size="sm" />
          <button 
            onClick={() => setIsSidebarOpen(true)}
            className="p-3 bg-accent/10 border border-accent/20 rounded-2xl text-accent hover:bg-accent transition-all hover:text-black"
          >
            <Menu className="w-6 h-6" />
          </button>
        </div>
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-12 gap-8">
          <div>
            <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight italic uppercase">
              {activeTab === 'sos' ? 'Emergency SOS' : activeTab === 'support' ? 'Help & Support' : activeTab === 'dashboard' ? 'Overview' : activeTab === 'cars' ? 'Garage' : activeTab === 'history' ? 'Service Status' : activeTab === 'visual' ? 'Visual Diagnostics' : (activeTab === 'profile' || activeTab === 'settings') ? 'Customer Account' : 'Overview'}
            </h1>
            <div className="flex items-center gap-4 mt-2">
              <button 
                onClick={() => setActiveTab('profile')}
                className="w-8 h-8 rounded-full overflow-hidden border border-white/10 bg-[#08090c] flex items-center justify-center shrink-0 hover:border-accent/40 transition-all cursor-pointer group"
              >
                {profile.profileImage ? (
                  <img src={profile.profileImage} alt="Mini Profile" className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                ) : (
                  <UserIcon className="w-4 h-4 text-slate-700 group-hover:text-accent" />
                )}
              </button>
              <p className="text-slate-500 font-medium text-sm md:text-base">
                Welcome back, {user.name} 
                {user.phone && <span className="hidden sm:inline-block ml-3 text-[10px] bg-accent/10 text-accent px-2 py-0.5 rounded-full border border-accent/20 font-mono tracking-widest">{user.phone}</span>}
              </p>
            </div>
          </div>

          <button
            onClick={() => { setRebookSourceRequestId(null); setShowRequest(true); }}
            className="btn-primary flex items-center justify-center space-x-3 w-full md:w-auto"
          >
            <PlusCircle className="w-5 h-5" />
            <span>Request Service</span>
          </button>
        </div>

        {portalNotice && (
          <div className="mb-8 p-4 rounded-2xl bg-accent/15 border border-accent/35 text-accent text-xs font-bold flex items-center justify-between gap-4">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {portalNotice}
            </span>
            <button
              type="button"
              onClick={() => setPortalNotice(null)}
              className="p-1 text-accent/70 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-12">
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">

              {[
                { label: 'My Cars', value: cars.length, icon: CarIcon, color: 'text-accent', bg: 'bg-accent/10' },
                { label: 'Active Requests', value: requests.filter(r => r.status !== 'COMPLETED' && r.status !== 'CLOSED').length, icon: Clock, color: 'text-yellow-400', bg: 'bg-yellow-400/10' },
                { label: 'Completed Services', value: requests.filter(r => r.status === 'COMPLETED' || r.status === 'CLOSED').length, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-400/10' },
              ].map((stat, i) => (
                <div key={i} className="glass-card p-8 group glass-card-hover">
                  <div className="flex items-center justify-between mb-8">
                    <div className={cn("p-5 rounded-2xl transition-transform group-hover:scale-110", stat.bg)}>
                      <stat.icon className={cn("w-7 h-7", stat.color)} />
                    </div>
                    <span className="text-5xl font-black text-white tracking-tighter italic text-glow-accent">{stat.value}</span>
                  </div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em] font-sans">{stat.label}</p>
                </div>

              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="glass-card p-8">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-lg font-black text-white uppercase italic tracking-tight">Active Vehicles</h3>
                  <button onClick={() => setShowAddCar(true)} className="text-accent text-[10px] font-black uppercase tracking-widest hover:underline">Add New</button>
                </div>
                <div className="space-y-4">
                  {cars.slice(0, 3).map(car => {
                    const brandLabel = car.carBrand?.name || car.brand;
                    const modelLabel = car.carModel?.name || car.customModelName || car.model;
                    const plate = car.numberPlate || car.number;
                    return (
                      <div key={car.id} className="flex items-center justify-between p-5 rounded-2xl bg-white/[0.02] border border-white/5">
                        <div className="flex items-center space-x-4">
                          <BrandImage src={car.carBrand?.logoUrl} name={brandLabel} className="w-12 h-12" />
                          <div>
                            <p className="text-sm font-bold text-white">{brandLabel} {modelLabel}</p>
                            <p className="text-[10px] text-slate-500 font-mono tracking-widest uppercase">
                              {plate} {car.fuelType ? `• ${car.fuelType}` : ''}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-600" />
                      </div>
                    );
                  })}
                  {cars.length === 0 && <p className="text-slate-500 text-center py-4">No vehicles found.</p>}
                </div>
              </div>

              <div className="glass-card p-8">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-lg font-black text-white uppercase italic tracking-tight">Recent Service</h3>
                  <button onClick={() => setActiveTab('history')} className="text-accent text-[10px] font-black uppercase tracking-widest hover:underline">View All</button>
                </div>
                <div className="space-y-4">
                  {requests.slice(0, 3).map(req => (
                    <div
                      key={req.id}
                      onClick={() => setSelectedServiceForDetails(String(req.id))}
                      className="flex items-center justify-between p-5 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-accent/30 cursor-pointer transition-all"
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{req.serviceType}</p>
                        <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mt-1">
                          {req.bookingDate} <span className="text-accent/60 mx-1">/</span> {req.bookingTime}
                          {req.mechanic && <span className="text-sky-400 ml-2">• {req.mechanic.name}</span>}
                        </p>
                      </div>
                      <StatusBadge status={req.status} />
                    </div>
                  ))}
                  {requests.length === 0 && <p className="text-slate-500 text-center py-4">No recent services.</p>}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {(activeTab === 'cars' || activeTab === 'garrage') && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-8">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-black text-white uppercase italic tracking-tight">My Vehicles</h2>
              <button onClick={() => setShowAddCar(true)} className="btn-primary py-2.5">Add Vehicle</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
              {cars.map(car => {
                const brandLabel = car.carBrand?.name || car.brand;
                const modelLabel = car.carModel?.name || car.customModelName || car.model;
                const plate = car.numberPlate || car.number;
                return (
                  <div
                    key={car.id}
                    onClick={() => { setSelectedCarForTwin(car); setShowTwin(true); }}
                    className="glass-card p-8 group hover:border-accent/30 transition-all relative cursor-pointer flex flex-col justify-between gap-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <BrandImage src={car.carBrand?.logoUrl} name={brandLabel} className="w-14 h-14" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-black text-accent uppercase tracking-widest truncate">
                            {brandLabel}
                          </p>
                          <h3 className="text-xl font-black text-white italic uppercase tracking-tight truncate">
                            {modelLabel}
                          </h3>
                          <p className="text-xs text-slate-400 font-mono tracking-[0.2em] uppercase mt-1">
                            {plate}
                          </p>
                        </div>
                      </div>
                      <div className="flex space-x-1 shrink-0">
                        <button
                          onClick={(e) => { e.stopPropagation(); handleEditClick(car); }}
                          className="p-2 text-accent/70 hover:text-accent hover:bg-accent/10 rounded-xl transition-all"
                          title="Edit Vehicle"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); deleteCar(car.id!); }}
                          className="p-2 text-red-500/70 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all"
                          title="Remove Vehicle"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Specs Pills */}
                    <div className="flex flex-wrap gap-2">
                      {car.fuelType && (
                        <span className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black text-white uppercase tracking-wider">
                          {car.fuelType}
                        </span>
                      )}
                      {car.transmission && (
                        <span className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black text-slate-300 uppercase tracking-wider">
                          {car.transmission}
                        </span>
                      )}
                      {car.colour && (
                        <span className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-[10px] font-bold text-slate-300">
                          {car.colour}
                        </span>
                      )}
                    </div>

                    {/* Expiry Badges */}
                    <div className="pt-4 border-t border-white/5 flex flex-wrap gap-2">
                      {getExpiryBadge('Insurance', car.insuranceExpiry)}
                      {getExpiryBadge('PUC', car.pucExpiry)}
                      {getExpiryBadge('Warranty', car.warrantyExpiry)}
                    </div>

                    {/* Repeat Last Service Button */}
                    {(() => {
                      const lastCompleted = requests.find(
                        (r) =>
                          String(r.car?.id ?? r.carId ?? '') === String(car.id) &&
                          ['COMPLETED', 'CLOSED', 'CANCELLED'].includes(r.status)
                      );
                      return (
                        <div className="pt-2 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={!lastCompleted}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!lastCompleted) return;
                              setRebookSourceRequestId(Number(lastCompleted.id));
                              setShowRequest(true);
                            }}
                            title={
                              lastCompleted
                                ? `Repeat last service (#${lastCompleted.id}: ${lastCompleted.serviceType})`
                                : 'No completed service history for this vehicle yet'
                            }
                            className={cn(
                              'w-full px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all border',
                              lastCompleted
                                ? 'bg-accent/15 border-accent/35 text-accent hover:bg-accent hover:text-black'
                                : 'bg-white/[0.02] border-white/5 text-slate-600 cursor-not-allowed'
                            )}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Repeat Last Service</span>
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
              {cars.length === 0 && (
                <div className="col-span-full glass-card p-14 text-center space-y-4">
                  <CarIcon className="w-12 h-12 text-slate-700 mx-auto" />
                  <p className="text-sm font-black text-slate-400 uppercase italic">No vehicles in your garage yet</p>
                  <button onClick={() => setShowAddCar(true)} className="btn-primary py-3 px-8">
                    Add Your First Vehicle
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'visual' && <VideoDiagnostic cars={cars} />}

        {activeTab === 'history' && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-8">
            {/* Active Doorstep Pickup & Delivery OTP Tracker Cards */}
            {requests.some(
              (r) =>
                (r.pickupRequired || r.dropoffType === 'PICKUP_DELIVERY') &&
                !['REQUESTED', 'CLOSED', 'CANCELLED'].includes(r.status)
            ) && (
              <div className="space-y-4">
                <h3 className="text-xs font-black text-accent uppercase tracking-[0.25em]">
                  Active Pickup & Delivery Handover Codes
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {requests
                    .filter(
                      (r) =>
                        (r.pickupRequired || r.dropoffType === 'PICKUP_DELIVERY') &&
                        !['REQUESTED', 'CLOSED', 'CANCELLED'].includes(r.status)
                    )
                    .map((req) => {
                      const canReschedule = getRescheduleClientState(req).allowed;
                      return (
                      <div key={req.id} className="glass-card p-6 space-y-4 border-accent/20">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-mono text-slate-400">SR-{req.id}</span>
                              <span className="px-2 py-0.5 rounded-full bg-accent/15 border border-accent/30 text-accent text-[9px] font-black uppercase tracking-widest">
                                Pickup
                              </span>
                              {(req.rescheduleCount ?? 0) > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[9px] font-black uppercase tracking-widest">
                                  Rescheduled
                                </span>
                              )}
                            </div>
                            <p className="text-base font-black text-white uppercase italic mt-1">
                              {req.serviceType}
                            </p>
                            <p className="text-xs text-slate-400">
                              {req.car ? `${req.car.brand} ${req.car.model}` : 'Vehicle'} • {req.bookingDate} {req.bookingTime}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {canReschedule && (
                              <button
                                type="button"
                                onClick={() => setRescheduleTargetRequest(req)}
                                className="px-2.5 py-1 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 hover:bg-sky-500 hover:text-black text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all"
                              >
                                <CalendarClock className="w-3 h-3" /> Reschedule
                              </button>
                            )}
                            <StatusBadge status={req.status} />
                          </div>
                        </div>

                        <PickupDeliveryTimeline status={req.status} />
                        <LiveTrackingMapCard requestId={req.id} activeStatus={req.status} />
                        <HandoverVideoReviewCard requestId={req.id} viewerRole="CUSTOMER" onUpdated={fetchData} />
                        <CustomerOtpCard request={req} onUpdated={fetchData} />
                        <PickupDeliveryInfoCard request={req} compact />
                      </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Service Status table */}

            <div className="glass-card overflow-hidden">
              <div className="p-8 border-b border-white/10">
                <h2 className="text-xl font-black text-white italic uppercase tracking-tight">Service Status</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                      <th className="px-8 py-6 font-black">Service Type</th>
                      <th className="px-8 py-6 font-black">Vehicle</th>
                      <th className="px-8 py-6 font-black">Mechanic</th>
                      <th className="px-8 py-6 font-black">Slot</th>
                      <th className="px-8 py-6 font-black">Estimate / Cost</th>
                      <th className="px-8 py-6 font-black">Status</th>
                      <th className="px-8 py-6 font-black text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {requests.map(req => {
                      const rescheduleState = getRescheduleClientState(req);
                      const canBookAgain = ['COMPLETED', 'CLOSED', 'CANCELLED'].includes(req.status);
                      return (
                      <tr key={req.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="px-8 py-7 text-sm font-bold text-white">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{req.serviceType}</span>
                            {(req.pickupRequired || req.dropoffType === 'PICKUP_DELIVERY') && (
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
                          <div className="text-[10px] font-mono text-slate-500">SR-{req.id}</div>
                          <PickupDeliveryInfoCard request={req} compact />
                        </td>
                        <td className="px-8 py-7 text-sm text-slate-400 font-medium">
                          {req.car ? `${req.car.brand} ${req.car.model}` : '—'}
                        </td>
                        <td className="px-8 py-7 text-sm text-slate-300 font-semibold">
                          {req.mechanic ? (
                            <div>
                              <p>{req.mechanic.name}</p>
                              <p className="text-[10px] text-accent">{req.mechanic.specialization || 'Technician'}</p>
                              {req.mechanic.phone && (
                                <p className="text-[10px] text-slate-400 font-mono">{req.mechanic.phone}</p>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500 italic">Pending assignment</span>
                          )}
                        </td>
                        <td className="px-8 py-7">
                          <div className="text-sm text-slate-500 font-mono italic">{req.bookingDate}</div>
                          <div className="text-xs text-accent font-black italic tracking-widest uppercase">{req.bookingTime}</div>
                        </td>
                        <td className="px-8 py-7 text-sm text-white font-black">
                          {req.estimateAmount ? (
                            <div>
                              <span className="text-accent">₹{req.estimateAmount.toLocaleString()}</span>
                              <div className="text-[9px] text-slate-400 uppercase">{req.estimateStatus}</div>
                            </div>
                          ) : req.cost ? (
                            `₹${req.cost.toLocaleString()}`
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-8 py-7">
                          <div className="space-y-1.5">
                            <StatusBadge status={req.status} />
                            {!req.pickupRequired && req.status === 'COMPLETED' && (
                              <span className="inline-block px-2 py-0.5 rounded-full bg-accent/15 border border-accent/30 text-accent text-[9px] font-black uppercase tracking-widest">
                                Ready for collection
                              </span>
                            )}
                            {!rescheduleState.allowed && rescheduleState.reason && (
                              <span
                                title={rescheduleState.reason}
                                className="inline-block px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-400 text-[9px] font-bold uppercase tracking-wider"
                              >
                                {rescheduleState.reason}
                              </span>
                            )}
                            {['COMPLETED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CLOSED'].includes(req.status) && (() => {
                              const pStatus = req.paymentSummary?.status || req.paymentStatus || 'PENDING';
                              return (
                                <span
                                  className={cn(
                                    'inline-block ml-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border',
                                    pStatus === 'PAID'
                                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                      : pStatus === 'AWAITING_CONFIRMATION'
                                      ? 'bg-accent/15 border-accent/40 text-accent'
                                      : pStatus === 'REQUESTED'
                                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                                      : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                  )}
                                >
                                  {pStatus === 'PAID'
                                    ? 'PAID'
                                    : pStatus === 'AWAITING_CONFIRMATION'
                                    ? 'AWAITING CONFIRMATION'
                                    : pStatus === 'REQUESTED'
                                    ? 'PAYMENT REQUESTED'
                                    : 'PAYMENT PENDING'}
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="px-8 py-7 text-right">
                          <div className="flex items-center justify-end flex-wrap gap-2">
                            {rescheduleState.allowed && (
                              <button
                                type="button"
                                onClick={() => setRescheduleTargetRequest(req)}
                                className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 hover:bg-sky-500 hover:text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
                                title="Reschedule Date, Slot or Addresses"
                              >
                                <CalendarClock className="w-3.5 h-3.5" /> Reschedule
                              </button>
                            )}
                            {canBookAgain && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRebookSourceRequestId(Number(req.id));
                                  setShowRequest(true);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-accent/15 border border-accent/35 text-accent hover:bg-accent hover:text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
                                title="Book again using the same vehicle & services with current prices"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Book again
                              </button>
                            )}
                            {(() => {
                              const pStatus = req.paymentSummary?.status || req.paymentStatus || 'PENDING';
                              if (pStatus === 'REQUESTED') {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/customer/requests/${req.id}/pay`)}
                                    className="px-3.5 py-1.5 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_14px_rgba(217,255,63,0.28)]"
                                  >
                                    <CreditCard className="w-3.5 h-3.5" /> Pay now
                                  </button>
                                );
                              }
                              if (pStatus === 'AWAITING_CONFIRMATION') {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/customer/requests/${req.id}/pay`)}
                                    className="px-3 py-1.5 rounded-xl bg-accent/15 border border-accent/40 text-accent text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5"
                                  >
                                    <Clock className="w-3.5 h-3.5" /> Awaiting Confirm
                                  </button>
                                );
                              }
                              return null;
                            })()}
                            {req.status === 'ESTIMATE_SENT' && (
                              <>
                                <button
                                  onClick={async () => {
                                    try {
                                      await api.post(`/services/${req.id}/estimate/approve`);
                                      fetchData();
                                    } catch (err: any) {
                                      alert(err.response?.data?.message || 'Failed to approve estimate');
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1"
                                  title="Approve Estimate"
                                >
                                  <ThumbsUp className="w-3.5 h-3.5" /> Approve
                                </button>
                                <button
                                  onClick={async () => {
                                    try {
                                      await api.post(`/services/${req.id}/estimate/reject`);
                                      fetchData();
                                    } catch (err: any) {
                                      alert(err.response?.data?.message || 'Failed to reject estimate');
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1"
                                  title="Reject Estimate"
                                >
                                  <ThumbsDown className="w-3.5 h-3.5" /> Reject
                                </button>
                              </>
                            )}
                            {!req.review &&
                              (req.status === 'CLOSED' ||
                                (!req.pickupRequired && req.status === 'COMPLETED') ||
                                (req.pickupRequired && req.status === 'DELIVERED')) && (
                              <button
                                onClick={() => setSelectedServiceForDetails(String(req.id))}
                                className="px-3 py-1.5 rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1"
                                title="Leave Review"
                              >
                                <Star className="w-3.5 h-3.5" /> Review
                              </button>
                            )}
                            <button
                              onClick={() => setSelectedServiceForDetails(String(req.id))}
                              className="p-2 text-accent hover:bg-accent/10 rounded-xl transition-all"
                              title="Timeline, Estimate & Details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {['IN_PROGRESS', 'COMPLETED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CLOSED'].includes(req.status) && (
                              <button 
                                onClick={() => setSelectedServiceForProof(String(req.id))}
                                className="p-2 text-emerald-400 hover:bg-emerald-500/10 rounded-xl transition-all"
                                title="View Repair Vault"
                              >
                                <Film className="w-4 h-4" />
                              </button>
                            )}
                            {['REQUESTED', 'CLOSED', 'PENDING'].includes(req.status) && (
                              <button 
                                onClick={() => deleteRequest(req.id)}
                                className="p-2 text-slate-500 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all"
                                title="Delete Record"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'profile' && (
          <div className="space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="lg:col-span-1 space-y-8">
                <div className="glass-card p-10 flex flex-col items-center">
                  <div className="relative group mb-10">
                    <div className="absolute -inset-1 bg-gradient-to-r from-accent to-emerald-500 rounded-full blur opacity-40 group-hover:opacity-75 transition duration-1000 group-hover:duration-200"></div>
                    <div className="relative w-40 h-40 rounded-full overflow-hidden border-4 border-white/10 bg-[#08090c] flex items-center justify-center">
                      {profile.profileImage ? (
                        <img src={profile.profileImage} alt="Profile" className="w-full h-full object-cover" />
                      ) : (
                        <UserIcon className="w-20 h-20 text-slate-700" />
                      )}
                      <label className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                        <Camera className="w-8 h-8 text-accent mb-2" />
                        <span className="text-[10px] font-black text-white uppercase tracking-widest">Change Photo</span>
                        <input type="file" className="hidden" accept="image/*" onChange={handleImageChange} />
                      </label>
                    </div>
                  </div>

                  <div className="w-full space-y-6 pt-6 border-t border-white/5">
                    <div className="flex items-center space-x-4 p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                      <div className="p-2.5 rounded-xl bg-accent/10">
                        <Mail className="w-4 h-4 text-accent" />
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-0.5">Email Address</p>
                        <p className="text-sm font-bold text-white truncate">{profile.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-4 p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                      <div className="p-2.5 rounded-xl bg-emerald-500/10">
                        <Phone className="w-4 h-4 text-emerald-500" />
                      </div>
                      <div>
                        <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-0.5">Current Phone Number</p>
                        <p className="text-sm font-bold text-white tracking-widest">{profile.phone || 'Not Set'}</p>
                      </div>
                    </div>

                  </div>
                </div>
              </motion.div>

              <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="lg:col-span-2 space-y-8">
                <div className="glass-card p-10 h-full flex flex-col">
                  <div className="flex items-center justify-between mb-10">
                    <h2 className="text-2xl font-black text-white italic uppercase tracking-tight">System Notifications</h2>
                    <div className="flex items-center space-x-6">
                      {notifications.length > 0 && (
                        <div className="flex items-center space-x-4">
                          {notifications.some(n => !n.isRead) && (
                            <button 
                              onClick={handleMarkAllRead}
                              className="text-[9px] font-black text-slate-500 hover:text-accent uppercase tracking-widest transition-colors"
                            >
                              Mark All as Read
                            </button>
                          )}
                          <button 
                            onClick={handleClearAll}
                            className="text-[9px] font-black text-slate-500 hover:text-red-500 uppercase tracking-widest transition-colors"
                          >
                            Clear All
                          </button>
                        </div>
                      )}
                      <div className="flex items-center space-x-3">
                        <span className="text-[10px] font-black text-accent uppercase tracking-[0.2em]">Live Feed</span>
                        <div className="w-2 h-2 bg-accent rounded-full animate-pulse shadow-[0_0_10px_rgba(217,255,63,0.5)]" />
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 space-y-4 overflow-y-auto max-h-[600px] pr-4 custom-scrollbar">
                    {notifications.length > 0 ? (
                      notifications.map((notif) => (
                        <div key={notif.id} className={cn(
                          "p-8 rounded-3xl border transition-all group relative overflow-hidden",
                          notif.isRead 
                            ? "bg-white/[0.01] border-white/5 opacity-60" 
                            : "bg-white/[0.03] border-white/10 hover:border-accent/20"
                        )}>
                          <div className={cn(
                            "absolute top-0 left-0 w-1 h-full bg-accent transition-opacity",
                            notif.isRead ? "opacity-0" : "opacity-100"
                          )} />
                          <div className="flex items-start justify-between gap-4 mb-4">
                            <div className="flex items-center space-x-3">
                              <div className="p-2 rounded-xl bg-white/5 group-hover:bg-accent/10 transition-colors">
                                <History className="w-4 h-4 text-slate-400 group-hover:text-accent" />
                              </div>
                              <span className="text-[10px] font-black text-white uppercase italic tracking-tight">Service Update</span>
                            </div>
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                              {new Date(notif.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-sm text-slate-300 leading-relaxed font-medium">
                            {notif.message}
                          </p>
                        </div>
                      ))
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center py-24">
                        <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mb-6">
                          <Clock className="w-10 h-10 text-slate-800" />
                        </div>
                        <p className="text-slate-500 font-black uppercase tracking-[0.2em] text-xs italic">No messages from administrative center</p>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Saved Addresses Section */}
            <AddressManager
              defaultContactName={profile.name}
              defaultContactPhone={profile.phone}
            />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-12">
            {/* Sub Tabs */}
            <div className="flex items-center space-x-8 border-b border-white/5 pb-6">
              {[
                { id: 'profile', label: 'Profile Settings', icon: UserIcon },
                { id: 'security', label: 'Security Settings', icon: Shield }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setSettingsSubTab(tab.id as any)}
                  className={cn(
                    "flex items-center space-x-3 px-6 py-3 rounded-2xl transition-all relative group",
                    settingsSubTab === tab.id
                      ? "text-accent bg-accent/5 backdrop-blur-md"
                      : "text-slate-500 hover:text-white"
                  )}
                >
                  <tab.icon className={cn("w-4 h-4", settingsSubTab === tab.id ? "text-accent" : "text-slate-500 group-hover:text-white")} />
                  <span className="uppercase tracking-widest text-[10px] font-black italic">{tab.label}</span>
                  {settingsSubTab === tab.id && (
                    <motion.div layoutId="subtab-active" className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />
                  )}
                </button>
              ))}
            </div>

            <div className="max-w-4xl">
              {settingsSubTab === 'profile' && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-10 space-y-10">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-8">
                      <div className="relative group">
                        <div className="absolute -inset-1 bg-gradient-to-r from-accent to-emerald-500 rounded-full blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                        <div className="relative w-24 h-24 rounded-full overflow-hidden border-2 border-white/10 bg-[#08090c] flex items-center justify-center">
                          {profile.profileImage ? (
                            <img src={profile.profileImage} alt="Profile" className="w-full h-full object-cover" />
                          ) : (
                            <UserIcon className="w-10 h-10 text-slate-700" />
                          )}
                          <label className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                            <Camera className="w-5 h-5 text-accent mb-1" />
                            <span className="text-[8px] font-black text-white uppercase tracking-widest">Update</span>
                            <input type="file" className="hidden" accept="image/*" onChange={handleImageChange} />
                          </label>
                        </div>
                      </div>
                      <div>
                        <h3 className="text-xl font-black text-white italic uppercase tracking-tight">Account Information</h3>
                        <p className="text-slate-500 text-xs mt-1">Manage your public profile and contact details</p>
                      </div>
                    </div>
                    <UserIcon className="w-8 h-8 text-white/10" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Full Name</label>
                      <input
                        className="input-field"
                        value={profile.name}
                        onChange={e => setProfile({ ...profile, name: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Current Phone Number</label>
                      <input
                        className="input-field"
                        placeholder="e.g. +1 234 567 890"
                        value={profile.phone}
                        onChange={e => setProfile({ ...profile, phone: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Email Address</label>
                    <input
                      className="input-field"
                      value={profile.email}
                      onChange={e => setProfile({ ...profile, email: e.target.value })}
                    />
                  </div>
                  
                  <div className="pt-6 border-t border-white/5">
                    <button onClick={handleUpdateProfile} className="btn-primary px-12">Update Profile</button>
                  </div>
                </motion.div>
              )}

              {settingsSubTab === 'security' && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-10 space-y-10">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xl font-black text-white italic uppercase tracking-tight">Login Credentials</h3>
                      <p className="text-slate-500 text-xs mt-1">Update your password to keep your account secure</p>
                    </div>
                    <Lock className="w-8 h-8 text-white/10" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Current Password</label>
                      <input
                        type="password"
                        placeholder="Enter current password"
                        className="input-field"
                        value={profile.oldPassword}
                        onChange={e => setProfile({ ...profile, oldPassword: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">New Password</label>
                      <input
                        type="password"
                        placeholder="Enter new password"
                        className="input-field"
                        value={profile.password}
                        onChange={e => setProfile({ ...profile, password: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 max-w-md">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Confirm New Password</label>
                    <input
                      type="password"
                      placeholder="Confirm new password"
                      className="input-field"
                      value={profile.confirmPassword}
                      onChange={e => setProfile({ ...profile, confirmPassword: e.target.value })}
                    />
                    {profile.password && profile.confirmPassword && profile.password !== profile.confirmPassword && (
                      <p className="text-[9px] text-red-500 mt-2 font-bold italic tracking-widest uppercase">Passwords do not match!</p>
                    )}
                    <p className="text-[9px] text-slate-600 mt-2 italic">* Required only if changing password</p>
                  </div>

                  <div className="pt-6 border-t border-white/5">
                    <button onClick={handleUpdateProfile} className="btn-primary px-12">Save Security Settings</button>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        )}
        {activeTab === 'sos' && (
          <CustomerSosPortal
            user={user}
            cars={cars}
            onNeedAddVehicle={() => setShowAddCar(true)}
          />
        )}
        {activeTab === 'support' && (
          <CustomerSupportPortal
            user={user}
            serviceRequests={requests}
            onGoToSos={() => setActiveTab('sos')}
          />
        )}

      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-[#08090c]/95 backdrop-blur-xl border-t border-white/10 px-3 py-2 flex items-center justify-around">
        {[
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'cars', label: 'Vehicles', icon: CarIcon },
          { id: 'sos', label: 'SOS', icon: ShieldAlert, urgent: true },
          { id: 'history', label: 'Status', icon: History },
        ].map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id as any)}
              className={cn(
                'flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider',
                item.urgent
                  ? active
                    ? 'bg-rose-500 text-white'
                    : 'text-rose-400'
                  : active
                  ? 'text-accent'
                  : 'text-slate-400'
              )}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Guided 3-Step Add / Edit Vehicle Flow */}
      <AnimatePresence>
        {(showAddCar || (showEditCar && editingCar)) && (
          <AddVehicleWizard
            initialCar={showEditCar ? editingCar : null}
            onClose={() => {
              setShowAddCar(false);
              setShowEditCar(false);
              setEditingCar(null);
            }}
            onSaved={(saved) => {
              if (showEditCar && editingCar) {
                setCars(prev => prev.map(c => (String(c.id) === String(saved.id) ? saved : c)));
              } else {
                setCars(prev => [...prev, saved]);
              }
              setShowAddCar(false);
              setShowEditCar(false);
              setEditingCar(null);
            }}
          />
        )}
      </AnimatePresence>

      {showRequest && (
        <ServiceRequestWizard
          cars={cars}
          defaultContactName={profile.name}
          defaultContactPhone={profile.phone}
          rebookSourceRequestId={rebookSourceRequestId}
          onClose={() => {
            setShowRequest(false);
            setRebookSourceRequestId(null);
          }}
          onNeedAddVehicle={() => {
            setShowRequest(false);
            setRebookSourceRequestId(null);
            setShowAddCar(true);
          }}
          onCreated={(created) => {
            setRequests((prev) => [created, ...prev]);
            setShowRequest(false);
            if (rebookSourceRequestId) {
              setPortalNotice(`Rebooked as new booking SR-${created.id} (from #${rebookSourceRequestId}).`);
            }
            setRebookSourceRequestId(null);
          }}
        />
      )}

      {rescheduleTargetRequest && (
        <RescheduleModal
          requestId={Number(rescheduleTargetRequest.id)}
          serviceLabel={rescheduleTargetRequest.serviceType}
          vehicleLabel={
            rescheduleTargetRequest.car
              ? `${rescheduleTargetRequest.car.brand} ${rescheduleTargetRequest.car.model}`
              : undefined
          }
          defaultContactName={profile.name}
          defaultContactPhone={profile.phone}
          onClose={() => setRescheduleTargetRequest(null)}
          onRescheduled={async (res) => {
            setRescheduleTargetRequest(null);
            setPortalNotice(res.message || 'Service rescheduled successfully.');
            await fetchData();
          }}
        />
      )}

      {/* Vehicle Twin Overlay */}
      <AnimatePresence>
        {showTwin && selectedCarForTwin && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8 bg-black/90 backdrop-blur-xl"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="w-full max-w-5xl"
            >
              <VehicleTwin 
                car={selectedCarForTwin} 
                onClose={() => { setShowTwin(false); setSelectedCarForTwin(null); }} 
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Repair Proof Modal */}
      <AnimatePresence>
        {selectedServiceForProof && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/95 backdrop-blur-2xl">
             <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-6xl space-y-8"
             >
               <div className="flex justify-between items-center px-4">
                  <div>
                     <h2 className="text-2xl font-black text-white italic uppercase tracking-tight">Repair <span className="text-accent">Proof Vault</span></h2>
                     <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">Service ID: SR-{selectedServiceForProof}</p>
                  </div>
                  <button 
                    onClick={() => setSelectedServiceForProof(null)}
                    className="p-4 rounded-2xl bg-white/5 text-slate-400 hover:text-white transition-colors"
                  >
                    <X className="w-6 h-6" />
                  </button>
               </div>
               
               <div className="glass-card p-10 space-y-8">
                 <HandoverVideoReviewCard requestId={selectedServiceForProof} viewerRole="CUSTOMER" sideBySide />
                 <RepairProofGallery serviceId={selectedServiceForProof} />
               </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Service Details, Timeline, Estimate & Review Modal */}
      <AnimatePresence>
        {selectedServiceForDetails && (
          <ServiceDetailModal
            serviceId={selectedServiceForDetails}
            viewerRole="CUSTOMER"
            onClose={() => setSelectedServiceForDetails(null)}
            onUpdated={fetchData}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
