import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  X,
  Search,
  Check,
  Car as CarIcon,
  Plus,
  AlertCircle,
  Fuel,
  Calendar,
  ShieldCheck
} from 'lucide-react';
import { motion } from 'motion/react';
import { Car, CarBrand, CarModel } from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

const COLOUR_OPTIONS = [
  { name: 'Pearl White', hex: '#f8fafc' },
  { name: 'Midnight Black', hex: '#0f172a' },
  { name: 'Silver Metallic', hex: '#94a3b8' },
  { name: 'Gunmetal Grey', hex: '#475569' },
  { name: 'Racing Red', hex: '#dc2626' },
  { name: 'Deep Blue', hex: '#2563eb' },
  { name: 'Emerald Green', hex: '#059669' },
  { name: 'Sunset Orange', hex: '#ea580c' },
  { name: 'Champagne Gold', hex: '#d97706' },
];

const FUEL_TYPES = [
  { value: 'PETROL', label: 'Petrol' },
  { value: 'DIESEL', label: 'Diesel' },
  { value: 'CNG', label: 'CNG' },
  { value: 'ELECTRIC', label: 'Electric' },
  { value: 'HYBRID', label: 'Hybrid' },
];

const INDIAN_PLATE_REGEX = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/;

export const BrandImage = ({
  src,
  name,
  className = 'w-12 h-12',
}: {
  src?: string;
  name: string;
  className?: string;
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('');

  if (!src || failed) {
    return (
      <div
        className={cn(
          'rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center font-black text-accent italic tracking-tight shrink-0',
          className
        )}
      >
        {initials || 'CAR'}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className={cn('object-contain rounded-2xl shrink-0', className)}
    />
  );
};

export const ModelImage = ({
  src,
  name,
  className = 'w-full h-24',
}: {
  src?: string;
  name: string;
  className?: string;
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col items-center justify-center text-slate-500 gap-1',
          className
        )}
      >
        <CarIcon className="w-7 h-7 text-accent/70" />
        <span className="text-[9px] font-black uppercase tracking-widest truncate max-w-[90%]">
          {name}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className={cn('object-contain rounded-2xl', className)}
    />
  );
};

interface AddVehicleWizardProps {
  initialCar?: Car | null;
  onClose: () => void;
  onSaved: (saved: Car) => void;
}

