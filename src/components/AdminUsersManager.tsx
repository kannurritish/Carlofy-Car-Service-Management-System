import React, { useEffect, useState } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Wrench,
  UserPlus,
  Download,
  Search,
  Eye,
  Edit2,
  Ban,
  ShieldCheck,
  KeyRound,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Car as CarIcon,
  MapPin,
  ClipboardList,
  History,
  ExternalLink
} from 'lucide-react';
import {
  AdminUserDetail,
  AdminUserListResponse,
  AdminUserRow,
  AdminUserServiceSummary,
  BlockUserResponse,
  UserRole,
  UserStatus
} from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

interface AdminUsersManagerProps {
  currentAdminId?: number | null;
  onOpenMechanicsTab?: () => void;
  onOpenRequestsTab?: () => void;
}

interface ToastState {
  type: 'ok' | 'err';
  text: string;
}

export const AdminUsersManager: React.FC<AdminUsersManagerProps> = ({
  currentAdminId,
  onOpenMechanicsTab,
  onOpenRequestsTab,
}) => {
  const [data, setData] = useState<AdminUserListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'BLOCKED' | 'PENDING'>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'name'>('newest');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const [toast, setToast] = useState<ToastState | null>(null);

  // User Details Slide-over
  const [detailUser, setDetailUser] = useState<AdminUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Add User Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'CUSTOMER' as UserRole,
    passwordMode: 'TEMP_PASSWORD' as 'TEMP_PASSWORD' | 'SET_LINK',
    temporaryPassword: '',
    specialization: 'Engine & Drivetrain',
    experienceYears: 2,
    availability: true,
  });
  const [creating, setCreating] = useState(false);
  const [createdTempPassword, setCreatedTempPassword] = useState<string | null>(null);

  // Edit User Modal
  const [editTarget, setEditTarget] = useState<AdminUserRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    role: 'CUSTOMER' as UserRole,
    specialization: '',
    experienceYears: 0,
    availability: true,
  });
  const [confirmRoleChange, setConfirmRoleChange] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Block / Unblock Modal
  const [blockTarget, setBlockTarget] = useState<AdminUserRow | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [blocking, setBlocking] = useState(false);
  const [blockWarningResult, setBlockWarningResult] = useState<{
    warning: string;
    jobs: AdminUserServiceSummary[];
  } | null>(null);
  const [unblockTarget, setUnblockTarget] = useState<AdminUserRow | null>(null);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [resetMode, setResetMode] = useState<'TEMP_PASSWORD' | 'RESET_LINK'>('TEMP_PASSWORD');
  const [resetting, setResetting] = useState(false);
  const [resetResultTempPwd, setResetResultTempPwd] = useState<string | null>(null);

  // Soft Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Copy helper
  const [copiedPwd, setCopiedPwd] = useState(false);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
    }, 280);
    return () => clearTimeout(t);
  }, [search]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
      if (roleFilter !== 'ALL') params.append('role', roleFilter);
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      params.append('page', String(page));
      params.append('size', String(pageSize));
      params.append('sort', sortBy);

      const res = await api.get<AdminUserListResponse>(`/admin/users?${params.toString()}`);
      setData(res.data);
    } catch (err: any) {
      showToast('err', err.response?.data?.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [debouncedSearch, roleFilter, statusFilter, sortBy, page, pageSize]);

  const openDetails = async (userId: number) => {
    setLoadingDetail(true);
    try {
      const res = await api.get<AdminUserDetail>(`/admin/users/${userId}`);
      setDetailUser(res.data);
    } catch (err: any) {
      showToast('err', err.response?.data?.message || 'Failed to load user details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
      if (roleFilter !== 'ALL') params.append('role', roleFilter);
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      params.append('sort', sortBy);

      const res = await api.get(`/admin/users/export?${params.toString()}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'carlofy-users.csv';
      a.click();
      window.URL.revokeObjectURL(url);
      showToast('ok', 'Users CSV exported.');
    } catch {
      showToast('err', 'Failed to export users CSV.');
    }
  };

  const handleCopyPassword = async (pwd: string) => {
    try {
      await navigator.clipboard.writeText(pwd);
      setCopiedPwd(true);
      setTimeout(() => setCopiedPwd(false), 2000);
    } catch {
      showToast('err', 'Could not copy to clipboard.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreatedTempPassword(null);
    try {
      const payload = {
        ...addForm,
        experienceYears: addForm.role === 'MECHANIC' ? Number(addForm.experienceYears) || 0 : undefined,
        temporaryPassword:
          addForm.passwordMode === 'TEMP_PASSWORD' && addForm.temporaryPassword.trim()
            ? addForm.temporaryPassword.trim()
            : undefined,
      };
      const res = await api.post('/admin/users', payload);
      await fetchUsers();
      if (res.data.temporaryPassword) {
        setCreatedTempPassword(res.data.temporaryPassword);
        showToast('ok', 'User created! Share the generated temporary password securely.');
      } else {
        setShowAddModal(false);
        showToast('ok', res.data.message || 'User created & activation instructions sent.');
      }
      setAddForm({
        name: '',
        email: '',
        phone: '',
        role: 'CUSTOMER',
        passwordMode: 'TEMP_PASSWORD',
        temporaryPassword: '',
        specialization: 'Engine & Drivetrain',
        experienceYears: 2,
        availability: true,
      });
    } catch (err: any) {
      showToast('err', err.response?.data?.message || 'Failed to create user.');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (u: AdminUserRow) => {
    setEditTarget(u);
    setEditForm({
      name: u.name || '',
      phone: u.phone || '',
      role: u.role,
      specialization: u.specialization || 'General Maintenance',
      experienceYears: u.experienceYears ?? 0,
      availability: u.availability ?? true,
    });
    setConfirmRoleChange(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const roleChanged = editForm.role !== editTarget.role;
    if (roleChanged && !confirmRoleChange) {
      showToast('err', 'Please confirm the role change checkbox before saving.');
      return;
    }
    setSavingEdit(true);
    try {
      await api.put(`/admin/users/${editTarget.id}`, {
        ...editForm,
        experienceYears: editForm.role === 'MECHANIC' ? Number(editForm.experienceYears) || 0 : null,
      });
      setEditTarget(null);
      await fetchUsers();
      if (detailUser?.user.id === editTarget.id) {
        await openDetails(editTarget.id);
      }
      showToast('ok', 'User updated successfully.');
    } catch (err: any) {
      showToast('err', err.response?.data?.message || 'Failed to update user.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleBlockUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTarget) return;
    if (!blockReason.trim()) {
      showToast('err', 'A block reason is required.');
      return;
    }
    setBlocking(true);
    try {
      const res = await api.patch<BlockUserResponse>(`/admin/users/${blockTarget.id}/block`, {
        reason: blockReason.trim(),
      });
      await fetchUsers();
      if (detailUser?.user.id === blockTarget.id) {
        await openDetails(blockTarget.id);
      }
      if (res.data.warning && res.data.openAssignedJobs.length > 0) {
        setBlockWarningResult({
          warning: res.data.warning,
          jobs: res.data.openAssignedJobs,
        });
        showToast('ok', 'Mechanic blocked. Review open assigned jobs warning.');
      } else {
        setBlockTarget(null);
        setBlockReason('');
        showToast('ok', 'User blocked and active sessions invalidated.');
      }
    } catch (err: any) {
      showToast('err', err.response?.data?.message || 'Failed to block user.');
    } finally {
      setBlocking(false);
    }
  };

  const handleUnblockUser = async () => {
    if (!unblockTarget) return;
    try {
      await api.patch(`/admin/users/${unblockTarget.id}/unblock`);
      setUnblockTarget(null);
      await fetchUsers();
      if (detailUser?.user.id === unblockTarget.id) {
        await openDetails(unblockTarget.id);
      }
      showToast('ok', 'User unblocked and restored to ACTIVE.');
    } catch (err: any) {
      showToast('err', err.response?.data?.message || 'Failed to unblock user.');
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    setResetting(true);
    setResetResultTempPwd(null);
    try {
      const res = await api.post(`/admin/users/${resetTarget.id}/reset-password`, {
        mode: resetMode,
      });
      if (res.data.temporaryPassword) {
        setResetResultTempPwd(res.data.temporaryPassword);
      } else {
        setResetTarget(null);
      }
      await fetchUsers();
      if (detailUser?.user.id === resetTarget.id) {
        await openDetails(resetTarget.id);
      }
      showToast('ok', res.data.message || 'Password reset applied.');
    } catch (err: any) {
      showToast('err', err.response?.data?.message || 'Failed to reset password.');
    } finally {
      setResetting(false);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/users/${deleteTarget.id}`);
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      if (detailUser?.user.id === deletedId) {
        setDetailUser(null);
      }
      await fetchUsers();
      showToast('ok', 'User soft-deleted cleanly (historical records preserved).');
    } catch (err: any) {
      showToast('err', err.response?.data?.message || 'Cannot delete this user.');
    } finally {
      setDeleting(false);
    }
  };

  const summary = data?.summary;
  const usersList = data?.users || [];
  const totalPages = data?.totalPages ?? 0;

  const renderStatusBadge = (status: UserStatus) => {
    if (status === 'ACTIVE') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border bg-emerald-500/15 border-emerald-500/35 text-emerald-300">
          Active
        </span>
      );
    }
    if (status === 'BLOCKED') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border bg-rose-500/15 border-rose-500/35 text-rose-300">
          Blocked
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border bg-amber-500/15 border-amber-500/35 text-amber-300">
        {status}
      </span>
    );
  };

  const renderRoleBadge = (role: UserRole) => {
    return (
      <span
        className={cn(
          'px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border',
          role === 'ADMIN'
            ? 'bg-accent/15 border-accent/40 text-accent'
            : role === 'MECHANIC'
            ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
            : 'bg-white/10 border-white/15 text-slate-200'
        )}
      >
        {role}
      </span>
    );
  };

  return (
    <div className="space-y-8 relative">
      {/* Floating Toast */}
      {toast && (
        <div
          className={cn(
            'fixed bottom-6 right-6 z-[180] max-w-md px-5 py-3.5 rounded-2xl border backdrop-blur-xl shadow-2xl flex items-center gap-3 text-xs font-bold',
            toast.type === 'ok'
              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-500/20 border-rose-500/40 text-rose-200'
          )}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Users', value: summary?.totalUsers ?? 0, icon: Users, color: 'text-accent', bg: 'bg-accent/10' },
          { label: 'Customers', value: summary?.customers ?? 0, icon: Users, color: 'text-white', bg: 'bg-white/10' },
          { label: 'Mechanics', value: summary?.mechanics ?? 0, icon: Wrench, color: 'text-sky-400', bg: 'bg-sky-400/10' },
          { label: 'Active', value: summary?.activeUsers ?? 0, icon: UserCheck, color: 'text-emerald-400', bg: 'bg-emerald-500/15' },
          { label: 'Blocked', value: summary?.blockedUsers ?? 0, icon: UserX, color: 'text-rose-400', bg: 'bg-rose-500/15' },
        ].map((card, i) => (
          <div key={i} className="glass-card p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{card.label}</span>
              <div className={cn('p-2 rounded-xl', card.bg, card.color)}>
                <card.icon className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl md:text-3xl font-black text-white italic">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Filters, Search & Toolbar */}
      <div className="glass-card p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-white italic uppercase tracking-tight">
              Users Management
            </h2>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
              Manage Customers, Mechanics & Admins • Block/Unblock, Password Reset & Audit History
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setCreatedTempPassword(null);
                setShowAddModal(true);
              }}
              className="btn-primary py-2.5 px-5 flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" /> Add User
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-2">
          <div className="relative md:col-span-5">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, or phone..."
              className="input-field pl-10 py-2.5 text-xs"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as any);
              setPage(0);
            }}
            className="md:col-span-2 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-black text-white uppercase outline-none"
          >
            <option value="ALL" className="bg-[#08090c]">All Roles</option>
            <option value="CUSTOMER" className="bg-[#08090c]">Customer</option>
            <option value="MECHANIC" className="bg-[#08090c]">Mechanic</option>
            <option value="ADMIN" className="bg-[#08090c]">Admin</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setPage(0);
            }}
            className="md:col-span-2 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-black text-white uppercase outline-none"
          >
            <option value="ALL" className="bg-[#08090c]">All Statuses</option>
            <option value="ACTIVE" className="bg-[#08090c]">Active</option>
            <option value="BLOCKED" className="bg-[#08090c]">Blocked</option>
            <option value="PENDING" className="bg-[#08090c]">Pending</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as 'newest' | 'name');
              setPage(0);
            }}
            className="md:col-span-3 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-black text-white uppercase outline-none"
          >
            <option value="newest" className="bg-[#08090c]">Sort: Newest First</option>
            <option value="name" className="bg-[#08090c]">Sort: Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                <th className="px-6 py-5">User</th>
                <th className="px-6 py-5">Phone</th>
                <th className="px-6 py-5">Role</th>
                <th className="px-6 py-5">Status</th>
                <th className="px-6 py-5">Joined</th>
                <th className="px-6 py-5">Last Login</th>
                <th className="px-6 py-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-6 py-5" colSpan={7}>
                      <div className="h-9 rounded-xl bg-white/5 w-full" />
                    </td>
                  </tr>
                ))
              ) : usersList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center space-y-2">
                    <p className="text-xs font-black text-slate-500 uppercase tracking-widest">
                      No users found matching the selected filters
                    </p>
                  </td>
                </tr>
              ) : (
                usersList.map((u) => {
                  const isSelf = currentAdminId != null && Number(currentAdminId) === u.id;
                  const initials = (u.name || u.email || '?')
                    .split(' ')
                    .map((s) => s[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          {u.profileImage ? (
                            <img
                              src={u.profileImage}
                              alt={u.name}
                              className="w-10 h-10 rounded-xl object-cover border border-white/15 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center text-xs font-black text-accent shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white flex items-center gap-2">
                              <span className="truncate">{u.name}</span>
                              {isSelf && (
                                <span className="px-2 py-0.5 rounded bg-accent/20 text-accent text-[8px] font-black uppercase">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5 text-xs font-mono text-slate-300">
                        {u.phone || '—'}
                      </td>
                      <td className="px-6 py-5">{renderRoleBadge(u.role)}</td>
                      <td className="px-6 py-5">
                        <div className="space-y-1">
                          {renderStatusBadge(u.status)}
                          {u.status === 'BLOCKED' && u.blockedReason && (
                            <div className="text-[10px] text-rose-300/80 max-w-[180px] truncate" title={u.blockedReason}>
                              {u.blockedReason}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-5 text-xs font-mono text-slate-400">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-6 py-5 text-xs font-mono text-slate-400">
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                      </td>
                      <td className="px-6 py-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetails(u.id)}
                            className="p-2 rounded-xl text-accent/80 hover:text-accent hover:bg-accent/10 transition-colors"
                            title="View Details & Audit Log"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                            title="Edit User"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {u.status === 'BLOCKED' ? (
                            <button
                              type="button"
                              onClick={() => setUnblockTarget(u)}
                              className="p-2 rounded-xl text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                              title="Unblock User"
                            >
                              <ShieldCheck className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => {
                                setBlockWarningResult(null);
                                setBlockReason('');
                                setBlockTarget(u);
                              }}
                              className="p-2 rounded-xl text-amber-400 hover:bg-amber-500/15 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title={isSelf ? 'Cannot block yourself' : 'Block User'}
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setResetResultTempPwd(null);
                              setResetMode('TEMP_PASSWORD');
                              setResetTarget(u);
                            }}
                            className="p-2 rounded-xl text-sky-400 hover:bg-sky-500/15 transition-colors"
                            title="Reset Password"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => setDeleteTarget(u)}
                            className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            title={isSelf ? 'Cannot delete yourself' : 'Soft Delete User'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-6 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              Showing <strong className="text-white">{usersList.length}</strong> of{' '}
              <strong className="text-white">{data?.totalElements ?? 0}</strong> users
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white outline-none"
            >
              <option value={10} className="bg-[#08090c]">10 / page</option>
              <option value={25} className="bg-[#08090c]">25 / page</option>
              <option value={50} className="bg-[#08090c]">50 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-white hover:bg-white/10 disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 font-black uppercase text-[10px] tracking-widest text-white">
              Page {totalPages === 0 ? 0 : page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-white hover:bg-white/10 disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* ADD USER MODAL */}
      {/* ===================================================================== */}
      {showAddModal && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl overflow-y-auto">
          <div className="w-full max-w-lg glass-card p-7 border-accent/30 space-y-5 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-white italic uppercase tracking-tight">
                Add New User
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdTempPassword ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 space-y-2">
                  <p className="text-xs font-black text-emerald-300 uppercase tracking-widest">
                    Temporary Password Issued (One-Time View)
                  </p>
                  <p className="text-xs text-slate-300">
                    Share this temporary password with the user. They will be forced to change it on first login.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <code className="flex-1 px-3 py-2 rounded-xl bg-black/70 border border-white/15 font-mono text-sm font-bold text-accent">
                      {createdTempPassword}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyPassword(createdTempPassword)}
                      className="px-3.5 py-2 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5"
                    >
                      {copiedPwd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedPwd ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCreatedTempPassword(null);
                    setShowAddModal(false);
                  }}
                  className="btn-primary w-full py-3"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateUser} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Full Name*</label>
                    <input
                      type="text"
                      required
                      value={addForm.name}
                      onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                      className="input-field py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Role*</label>
                    <select
                      value={addForm.role}
                      onChange={(e) => setAddForm({ ...addForm, role: e.target.value as UserRole })}
                      className="input-field py-2.5 text-sm bg-[#0b0e14]"
                    >
                      <option value="CUSTOMER">Customer</option>
                      <option value="MECHANIC">Mechanic</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Email*</label>
                    <input
                      type="email"
                      required
                      value={addForm.email}
                      onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                      className="input-field py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Phone</label>
                    <input
                      type="tel"
                      value={addForm.phone}
                      onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                      placeholder="10-digit mobile"
                      className="input-field py-2.5 text-sm"
                    />
                  </div>
                </div>

                {addForm.role === 'MECHANIC' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Specialization</label>
                      <input
                        type="text"
                        value={addForm.specialization}
                        onChange={(e) => setAddForm({ ...addForm, specialization: e.target.value })}
                        className="input-field py-2 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Experience (yrs)</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={addForm.experienceYears}
                        onChange={(e) => setAddForm({ ...addForm, experienceYears: Number(e.target.value) })}
                        className="input-field py-2 text-xs"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Onboarding Password Mode
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAddForm({ ...addForm, passwordMode: 'TEMP_PASSWORD' })}
                      className={cn(
                        'py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider border',
                        addForm.passwordMode === 'TEMP_PASSWORD'
                          ? 'bg-accent text-black border-accent'
                          : 'bg-white/5 text-slate-300 border-white/10'
                      )}
                    >
                      Temporary Password
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddForm({ ...addForm, passwordMode: 'SET_LINK' })}
                      className={cn(
                        'py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider border',
                        addForm.passwordMode === 'SET_LINK'
                          ? 'bg-accent text-black border-accent'
                          : 'bg-white/5 text-slate-300 border-white/10'
                      )}
                    >
                      Send Setup Code (Pending)
                    </button>
                  </div>
                  {addForm.passwordMode === 'TEMP_PASSWORD' && (
                    <input
                      type="text"
                      value={addForm.temporaryPassword}
                      onChange={(e) => setAddForm({ ...addForm, temporaryPassword: e.target.value })}
                      placeholder="Leave blank to auto-generate strong temp password"
                      className="input-field py-2 text-xs mt-2 font-mono"
                    />
                  )}
                </div>

                <button type="submit" disabled={creating} className="btn-primary w-full py-3.5">
                  {creating ? 'Creating User...' : 'Create User Account'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* EDIT USER MODAL */}
      {/* ===================================================================== */}
      {editTarget && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md glass-card p-7 border-accent/30 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-white italic uppercase tracking-tight">
                Edit User
              </h3>
              <button type="button" onClick={() => setEditTarget(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Full Name*</label>
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="input-field py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Phone</label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="input-field py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Role</label>
              <select
                value={editForm.role}
                disabled={currentAdminId != null && Number(currentAdminId) === editTarget.id}
                onChange={(e) => {
                  setEditForm({ ...editForm, role: e.target.value as UserRole });
                  setConfirmRoleChange(false);
                }}
                className="input-field py-2.5 text-sm bg-[#0b0e14] disabled:opacity-50"
              >
                <option value="CUSTOMER">Customer</option>
                <option value="MECHANIC">Mechanic</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>

            {editForm.role !== editTarget.role && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmRoleChange}
                  onChange={(e) => setConfirmRoleChange(e.target.checked)}
                  className="mt-0.5 accent-[#d9ff3f]"
                />
                <span>
                  Confirm changing role from <strong>{editTarget.role}</strong> to{' '}
                  <strong>{editForm.role}</strong>. This is recorded in the audit log.
                </span>
              </label>
            )}

            {editForm.role === 'MECHANIC' && (
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Specialization</label>
                  <input
                    type="text"
                    value={editForm.specialization}
                    onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })}
                    className="input-field py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Experience (yrs)</label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.experienceYears}
                    onChange={(e) => setEditForm({ ...editForm, experienceYears: Number(e.target.value) })}
                    className="input-field py-2 text-xs"
                  />
                </div>
                <label className="col-span-2 flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.availability}
                    onChange={(e) => setEditForm({ ...editForm, availability: e.target.checked })}
                    className="accent-[#d9ff3f]"
                  />
                  Available for new assignments
                </label>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" disabled={savingEdit} className="btn-primary flex-1 py-3">
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BLOCK USER MODAL (with Mechanic Open Jobs Warning) */}
      {/* ===================================================================== */}
      {blockTarget && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl">
          <div className="w-full max-w-md glass-card p-7 border-rose-500/35 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white italic uppercase tracking-tight flex items-center gap-2">
                <Ban className="w-5 h-5 text-rose-400" /> Block User
              </h3>
              <button type="button" onClick={() => setBlockTarget(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {blockWarningResult ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 space-y-2">
                  <p className="font-black uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Open Assigned Jobs Warning
                  </p>
                  <p>{blockWarningResult.warning}</p>
                  <div className="space-y-1.5 pt-1 max-h-40 overflow-y-auto">
                    {blockWarningResult.jobs.map((j) => (
                      <div key={j.id} className="p-2 rounded-lg bg-black/40 border border-white/10 flex justify-between text-[11px]">
                        <span className="font-bold text-white">SR-{j.id} • {j.serviceType}</span>
                        <span className="text-accent font-black">{j.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  {onOpenRequestsTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setBlockTarget(null);
                        onOpenRequestsTab();
                      }}
                      className="btn-primary flex-1 py-3 text-xs"
                    >
                      Go to Service Requests to Reassign
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setBlockTarget(null)}
                    className="px-4 py-3 rounded-xl bg-white/10 text-white text-xs font-black uppercase"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBlockUser} className="space-y-4">
                <p className="text-xs text-slate-300">
                  Blocking <strong className="text-white">{blockTarget.name}</strong> ({blockTarget.email}) will
                  immediately invalidate their active sessions and prevent login.
                </p>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-rose-300 uppercase tracking-widest">
                    Reason for Blocking*
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="State why this user is being blocked..."
                    className="input-field py-2.5 text-sm"
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setBlockTarget(null)}
                    className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-black uppercase text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={blocking}
                    className="flex-1 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black uppercase tracking-widest"
                  >
                    {blocking ? 'Blocking...' : 'Confirm Block'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* UNBLOCK CONFIRMATION MODAL */}
      {/* ===================================================================== */}
      {unblockTarget && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl">
          <div className="w-full max-w-md glass-card p-7 border-emerald-500/35 space-y-4">
            <h3 className="text-lg font-black text-white italic uppercase tracking-tight">
              Unblock User?
            </h3>
            <p className="text-xs text-slate-300">
              Restore <strong className="text-white">{unblockTarget.name}</strong> to <strong>ACTIVE</strong> status so
              they can sign in again?
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setUnblockTarget(null)}
                className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button type="button" onClick={handleUnblockUser} className="btn-primary flex-1 py-3">
                Confirm Unblock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* RESET PASSWORD MODAL */}
      {/* ===================================================================== */}
      {resetTarget && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl">
          <div className="w-full max-w-md glass-card p-7 border-sky-500/35 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white italic uppercase tracking-tight flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-sky-400" /> Reset Password
              </h3>
              <button type="button" onClick={() => setResetTarget(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {resetResultTempPwd ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-sky-500/15 border border-sky-500/35 space-y-2">
                  <p className="text-xs font-black text-sky-300 uppercase tracking-widest">
                    New Temporary Password
                  </p>
                  <p className="text-xs text-slate-300">
                    The user must change this password on their next login.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <code className="flex-1 px-3 py-2 rounded-xl bg-black/70 border border-white/15 font-mono text-sm font-bold text-accent">
                      {resetResultTempPwd}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyPassword(resetResultTempPwd)}
                      className="px-3.5 py-2 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5"
                    >
                      {copiedPwd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedPwd ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <button type="button" onClick={() => setResetTarget(null)} className="btn-primary w-full py-3">
                  Done
                </button>
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-300">
                  Reset password for <strong className="text-white">{resetTarget.name}</strong> ({resetTarget.email}).
                  Existing passwords are never viewed or logged, and a password change will be required on next login.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setResetMode('TEMP_PASSWORD')}
                    className={cn(
                      'py-2.5 px-3 rounded-xl text-[10px] font-black uppercase border',
                      resetMode === 'TEMP_PASSWORD'
                        ? 'bg-accent text-black border-accent'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    )}
                  >
                    Temp Password
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetMode('RESET_LINK')}
                    className={cn(
                      'py-2.5 px-3 rounded-xl text-[10px] font-black uppercase border',
                      resetMode === 'RESET_LINK'
                        ? 'bg-accent text-black border-accent'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    )}
                  >
                    Send Reset Code
                  </button>
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-black uppercase text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={handleResetPassword}
                    className="btn-primary flex-1 py-3"
                  >
                    {resetting ? 'Resetting...' : 'Confirm Reset'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SOFT DELETE CONFIRMATION MODAL */}
      {/* ===================================================================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl">
          <div className="w-full max-w-md glass-card p-7 border-rose-500/35 space-y-4">
            <h3 className="text-lg font-black text-white italic uppercase tracking-tight flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-400" /> Soft Delete User
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to soft-delete <strong className="text-white">{deleteTarget.name}</strong>? Their
              historical service/payment records will be retained, login access will be revoked, and users with active
              (unclosed) service requests cannot be deleted (block them instead).
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleSoftDelete}
                className="flex-1 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black uppercase tracking-widest"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* USER DETAILS SLIDE-OVER PANEL */}
      {/* ===================================================================== */}
      {(detailUser || loadingDetail) && (
        <div className="fixed inset-0 z-[135] flex justify-end bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-2xl h-full overflow-y-auto bg-[#0b0d12] border-l border-white/15 p-6 md:p-8 space-y-6">
            {loadingDetail && !detailUser ? (
              <div className="py-20 text-center text-sm text-slate-400">Loading user profile...</div>
            ) : detailUser ? (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {renderRoleBadge(detailUser.user.role)}
                      {renderStatusBadge(detailUser.user.status)}
                    </div>
                    <h2 className="text-2xl font-black text-white italic uppercase tracking-tight mt-2">
                      {detailUser.user.name}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {detailUser.user.email} • {detailUser.user.phone || 'No phone'}
                    </p>
                    {detailUser.user.blockedReason && (
                      <p className="text-xs text-rose-300 mt-2">
                        Blocked Reason: <strong>{detailUser.user.blockedReason}</strong>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailUser(null)}
                    className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Timestamps */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                    <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Joined Date</div>
                    <div className="text-white font-mono mt-1">
                      {detailUser.user.createdAt ? new Date(detailUser.user.createdAt).toLocaleString() : '—'}
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                    <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Last Login</div>
                    <div className="text-white font-mono mt-1">
                      {detailUser.user.lastLoginAt ? new Date(detailUser.user.lastLoginAt).toLocaleString() : 'Never'}
                    </div>
                  </div>
                </div>

                {/* Customer Details */}
                {detailUser.user.role === 'CUSTOMER' && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                        <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Requests</div>
                        <div className="text-xl font-black text-white italic mt-1">{detailUser.totalRequests}</div>
                      </div>
                      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                        <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Completed</div>
                        <div className="text-xl font-black text-emerald-400 italic mt-1">{detailUser.completedRequests}</div>
                      </div>
                      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                        <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Total Paid</div>
                        <div className="text-xl font-black text-accent italic mt-1">
                          ₹{detailUser.totalSpent.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    {/* Vehicles */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                      <h4 className="text-xs font-black text-accent uppercase tracking-widest flex items-center gap-2">
                        <CarIcon className="w-4 h-4" /> Vehicles ({detailUser.vehicles.length})
                      </h4>
                      {detailUser.vehicles.length === 0 ? (
                        <p className="text-xs text-slate-500">No registered vehicles.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {detailUser.vehicles.map((v) => (
                            <div key={v.id} className="p-3 rounded-xl bg-black/40 border border-white/10">
                              <div className="font-bold text-white">{v.brand} {v.model}</div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                {v.number} • {v.fuelType || 'N/A'} {v.transmission ? `• ${v.transmission}` : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Saved Addresses */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                      <h4 className="text-xs font-black text-accent uppercase tracking-widest flex items-center gap-2">
                        <MapPin className="w-4 h-4" /> Saved Addresses ({detailUser.addresses.length})
                      </h4>
                      {detailUser.addresses.length === 0 ? (
                        <p className="text-xs text-slate-500">No saved addresses.</p>
                      ) : (
                        <div className="space-y-2 text-xs">
                          {detailUser.addresses.map((a) => (
                            <div key={a.id} className="p-3 rounded-xl bg-black/40 border border-white/10">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white">{a.label}</span>
                                {a.isDefault && (
                                  <span className="px-2 py-0.5 rounded bg-accent/20 text-accent text-[9px] font-black uppercase">
                                    Default
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-400 mt-1">{a.fullAddress}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Customer Service Request History */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                      <h4 className="text-xs font-black text-accent uppercase tracking-widest flex items-center gap-2">
                        <ClipboardList className="w-4 h-4" /> Service Request History ({detailUser.serviceRequests.length})
                      </h4>
                      {detailUser.serviceRequests.length === 0 ? (
                        <p className="text-xs text-slate-500">No service requests.</p>
                      ) : (
                        <div className="space-y-2 text-xs">
                          {detailUser.serviceRequests.map((sr) => (
                            <div key={sr.id} className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-white">SR-{sr.id} • {sr.serviceType}</div>
                                <div className="text-[11px] text-slate-400">
                                  {sr.vehicleLabel} • {sr.bookingDate} {sr.bookingTime}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-[10px] font-black text-accent">{sr.status}</div>
                                {sr.amount != null && (
                                  <div className="text-xs font-bold text-white">₹{sr.amount.toLocaleString()}</div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Mechanic Details */}
                {detailUser.user.role === 'MECHANIC' && (
                  <div className="space-y-5">
                    <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-black text-accent uppercase tracking-widest flex items-center gap-2">
                          <Wrench className="w-4 h-4" /> Mechanic Profile
                        </h4>
                        {onOpenMechanicsTab && (
                          <button
                            type="button"
                            onClick={() => {
                              setDetailUser(null);
                              onOpenMechanicsTab();
                            }}
                            className="px-3 py-1.5 rounded-xl bg-accent/15 border border-accent/35 text-accent text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-accent hover:text-black transition-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Manage in Mechanics Roster
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase font-black">Specialization</div>
                          <div className="text-white font-bold mt-0.5">{detailUser.user.specialization || 'General'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase font-black">Experience</div>
                          <div className="text-white font-bold mt-0.5">{detailUser.user.experienceYears ?? 0} yrs</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase font-black">Assigned Jobs</div>
                          <div className="text-white font-black text-lg italic">{detailUser.assignedJobsCount}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase font-black">Completed</div>
                          <div className="text-emerald-400 font-black text-lg italic">{detailUser.completedJobsCount}</div>
                        </div>
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                      <h4 className="text-xs font-black text-accent uppercase tracking-widest">
                        Assigned & Completed Jobs ({detailUser.mechanicJobs.length})
                      </h4>
                      {detailUser.mechanicJobs.length === 0 ? (
                        <p className="text-xs text-slate-500">No jobs assigned yet.</p>
                      ) : (
                        <div className="space-y-2 text-xs">
                          {detailUser.mechanicJobs.map((j) => (
                            <div key={j.id} className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-white">SR-{j.id} • {j.serviceType}</div>
                                <div className="text-[11px] text-slate-400">
                                  {j.customerName} • {j.vehicleLabel}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-accent/15 text-accent text-[10px] font-black">
                                {j.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Admin Audit Log */}
                <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                  <h4 className="text-xs font-black text-accent uppercase tracking-widest flex items-center gap-2">
                    <History className="w-4 h-4" /> Admin Audit Log ({detailUser.auditLogs.length})
                  </h4>
                  {detailUser.auditLogs.length === 0 ? (
                    <p className="text-xs text-slate-500">No admin actions recorded for this user yet.</p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {detailUser.auditLogs.map((log) => (
                        <div key={log.id} className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded bg-white/10 text-accent text-[9px] font-black uppercase tracking-wider">
                              {log.action}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                          {log.details && <p className="text-slate-200">{log.details}</p>}
                          <p className="text-[10px] text-slate-400">By: {log.adminName}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
