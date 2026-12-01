import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Download,
  CheckCircle2,
  Clock,
  Save,
  RotateCcw,
  AlertTriangle
} from 'lucide-react';
import { AdminPaymentRow, PaymentMethod, PaymentSettings, PaymentStatus } from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { formatPaymentMethodLabel, formatPaymentStatusLabel } from './BillPaymentCard';

export const AdminPaymentsManager: React.FC<{
  onPaymentConfirmed?: () => void;
  onOpenCollect?: (requestId: number) => void;
}> = ({
  onPaymentConfirmed,
  onOpenCollect,
}) => {
  const [settings, setSettings] = useState<PaymentSettings>({
    id: 1,
    garageUpiId: '',
    garageName: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');

  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | PaymentStatus>('ALL');
  const [methodFilter, setMethodFilter] = useState<'ALL' | PaymentMethod>('ALL');
  const [dateFilter, setDateFilter] = useState('');

  const fetchSettings = async () => {
    try {
      const res = await api.get('/admin/settings/payment');
      setSettings(res.data);
    } catch (err) {
      console.error('Failed to load payment settings', err);
    }
  };

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (methodFilter !== 'ALL') params.append('method', methodFilter);
      if (dateFilter) params.append('date', dateFilter);
      const q = params.toString();
      const res = await api.get(`/admin/payments${q ? `?${q}` : ''}`);
      setPayments(res.data);
    } catch (err) {
      console.error('Failed to load payments', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [statusFilter, methodFilter, dateFilter]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg('');
    try {
      const res = await api.put('/admin/settings/payment', {
        garageUpiId: settings.garageUpiId,
        garageName: settings.garageName,
      });
      setSettings(res.data);
      setSettingsMsg('Garage UPI settings saved!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save payment settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleConfirmAdminPayment = async (row: AdminPaymentRow) => {
    if (onOpenCollect) {
      onOpenCollect(row.requestId);
      return;
    }
    try {
      await api.post(`/admin/requests/${row.requestId}/confirm-payment`, {
        method: row.method,
        upiReference: row.upiReference || undefined,
      });
      await fetchPayments();
      onPaymentConfirmed?.();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to confirm payment');
    }
  };

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (methodFilter !== 'ALL') params.append('method', methodFilter);
      if (dateFilter) params.append('date', dateFilter);
      const q = params.toString();
      const res = await api.get(`/admin/payments/export${q ? `?${q}` : ''}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `carlofy-payments-${dateFilter || 'all'}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to export CSV');
    }
  };

  const totalCollectedInView = payments
    .filter((p) => p.status === 'PAID')
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  return (
    <div className="space-y-8">
      {/* Admin Garage UPI Settings */}
      <form onSubmit={handleSaveSettings} className="glass-card p-8 space-y-5 border-accent/20">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-accent/15 border border-accent/30 text-accent">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white italic uppercase tracking-tight">
                Garage UPI Payment Settings
              </h2>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Used dynamically for UPI payment links & garage handle display (not hardcoded)
              </p>
            </div>
          </div>
          {settingsMsg && (
            <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> {settingsMsg}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Garage UPI ID*
            </label>
            <input
              type="text"
              required
              value={settings.garageUpiId}
              onChange={(e) => setSettings({ ...settings, garageUpiId: e.target.value })}
              placeholder="e.g. carlofy.garage@okicici"
              className="input-field py-3 text-sm font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Garage Display Name*
            </label>
            <input
              type="text"
              required
              value={settings.garageName}
              onChange={(e) => setSettings({ ...settings, garageName: e.target.value })}
              placeholder="e.g. Carlofy Auto Care"
              className="input-field py-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="btn-primary py-3.5 px-6 flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            {savingSettings ? 'Saving...' : 'Save UPI Settings'}
          </button>
        </div>
      </form>

      {/* Payments Ledger & Filters */}
      <div className="glass-card overflow-hidden">
        <div className="p-8 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <h2 className="text-xl font-black text-white italic uppercase tracking-tight">
              Payments Ledger
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Total Collected (Filtered):{' '}
              <strong className="text-accent font-black">₹{totalCollectedInView.toLocaleString()}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs font-black text-white uppercase outline-none"
            >
              <option value="ALL" className="bg-[#08090c]">All Statuses</option>
              <option value="PENDING" className="bg-[#08090c]">Pending</option>
              <option value="REQUESTED" className="bg-[#08090c]">Requested</option>
              <option value="AWAITING_CONFIRMATION" className="bg-[#08090c]">Awaiting Confirmation</option>
              <option value="PAID" className="bg-[#08090c]">Paid</option>
            </select>

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as any)}
              className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs font-black text-white uppercase outline-none"
            >
              <option value="ALL" className="bg-[#08090c]">All Methods</option>
              <option value="PHONEPE" className="bg-[#08090c]">PhonePe</option>
              <option value="PAYTM" className="bg-[#08090c]">Paytm</option>
              <option value="GPAY" className="bg-[#08090c]">Google Pay</option>
              <option value="BHIM" className="bg-[#08090c]">BHIM UPI</option>
              <option value="OTHER_UPI" className="bg-[#08090c]">Other UPI</option>
              <option value="CASH" className="bg-[#08090c]">Cash</option>
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-xs font-bold text-white outline-none [color-scheme:dark]"
            />

            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white"
                title="Clear date filter"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2.5 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-widest flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                <th className="px-6 py-5">Request</th>
                <th className="px-6 py-5">Customer & Vehicle</th>
                <th className="px-6 py-5">Amount</th>
                <th className="px-6 py-5">Method & Ref</th>
                <th className="px-6 py-5">Status</th>
                <th className="px-6 py-5">Confirmed By</th>
                <th className="px-6 py-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-xs text-slate-500">
                    Loading payments...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-xs text-slate-500 font-black uppercase tracking-widest">
                    No payments match the selected filters.
                  </td>
                </tr>
              ) : (
                payments.map((row) => (
                  <tr key={row.id} className="hover:bg-white/[0.02]">
                    <td className="px-6 py-5">
                      <div className="text-xs font-black text-accent">SR-{row.requestId}</div>
                      <div className="text-xs text-white font-semibold">{row.serviceType}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {row.createdAt ? new Date(row.createdAt).toLocaleDateString() : ''}
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="text-sm font-bold text-white">{row.customerName}</div>
                      <div className="text-[11px] text-slate-400">{row.vehicleLabel}</div>
                    </td>
                    <td className="px-6 py-5 text-sm font-black text-accent italic">
                      ₹{(row.amount || 0).toLocaleString()}
                    </td>
                    <td className="px-6 py-5 text-xs">
                      <span className="inline-block px-2.5 py-0.5 rounded-lg bg-white/10 border border-white/10 font-bold text-white">
                        {formatPaymentMethodLabel(row.method)}
                      </span>
                      {row.upiReference && (
                        <div className="text-[10px] font-mono text-slate-400 mt-1">UTR: {row.upiReference}</div>
                      )}
                      {row.status === 'AWAITING_CONFIRMATION' && row.paidClaimedAt && (
                        <div className="text-[10px] font-mono text-accent mt-1">
                          Claimed: {new Date(row.paidClaimedAt).toLocaleString()}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex flex-col items-start gap-1.5">
                        <span
                          className={cn(
                            'px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border inline-flex items-center gap-1',
                            row.status === 'PAID'
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                              : row.status === 'AWAITING_CONFIRMATION'
                              ? 'bg-accent/15 border-accent/40 text-accent'
                              : row.status === 'REQUESTED'
                              ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                              : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          )}
                        >
                          {row.status === 'PAID' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {formatPaymentStatusLabel(row.status)}
                        </span>
                        {row.awaitingConfirmationOverdue && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase tracking-widest inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Unconfirmed Alert
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-5 text-xs text-slate-300">
                      {row.confirmedByName ? (
                        <div>
                          <p className="font-bold">{row.confirmedByName}</p>
                          <p className="text-[10px] text-slate-500">
                            {row.confirmedAt ? new Date(row.confirmedAt).toLocaleString() : ''}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-6 py-5 text-right">
                      {row.status !== 'PAID' ? (
                        <button
                          type="button"
                          onClick={() => handleConfirmAdminPayment(row)}
                          className="px-3.5 py-2 rounded-xl bg-accent text-black text-[10px] font-black uppercase tracking-widest hover:bg-accent-hover"
                        >
                          {row.status === 'AWAITING_CONFIRMATION' ? 'Verify & Confirm' : 'Collect Pay'}
                        </button>
                      ) : (
                        <span className="text-[10px] font-black text-emerald-400 uppercase">Verified</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