export const AddVehicleWizard = ({ initialCar, onClose, onSaved }: AddVehicleWizardProps) => {
  const isEditing = Boolean(initialCar);
  const [step, setStep] = useState<1 | 2 | 3>(isEditing ? 3 : 1);

  const [brands, setBrands] = useState<CarBrand[]>([]);
  const [brandsError, setBrandsError] = useState('');
  const [models, setModels] = useState<CarModel[]>([]);
  const [loadingBrands, setLoadingBrands] = useState(true);
  const [loadingModels, setLoadingModels] = useState(false);

  const [brandSearch, setBrandSearch] = useState('');
  const [modelSearch, setModelSearch] = useState('');
  const [showCustomModelInput, setShowCustomModelInput] = useState(false);
  const [customModelDraft, setCustomModelDraft] = useState('');

  const [selectedBrand, setSelectedBrand] = useState<CarBrand | null>(
    initialCar?.carBrand || (initialCar ? { id: 0, name: initialCar.brand, logoUrl: '' } : null)
  );
  const [selectedModel, setSelectedModel] = useState<CarModel | null>(
    initialCar?.carModel || null
  );
  const [customModelName, setCustomModelName] = useState<string>(
    initialCar?.customModelName || (!initialCar?.carModel && initialCar ? initialCar.model : '')
  );

  const initialPresetColour = COLOUR_OPTIONS.find(
    c => c.name.toLowerCase() === (initialCar?.colour || '').toLowerCase()
  );

  const [form, setForm] = useState({
    purchaseDate: initialCar?.purchaseDate || '',
    numberPlate: initialCar?.numberPlate || initialCar?.number || '',
    colourChoice: initialCar?.colour
      ? initialPresetColour
        ? initialPresetColour.name
        : 'Other'
      : 'Pearl White',
    customColour: initialCar?.colour && !initialPresetColour ? initialCar.colour : '',
    fuelType: initialCar?.fuelType || 'PETROL',
    transmission: (initialCar?.transmission === 'AUTOMATIC' ? 'AUTOMATIC' : 'MANUAL') as 'MANUAL' | 'AUTOMATIC',
    insuranceExpiry: initialCar?.insuranceExpiry || '',
    warrantyExpiry: initialCar?.warrantyExpiry || '',
    pucExpiry: initialCar?.pucExpiry || '',
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];

  useEffect(() => {
    fetchBrands();
  }, []);

  const fetchBrands = async () => {
    setLoadingBrands(true);
    setBrandsError('');
    try {
      const res = await api.get('/brands');
      const list = Array.isArray(res.data) ? res.data : [];
      setBrands(list);
      if (initialCar && !initialCar.carBrand && initialCar.brand) {
        const matched = list.find(
          b => b.name.toLowerCase() === initialCar.brand.toLowerCase()
        );
        if (matched) setSelectedBrand(matched);
      }
    } catch (err: any) {
      console.error('Failed to load brands', err);
      setBrandsError(err.response?.data?.message || 'Unable to load car brands. Please retry.');
    } finally {
      setLoadingBrands(false);
    }
  };

  const fetchModels = async (brandId: number) => {
    setLoadingModels(true);
    try {
      const res = await api.get(`/brands/${brandId}/models`);
      setModels(res.data);
    } catch (err) {
      console.error('Failed to load models', err);
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSelectBrand = (brand: CarBrand) => {
    setSelectedBrand(brand);
    setSelectedModel(null);
    setCustomModelName('');
    setModelSearch('');
    setShowCustomModelInput(false);
    setCustomModelDraft('');
    fetchModels(brand.id);
    setStep(2);
  };

  const handleSelectModel = (model: CarModel) => {
    setSelectedModel(model);
    setCustomModelName('');
    setStep(3);
  };

  const handleSelectCustomModel = () => {
    if (!customModelDraft.trim()) return;
    setSelectedModel(null);
    setCustomModelName(customModelDraft.trim());
    setStep(3);
  };

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter(b => b.name.toLowerCase().includes(q));
  }, [brands, brandSearch]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return models;
    return models.filter(m => m.name.toLowerCase().includes(q));
  }, [models, modelSearch]);

  const validateStep3 = (): boolean => {
    const errs: Record<string, string> = {};
    const cleanPlate = form.numberPlate.replace(/[\s-]+/g, '').toUpperCase();

    if (!selectedBrand || !selectedBrand.id) {
      errs.brand = 'Please select a vehicle brand.';
    }
    if (!selectedModel && !customModelName.trim()) {
      errs.model = 'Please select or enter a vehicle model.';
    }
    if (!form.purchaseDate) {
      errs.purchaseDate = 'Purchase date is required.';
    } else if (form.purchaseDate > todayStr) {
      errs.purchaseDate = 'Purchase date cannot be in the future.';
    }
    if (!cleanPlate) {
      errs.numberPlate = 'Number plate is required.';
    } else if (!INDIAN_PLATE_REGEX.test(cleanPlate)) {
      errs.numberPlate = 'Enter a valid Indian registration number (e.g. KA01AB1234).';
    }

    const finalColour =
      form.colourChoice === 'Other' ? form.customColour.trim() : form.colourChoice;
    if (!finalColour) {
      errs.colour = 'Please specify the car colour.';
    }

    if (!form.insuranceExpiry) {
      errs.insuranceExpiry = 'Insurance expiry date is required.';
    }
    if (!form.pucExpiry) {
      errs.pucExpiry = 'PUC expiry date is required.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!validateStep3()) return;

    const cleanPlate = form.numberPlate.replace(/[\s-]+/g, '').toUpperCase();
    const finalColour =
      form.colourChoice === 'Other' ? form.customColour.trim() : form.colourChoice;

    const payload = {
      brandId: selectedBrand?.id || undefined,
      brand: selectedBrand?.name,
      modelId: selectedModel?.id || undefined,
      customModelName: selectedModel ? undefined : customModelName.trim(),
      purchaseDate: form.purchaseDate,
      numberPlate: cleanPlate,
      colour: finalColour,
      fuelType: form.fuelType,
      transmission: form.transmission,
      insuranceExpiry: form.insuranceExpiry,
      warrantyExpiry: form.warrantyExpiry || null,
      pucExpiry: form.pucExpiry,
    };

    setSubmitting(true);
    try {
      const res = isEditing && initialCar
        ? await api.put(`/vehicles/${initialCar.id}`, payload)
        : await api.post('/vehicles', payload);
      onSaved(res.data);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        (typeof err.response?.data === 'string' ? err.response.data : null) ||
        'Failed to save vehicle';
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const displayModelName = selectedModel?.name || customModelName || initialCar?.model || 'Vehicle';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl overflow-y-auto">
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 16 }}
        className="glass-card w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 md:p-10 border-accent/20 my-auto"
      >
        {/* Step Progress Indicator */}
        <div className="flex items-center justify-between gap-4 mb-6 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 3 && selectedBrand && selectedBrand.id && models.length === 0) {
                    fetchModels(selectedBrand.id);
                  }
                  setStep(step === 3 ? 2 : 1);
                }}
                className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:border-accent/40 transition-all"
                title="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white transition-all"
                title="Back to My Vehicles"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <p className="text-[10px] font-black text-accent uppercase tracking-[0.25em]">
                Step {step} of 3
              </p>
              <h2 className="text-xl md:text-2xl font-black text-white italic uppercase tracking-tight">
                {step === 1 && 'Select your car'}
                {step === 2 && `${selectedBrand?.name || ''} • Select Model`}
                {step === 3 && (isEditing ? 'Update Vehicle Details' : 'Vehicle Details')}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 mr-2">
              {[1, 2, 3].map(s => (
                <div
                  key={s}
                  className={cn(
                    'h-1.5 rounded-full transition-all',
                    s === step ? 'w-8 bg-accent' : s < step ? 'w-4 bg-emerald-400' : 'w-4 bg-white/10'
                  )}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2.5 rounded-xl bg-white/5 text-slate-400 hover:text-white transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* STEP 1 - SELECT BRAND */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={brandSearch}
                onChange={(e) => setBrandSearch(e.target.value)}
                placeholder="Search car brand (e.g. Maruti Suzuki, Hyundai, BMW)..."
                className="input-field pl-12 py-4 text-sm"
                autoFocus
              />
            </div>

            {loadingBrands ? (
              <div className="h-56 flex items-center justify-center">
                <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-3 md:gap-4">
                {filteredBrands.map(brand => (
                  <button
                    key={brand.id}
                    type="button"
                    onClick={() => handleSelectBrand(brand)}
                    className={cn(
                      'p-3 md:p-4 rounded-2xl border bg-white/[0.02] hover:bg-accent/10 hover:border-accent/40 transition-all flex flex-col items-center justify-center gap-2.5 text-center group',
                      selectedBrand?.id === brand.id ? 'border-accent bg-accent/10' : 'border-white/10'
                    )}
                  >
                    <BrandImage
                      src={brand.logoUrl}
                      name={brand.name}
                      className="w-11 h-11 md:w-14 md:h-14 group-hover:scale-105 transition-transform"
                    />
                    <span className="text-[10px] md:text-[11px] font-black text-slate-200 uppercase tracking-tight leading-tight line-clamp-2">
                      {brand.name}
                    </span>
                  </button>
                ))}
                {filteredBrands.length === 0 && (
                  <div className="col-span-full py-12 text-center space-y-3">
                    {brandsError ? (
                      <>
                        <p className="text-rose-400 text-xs font-bold">{brandsError}</p>
                        <button
                          type="button"
                          onClick={fetchBrands}
                          className="btn-primary px-4 py-2 text-[10px] font-black uppercase"
                        >
                          Retry
                        </button>
                      </>
                    ) : (
                      <p className="text-slate-500 text-xs font-black uppercase tracking-widest">
                        No brands match "{brandSearch}"
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 2 - SELECT MODEL */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandImage src={selectedBrand?.logoUrl} name={selectedBrand?.name || ''} className="w-10 h-10" />
                <div>
                  <p className="text-xs font-black text-white uppercase italic">{selectedBrand?.name}</p>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-[10px] font-black text-accent uppercase tracking-widest hover:underline"
                  >
                    Change Brand
                  </button>
                </div>
              </div>
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder={`Search ${selectedBrand?.name} models...`}
                  className="input-field pl-11 py-3 text-sm"
                  autoFocus
                />
              </div>
            </div>

            {loadingModels ? (
              <div className="h-56 flex items-center justify-center">
                <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {filteredModels.map(model => (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => handleSelectModel(model)}
                    className={cn(
                      'p-4 rounded-2xl border bg-white/[0.02] hover:bg-accent/10 hover:border-accent/40 transition-all flex flex-col items-center gap-3 text-center group',
                      selectedModel?.id === model.id ? 'border-accent bg-accent/10' : 'border-white/10'
                    )}
                  >
                    <ModelImage
                      src={model.imageUrl}
                      name={model.name}
                      className="w-full h-24 group-hover:scale-105 transition-transform"
                    />
                    <span className="text-xs font-black text-white uppercase italic tracking-wide">
                      {model.name}
                    </span>
                  </button>
                ))}

                {/* Other / My model isn't listed */}
                <div className="p-4 rounded-2xl border border-dashed border-accent/30 bg-accent/[0.03] flex flex-col justify-between gap-3">
                  {!showCustomModelInput ? (
                    <button
                      type="button"
                      onClick={() => setShowCustomModelInput(true)}
                      className="h-full min-h-[120px] flex flex-col items-center justify-center gap-2 text-center hover:text-accent transition-colors"
                    >
                      <div className="w-11 h-11 rounded-full bg-accent/15 flex items-center justify-center">
                        <Plus className="w-5 h-5 text-accent" />
                      </div>
                      <span className="text-xs font-black text-white uppercase italic">
                        Other / My model isn't listed
                      </span>
                      <span className="text-[10px] text-slate-400">Tap to type custom model</span>
                    </button>
                  ) : (
                    <div className="space-y-3 my-auto">
                      <label className="block text-[10px] font-black text-accent uppercase tracking-widest">
                        Enter Model Name
                      </label>
                      <input
                        type="text"
                        value={customModelDraft}
                        onChange={(e) => setCustomModelDraft(e.target.value)}
                        placeholder="e.g. Grand Vitara"
                        className="input-field py-2.5 text-sm"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleSelectCustomModel}
                        disabled={!customModelDraft.trim()}
                        className="btn-primary w-full py-2.5"
                      >
                        Continue
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3 - VEHICLE DETAILS FORM */}
        {step === 3 && (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Selected Brand & Model Header */}
            <div className="p-4 md:p-5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <BrandImage
                  src={selectedBrand?.logoUrl}
                  name={selectedBrand?.name || 'Brand'}
                  className="w-12 h-12"
                />
                <ModelImage
                  src={selectedModel?.imageUrl}
                  name={displayModelName}
                  className="w-24 h-14 hidden sm:block"
                />
                <div>
                  <p className="text-[10px] font-black text-accent uppercase tracking-widest">
                    {selectedBrand?.name || 'Selected Vehicle'}
                  </p>
                  <p className="text-lg font-black text-white italic uppercase">
                    {displayModelName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black text-accent uppercase tracking-widest hover:bg-accent hover:text-black transition-all self-start sm:self-center"
              >
                Change
              </button>
            </div>

            {submitError && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Purchase Date */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-accent" /> Purchase Date*
                </label>
                <input
                  type="date"
                  max={todayStr}
                  value={form.purchaseDate}
                  onChange={(e) => {
                    setForm({ ...form, purchaseDate: e.target.value });
                    setFieldErrors(prev => ({ ...prev, purchaseDate: '' }));
                  }}
                  className="input-field py-3.5 [color-scheme:dark]"
                />
                {fieldErrors.purchaseDate && (
                  <p className="text-[10px] text-rose-400 font-bold">{fieldErrors.purchaseDate}</p>
                )}
              </div>

              {/* Number Plate */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Number Plate (Indian Format)*
                </label>
                <input
                  type="text"
                  value={form.numberPlate}
                  onChange={(e) => {
                    setForm({ ...form, numberPlate: e.target.value.toUpperCase() });
                    setFieldErrors(prev => ({ ...prev, numberPlate: '' }));
                  }}
                  placeholder="KA01AB1234"
                  className="input-field py-3.5 font-mono uppercase tracking-widest"
                />
                {fieldErrors.numberPlate && (
                  <p className="text-[10px] text-rose-400 font-bold">{fieldErrors.numberPlate}</p>
                )}
              </div>

              {/* Car Colour */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Car Colour*
                </label>
                <div className="flex items-center gap-3">
                  <span
                    className="w-8 h-8 rounded-xl border border-white/20 shrink-0"
                    style={{
                      backgroundColor:
                        COLOUR_OPTIONS.find(c => c.name === form.colourChoice)?.hex || '#64748b',
                    }}
                  />
                  <select
                    value={form.colourChoice}
                    onChange={(e) => {
                      setForm({ ...form, colourChoice: e.target.value });
                      setFieldErrors(prev => ({ ...prev, colour: '' }));
                    }}
                    className="input-field py-3.5"
                  >
                    {COLOUR_OPTIONS.map(c => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                </div>
                {form.colourChoice === 'Other' && (
                  <input
                    type="text"
                    value={form.customColour}
                    onChange={(e) => {
                      setForm({ ...form, customColour: e.target.value });
                      setFieldErrors(prev => ({ ...prev, colour: '' }));
                    }}
                    placeholder="Enter custom colour (e.g. Matte Bronze)"
                    className="input-field py-3 mt-2 text-sm"
                  />
                )}
                {fieldErrors.colour && (
                  <p className="text-[10px] text-rose-400 font-bold">{fieldErrors.colour}</p>
                )}
              </div>

              {/* Fuel Type */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-accent" /> Fuel Type*
                </label>
                <select
                  value={form.fuelType}
                  onChange={(e) => setForm({ ...form, fuelType: e.target.value })}
                  className="input-field py-3.5"
                >
                  {FUEL_TYPES.map(f => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Transmission Toggle Buttons */}
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Transmission*
              </label>
              <div className="grid grid-cols-2 gap-4">
                {(['MANUAL', 'AUTOMATIC'] as const).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setForm({ ...form, transmission: mode })}
                    className={cn(
                      'py-3.5 px-6 rounded-2xl border font-black text-xs uppercase tracking-[0.2em] italic transition-all flex items-center justify-center gap-2',
                      form.transmission === mode
                        ? 'bg-accent text-black border-accent shadow-[0_0_25px_rgba(217,255,63,0.25)]'
                        : 'bg-white/[0.02] text-slate-400 border-white/10 hover:text-white'
                    )}
                  >
                    {form.transmission === mode && <Check className="w-4 h-4" />}
                    {mode === 'MANUAL' ? 'Manual' : 'Automatic'}
                  </button>
                ))}
              </div>
            </div>

            {/* Expiry Dates */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 border-t border-white/10">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-accent" /> Insurance Expiry*
                </label>
                <input
                  type="date"
                  value={form.insuranceExpiry}
                  onChange={(e) => {
                    setForm({ ...form, insuranceExpiry: e.target.value });
                    setFieldErrors(prev => ({ ...prev, insuranceExpiry: '' }));
                  }}
                  className="input-field py-3.5 [color-scheme:dark]"
                />
                {fieldErrors.insuranceExpiry && (
                  <p className="text-[10px] text-rose-400 font-bold">{fieldErrors.insuranceExpiry}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Warranty Expiry (Optional)
                </label>
                <input
                  type="date"
                  value={form.warrantyExpiry}
                  onChange={(e) => setForm({ ...form, warrantyExpiry: e.target.value })}
                  className="input-field py-3.5 [color-scheme:dark]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  PUC Expiry*
                </label>
                <input
                  type="date"
                  value={form.pucExpiry}
                  onChange={(e) => {
                    setForm({ ...form, pucExpiry: e.target.value });
                    setFieldErrors(prev => ({ ...prev, pucExpiry: '' }));
                  }}
                  className="input-field py-3.5 [color-scheme:dark]"
                />
                {fieldErrors.pucExpiry && (
                  <p className="text-[10px] text-rose-400 font-bold">{fieldErrors.pucExpiry}</p>
                )}
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-4 bg-white/5 text-slate-400 font-black uppercase tracking-widest text-[10px] rounded-2xl border border-white/10 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 btn-primary py-4"
              >
                {submitting ? 'Saving...' : 'Save Vehicle'}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
};
