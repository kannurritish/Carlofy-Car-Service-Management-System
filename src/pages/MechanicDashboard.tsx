import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Briefcase,
  FileText,
  Zap,
  Upload,
  User as UserIcon,
  LogOut,
  ChevronRight,
  Menu,
  X,
  Wrench,
  CheckCircle2,
  Clock,
  Star,
  Video,
  Play,
  Info,
  ShieldCheck,
  Film,
  Send,
  Activity,
  CalendarClock,
  ShieldAlert
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  User,
  ServiceRequest,
  ServiceStatus,
  ServiceJobDetailResponse,
  VisualFault,
  Review
} from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { RepairProofGallery } from '../components/RepairProofGallery';
import { VehicleTwin } from '../components/VehicleTwin';
import { PickupDeliveryInfoCard } from '../components/PickupDeliveryInfoCard';
import { SixDigitOtpInput } from '../components/OtpHandoverWidgets';
import { MechanicTripTracker } from '../components/MechanicTripTracker';
import { HandoverVideoRecorder } from '../components/HandoverVideoRecorder';
import { HandoverVideoReviewCard } from '../components/HandoverVideoReviewCard';
import { BillPaymentCard } from '../components/BillPaymentCard';
import { MechanicSosPanel } from '../components/MechanicSosPanel';
import { Logo } from '../components/Logo';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

interface MechanicDashboardProps {
  user: User;
  onLogout: () => void;
}

type MechanicTab = 'dashboard' | 'sos' | 'jobs' | 'job-details' | 'diagnostics' | 'updates' | 'profile';

