import React, { useState, useEffect } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  MapPin,
  Plus,
  Edit2,
  Trash2,
  Star,
  Phone,
  User as UserIcon,
  ExternalLink,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { Address } from '../types';
import { api } from '../lib/api';
import { AddressFormModal, formatAddressText } from './AddressFormModal';
import { cn } from '../lib/utils';

interface AddressManagerProps {
  defaultContactName?: string;
  defaultContactPhone?: string;
}

export const AddressManager: React.FC<AddressManagerProps> = ({
  defaultContactName = '',
  defaultContactPhone = '',
}) => {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchAddresses = async () => {
    setLoading(true);
    try {
      const res = await api.get('/addresses');
      setAddresses(res.data);
    } catch (err) {
      console.error('Failed to load addresses', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAddresses();
  }, []);

  const handleSetDefault = async (id: number) => {
    setFeedback(null);
    try {
      await api.patch(`/addresses/${id}/default`);
      await fetchAddresses();
      setFeedback({ type: 'ok', text: 'Default address updated.' });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err.response?.data?.message || 'Failed to update default address',
      });
    }
  };

  const handleDelete = async (addr: Address) => {
    if (!confirm(`Delete saved address "${addr.label}"?`)) return;
    setFeedback(null);
    try {
      const res = await api.delete(`/addresses/${addr.id}`);
      await fetchAddresses();
      setFeedback({
        type: 'ok',
        text: res.data?.message || 'Address removed.',
      });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text:
          err.response?.data?.message ||
          'Cannot delete this address right now.',
      });
    }
  };

  return (
    <div className="glass-card p-8 md:p-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-white italic uppercase tracking-tight flex items-center gap-2.5">
            <MapPin className="w-6 h-6 text-accent" /> My Addresses
          </h2>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
            Save unlimited locations for Free Pickup & Delivery ({addresses.length} saved)
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingAddress(null);
            setShowForm(true);
          }}
          className="btn-primary py-3 px-6 flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Add New Address
        </button>
      </div>

      {feedback && (
        <div
          className={cn(
            'p-4 rounded-2xl border text-xs font-bold flex items-center gap-2',
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          )}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs font-black text-slate-500 uppercase tracking-widest">
          Loading saved addresses...
        </div>
      ) : addresses.length === 0 ? (
        <div className="p-10 rounded-3xl bg-white/[0.02] border border-white/10 text-center space-y-4">
          <MapPin className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm font-black text-slate-400 uppercase italic">
            No saved addresses yet
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Add your home, office, or preferred pickup location so we can pick up and return your car at no extra cost.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingAddress(null);
              setShowForm(true);
            }}
            className="btn-primary py-3 px-6 inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Add First Address
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={cn(
                'p-6 rounded-3xl border transition-all flex flex-col justify-between gap-4',
                addr.isDefault
                  ? 'bg-accent/[0.05] border-accent/40 shadow-[0_0_25px_rgba(217,255,63,0.08)]'
                  : 'bg-white/[0.02] border-white/10 hover:border-white/25'
              )}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3 py-1 rounded-xl bg-white/10 text-white text-[10px] font-black uppercase tracking-widest">
                      {addr.label}
                    </span>
                    {addr.isDefault && (
                      <span className="px-2.5 py-1 rounded-xl bg-accent text-black text-[9px] font-black uppercase tracking-widest">
                        Default
                      </span>
                    )}
                  </div>
                  {addr.latitude != null && addr.longitude != null && (
                    <a
                      href={`https://www.google.com/maps?q=${addr.latitude},${addr.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] font-black text-accent uppercase tracking-widest flex items-center gap-1 hover:underline"
                    >
                      Open in Maps <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <p className="text-sm font-semibold text-white leading-relaxed">
                  {formatAddressText(addr)}
                </p>

                {addr.landmark && (
                  <p className="text-[11px] text-slate-400">
                    <span className="text-slate-500 uppercase font-black text-[9px] mr-1.5">
                      Landmark:
                    </span>
                    {addr.landmark}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 pt-1">
                  <span className="flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5 text-accent" />
                    {addr.contactName}
                  </span>
                  <span className="flex items-center gap-1.5 font-mono">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    {addr.contactPhone}
                  </span>
                </div>

                {addr.instructions && (
                  <p className="text-[11px] text-slate-400 bg-white/[0.02] border border-white/5 rounded-xl px-3 py-2">
                    {addr.instructions}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-white/5 flex flex-wrap items-center justify-between gap-2">
                {!addr.isDefault ? (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(addr.id)}
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-accent hover:text-black text-[10px] font-black text-slate-300 uppercase tracking-widest flex items-center gap-1.5 transition-all"
                  >
                    <Star className="w-3.5 h-3.5" /> Set as Default
                  </button>
                ) : (
                  <span className="text-[10px] font-black text-accent uppercase tracking-widest">
                    Primary Pickup Address
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAddress(addr);
                      setShowForm(true);
                    }}
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
                    title="Edit Address"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(addr)}
                    className="p-2 rounded-xl bg-white/5 hover:bg-red-500/15 text-slate-400 hover:text-red-400 transition-colors"
                    title="Delete Address"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {showForm && (
          <AddressFormModal
            initialAddress={editingAddress}
            defaultContactName={defaultContactName}
            defaultContactPhone={defaultContactPhone}
            onClose={() => {
              setShowForm(false);
              setEditingAddress(null);
            }}
            onSaved={async () => {
              setShowForm(false);
              setEditingAddress(null);
              await fetchAddresses();
              setFeedback({
                type: 'ok',
                text: editingAddress ? 'Address updated successfully.' : 'New address added.',
              });
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
