import React, { useEffect, useState } from 'react';
import { Edit2, Plus, Power, ShieldAlert, X } from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { SosServiceItem } from '../types';
import { SosServiceIcon } from './SosServiceIcon';

export const AdminSosCatalogSection: React.FC = () => {
  const [services, setServices] = useState<SosServiceItem[]>([]);
  const [editing, setEditing] = useState<Partial<SosServiceItem> | null>(null);

  const loadServices = async () => {
    try {
      const res = await api.get<SosServiceItem[]>('/admin/sos-services');
      setServices(res.data || []);
    } catch (err) {
      console.error('Failed to load SOS services', err);
    }
  };

  useEffect(() => {
    loadServices();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name) return;
    try {
      const payload = {
        name: editing.name,
        iconUrl: editing.iconUrl || 'sos',
        description: editing.description || '',
        basePrice: Number(editing.basePrice) || 499,
        durationText: editing.durationText || '25 - 45 mins',
        inclusions: editing.inclusions || '',
        availableFrom: editing.availableFrom || '00:00',
        availableTo: editing.availableTo || '23:59',
        active: editing.active ?? true,
      };
      if (editing.id) {
        await api.put(`/admin/sos-services/${editing.id}`, payload);
      } else {
        await api.post('/admin/sos-services', payload);
      }
      setEditing(null);
      await loadServices();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save SOS service');
    }
  };

  const handleToggle = async (id: number) => {
    try {
      await api.patch(`/admin/sos-services/${id}/toggle`);
      await loadServices();
    } catch {
      alert('Failed to toggle SOS service status');
    }
  };

  return (
    <div className="glass-card p-6 md:p-8 border-rose-500/25 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-[10px] font-black text-rose-400 uppercase tracking-[0.25em] flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" /> Emergency Roadside Catalog
          </p>
          <h3 className="text-xl font-black text-white italic uppercase tracking-tight mt-1">
            SOS Services &amp; Pricing Control
          </h3>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: '',
              iconUrl: 'sos',
              basePrice: 599,
              durationText: '25 - 45 mins',
              availableFrom: '00:00',
              availableTo: '23:59',
              active: true,
              inclusions: 'COVERED: Roadside inspection & triage.|EXTRA: Parts or towing distance.',
            })
          }
          className="px-4 py-2.5 rounded-xl bg-rose-500 text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add SOS Service
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-white/10">
              <th className="py-3 px-4">Service</th>
              <th className="py-3 px-4">Base Price</th>
              <th className="py-3 px-4">Hours</th>
              <th className="py-3 px-4">Duration</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 text-xs">
            {services.map((srv) => (
              <tr key={srv.id} className="hover:bg-white/[0.02]">
                <td className="py-4 px-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center">
                      <SosServiceIcon iconUrl={srv.iconUrl} name={srv.name} className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-black text-white">{srv.name}</p>
                      <p className="text-[11px] text-slate-500 line-clamp-1 max-w-xs">{srv.description}</p>
                    </div>
                  </div>
                </td>
                <td className="py-4 px-4 font-black text-accent">₹{srv.basePrice.toLocaleString()}</td>
                <td className="py-4 px-4 font-mono text-slate-300">
                  {srv.availableFrom} – {srv.availableTo}
                </td>
                <td className="py-4 px-4 text-slate-300">{srv.durationText || '—'}</td>
                <td className="py-4 px-4">
                  <span
                    className={cn(
                      'px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border',
                      srv.active
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                    )}
                  >
                    {srv.active ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="py-4 px-4 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(srv)}
                      className="p-2 rounded-xl text-slate-300 hover:text-accent hover:bg-accent/10"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggle(srv.id)}
                      className={cn(
                        'p-2 rounded-xl',
                        srv.active ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-rose-400 hover:bg-rose-500/10'
                      )}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
          <form onSubmit={handleSave} className="glass-card w-full max-w-xl p-7 space-y-4 border-accent/30">
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-black text-white uppercase italic">
                {editing.id ? 'Edit SOS Service' : 'Add SOS Service'}
              </h4>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Service Name*</label>
                <input
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="input-field py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">
                  Icon Key / Image URL
                </label>
                <input
                  value={editing.iconUrl || ''}
                  onChange={(e) => setEditing({ ...editing, iconUrl: e.target.value })}
                  placeholder="tyre, fuel, battery, fluid, engine, towing, breakdown, lockout"
                  className="input-field py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Base Price (₹)*</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={editing.basePrice ?? 499}
                  onChange={(e) => setEditing({ ...editing, basePrice: Number(e.target.value) })}
                  className="input-field py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Duration Text</label>
                <input
                  value={editing.durationText || ''}
                  onChange={(e) => setEditing({ ...editing, durationText: e.target.value })}
                  placeholder="e.g. 20 - 35 mins"
                  className="input-field py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Available From</label>
                <input
                  type="time"
                  value={editing.availableFrom || '00:00'}
                  onChange={(e) => setEditing({ ...editing, availableFrom: e.target.value })}
                  className="input-field py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Available To</label>
                <input
                  type="time"
                  value={editing.availableTo || '23:59'}
                  onChange={(e) => setEditing({ ...editing, availableTo: e.target.value })}
                  className="input-field py-2.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Description</label>
              <input
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="input-field py-2.5 text-xs"
              />
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">
                Inclusions (Use &quot;COVERED: ...|EXTRA: ...&quot;)
              </label>
              <textarea
                rows={3}
                value={editing.inclusions || ''}
                onChange={(e) => setEditing({ ...editing, inclusions: e.target.value })}
                className="input-field py-2.5 text-xs"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-white/5 text-xs font-black uppercase text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary px-6 py-2 text-xs font-black uppercase">
                Save SOS Service
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
