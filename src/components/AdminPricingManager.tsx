import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit2,
  Power,
  Sparkles,
  Tag,
  X,
  Trash2,
  Layers,
  Car as CarIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CarBrand,
  CarModel,
  PackagePricingRule,
  ServiceCategory,
  ServicePackage
} from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { AdminSosCatalogSection } from './AdminSosCatalogSection';

export const AdminPricingManager = () => {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [loading, setLoading] = useState(true);

  // Category modal
  const [editingCategory, setEditingCategory] = useState<Partial<ServiceCategory> | null>(null);

  // Package modal
  const [editingPackage, setEditingPackage] = useState<{
    id?: number;
    categoryId: number;
    name: string;
    description: string;
    filterTag: string;
    imageUrl: string;
    intervalKm: string;
    intervalMonths: string;
    durationHours: string;
    warrantyText: string;
    servicesCount: string;
    originalPrice: string;
    offerPrice: string;
    isRecommended: boolean;
    active: boolean;
    inclusionsText: string;
  } | null>(null);

  // Per-vehicle pricing modal
  const [pricingPkg, setPricingPkg] = useState<ServicePackage | null>(null);
  const [pricingRules, setPricingRules] = useState<PackagePricingRule[]>([]);
  const [brands, setBrands] = useState<CarBrand[]>([]);
  const [models, setModels] = useState<CarModel[]>([]);
  const [newRule, setNewRule] = useState({
    brandId: '',
    modelId: '',
    fuelType: '',
    price: '',
  });

  useEffect(() => {
    fetchCategories();
    fetchBrands();
  }, []);

  useEffect(() => {
    if (selectedCategoryId != null) {
      fetchPackages(selectedCategoryId);
    }
  }, [selectedCategoryId]);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/catalog/categories');
      setCategories(res.data);
      if (res.data.length > 0 && selectedCategoryId == null) {
        setSelectedCategoryId(res.data[0].id);
      }
    } catch (err) {
      console.error('Failed to load catalog categories', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPackages = async (catId: number) => {
    try {
      const res = await api.get(`/admin/catalog/categories/${catId}/packages`);
      setPackages(res.data);
    } catch (err) {
      console.error('Failed to load packages', err);
    }
  };

  const fetchBrands = async () => {
    try {
      const res = await api.get('/brands');
      setBrands(res.data);
    } catch (err) {
      console.error('Failed to load brands', err);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory?.name?.trim()) return;
    try {
      if (editingCategory.id) {
        await api.put(`/admin/catalog/categories/${editingCategory.id}`, editingCategory);
      } else {
        await api.post('/admin/catalog/categories', editingCategory);
      }
      setEditingCategory(null);
      await fetchCategories();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save category');
    }
  };

  const handleToggleCategory = async (id: number) => {
    try {
      await api.patch(`/admin/catalog/categories/${id}/toggle`);
      await fetchCategories();
    } catch (err) {
      alert('Failed to toggle category');
    }
  };

  const openEditPackage = (pkg?: ServicePackage) => {
    if (!pkg) {
      setEditingPackage({
        categoryId: selectedCategoryId || categories[0]?.id || 1,
        name: '',
        description: '',
        filterTag: 'Scheduled Packages',
        imageUrl: '/assets/packages/periodic.svg',
        intervalKm: '10000',
        intervalMonths: '6',
        durationHours: '4',
        warrantyText: '3 Months Warranty',
        servicesCount: '10',
        originalPrice: '3999',
        offerPrice: '2999',
        isRecommended: false,
        active: true,
        inclusionsText: 'Engine Oil Replacement\nOil Filter Replacement',
      });
    } else {
      setEditingPackage({
        id: pkg.id,
        categoryId: pkg.categoryId,
        name: pkg.name,
        description: pkg.description || '',
        filterTag: pkg.filterTag || '',
        imageUrl: pkg.imageUrl || '/assets/packages/periodic.svg',
        intervalKm: pkg.intervalKm != null ? String(pkg.intervalKm) : '',
        intervalMonths: pkg.intervalMonths != null ? String(pkg.intervalMonths) : '',
        durationHours: pkg.durationHours != null ? String(pkg.durationHours) : '',
        warrantyText: pkg.warrantyText || '',
        servicesCount: pkg.servicesCount != null ? String(pkg.servicesCount) : '',
        originalPrice: String(pkg.originalPrice),
        offerPrice: String(pkg.offerPrice),
        isRecommended: Boolean(pkg.isRecommended),
        active: Boolean(pkg.active),
        inclusionsText: (pkg.inclusions || []).join('\n'),
      });
    }
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPackage) return;
    const payload = {
      categoryId: editingPackage.categoryId,
      name: editingPackage.name,
      description: editingPackage.description,
      filterTag: editingPackage.filterTag,
      imageUrl: editingPackage.imageUrl,
      intervalKm: editingPackage.intervalKm ? parseInt(editingPackage.intervalKm, 10) : null,
      intervalMonths: editingPackage.intervalMonths ? parseInt(editingPackage.intervalMonths, 10) : null,
      durationHours: editingPackage.durationHours ? parseFloat(editingPackage.durationHours) : null,
      warrantyText: editingPackage.warrantyText,
      servicesCount: editingPackage.servicesCount ? parseInt(editingPackage.servicesCount, 10) : null,
      originalPrice: parseFloat(editingPackage.originalPrice) || 0,
      offerPrice: parseFloat(editingPackage.offerPrice) || 0,
      isRecommended: editingPackage.isRecommended,
      active: editingPackage.active,
      inclusions: editingPackage.inclusionsText
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean),
    };

    try {
      if (editingPackage.id) {
        await api.put(`/admin/catalog/packages/${editingPackage.id}`, payload);
      } else {
        await api.post('/admin/catalog/packages', payload);
      }
      setEditingPackage(null);
      if (selectedCategoryId != null) {
        await fetchPackages(selectedCategoryId);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save package');
    }
  };

  const handleTogglePackage = async (pkgId: number) => {
    try {
      await api.patch(`/admin/catalog/packages/${pkgId}/toggle`);
      if (selectedCategoryId != null) await fetchPackages(selectedCategoryId);
    } catch (err) {
      alert('Failed to toggle package');
    }
  };

  const openPricingModal = async (pkg: ServicePackage) => {
    setPricingPkg(pkg);
    setNewRule({ brandId: '', modelId: '', fuelType: '', price: String(pkg.offerPrice) });
    setModels([]);
    try {
      const res = await api.get(`/admin/catalog/packages/${pkg.id}/pricing`);
      setPricingRules(res.data);
    } catch (err) {
      console.error('Failed to load pricing rules', err);
    }
  };

  const handleBrandChangeForRule = async (brandId: string) => {
    setNewRule({ ...newRule, brandId, modelId: '' });
    if (!brandId) {
      setModels([]);
      return;
    }
    try {
      const res = await api.get(`/brands/${brandId}/models`);
      setModels(res.data);
    } catch (err) {
      setModels([]);
    }
  };

  const handleAddPricingRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pricingPkg || !newRule.price) return;
    try {
      await api.post(`/admin/catalog/packages/${pricingPkg.id}/pricing`, {
        brandId: newRule.brandId ? Number(newRule.brandId) : null,
        modelId: newRule.modelId ? Number(newRule.modelId) : null,
        fuelType: newRule.fuelType || null,
        price: parseFloat(newRule.price),
      });
      const res = await api.get(`/admin/catalog/packages/${pricingPkg.id}/pricing`);
      setPricingRules(res.data);
      setNewRule({ brandId: '', modelId: '', fuelType: '', price: String(pricingPkg.offerPrice) });
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to add pricing rule');
    }
  };

  const handleDeleteRule = async (ruleId: number) => {
    if (!pricingPkg) return;
    try {
      await api.delete(`/admin/catalog/pricing/${ruleId}`);
      setPricingRules(prev => prev.filter(r => r.id !== ruleId));
    } catch (err) {
      alert('Failed to delete pricing rule');
    }
  };

  if (loading) {
    return (
      <div className="h-48 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Categories Header & List */}
      <div className="glass-card p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black text-white italic uppercase tracking-tight flex items-center gap-2">
              <Layers className="w-6 h-6 text-accent" /> Service Catalog & Pricing Control
            </h2>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">
              Manage Categories, Packages, Inclusions, Offers, Recommended Badges & Per-Vehicle Pricing
            </p>
          </div>
          <button
            onClick={() =>
              setEditingCategory({
                name: '',
                iconUrl: '/assets/categories/car-services.svg',
                tag: '',
                displayOrder: categories.length + 1,
                active: true,
              })
            }
            className="btn-primary py-3 px-6 flex items-center gap-2 self-start"
          >
            <Plus className="w-4 h-4" /> Add Category
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {categories.map(cat => {
            const selected = cat.id === selectedCategoryId;
            return (
              <div
                key={cat.id}
                onClick={() => setSelectedCategoryId(cat.id)}
                className={cn(
                  'p-4 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-2',
                  selected
                    ? 'bg-accent/15 border-accent text-white'
                    : 'bg-white/[0.02] border-white/10 text-slate-300 hover:border-white/25',
                  !cat.active && 'opacity-50'
                )}
              >
                <div className="min-w-0">
                  <p className="text-xs font-black uppercase italic truncate">{cat.name}</p>
                  <p className="text-[9px] text-slate-400 uppercase mt-0.5">
                    {cat.tag || 'No tag'} • #{cat.displayOrder} {!cat.active && '• DISABLED'}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => setEditingCategory(cat)}
                    className="p-1.5 text-slate-400 hover:text-accent rounded-lg"
                    title="Edit Category"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleToggleCategory(cat.id)}
                    className={cn(
                      'p-1.5 rounded-lg',
                      cat.active ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-rose-400 hover:bg-rose-500/10'
                    )}
                    title={cat.active ? 'Disable Category' : 'Enable Category'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Packages for Selected Category */}
      <div className="glass-card overflow-hidden">
        <div className="p-8 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-black text-white uppercase italic">
              Packages — {categories.find(c => c.id === selectedCategoryId)?.name || ''}
            </h3>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">
              {packages.length} packages configured
            </p>
          </div>
          <button
            onClick={() => openEditPackage()}
            className="btn-primary py-3 px-6 flex items-center gap-2 self-start"
          >
            <Plus className="w-4 h-4" /> Add Package
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-500 text-[10px] uppercase font-black tracking-[0.2em] border-b border-white/10">
                <th className="px-8 py-5">Package</th>
                <th className="px-8 py-5">Filter Chip</th>
                <th className="px-8 py-5">Pricing</th>
                <th className="px-8 py-5">Inclusions</th>
                <th className="px-8 py-5">Status</th>
                <th className="px-8 py-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {packages.map(pkg => (
                <tr key={pkg.id} className={cn('hover:bg-white/[0.02]', !pkg.active && 'opacity-50')}>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-white">{pkg.name}</span>
                      {pkg.isRecommended && (
                        <span className="px-2 py-0.5 rounded-full bg-accent text-black text-[8px] font-black uppercase">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">
                      {pkg.durationHours ? `${pkg.durationHours}h` : ''} • {pkg.warrantyText || 'Standard'}
                    </p>
                  </td>
                  <td className="px-8 py-6">
                    <span className="text-[10px] font-black text-slate-300 bg-white/5 px-3 py-1 rounded-full border border-white/10">
                      {pkg.filterTag || 'General'}
                    </span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="text-xs line-through text-slate-500">₹{pkg.originalPrice.toLocaleString()}</div>
                    <div className="text-sm font-black text-accent">₹{pkg.offerPrice.toLocaleString()}</div>
                  </td>
                  <td className="px-8 py-6 text-xs text-slate-400">
                    {pkg.inclusions?.length || 0} items
                  </td>
                  <td className="px-8 py-6">
                    <span
                      className={cn(
                        'px-3 py-1 rounded-full text-[9px] font-black uppercase border',
                        pkg.active
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      )}
                    >
                      {pkg.active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-8 py-6 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => openPricingModal(pkg)}
                        className="px-3 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1"
                        title="Per-Vehicle Pricing Rules"
                      >
                        <CarIcon className="w-3.5 h-3.5" /> Vehicle Pricing
                      </button>
                      <button
                        onClick={() => openEditPackage(pkg)}
                        className="p-2 text-slate-400 hover:text-accent rounded-xl"
                        title="Edit Package"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleTogglePackage(pkg.id)}
                        className={cn(
                          'p-2 rounded-xl',
                          pkg.active ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-rose-400 hover:bg-rose-500/10'
                        )}
                        title={pkg.active ? 'Disable Package' : 'Enable Package'}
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
      </div>

      {/* Category Modal */}
      <AnimatePresence>
        {editingCategory && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-card p-8 w-full max-w-md"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-black text-white uppercase italic">
                  {editingCategory.id ? 'Edit Category' : 'Add Category'}
                </h3>
                <button onClick={() => setEditingCategory(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveCategory} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Category Name*</label>
                  <input
                    required
                    className="input-field py-3"
                    value={editingCategory.name || ''}
                    onChange={e => setEditingCategory({ ...editingCategory, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Ribbon Tag (Optional)</label>
                  <input
                    className="input-field py-3"
                    placeholder="e.g. Heavy Discount, At Your Home"
                    value={editingCategory.tag || ''}
                    onChange={e => setEditingCategory({ ...editingCategory, tag: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Icon URL</label>
                    <input
                      className="input-field py-3 text-xs"
                      value={editingCategory.iconUrl || ''}
                      onChange={e => setEditingCategory({ ...editingCategory, iconUrl: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Order</label>
                    <input
                      type="number"
                      className="input-field py-3"
                      value={editingCategory.displayOrder ?? 0}
                      onChange={e =>
                        setEditingCategory({ ...editingCategory, displayOrder: parseInt(e.target.value, 10) || 0 })
                      }
                    />
                  </div>
                </div>
                <div className="flex gap-3 pt-4">
                  <button type="submit" className="btn-primary flex-1 py-3.5">Save Category</button>
                  <button type="button" onClick={() => setEditingCategory(null)} className="flex-1 py-3.5 bg-white/5 rounded-2xl text-[10px] font-black text-slate-400 uppercase">
                    Cancel
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Package Modal */}
      <AnimatePresence>
        {editingPackage && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-card p-8 w-full max-w-2xl max-h-[90vh] overflow-y-auto my-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-black text-white uppercase italic">
                  {editingPackage.id ? 'Edit Service Package' : 'New Service Package'}
                </h3>
                <button onClick={() => setEditingPackage(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSavePackage} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Category*</label>
                    <select
                      className="input-field py-3"
                      value={editingPackage.categoryId}
                      onChange={e =>
                        setEditingPackage({ ...editingPackage, categoryId: Number(e.target.value) })
                      }
                    >
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Package Name*</label>
                    <input
                      required
                      className="input-field py-3"
                      value={editingPackage.name}
                      onChange={e => setEditingPackage({ ...editingPackage, name: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">Description</label>
                  <input
                    className="input-field py-3"
                    value={editingPackage.description}
                    onChange={e => setEditingPackage({ ...editingPackage, description: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Original Price (₹)*</label>
                    <input
                      required
                      type="number"
                      className="input-field py-3"
                      value={editingPackage.originalPrice}
                      onChange={e => setEditingPackage({ ...editingPackage, originalPrice: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-accent uppercase">Offer Price (₹)*</label>
                    <input
                      required
                      type="number"
                      className="input-field py-3 text-accent font-black"
                      value={editingPackage.offerPrice}
                      onChange={e => setEditingPackage({ ...editingPackage, offerPrice: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Filter Chip</label>
                    <input
                      className="input-field py-3"
                      value={editingPackage.filterTag}
                      onChange={e => setEditingPackage({ ...editingPackage, filterTag: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Hours</label>
                    <input
                      type="number"
                      step="0.5"
                      className="input-field py-3"
                      value={editingPackage.durationHours}
                      onChange={e => setEditingPackage({ ...editingPackage, durationHours: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Interval (km)</label>
                    <input
                      type="number"
                      className="input-field py-3"
                      value={editingPackage.intervalKm}
                      onChange={e => setEditingPackage({ ...editingPackage, intervalKm: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Interval (mo)</label>
                    <input
                      type="number"
                      className="input-field py-3"
                      value={editingPackage.intervalMonths}
                      onChange={e => setEditingPackage({ ...editingPackage, intervalMonths: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Services Count</label>
                    <input
                      type="number"
                      className="input-field py-3"
                      value={editingPackage.servicesCount}
                      onChange={e => setEditingPackage({ ...editingPackage, servicesCount: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase">Warranty Text</label>
                    <input
                      className="input-field py-3"
                      value={editingPackage.warrantyText}
                      onChange={e => setEditingPackage({ ...editingPackage, warrantyText: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase">
                    Inclusions Checklist (one item per line)
                  </label>
                  <textarea
                    className="input-field min-h-[110px] py-3 text-sm"
                    value={editingPackage.inclusionsText}
                    onChange={e => setEditingPackage({ ...editingPackage, inclusionsText: e.target.value })}
                  />
                </div>

                <div className="flex flex-wrap gap-6 pt-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPackage.isRecommended}
                      onChange={e => setEditingPackage({ ...editingPackage, isRecommended: e.target.checked })}
                      className="accent-accent w-4 h-4"
                    />
                    <Sparkles className="w-4 h-4 text-accent" /> Mark as Recommended
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPackage.active}
                      onChange={e => setEditingPackage({ ...editingPackage, active: e.target.checked })}
                      className="accent-accent w-4 h-4"
                    />
                    Active (visible to customers)
                  </label>
                </div>

                <div className="flex gap-3 pt-4">
                  <button type="submit" className="btn-primary flex-1 py-3.5">Save Package</button>
                  <button type="button" onClick={() => setEditingPackage(null)} className="flex-1 py-3.5 bg-white/5 rounded-2xl text-[10px] font-black text-slate-400 uppercase">
                    Cancel
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Per-Vehicle Pricing Modal */}
      <AnimatePresence>
        {pricingPkg && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-card p-8 w-full max-w-2xl space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black text-accent uppercase tracking-widest">Per-Vehicle Pricing</p>
                  <h3 className="text-xl font-black text-white uppercase italic">{pricingPkg.name}</h3>
                </div>
                <button onClick={() => setPricingPkg(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddPricingRule} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-500 uppercase">Brand (Opt.)</label>
                  <select
                    className="input-field py-2.5 text-xs"
                    value={newRule.brandId}
                    onChange={e => handleBrandChangeForRule(e.target.value)}
                  >
                    <option value="">Any Brand</option>
                    {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-500 uppercase">Model (Opt.)</label>
                  <select
                    className="input-field py-2.5 text-xs"
                    value={newRule.modelId}
                    onChange={e => setNewRule({ ...newRule, modelId: e.target.value })}
                    disabled={!newRule.brandId}
                  >
                    <option value="">Any Model</option>
                    {models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-500 uppercase">Fuel (Opt.)</label>
                  <select
                    className="input-field py-2.5 text-xs"
                    value={newRule.fuelType}
                    onChange={e => setNewRule({ ...newRule, fuelType: e.target.value })}
                  >
                    <option value="">Any Fuel</option>
                    <option value="PETROL">Petrol</option>
                    <option value="DIESEL">Diesel</option>
                    <option value="CNG">CNG</option>
                    <option value="ELECTRIC">Electric</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-accent uppercase">Price (₹)*</label>
                  <div className="flex gap-2">
                    <input
                      required
                      type="number"
                      className="input-field py-2.5 text-xs"
                      value={newRule.price}
                      onChange={e => setNewRule({ ...newRule, price: e.target.value })}
                    />
                    <button type="submit" className="px-4 py-2.5 rounded-xl bg-accent text-black font-black text-[10px] uppercase">
                      Add
                    </button>
                  </div>
                </div>
              </form>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {pricingRules.map(r => (
                  <div key={r.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-3 text-xs font-bold text-white">
                      <Tag className="w-3.5 h-3.5 text-accent" />
                      <span>{r.brand?.name || 'All Brands'}</span>
                      <span>• {r.model?.name || 'All Models'}</span>
                      <span>• {r.fuelType || 'All Fuels'}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-black text-accent">₹{r.price.toLocaleString()}</span>
                      <button onClick={() => handleDeleteRule(r.id)} className="text-slate-500 hover:text-rose-400">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {pricingRules.length === 0 && (
                  <p className="text-xs text-slate-500 italic text-center py-6">
                    No vehicle-specific overrides. Base offer price (₹{pricingPkg.offerPrice.toLocaleString()}) applies.
                  </p>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Emergency SOS Services Pricing & Hours Control */}
      <AdminSosCatalogSection />
    </div>
  );
};
