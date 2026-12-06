import React, { useEffect, useState } from 'react';
import { KeyRound, RefreshCw, Eye, EyeOff, Copy, Check, X, AlertTriangle, Sparkles } from 'lucide-react';
import { api } from '../lib/api';

interface PasswordRequestRow {
  id: number;
  customerId?: number | null;
  customerName?: string | null;
  email: string;
  phone?: string | null;
  status: 'pending' | 'completed' | 'rejected';
  createdAt: string;
  completedAt?: string | null;
  handledByName?: string | null;
}

interface AdminPasswordRequestsManagerProps {
  onPendingCountChange?: (count: number) => void;
}

const generatePasswordClientSide = (): string => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = 4; i < 12; i++) chars.push(pick(all));
  return chars.sort(() => Math.random() - 0.5).join('');
};

export const AdminPasswordRequestsManager: React.FC<AdminPasswordRequestsManagerProps> = ({
  onPendingCountChange,
}) => {
  const [requests, setRequests] = useState<PasswordRequestRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'ALL' | 'completed' | 'rejected'>('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalTarget, setModalTarget] = useState<PasswordRequestRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [issuedPassword, setIssuedPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadRequests = async (filter = statusFilter) => {
    setLoading(true);
    try {
      const res = await api.get('/admin/password-requests', {
        params: { status: filter },
      });
      setRequests(res.data?.requests || []);
      if (typeof res.data?.pendingCount === 'number') {
        onPendingCountChange?.(res.data.pendingCount);
      }
      setError('');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load password reset requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests(statusFilter);
  }, [statusFilter]);

  const openSetPasswordModal = (row: PasswordRequestRow) => {
    setModalTarget(row);
    setNewPassword('');
    setIssuedPassword(null);
    setShowPwd(false);
    setCopied(false);
    setError('');
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTarget || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const body = newPassword.trim() ? { newPassword: newPassword.trim() } : {};
      const res = await api.post(`/admin/password-requests/${modalTarget.id}/reset`, body);
      setIssuedPassword(res.data?.newPassword || '');
      await loadRequests(statusFilter);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to reset customer password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (row: PasswordRequestRow) => {
    if (!window.confirm(`Reject password reset request for ${row.email}?`)) return;
    try {
      await api.post(`/admin/password-requests/${row.id}/reject`);
      await loadRequests(statusFilter);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to reject request.');
    }
  };

  const handleCopy = async () => {
    if (!issuedPassword) return;
    await navigator.clipboard.writeText(issuedPassword);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div className="glass-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-black text-accent uppercase tracking-widest">
              Admin-Assisted Reset
            </span>
            <h2 className="text-xl font-black text-white italic uppercase mt-1 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-accent" /> Password Requests
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['pending', 'completed', 'rejected', 'ALL'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all ${
                  statusFilter === st
                    ? 'bg-accent text-black border-accent'
                    : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
            <button
              type="button"
              onClick={() => loadRequests(statusFilter)}
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                <th className="py-4 px-4">Customer Name</th>
                <th className="py-4 px-4">Email</th>
                <th className="py-4 px-4">Phone</th>
                <th className="py-4 px-4">Requested Time</th>
                <th className="py-4 px-4">Status</th>
                <th className="py-4 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    Loading password reset requests...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    No {statusFilter === 'ALL' ? '' : statusFilter} password reset requests found.
                  </td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id} className="hover:bg-white/[0.02]">
                    <td className="py-4 px-4 font-bold text-white">{r.customerName || 'Customer'}</td>
                    <td className="py-4 px-4 text-slate-300">{r.email}</td>
                    <td className="py-4 px-4 text-slate-400">{r.phone || '—'}</td>
                    <td className="py-4 px-4 text-xs text-slate-400">
                      {new Date(r.createdAt).toLocaleString()}
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${
                          r.status === 'pending'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                            : r.status === 'completed'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right">
                      {r.status === 'pending' ? (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openSetPasswordModal(r)}
                            className="px-3.5 py-2 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-wider"
                          >
                            Set Password
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(r)}
                            className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[10px] font-black uppercase tracking-wider"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">
                          {r.handledByName ? `By ${r.handledByName}` : 'Handled'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Set Password Modal */}
      {modalTarget && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl">
          <div className="w-full max-w-md glass-card p-8 border-accent/30 space-y-5 relative">
            <button
              type="button"
              onClick={() => setModalTarget(null)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-white/5 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <span className="text-[10px] font-black text-accent uppercase tracking-widest">
                Request #{modalTarget.id}
              </span>
              <h3 className="text-lg font-black text-white italic uppercase mt-1">
                Set Customer Password
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {modalTarget.customerName || 'Customer'} ({modalTarget.email})
              </p>
            </div>

            {issuedPassword ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 font-semibold">
                  Share this with the customer. It won&apos;t be shown again.
                </div>
                <div className="flex items-center justify-between gap-2 p-4 rounded-2xl bg-black/60 border border-accent/40">
                  <code className="text-base font-black text-accent tracking-wider select-all">
                    {issuedPassword}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3.5 py-2 rounded-xl bg-accent text-black text-[10px] font-black uppercase flex items-center gap-1.5"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setModalTarget(null)}
                  className="btn-primary w-full py-3"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      New Password (optional — auto-generates if blank)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setNewPassword(generatePasswordClientSide());
                        setShowPwd(true);
                      }}
                      className="text-[10px] font-black text-accent uppercase tracking-wider flex items-center gap-1 hover:underline"
                    >
                      <Sparkles className="w-3 h-3" /> Generate
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Leave blank to auto-generate 12-char password"
                      className="input-field py-3 pr-10 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full py-3.5 disabled:opacity-50"
                >
                  {submitting ? 'Updating Password...' : 'Set Password & Complete'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
