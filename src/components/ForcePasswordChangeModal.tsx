import React, { useState } from 'react';
import { Lock, AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { User } from '../types';
import { api } from '../lib/api';

interface ForcePasswordChangeModalProps {
  user: User;
  onUpdated: (updatedUser: User) => void;
  onLogout: () => void;
}

export const ForcePasswordChangeModal: React.FC<ForcePasswordChangeModalProps> = ({
  user,
  onUpdated,
  onLogout,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/change-password', { newPassword });
      const updated = { ...user, ...res.data, mustChangePassword: false };
      localStorage.setItem('user', JSON.stringify(updated));
      onUpdated(updated);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Password does not meet security requirements.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md glass-card p-8 border-accent/30 space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-accent/15 border border-accent/30 text-accent">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white italic uppercase tracking-tight">
              Set Your New Password
            </h2>
            <p className="text-[11px] text-slate-400">
              Your account ({user.email}) requires a password update before continuing.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            New Password*
          </label>
          <div className="relative">
            <input
              type={showPwd ? 'text' : 'password'}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 chars, upper, lower, number, symbol"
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

        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Confirm New Password*
          </label>
          <input
            type={showPwd ? 'text' : 'password'}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className="input-field py-3 text-sm"
          />
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-black text-slate-300 uppercase tracking-wider hover:bg-white/10"
          >
            Sign Out
          </button>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary flex-1 py-3 flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            {loading ? 'Updating...' : 'Save Password & Continue'}
          </button>
        </div>
      </form>
    </div>
  );
};