export const MechanicDashboard = ({ user, onLogout }: MechanicDashboardProps) => {
  const [activeTab, setActiveTab] = useState<MechanicTab>('dashboard');
  const [activeSosCount, setActiveSosCount] = useState(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [jobs, setJobs] = useState<ServiceRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [jobDetails, setJobDetails] = useState<ServiceJobDetailResponse | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Workflow action forms
  const [faultNotes, setFaultNotes] = useState('');
  const [estimateForm, setEstimateForm] = useState({
    estimateAmount: '',
    laborCost: '',
    partsCost: '',
    note: '',
  });
  const [completeForm, setCompleteForm] = useState({
    technicianNotes: '',
    healthImpact: 10,
    note: '',
  });
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pickupOtpCode, setPickupOtpCode] = useState('');
  const [deliveryOtpCode, setDeliveryOtpCode] = useState('');
  const [declineReason, setDeclineReason] = useState('');
  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [unavailableReason, setUnavailableReason] = useState('');
  const [showUnavailableBox, setShowUnavailableBox] = useState(false);

  // Repair Updates & Evidence forms
  const [updateJobId, setUpdateJobId] = useState<string>('');
  const [updateNote, setUpdateNote] = useState('');
  const [updateMediaUrl, setUpdateMediaUrl] = useState('');
  const [moveToInProgress, setMoveToInProgress] = useState(false);
  const [proofForm, setProofForm] = useState({
    type: 'DURING' as 'BEFORE' | 'DURING' | 'AFTER',
    description: '',
    videoUrl: '',
  });

  // Visual Diagnostics queue
  const [visualLogs, setVisualLogs] = useState<VisualFault[]>([]);
  const [reviewingLog, setReviewingLog] = useState<VisualFault | null>(null);
  const [videoBlobUrl, setVideoBlobUrl] = useState<string | null>(null);
  const [reviewData, setReviewData] = useState({ fault: '', recommendations: '' });

  // Vehicle twin modal
  const [twinCar, setTwinCar] = useState<any>(null);

  // Profile & Reviews
  const [reviews, setReviews] = useState<Review[]>([]);
  const [availability, setAvailability] = useState<boolean>(user.availability ?? true);
  const [profileForm, setProfileForm] = useState({
    name: user.name,
    phone: user.phone || '',
    email: user.email,
    specialization: user.specialization || '',
    experienceYears: String(user.experienceYears ?? 0),
    password: '',
    oldPassword: '',
  });

  useEffect(() => {
    fetchAllData();
  }, []);

  useEffect(() => {
    return () => {
      if (videoBlobUrl) URL.revokeObjectURL(videoBlobUrl);
    };
  }, [videoBlobUrl]);

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [jobsRes, visualRes, reviewsRes, sosRes] = await Promise.all([
        api.get('/mechanic/jobs'),
        api.get('/visual-diagnostic/all'),
        api.get('/mechanic/reviews'),
        api.get('/mechanic/sos-requests').catch(() => ({ data: [] })),
      ]);
      setJobs(jobsRes.data);
      setVisualLogs(visualRes.data);
      setReviews(reviewsRes.data);
      const sosList = Array.isArray(sosRes.data) ? sosRes.data : [];
      setActiveSosCount(sosList.filter((j: any) => !['CLOSED', 'CANCELLED'].includes(j.status)).length);
      if (jobsRes.data.length > 0 && !selectedJobId) {
        setSelectedJobId(String(jobsRes.data[0].id));
        setUpdateJobId(String(jobsRes.data[0].id));
      }
    } catch (err) {
      console.error('Failed to load mechanic workspace', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchJobDetails = async (jobId: string) => {
    setLoadingDetails(true);
    setActionMsg(null);
    try {
      const res = await api.get(`/mechanic/jobs/${jobId}`);
      setJobDetails(res.data);
      const sr: ServiceRequest = res.data.serviceRequest;
      setFaultNotes(sr.faultVerificationNotes || '');
      setEstimateForm({
        estimateAmount: sr.estimateAmount ? String(sr.estimateAmount) : (sr.cost ? String(sr.cost) : ''),
        laborCost: sr.laborCost ? String(sr.laborCost) : '',
        partsCost: sr.partsCost ? String(sr.partsCost) : '',
        note: sr.technicianNotes || '',
      });
      setCompleteForm({
        technicianNotes: sr.technicianNotes || '',
        healthImpact: sr.healthImpact ?? 10,
        note: '',
      });
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to load job details' });
    } finally {
      setLoadingDetails(false);
    }
  };

  const openJobDetails = (jobId: string) => {
    const idStr = String(jobId);
    setSelectedJobId(idStr);
    setUpdateJobId(idStr);
    setPickupOtpCode('');
    setDeliveryOtpCode('');
    setDeclineReason('');
    setShowDeclineBox(false);
    setUnavailableReason('');
    setShowUnavailableBox(false);
    setActiveTab('job-details');
    fetchJobDetails(idStr);
  };

  const refreshAfterAction = async (jobId: string, msg: string) => {
    setActionMsg({ type: 'ok', text: msg });
    const jobsRes = await api.get('/mechanic/jobs');
    setJobs(jobsRes.data);
    await fetchJobDetails(jobId);
  };

  const handleAcceptJob = async (jobId: string) => {
    try {
      const res = await api.patch(`/mechanic/jobs/${jobId}/accept`);
      const nextStatus = res.data?.status;
      await refreshAfterAction(
        jobId,
        nextStatus === 'PICKUP_SCHEDULED'
          ? 'Job accepted! Pickup scheduled & 6-digit OTP sent to customer.'
          : 'Job accepted and moved to INSPECTION.'
      );
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to accept job' });
    }
  };

  const handleDeclineJob = async (e: React.FormEvent, jobId: string) => {
    e.preventDefault();
    if (!declineReason.trim()) return;
    try {
      await api.patch(`/mechanic/jobs/${jobId}/decline`, { reason: declineReason.trim() });
      const jobsRes = await api.get('/mechanic/jobs');
      setJobs(jobsRes.data);
      setJobDetails(null);
      setSelectedJobId(null);
      setShowDeclineBox(false);
      setDeclineReason('');
      setActiveTab('jobs');
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to decline job' });
    }
  };

  const handleVerifyPickupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId || pickupOtpCode.length !== 6) return;
    try {
      await api.post(`/mechanic/jobs/${selectedJobId}/verify-pickup-otp`, { otp: pickupOtpCode });
      setPickupOtpCode('');
      await refreshAfterAction(selectedJobId, 'Pickup verified! Vehicle status moved to PICKED UP.');
    } catch (err: any) {
      await fetchJobDetails(selectedJobId);
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Pickup OTP verification failed' });
    }
  };

  const handleStartInspectionAfterPickup = async () => {
    if (!selectedJobId) return;
    try {
      await api.post(`/mechanic/jobs/${selectedJobId}/start-inspection`);
      await refreshAfterAction(selectedJobId, 'Vehicle checked into bay. Status moved to INSPECTION.');
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to start inspection' });
    }
  };

  const handleVerifyDeliveryOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId || deliveryOtpCode.length !== 6) return;
    try {
      await api.post(`/mechanic/jobs/${selectedJobId}/verify-delivery-otp`, { otp: deliveryOtpCode });
      setDeliveryOtpCode('');
      await refreshAfterAction(selectedJobId, 'Delivery OTP verified! Vehicle marked as DELIVERED.');
    } catch (err: any) {
      await fetchJobDetails(selectedJobId);
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Delivery OTP verification failed' });
    }
  };

  const handleMarkCustomerUnavailable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId || !unavailableReason.trim()) return;
    try {
      await api.post(`/mechanic/jobs/${selectedJobId}/customer-unavailable`, {
        reason: unavailableReason.trim(),
      });
      setShowUnavailableBox(false);
      setUnavailableReason('');
      await refreshAfterAction(
        selectedJobId,
        'Marked customer unavailable. Coordinator notified to reschedule & issue a fresh OTP.'
      );
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to report unavailability' });
    }
  };

  const handleVerifyFault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId || !faultNotes.trim()) return;
    try {
      await api.post(`/mechanic/jobs/${selectedJobId}/verify-fault`, {
        faultVerificationNotes: faultNotes.trim(),
      });
      await refreshAfterAction(selectedJobId, 'Fault verification recorded.');
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to verify fault' });
    }
  };

  const handleSendEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId || !estimateForm.estimateAmount) return;
    try {
      await api.post(`/mechanic/jobs/${selectedJobId}/estimate`, {
        estimateAmount: parseFloat(estimateForm.estimateAmount),
        laborCost: estimateForm.laborCost ? parseFloat(estimateForm.laborCost) : undefined,
        partsCost: estimateForm.partsCost ? parseFloat(estimateForm.partsCost) : undefined,
        note: estimateForm.note || undefined,
      });
      await refreshAfterAction(selectedJobId, 'Estimate sent to customer for approval.');
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to send estimate' });
    }
  };

  const handleStartRepair = async (jobId: string) => {
    try {
      await api.post(`/mechanic/jobs/${jobId}/start-repair`);
      await refreshAfterAction(jobId, 'Repair work started (IN PROGRESS).');
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to start repair' });
    }
  };

  const handleCompleteJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId) return;
    try {
      await api.post(`/mechanic/jobs/${selectedJobId}/complete`, {
        technicianNotes: completeForm.technicianNotes,
        healthImpact: completeForm.healthImpact,
        note: completeForm.note || 'Repair completed and quality verified.',
      });
      await refreshAfterAction(selectedJobId, 'Job marked COMPLETED!');
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err.response?.data?.message || 'Failed to complete job' });
    }
  };

  const handleFileToBase64 = (file: File, cb: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => cb(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleAddJobUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateJobId || !updateNote.trim()) {
      alert('Select a job and enter a progress note.');
      return;
    }
    try {
      await api.post(`/mechanic/jobs/${updateJobId}/updates`, {
        note: updateNote.trim(),
        mediaUrl: updateMediaUrl || undefined,
        moveToInProgress,
      });
      setUpdateNote('');
      setUpdateMediaUrl('');
      setMoveToInProgress(false);
      await refreshAfterAction(updateJobId, 'Progress update added!');
      alert('Progress update posted successfully.');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to post update');
    }
  };

  const handleAddRepairProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateJobId || !proofForm.videoUrl || !proofForm.description.trim()) {
      alert('Select a job, upload a video/media file, and enter a description.');
      return;
    }
    try {
      await api.post('/repair-proofs/add', {
        serviceId: updateJobId,
        type: proofForm.type,
        videoUrl: proofForm.videoUrl,
        description: proofForm.description.trim(),
      });
      setProofForm({ type: 'DURING', description: '', videoUrl: '' });
      if (selectedJobId === updateJobId) {
        await fetchJobDetails(updateJobId);
      }
      alert('Repair evidence uploaded to Repair Vault!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to upload repair evidence');
    }
  };

  const fetchVisualLogDetails = async (id: number) => {
    try {
      const response = await api.get(`/visual-diagnostic/${id}`);
      const logData = response.data;
      if (logData.fileUrl && logData.fileUrl.startsWith('data:')) {
        const parts = logData.fileUrl.split(',');
        const byteString = atob(parts[1]);
        const mimeString = parts[0].split(':')[1].split(';')[0];
        const ab = new ArrayBuffer(byteString.length);
        const ia = new Uint8Array(ab);
        for (let i = 0; i < byteString.length; i++) {
          ia[i] = byteString.charCodeAt(i);
        }
        const blob = new Blob([ab], { type: mimeString });
        setVideoBlobUrl(URL.createObjectURL(blob));
      }
      setReviewingLog(logData);
      setReviewData({
        fault: logData.status === 'REVIEWED' ? logData.detectedFault : '',
        recommendations: logData.status === 'REVIEWED' ? logData.technicianRecommendations : '',
      });
    } catch (err) {
      alert('Failed to load diagnostic video');
    }
  };

  const closeReview = () => {
    setReviewingLog(null);
    if (videoBlobUrl) {
      URL.revokeObjectURL(videoBlobUrl);
      setVideoBlobUrl(null);
    }
  };

  const handleReviewSubmit = async () => {
    if (!reviewingLog || !reviewData.fault || !reviewData.recommendations) return;
    try {
      await api.put(`/visual-diagnostic/${reviewingLog.id}/review`, {
        detectedFault: reviewData.fault,
        technicianRecommendations: reviewData.recommendations,
      });
      const res = await api.get('/visual-diagnostic/all');
      setVisualLogs(res.data);
      closeReview();
      alert('Diagnostic verification submitted!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit verification');
    }
  };

  const handleToggleAvailability = async () => {
    const next = !availability;
    try {
      const res = await api.patch('/mechanic/availability', { availability: next });
      setAvailability(next);
      localStorage.setItem('user', JSON.stringify(res.data));
    } catch (err) {
      alert('Failed to update availability');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = {
        name: profileForm.name,
        phone: profileForm.phone,
        email: profileForm.email,
        specialization: profileForm.specialization,
        experienceYears: parseInt(profileForm.experienceYears, 10) || 0,
        availability,
      };
      if (profileForm.password) {
        payload.password = profileForm.password;
        payload.oldPassword = profileForm.oldPassword;
      }
      const res = await api.put('/users/profile', payload);
      localStorage.setItem('user', JSON.stringify(res.data));
      setProfileForm(prev => ({ ...prev, password: '', oldPassword: '' }));
      alert('Mechanic profile updated!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update profile');
    }
  };

  const filteredJobs = statusFilter === 'ALL' ? jobs : jobs.filter(j => j.status === statusFilter);
  const avgRating = reviews.length > 0
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : '—';

  const SidebarItem = ({ id, icon: Icon, label }: { id: MechanicTab; icon: any; label: string }) => (
    <button
      onClick={() => {
        setActiveTab(id);
        setIsSidebarOpen(false);
        if (id === 'job-details' && selectedJobId) {
          fetchJobDetails(selectedJobId);
        }
      }}
      className={cn(
        'w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all group',
        activeTab === id
          ? 'bg-accent text-black font-black shadow-[0_0_30px_rgba(217,255,63,0.3)]'
          : 'text-slate-500 hover:text-white hover:bg-white/[0.03]'
      )}
    >
      <div className="flex items-center space-x-4">
        <Icon className={cn('w-5 h-5', activeTab === id ? 'text-black' : 'text-slate-500 group-hover:text-accent')} />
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
    <div className="flex min-h-screen bg-transparent relative">
      {/* Mobile overlay */}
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
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-[70] w-80 bg-[#08090c] border-r border-white/5 p-8 flex flex-col transition-transform duration-500 lg:relative lg:translate-x-0 lg:z-20',
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between mb-10 lg:block">
          <Logo size="md" />
          <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden p-2 text-slate-500 hover:text-white">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="mb-8 p-5 rounded-3xl bg-white/[0.02] border border-white/5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-accent/15 flex items-center justify-center border border-accent/20">
              <Wrench className="w-5 h-5 text-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black text-white uppercase italic truncate">{user.name}</p>
              <p className="text-[10px] font-bold text-accent uppercase tracking-widest truncate">
                {user.specialization || 'Master Mechanic'}
              </p>
            </div>
          </div>
          <button
            onClick={handleToggleAvailability}
            className={cn(
              'w-full py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all',
              availability
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-slate-500/10 border-white/10 text-slate-400'
            )}
          >
            {availability ? '● Available for Jobs' : '○ Offline / Busy'}
          </button>
        </div>

        <nav className="flex-1 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('sos');
              setIsSidebarOpen(false);
            }}
            className={cn(
              'w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all border',
              activeTab === 'sos'
                ? 'bg-rose-500 text-white border-rose-400 font-black shadow-[0_0_24px_rgba(244,63,94,0.35)]'
                : 'bg-rose-500/15 border-rose-500/35 text-rose-300 hover:bg-rose-500 hover:text-white'
            )}
          >
            <div className="flex items-center space-x-4">
              <ShieldAlert className="w-5 h-5" />
              <span className="uppercase tracking-widest text-xs font-black italic">SOS Jobs</span>
            </div>
            {activeSosCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white text-rose-600 text-[10px] font-black">
                {activeSosCount}
              </span>
            )}
          </button>
          <SidebarItem id="dashboard" icon={LayoutDashboard} label="Dashboard" />
          <SidebarItem id="jobs" icon={Briefcase} label="My Jobs" />
          <SidebarItem id="job-details" icon={FileText} label="Job Details" />
          <SidebarItem id="diagnostics" icon={Zap} label="Diagnostics" />
          <SidebarItem id="updates" icon={Upload} label="Repair Updates" />
          <SidebarItem id="profile" icon={UserIcon} label="Profile" />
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
      <main className="flex-1 min-w-0 p-6 md:p-8 lg:p-12 relative z-10 overflow-y-auto">
        <div className="lg:hidden flex items-center justify-between mb-10 bg-white/[0.02] border border-white/5 p-4 rounded-3xl backdrop-blur-md sticky top-0 z-40">
          <Logo size="sm" />
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-3 bg-accent/10 border border-accent/20 rounded-2xl text-accent"
          >
            <Menu className="w-6 h-6" />
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between mb-12 gap-6">
          <div>
            <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight italic uppercase">
              {activeTab === 'dashboard' && 'Mechanic Workbench'}
              {activeTab === 'sos' && 'Emergency SOS Jobs'}
              {activeTab === 'jobs' && 'Assigned Service Jobs'}
              {activeTab === 'job-details' && 'Job Inspection & Repair'}
              {activeTab === 'diagnostics' && 'Visual Diagnostics'}
              {activeTab === 'updates' && 'Repair Updates & Vault'}
              {activeTab === 'profile' && 'Mechanic Profile'}
            </h1>
            <p className="text-slate-500 font-medium mt-2">
              {user.specialization || 'Certified Technician'} • {user.experienceYears ?? 0} years experience
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="px-4 py-2 rounded-2xl bg-white/[0.03] border border-white/10 text-right">
              <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Rating</p>
              <p className="text-sm font-black text-accent flex items-center gap-1 justify-end">
                <Star className="w-3.5 h-3.5 fill-current" /> {avgRating}
              </p>
            </div>
          </div>
        </div>

        {/* DASHBOARD TAB */}
        {activeTab === 'dashboard' && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-10">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { label: 'Total Assigned', value: jobs.length, icon: Briefcase, color: 'text-accent', bg: 'bg-accent/10' },
                {
                  label: 'Action Required',
                  value: jobs.filter(j => ['ASSIGNED', 'INSPECTION', 'ESTIMATE_APPROVED', 'ESTIMATE_REJECTED', 'IN_PROGRESS'].includes(j.status)).length,
                  icon: Clock,
                  color: 'text-amber-400',
                  bg: 'bg-amber-400/10',
                },
                {
                  label: 'Completed / Closed',
                  value: jobs.filter(j => j.status === 'COMPLETED' || j.status === 'CLOSED').length,
                  icon: CheckCircle2,
                  color: 'text-emerald-400',
                  bg: 'bg-emerald-400/10',
                },
                {
                  label: 'Pending Diagnostics',
                  value: visualLogs.filter(v => v.status === 'PENDING').length,
                  icon: Zap,
                  color: 'text-sky-400',
                  bg: 'bg-sky-400/10',
                },
              ].map((stat, idx) => (
                <div key={idx} className="glass-card p-7 glass-card-hover">
                  <div className="flex items-center justify-between mb-6">
                    <div className={cn('p-4 rounded-2xl', stat.bg)}>
                      <stat.icon className={cn('w-6 h-6', stat.color)} />
                    </div>
                    <span className="text-4xl font-black text-white italic">{stat.value}</span>
                  </div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em]">{stat.label}</p>
                </div>
              ))}
            </div>

            <div className="glass-card p-8 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-white uppercase italic">Priority Assigned Jobs</h2>
                <button
                  onClick={() => setActiveTab('jobs')}
                  className="text-[10px] font-black text-accent uppercase tracking-widest hover:underline"
                >
                  View All Jobs
                </button>
              </div>
              <div className="space-y-4">
                {jobs.slice(0, 5).map(job => (
                  <div
                    key={job.id}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-accent/20 transition-all"
                  >
                    <div>
                      <p className="text-sm font-black text-white">{job.serviceType}</p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {job.car?.brand} {job.car?.model} ({job.car?.number}) • Customer: {job.user?.name} • {job.bookingDate} {job.bookingTime}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={job.status} />
                      <button
                        onClick={() => openJobDetails(job.id)}
                        className="px-4 py-2 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-widest hover:bg-accent-hover transition-all"
                      >
                        Open Job
                      </button>
                    </div>
                  </div>
                ))}
                {jobs.length === 0 && (
                  <p className="text-center text-slate-500 py-8 text-sm">No jobs assigned to you yet.</p>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* SOS JOBS TAB */}
        {activeTab === 'sos' && (
          <MechanicSosPanel
            availability={availability}
            onToggleAvailability={handleToggleAvailability}
            onSosCountChange={setActiveSosCount}
          />
        )}

        {/* MY JOBS TAB */}
        {activeTab === 'jobs' && (
          <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="glass-card overflow-hidden">
            <div className="p-8 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-xl font-black text-white uppercase italic">Assigned Jobs Queue</h2>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs font-black text-white uppercase outline-none"
              >
                <option value="ALL">All Statuses</option>
                {(['ASSIGNED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'INSPECTION', 'ESTIMATE_SENT', 'ESTIMATE_APPROVED', 'ESTIMATE_REJECTED', 'IN_PROGRESS', 'COMPLETED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CLOSED'] as ServiceStatus[]).map(s => (
                  <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                    <th className="px-8 py-5">Job / Service</th>
                    <th className="px-8 py-5">Vehicle</th>
                    <th className="px-8 py-5">Customer</th>
                    <th className="px-8 py-5">Slot</th>
                    <th className="px-8 py-5">Status</th>
                    <th className="px-8 py-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredJobs.map(job => (
                    <tr key={job.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-8 py-6">
                        <div className="text-sm font-bold text-white">{job.serviceType}</div>
                        <div className="text-[10px] font-mono text-slate-500">SR-{job.id}</div>
                        <PickupDeliveryInfoCard request={job} compact />
                      </td>
                      <td className="px-8 py-6">
                        <div className="text-sm font-bold text-slate-300">{job.car?.brand} {job.car?.model}</div>
                        <div className="text-[10px] font-mono text-slate-500">{job.car?.number}</div>
                      </td>
                      <td className="px-8 py-6">
                        <div className="text-sm text-white font-semibold">{job.user?.name}</div>
                        <div className="text-[10px] text-slate-500">{job.user?.phone}</div>
                      </td>
                      <td className="px-8 py-6">
                        <div className="text-xs text-slate-400 font-mono">{job.bookingDate}</div>
                        <div className="text-[10px] text-accent font-black">{job.bookingTime}</div>
                      </td>
                      <td className="px-8 py-6">
                        <StatusBadge status={job.status} />
                      </td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {job.status === 'ASSIGNED' && (
                            <button
                              onClick={() => { openJobDetails(job.id); handleAcceptJob(job.id); }}
                              className="px-4 py-2 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30 text-[10px] font-black uppercase tracking-widest hover:bg-sky-500/25"
                            >
                              {job.pickupRequired ? 'Accept Pickup' : 'Accept & Inspect'}
                            </button>
                          )}
                          <button
                            onClick={() => openJobDetails(job.id)}
                            className="px-4 py-2 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-widest hover:bg-accent-hover"
                          >
                            Manage
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredJobs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-8 py-14 text-center text-slate-500 text-xs font-black uppercase tracking-widest">
                        No assigned jobs match this filter
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* JOB DETAILS WORKBENCH TAB */}
        {activeTab === 'job-details' && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
            <div className="glass-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Select Assigned Job</label>
                <select
                  value={selectedJobId || ''}
                  onChange={(e) => {
                    setSelectedJobId(e.target.value);
                    if (e.target.value) fetchJobDetails(e.target.value);
                  }}
                  className="input-field py-3"
                >
                  <option value="">Choose a job...</option>
                  {jobs.map(j => (
                    <option key={j.id} value={j.id}>
                      SR-{j.id} • {j.serviceType} ({j.car?.brand} {j.car?.model}) — {j.status}
                    </option>
                  ))}
                </select>
              </div>
              {jobDetails?.serviceRequest?.car && (
                <button
                  onClick={() => setTwinCar(jobDetails.serviceRequest.car)}
                  className="px-5 py-3 rounded-xl bg-accent/10 border border-accent/20 text-accent text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-accent hover:text-black transition-all shrink-0"
                >
                  <Activity className="w-4 h-4" /> View Vehicle Twin
                </button>
              )}
            </div>

            {actionMsg && (
              <div
                className={cn(
                  'p-4 rounded-2xl border text-xs font-bold',
                  actionMsg.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-red-500/10 border-red-500/30 text-red-400'
                )}
              >
                {actionMsg.text}
              </div>
            )}

            {loadingDetails ? (
              <div className="h-48 flex items-center justify-center">
                <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
              </div>
            ) : jobDetails ? (
              <div className="space-y-8">
                {/* Summary Header */}
                <div className="glass-card p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div>
                    <p className="text-[10px] font-black text-accent uppercase tracking-widest">
                      SR-{jobDetails.serviceRequest.id} • Customer: {jobDetails.serviceRequest.user?.name} ({jobDetails.serviceRequest.user?.phone})
                    </p>
                    <h2 className="text-2xl font-black text-white uppercase italic mt-1">
                      {jobDetails.serviceRequest.serviceType}
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      {jobDetails.serviceRequest.car?.brand} {jobDetails.serviceRequest.car?.model} ({jobDetails.serviceRequest.car?.number}) • Slot:{' '}
                      {jobDetails.serviceRequest.bookingDate} {jobDetails.serviceRequest.bookingTime}
                    </p>
                  </div>
                  <div className="flex flex-col items-start md:items-end gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {(jobDetails.serviceRequest.rescheduleCount ?? 0) > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1">
                          <CalendarClock className="w-3 h-3" /> Rescheduled ({jobDetails.serviceRequest.rescheduleCount})
                        </span>
                      )}
                      <StatusBadge status={jobDetails.serviceRequest.status} />
                    </div>
                    {jobDetails.serviceRequest.estimateAmount && (
                      <p className="text-xs font-black text-accent">
                        Estimate: ₹{jobDetails.serviceRequest.estimateAmount.toLocaleString()} ({jobDetails.serviceRequest.estimateStatus})
                      </p>
                    )}
                  </div>
                </div>

                {/* Rescheduled Job Re-Acceptance / History Notice */}
                {(jobDetails.serviceRequest.rescheduleCount ?? 0) > 0 && (() => {
                  const latest = jobDetails.rescheduleHistory?.[0];
                  const awaitingReacceptance = jobDetails.serviceRequest.status === 'ASSIGNED';
                  return (
                    <div className="p-5 rounded-2xl bg-sky-500/10 border border-sky-500/35 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-black text-sky-300 uppercase tracking-widest flex items-center gap-2">
                          <CalendarClock className="w-4 h-4" />
                          {awaitingReacceptance
                            ? 'Customer Rescheduled — Please Accept or Decline New Time Slot'
                            : 'Customer Rescheduled Booking'}
                        </p>
                        <span className="text-[10px] font-black text-slate-300 uppercase tracking-wider">
                          New Slot: {jobDetails.serviceRequest.bookingDate} • {jobDetails.serviceRequest.bookingTime}
                        </span>
                      </div>
                      {latest && (
                        <p className="text-xs text-slate-300">
                          Moved from <span className="line-through text-slate-400">{latest.oldDate} ({latest.oldSlotLabel || 'Previous'})</span> to{' '}
                          <strong className="text-white">{latest.newDate} ({latest.newSlotLabel || 'New'})</strong>
                          {latest.reason ? ` — Reason: "${latest.reason}"` : ''}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Pickup & Delivery Address Snapshot */}
                <PickupDeliveryInfoCard request={jobDetails.serviceRequest} />

                {/* Collect Payment Card: shown once DELIVERED (pickup) or COMPLETED (self drop-off), or CLOSED */}
                {(jobDetails.serviceRequest.pickupRequired
                  ? ['DELIVERED', 'CLOSED'].includes(jobDetails.serviceRequest.status)
                  : ['COMPLETED', 'CLOSED'].includes(jobDetails.serviceRequest.status)) && (
                  <BillPaymentCard
                    requestId={jobDetails.serviceRequest.id}
                    viewerRole="MECHANIC"
                    onUpdated={() => refreshAfterAction(String(jobDetails.serviceRequest.id), 'Payment confirmed!')}
                  />
                )}

                {/* Role-Enforced Stage Actions */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Stage 1: Accept or Decline */}
                  {jobDetails.serviceRequest.status === 'ASSIGNED' && (
                    <div className="glass-card p-8 space-y-5 lg:col-span-2">
                      <h3 className="text-lg font-black text-white uppercase italic">
                        {jobDetails.serviceRequest.pickupRequired
                          ? 'Step 1: Accept Pickup Assignment or Decline'
                          : 'Step 1: Accept & Begin Inspection'}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {jobDetails.serviceRequest.pickupRequired
                          ? 'Accepting sets status to PICKUP SCHEDULED and sends a 6-digit Pickup OTP to the customer. Declining returns the request to the admin.'
                          : 'Accept this assignment to move the request from ASSIGNED to INSPECTION.'}
                      </p>
                      <div className="flex flex-wrap gap-4">
                        <button
                          onClick={() => handleAcceptJob(String(jobDetails.serviceRequest.id))}
                          className="btn-primary py-4 px-8"
                        >
                          {jobDetails.serviceRequest.pickupRequired
                            ? 'Accept Pickup & Generate OTP'
                            : 'Accept Job & Start Inspection'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDeclineBox(v => !v)}
                          className="px-6 py-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-black uppercase tracking-widest hover:bg-rose-500/20"
                        >
                          Decline Job
                        </button>
                      </div>

                      {showDeclineBox && (
                        <form
                          onSubmit={(e) => handleDeclineJob(e, String(jobDetails.serviceRequest.id))}
                          className="p-4 rounded-2xl bg-rose-500/5 border border-rose-500/20 space-y-3"
                        >
                          <label className="block text-[10px] font-black text-rose-300 uppercase tracking-widest">
                            Reason for Declining*
                          </label>
                          <input
                            type="text"
                            required
                            value={declineReason}
                            onChange={(e) => setDeclineReason(e.target.value)}
                            placeholder="e.g. Unavailable in that time window or out of coverage zone"
                            className="input-field py-3 text-sm"
                          />
                          <button
                            type="submit"
                            className="px-6 py-2.5 rounded-xl bg-rose-500 text-white text-[10px] font-black uppercase tracking-widest"
                          >
                            Confirm Decline & Return to Admin
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Trip Controls (Start Trip / I've Arrived + Live GPS) */}
                  <MechanicTripTracker
                    requestId={jobDetails.serviceRequest.id}
                    status={jobDetails.serviceRequest.status}
                    onUpdated={() => {
                      fetchJobDetails(String(jobDetails.serviceRequest.id));
                      fetchAllData();
                    }}
                  />

                  {/* In-App Condition Video Recording (ARRIVED_PICKUP / ARRIVED_DELIVERY) */}
                  {(jobDetails.serviceRequest.status === 'ARRIVED_PICKUP' ||
                    jobDetails.serviceRequest.status === 'ARRIVED_DELIVERY') && (
                    <div className="lg:col-span-2">
                      <HandoverVideoRecorder
                        requestId={jobDetails.serviceRequest.id}
                        leg={jobDetails.serviceRequest.status === 'ARRIVED_DELIVERY' ? 'DELIVERY' : 'PICKUP'}
                        onUploaded={() => {
                          fetchJobDetails(String(jobDetails.serviceRequest.id));
                          fetchAllData();
                        }}
                      />
                    </div>
                  )}

                  {/* Video Verification Status (VIDEO_PENDING_VERIFICATION / DISPUTED) */}
                  {(jobDetails.serviceRequest.status === 'VIDEO_PENDING_VERIFICATION' ||
                    jobDetails.serviceRequest.status === 'DISPUTED') && (
                    <div className="lg:col-span-2">
                      <HandoverVideoReviewCard
                        requestId={jobDetails.serviceRequest.id}
                        viewerRole="MECHANIC"
                        sideBySide={jobDetails.serviceRequest.status === 'DISPUTED'}
                      />
                    </div>
                  )}

                  {/* Stage 1b: Verify Pickup OTP (VIDEO_VERIFIED on Pickup leg) */}
                  {jobDetails.serviceRequest.status === 'VIDEO_VERIFIED' && !jobDetails.serviceRequest.pickedUpAt && (
                    <div className="glass-card p-8 space-y-5 lg:col-span-2 border-accent/25">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-black text-white uppercase italic">
                            Verify Pickup OTP
                          </h3>
                          <p className="text-xs text-slate-400 mt-1">
                            Ask the customer for their 6-digit Pickup OTP at handover to move this job to PICKED UP.
                          </p>
                        </div>
                        {jobDetails.serviceRequest.otpSummary && (
                          <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-black text-accent uppercase tracking-widest">
                            OTP Status: {jobDetails.serviceRequest.otpSummary.status}
                            {typeof jobDetails.serviceRequest.otpSummary.attemptsRemaining === 'number' &&
                              jobDetails.serviceRequest.otpSummary.status === 'PENDING' &&
                              ` (${jobDetails.serviceRequest.otpSummary.attemptsRemaining} attempts left)`}
                          </span>
                        )}
                      </div>

                      {jobDetails.serviceRequest.customerUnavailableReason && (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                          Marked customer unavailable: <strong>{jobDetails.serviceRequest.customerUnavailableReason}</strong>. Awaiting admin reschedule.
                        </div>
                      )}

                      <form onSubmit={handleVerifyPickupOtp} className="space-y-4">
                        <SixDigitOtpInput
                          value={pickupOtpCode}
                          onChange={setPickupOtpCode}
                          disabled={jobDetails.serviceRequest.otpSummary?.status === 'LOCKED'}
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="submit"
                            disabled={pickupOtpCode.length !== 6 || jobDetails.serviceRequest.otpSummary?.status === 'LOCKED'}
                            className="btn-primary py-3.5 px-8 disabled:opacity-50"
                          >
                            Verify Pickup
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowUnavailableBox(v => !v)}
                            className="px-5 py-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-black uppercase tracking-widest hover:bg-amber-500/20"
                          >
                            Customer Unavailable
                          </button>
                        </div>
                      </form>

                      {showUnavailableBox && (
                        <form onSubmit={handleMarkCustomerUnavailable} className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-3">
                          <label className="block text-[10px] font-black text-amber-300 uppercase tracking-widest">
                            Unavailability Reason*
                          </label>
                          <input
                            type="text"
                            required
                            value={unavailableReason}
                            onChange={(e) => setUnavailableReason(e.target.value)}
                            placeholder="e.g. Customer unreachable on phone at gate"
                            className="input-field py-3 text-sm"
                          />
                          <button
                            type="submit"
                            className="px-5 py-2.5 rounded-xl bg-amber-400 text-black text-[10px] font-black uppercase tracking-widest"
                          >
                            Report Unavailable to Admin
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Stage 1c: Picked Up -> Start Workshop Inspection */}
                  {jobDetails.serviceRequest.status === 'PICKED_UP' && (
                    <div className="glass-card p-8 space-y-4 lg:col-span-2 border-teal-500/25">
                      <h3 className="text-lg font-black text-white uppercase italic">
                        Vehicle Picked Up — Check Into Workshop Bay
                      </h3>
                      <p className="text-xs text-slate-400">
                        Pickup OTP verified at {jobDetails.serviceRequest.pickedUpAt ? new Date(jobDetails.serviceRequest.pickedUpAt).toLocaleString() : 'handover'}. Start inspection once the car reaches the bay.
                      </p>
                      <button
                        onClick={handleStartInspectionAfterPickup}
                        className="btn-primary py-4 px-8"
                      >
                        Start Workshop Inspection
                      </button>
                    </div>
                  )}

                  {/* Stage 6: Out for Delivery -> Verify Delivery OTP (VIDEO_VERIFIED on Delivery leg) */}
                  {jobDetails.serviceRequest.status === 'VIDEO_VERIFIED' && Boolean(jobDetails.serviceRequest.pickedUpAt) && (
                    <div className="glass-card p-8 space-y-5 lg:col-span-2 border-purple-500/30">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-black text-white uppercase italic">
                            Verify Delivery OTP
                          </h3>
                          <p className="text-xs text-slate-400 mt-1">
                            Service is complete! Enter the customer's 6-digit Delivery OTP upon vehicle return to mark DELIVERED.
                          </p>
                        </div>
                        {jobDetails.serviceRequest.otpSummary && (
                          <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-black text-accent uppercase tracking-widest">
                            OTP Status: {jobDetails.serviceRequest.otpSummary.status}
                            {typeof jobDetails.serviceRequest.otpSummary.attemptsRemaining === 'number' &&
                              jobDetails.serviceRequest.otpSummary.status === 'PENDING' &&
                              ` (${jobDetails.serviceRequest.otpSummary.attemptsRemaining} attempts left)`}
                          </span>
                        )}
                      </div>

                      {jobDetails.serviceRequest.customerUnavailableReason && (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                          Marked customer unavailable: <strong>{jobDetails.serviceRequest.customerUnavailableReason}</strong>. Awaiting admin reschedule.
                        </div>
                      )}

                      <form onSubmit={handleVerifyDeliveryOtp} className="space-y-4">
                        <SixDigitOtpInput
                          value={deliveryOtpCode}
                          onChange={setDeliveryOtpCode}
                          disabled={jobDetails.serviceRequest.otpSummary?.status === 'LOCKED'}
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="submit"
                            disabled={
                              deliveryOtpCode.length !== 6 ||
                              jobDetails.serviceRequest.otpSummary?.status === 'LOCKED'
                            }
                            className="btn-primary py-3.5 px-8 disabled:opacity-50"
                          >
                            Verify Delivery
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowUnavailableBox(v => !v)}
                            className="px-5 py-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-black uppercase tracking-widest hover:bg-amber-500/20"
                          >
                            Customer Unavailable
                          </button>
                        </div>
                      </form>

                      {showUnavailableBox && (
                        <form onSubmit={handleMarkCustomerUnavailable} className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-3">
                          <label className="block text-[10px] font-black text-amber-300 uppercase tracking-widest">
                            Unavailability Reason*
                          </label>
                          <input
                            type="text"
                            required
                            value={unavailableReason}
                            onChange={(e) => setUnavailableReason(e.target.value)}
                            placeholder="e.g. Nobody available at delivery drop address"
                            className="input-field py-3 text-sm"
                          />
                          <button
                            type="submit"
                            className="px-5 py-2.5 rounded-xl bg-amber-400 text-black text-[10px] font-black uppercase tracking-widest"
                          >
                            Report Unavailable to Admin
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Stage 6b: Self Drop-off Ready for Collection Handover */}
                  {!jobDetails.serviceRequest.pickupRequired &&
                    jobDetails.serviceRequest.status === 'COMPLETED' && (
                      <div className="glass-card p-8 space-y-4 lg:col-span-2 border-emerald-500/30">
                        <h3 className="text-lg font-black text-white uppercase italic">
                          Ready for Collection — Workshop Handover
                        </h3>
                        <p className="text-xs text-slate-400">
                          {jobDetails.serviceRequest.paymentStatus === 'PAID' ||
                          jobDetails.serviceRequest.paymentSummary?.status === 'PAID'
                            ? 'Payment confirmed as PAID. Hand over the car keys and close the request.'
                            : 'Payment is PENDING. Confirm payment received above before handing over the vehicle.'}
                        </p>
                        <button
                          type="button"
                          disabled={
                            jobDetails.serviceRequest.paymentStatus !== 'PAID' &&
                            jobDetails.serviceRequest.paymentSummary?.status !== 'PAID'
                          }
                          onClick={async () => {
                            try {
                              await api.post(`/mechanic/jobs/${jobDetails.serviceRequest.id}/handover`);
                              await refreshAfterAction(
                                String(jobDetails.serviceRequest.id),
                                'Vehicle handed over & request CLOSED!'
                              );
                            } catch (err: any) {
                              setActionMsg({
                                type: 'err',
                                text: err.response?.data?.message || 'Cannot handover before payment is PAID',
                              });
                            }
                          }}
                          className="btn-primary py-4 px-8 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Handover Vehicle & Close Request
                        </button>
                      </div>
                    )}

                  {/* Stage 2: Verify Fault (INSPECTION) */}
                  {jobDetails.serviceRequest.status === 'INSPECTION' && (
                    <form onSubmit={handleVerifyFault} className="glass-card p-8 space-y-5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-black text-white uppercase italic">Step 2: Fault Verification</h3>
                        {jobDetails.serviceRequest.faultVerified && (
                          <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                            <ShieldCheck className="w-4 h-4" /> Verified
                          </span>
                        )}
                      </div>
                      <textarea
                        required
                        className="input-field min-h-[110px] py-3"
                        placeholder="Describe verified mechanical fault & inspection findings..."
                        value={faultNotes}
                        onChange={(e) => setFaultNotes(e.target.value)}
                      />
                      <button type="submit" className="btn-primary w-full py-4">
                        Save Fault Verification
                      </button>
                    </form>
                  )}

                  {/* Stage 3: Send Estimate (INSPECTION or ESTIMATE_REJECTED) */}
                  {(jobDetails.serviceRequest.status === 'INSPECTION' ||
                    jobDetails.serviceRequest.status === 'ESTIMATE_REJECTED') && (
                    <form onSubmit={handleSendEstimate} className="glass-card p-8 space-y-5">
                      <h3 className="text-lg font-black text-white uppercase italic">
                        {jobDetails.serviceRequest.status === 'ESTIMATE_REJECTED'
                          ? 'Revise & Resend Estimate'
                          : 'Step 3: Send Final / Extra Work Estimate'}
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase">Labor (₹)</label>
                          <input
                            type="number"
                            className="input-field py-3"
                            value={estimateForm.laborCost}
                            onChange={(e) => {
                              const labor = e.target.value;
                              const parts = parseFloat(estimateForm.partsCost) || 0;
                              const total = (parseFloat(labor) || 0) + parts;
                              setEstimateForm({
                                ...estimateForm,
                                laborCost: labor,
                                estimateAmount: total > 0 ? String(total) : estimateForm.estimateAmount,
                              });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase">Parts (₹)</label>
                          <input
                            type="number"
                            className="input-field py-3"
                            value={estimateForm.partsCost}
                            onChange={(e) => {
                              const parts = e.target.value;
                              const labor = parseFloat(estimateForm.laborCost) || 0;
                              const total = labor + (parseFloat(parts) || 0);
                              setEstimateForm({
                                ...estimateForm,
                                partsCost: parts,
                                estimateAmount: total > 0 ? String(total) : estimateForm.estimateAmount,
                              });
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-accent uppercase">Total Estimate (₹)*</label>
                          <input
                            required
                            type="number"
                            min="1"
                            className="input-field py-3 border-accent/30 text-accent font-black"
                            value={estimateForm.estimateAmount}
                            onChange={(e) => setEstimateForm({ ...estimateForm, estimateAmount: e.target.value })}
                          />
                        </div>
                      </div>
                      <textarea
                        className="input-field min-h-[80px] py-3"
                        placeholder="Breakdown or notes for customer approval..."
                        value={estimateForm.note}
                        onChange={(e) => setEstimateForm({ ...estimateForm, note: e.target.value })}
                      />
                      <button type="submit" className="btn-primary w-full py-4">
                        Send Estimate to Customer
                      </button>
                    </form>
                  )}

                  {/* Stage 4: Waiting for Customer */}
                  {jobDetails.serviceRequest.status === 'ESTIMATE_SENT' && (
                    <div className="glass-card p-8 space-y-3 border-amber-400/20">
                      <h3 className="text-lg font-black text-amber-400 uppercase italic">Awaiting Customer Approval</h3>
                      <p className="text-xs text-slate-400">
                        Estimate of ₹{jobDetails.serviceRequest.estimateAmount?.toLocaleString()} has been sent. Repair begins once the customer approves or rejects.
                      </p>
                    </div>
                  )}

                  {/* Stage 5: Start Repair (ESTIMATE_APPROVED or ESTIMATE_REJECTED) */}
                  {(jobDetails.serviceRequest.status === 'ESTIMATE_APPROVED' ||
                    jobDetails.serviceRequest.status === 'ESTIMATE_REJECTED') && (
                    <div className="glass-card p-8 space-y-4">
                      <h3 className="text-lg font-black text-white uppercase italic">Step 4: Start Repair Work</h3>
                      <p className="text-xs text-slate-400">
                        {jobDetails.serviceRequest.status === 'ESTIMATE_APPROVED'
                          ? 'Customer approved your estimate! Start active repair work now.'
                          : 'Customer rejected the extra estimate. You can revise the estimate or proceed with base service.'}
                      </p>
                      <button
                        onClick={() => handleStartRepair(String(jobDetails.serviceRequest.id))}
                        className="btn-primary w-full py-4"
                      >
                        Start Repair (Move to IN PROGRESS)
                      </button>
                    </div>
                  )}

                  {/* Stage 6: Mark Completed (IN_PROGRESS) */}
                  {jobDetails.serviceRequest.status === 'IN_PROGRESS' && (
                    <form onSubmit={handleCompleteJob} className="glass-card p-8 space-y-5 lg:col-span-2">
                      <h3 className="text-lg font-black text-white uppercase italic">Step 5: Complete Repair Job</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-500 uppercase">Final Technician Notes</label>
                          <textarea
                            className="input-field min-h-[100px] py-3"
                            placeholder="Summary of parts replaced and final tests..."
                            value={completeForm.technicianNotes}
                            onChange={(e) => setCompleteForm({ ...completeForm, technicianNotes: e.target.value })}
                          />
                        </div>
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-500 uppercase">Completion Timeline Note</label>
                            <input
                              className="input-field py-3"
                              placeholder="e.g. Road test passed, ready for pickup"
                              value={completeForm.note}
                              onChange={(e) => setCompleteForm({ ...completeForm, note: e.target.value })}
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-500 uppercase flex justify-between">
                              <span>Vehicle Health Impact</span>
                              <span className="text-accent">{completeForm.healthImpact} pts</span>
                            </label>
                            <input
                              type="range"
                              min="-20"
                              max="20"
                              value={completeForm.healthImpact}
                              onChange={(e) => setCompleteForm({ ...completeForm, healthImpact: parseInt(e.target.value, 10) })}
                              className="w-full accent-accent"
                            />
                          </div>
                        </div>
                      </div>
                      <button type="submit" className="btn-primary w-full py-4">
                        Mark Job Completed
                      </button>
                    </form>
                  )}
                </div>

                {/* Progress Timeline + Repair Vault */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <div className="glass-card p-8 space-y-4">
                    <h3 className="text-sm font-black text-white uppercase italic tracking-wider">Stage Timeline</h3>
                    <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                      {jobDetails.jobUpdates.map(u => (
                        <div key={u.id} className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                          <div className="flex items-center justify-between">
                            <StatusBadge status={u.statusAtUpdate} />
                            <span className="text-[10px] font-mono text-slate-500">
                              {new Date(u.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-xs text-slate-200">{u.note}</p>
                          {u.mediaUrl && (
                            u.mediaUrl.startsWith('data:video') ? (
                              <video src={u.mediaUrl} controls className="max-h-40 rounded-xl" />
                            ) : (
                              <img src={u.mediaUrl} alt="Stage media" className="max-h-40 rounded-xl object-cover" />
                            )
                          )}
                        </div>
                      ))}
                      {jobDetails.jobUpdates.length === 0 && (
                        <p className="text-xs text-slate-500 italic">No updates yet.</p>
                      )}
                    </div>
                  </div>

                  <div className="glass-card p-8 space-y-4">
                    <h3 className="text-sm font-black text-white uppercase italic tracking-wider">Repair Evidence Vault</h3>
                    <RepairProofGallery serviceId={String(jobDetails.serviceRequest.id)} showDelete />
                  </div>
                </div>
              </div>
            ) : (
              <div className="glass-card p-12 text-center text-slate-500 text-sm">
                Select an assigned job above to inspect and manage its workflow.
              </div>
            )}
          </motion.div>
        )}

        {/* VISUAL DIAGNOSTICS TAB (Moved from Admin) */}
        {activeTab === 'diagnostics' && (
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="space-y-8">
            <div className="glass-card p-8 flex flex-col md:flex-row items-center justify-between gap-6">
              <div>
                <h2 className="text-2xl font-black text-white italic uppercase tracking-tight">Visual Diagnostic Queue</h2>
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-2">
                  Verify Customer-Uploaded Symptom Videos
                </p>
              </div>
              <div className="flex gap-4">
                <div className="p-4 rounded-2xl bg-white/5 border border-white/5 text-center">
                  <p className="text-[8px] font-black text-slate-500 uppercase mb-1">Pending Review</p>
                  <p className="text-sm font-black text-yellow-400">{visualLogs.filter(l => l.status === 'PENDING').length}</p>
                </div>
                <div className="p-4 rounded-2xl bg-white/5 border border-white/5 text-center">
                  <p className="text-[8px] font-black text-slate-500 uppercase mb-1">Verified</p>
                  <p className="text-sm font-black text-emerald-400">{visualLogs.filter(l => l.status === 'REVIEWED').length}</p>
                </div>
              </div>
            </div>

            <div className="glass-card overflow-hidden">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                    <th className="px-8 py-6">Customer & ID</th>
                    <th className="px-8 py-6">Vehicle</th>
                    <th className="px-8 py-6">Symptom</th>
                    <th className="px-8 py-6">Status</th>
                    <th className="px-8 py-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {visualLogs.map(log => (
                    <tr key={log.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-8 py-6">
                        <div className="text-sm font-bold text-white uppercase italic">{log.user?.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">DIAG-{log.id}</div>
                      </td>
                      <td className="px-8 py-6">
                        <div className="text-sm text-slate-300 font-bold">{log.car?.brand} {log.car?.model}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{log.car?.number}</div>
                      </td>
                      <td className="px-8 py-6">
                        <span className="text-[10px] font-black text-slate-400 bg-white/5 px-3 py-1 rounded-full border border-white/5">
                          {log.symptomType}
                        </span>
                      </td>
                      <td className="px-8 py-6">
                        <span
                          className={cn(
                            'px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-widest',
                            log.status === 'PENDING'
                              ? 'bg-yellow-400/10 border-yellow-400/20 text-yellow-400'
                              : 'bg-emerald-400/10 border-emerald-400/20 text-emerald-400'
                          )}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="px-8 py-6 text-right">
                        <button
                          onClick={() => fetchVisualLogDetails(log.id)}
                          className={cn(
                            'px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest',
                            log.status === 'PENDING'
                              ? 'bg-accent text-black'
                              : 'bg-white/5 text-slate-400 border border-white/10'
                          )}
                        >
                          {log.status === 'PENDING' ? 'Verify Fault' : 'View Review'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {visualLogs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-8 py-16 text-center text-slate-600 text-xs font-black uppercase">
                        No visual diagnostics submitted yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* REPAIR UPDATES & EVIDENCE VAULT TAB */}
        {activeTab === 'updates' && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
            <div className="glass-card p-8 space-y-3">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Target Service Job</label>
              <select
                value={updateJobId}
                onChange={(e) => setUpdateJobId(e.target.value)}
                className="input-field py-3"
              >
                <option value="">Select an assigned job...</option>
                {jobs
                  .filter(j => !['REQUESTED', 'ASSIGNED', 'COMPLETED', 'CLOSED'].includes(j.status))
                  .map(j => (
                    <option key={j.id} value={j.id}>
                      SR-{j.id} • {j.serviceType} ({j.car?.brand} {j.car?.model}) — {j.status}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Post Progress Update */}
              <form onSubmit={handleAddJobUpdate} className="glass-card p-8 space-y-6">
                <div className="flex items-center gap-3">
                  <Send className="w-5 h-5 text-accent" />
                  <h3 className="text-xl font-black text-white uppercase italic">Post Progress Update</h3>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Progress Note*</label>
                  <textarea
                    required
                    className="input-field min-h-[110px] py-3"
                    placeholder="e.g. Removed worn brake pads, cleaning rotors..."
                    value={updateNote}
                    onChange={(e) => setUpdateNote(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Attach Photo or Video (Optional)</label>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="input-field py-3 text-xs"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileToBase64(f, setUpdateMediaUrl);
                    }}
                  />
                </div>
                <label className="flex items-center gap-3 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={moveToInProgress}
                    onChange={(e) => setMoveToInProgress(e.target.checked)}
                    className="accent-accent w-4 h-4"
                  />
                  Also transition job to IN PROGRESS (if currently ESTIMATE APPROVED/REJECTED)
                </label>
                <button type="submit" className="btn-primary w-full py-4">
                  Post Progress Update
                </button>
              </form>

              {/* Upload Repair Proof to Vault */}
              <form onSubmit={handleAddRepairProof} className="glass-card p-8 space-y-6">
                <div className="flex items-center gap-3">
                  <Film className="w-5 h-5 text-accent" />
                  <h3 className="text-xl font-black text-white uppercase italic">Upload to Repair Vault</h3>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Evidence Stage</label>
                  <select
                    className="input-field py-3"
                    value={proofForm.type}
                    onChange={(e) => setProofForm({ ...proofForm, type: e.target.value as any })}
                  >
                    <option value="BEFORE">Initial Condition (BEFORE)</option>
                    <option value="DURING">Active Repair (DURING)</option>
                    <option value="AFTER">Final Quality Proof (AFTER)</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Video / Media File*</label>
                  <input
                    type="file"
                    accept="video/*,image/*"
                    className="input-field py-3 text-xs"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileToBase64(f, (url) => setProofForm(p => ({ ...p, videoUrl: url })));
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Description*</label>
                  <textarea
                    required
                    className="input-field min-h-[100px] py-3"
                    placeholder="Describe the repair proof shown..."
                    value={proofForm.description}
                    onChange={(e) => setProofForm({ ...proofForm, description: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn-primary w-full py-4">
                  Upload Evidence to Vault
                </button>
              </form>
            </div>
          </motion.div>
        )}

        {/* PROFILE & REVIEWS TAB */}
        {activeTab === 'profile' && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <form onSubmit={handleSaveProfile} className="glass-card p-8 space-y-6">
              <h3 className="text-xl font-black text-white uppercase italic">Mechanic Profile</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Name</label>
                  <input
                    className="input-field py-3"
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Phone</label>
                  <input
                    className="input-field py-3"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase">Email</label>
                <input
                  className="input-field py-3"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Specialization</label>
                  <input
                    className="input-field py-3"
                    value={profileForm.specialization}
                    onChange={(e) => setProfileForm({ ...profileForm, specialization: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Experience (Years)</label>
                  <input
                    type="number"
                    className="input-field py-3"
                    value={profileForm.experienceYears}
                    onChange={(e) => setProfileForm({ ...profileForm, experienceYears: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/5">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Current Password</label>
                  <input
                    type="password"
                    className="input-field py-3"
                    placeholder="Optional"
                    value={profileForm.oldPassword}
                    onChange={(e) => setProfileForm({ ...profileForm, oldPassword: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">New Password</label>
                  <input
                    type="password"
                    className="input-field py-3"
                    placeholder="Optional"
                    value={profileForm.password}
                    onChange={(e) => setProfileForm({ ...profileForm, password: e.target.value })}
                  />
                </div>
              </div>
              <button type="submit" className="btn-primary w-full py-4">
                Save Profile
              </button>
            </form>

            <div className="glass-card p-8 space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-black text-white uppercase italic">Customer Reviews</h3>
                <span className="text-sm font-black text-accent flex items-center gap-1">
                  <Star className="w-4 h-4 fill-current" /> {avgRating} ({reviews.length})
                </span>
              </div>
              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                {reviews.map(rev => (
                  <div key={rev.id} className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-white">{rev.customer?.name || 'Customer'}</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map(n => (
                          <Star
                            key={n}
                            className={cn('w-3.5 h-3.5', n <= rev.rating ? 'text-accent fill-current' : 'text-slate-700')}
                          />
                        ))}
                      </div>
                    </div>
                    {rev.comment && <p className="text-xs text-slate-300 italic">"{rev.comment}"</p>}
                    <p className="text-[10px] text-slate-500 font-mono">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                ))}
                {reviews.length === 0 && (
                  <p className="text-xs text-slate-500 italic py-8 text-center">No customer reviews yet.</p>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </main>

      {/* Visual Diagnostic Review Modal */}
      <AnimatePresence>
        {reviewingLog && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/95 backdrop-blur-2xl">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="glass-card p-10 w-full max-w-2xl overflow-hidden relative"
            >
              <button onClick={closeReview} className="absolute top-6 right-6 p-2 text-slate-500 hover:text-white">
                <X className="w-6 h-6" />
              </button>

              <div className="flex gap-4 items-center mb-8">
                <div className="w-12 h-12 rounded-2xl bg-accent flex items-center justify-center">
                  <Video className="w-6 h-6 text-black" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-white italic uppercase">Mechanic Fault Review</h3>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    DIAG-{reviewingLog.id} • {reviewingLog.user?.name}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <div className="relative aspect-video rounded-2xl bg-black overflow-hidden border border-white/10">
                    {videoBlobUrl ? (
                      <video src={videoBlobUrl} controls className="w-full h-full object-cover" />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Play className="w-10 h-10 text-accent opacity-50" />
                      </div>
                    )}
                  </div>
                  <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                    <p className="text-[10px] font-black text-slate-500 uppercase flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-accent" /> {reviewingLog.symptomType}
                    </p>
                    <p className="text-xs font-bold text-white">
                      {reviewingLog.car?.brand} {reviewingLog.car?.model} ({reviewingLog.car?.number})
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Detected Fault</label>
                    <input
                      className="input-field py-3"
                      placeholder="e.g. Worn serpentine belt"
                      value={reviewData.fault}
                      onChange={(e) => setReviewData({ ...reviewData, fault: e.target.value })}
                      disabled={reviewingLog.status === 'REVIEWED'}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Recommendations</label>
                    <textarea
                      className="input-field min-h-[120px] py-3"
                      placeholder="Recommended repair plan..."
                      value={reviewData.recommendations}
                      onChange={(e) => setReviewData({ ...reviewData, recommendations: e.target.value })}
                      disabled={reviewingLog.status === 'REVIEWED'}
                    />
                  </div>
                  {reviewingLog.status === 'PENDING' ? (
                    <button onClick={handleReviewSubmit} className="btn-primary w-full py-4">
                      Submit Fault Verification
                    </button>
                  ) : (
                    <div className="p-3 rounded-xl bg-emerald-400/10 border border-emerald-400/20 text-center text-[10px] font-black text-emerald-400 uppercase">
                      Already Verified
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Vehicle Twin Modal */}
      <AnimatePresence>
        {twinCar && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 md:p-8 bg-black/95 backdrop-blur-2xl">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-full max-w-5xl">
              <VehicleTwin car={twinCar} onClose={() => setTwinCar(null)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
