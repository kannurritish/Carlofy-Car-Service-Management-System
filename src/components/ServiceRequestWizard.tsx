import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  X,
  Search,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Plus,
  Minus,
  Trash2,
  ShieldCheck,
  Check,
  Clock,
  Wrench,
  Sparkles,
  Truck,
  Building2,
  Calendar,
  Video,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  Car as CarIcon,
  Info,
  MapPin,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Address,
  Car,
  RebookDraft,
  ServiceCategory,
  ServicePackage,
  ServiceRequest,
  ServiceSlot,
  SlotBookingConfig,
  SymptomType
} from '../types';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { BrandImage, ModelImage } from './AddVehicleWizard';
import { AddressFormModal, formatAddressText } from './AddressFormModal';

interface CartItem {
  pkg: ServicePackage;
  quantity: number;
}

interface ServiceRequestWizardProps {
  cars: Car[];
  defaultContactName?: string;
  defaultContactPhone?: string;
  rebookSourceRequestId?: number | null;
  onClose: () => void;
  onNeedAddVehicle: () => void;
  onCreated: (created: ServiceRequest) => void;
}

const CategoryIcon = ({ src, name, large }: { src?: string; name: string; large?: boolean }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('');

  if (!src || failed) {
    return (
      <div
        className={cn(
          'rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center font-black text-accent italic shrink-0',
          large ? 'w-14 h-14 text-lg' : 'w-11 h-11 text-xs'
        )}
      >
        {initials}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className={cn('object-contain rounded-2xl shrink-0', large ? 'w-14 h-14' : 'w-11 h-11')}
    />
  );
};

const PackageImage = ({ src, name }: { src?: string; name: string }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) {
    return (
      <div className="w-28 h-24 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col items-center justify-center text-slate-500 gap-1 shrink-0">
        <Wrench className="w-6 h-6 text-accent/70" />
        <span className="text-[8px] font-black uppercase text-center px-2 line-clamp-2">{name}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className="w-28 h-24 object-contain rounded-2xl bg-[#0b0e16] border border-white/5 shrink-0"
    />
  );
};

export const ServiceRequestWizard = ({
  cars,
  defaultContactName = '',
  defaultContactPhone = '',
  rebookSourceRequestId = null,
  onClose,
  onNeedAddVehicle,
  onCreated,
}: ServiceRequestWizardProps) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedCarId, setSelectedCarId] = useState<string>(cars[0]?.id ? String(cars[0].id) : '');
  const [rebookDraft, setRebookDraft] = useState<RebookDraft | null>(null);
  const [loadingRebookDraft, setLoadingRebookDraft] = useState(Boolean(rebookSourceRequestId));
  const [showVehiclePicker, setShowVehiclePicker] = useState(false);

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingPackages, setLoadingPackages] = useState(false);

  // Search & Filter chips
  const [step1Search, setStep1Search] = useState('');
  const [searchResults, setSearchResults] = useState<{ categories: ServiceCategory[]; packages: ServicePackage[] } | null>(null);
  const [step2SearchOpen, setStep2SearchOpen] = useState(false);
  const [step2Search, setStep2Search] = useState('');
  const [activeFilterChip, setActiveFilterChip] = useState<string>('ALL');
  const [expandedInclusions, setExpandedInclusions] = useState<Record<number, boolean>>({});

  // Cart
  const [cart, setCart] = useState<CartItem[]>([]);

  // Step 3: Summary, Pickup, Slot, Notes, Optional Fault Video
  const [dropoffType, setDropoffType] = useState<'SELF_DROPOFF' | 'PICKUP_DELIVERY'>('SELF_DROPOFF');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [pickupAddressId, setPickupAddressId] = useState<string>('');
  const [deliverToSameAddress, setDeliverToSameAddress] = useState(true);
  const [deliveryAddressId, setDeliveryAddressId] = useState<string>('');
  const [addressModalTarget, setAddressModalTarget] = useState<'pickup' | 'delivery' | null>(null);
  const [bookingDate, setBookingDate] = useState('');
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [bookingTime, setBookingTime] = useState('');
  const [availableSlots, setAvailableSlots] = useState<ServiceSlot[]>([]);
  const [slotConfig, setSlotConfig] = useState<SlotBookingConfig | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [customerNotes, setCustomerNotes] = useState('');
  const [faultVideo, setFaultVideo] = useState<{
    symptomType: SymptomType;
    fileName: string;
    fileUrl: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedCar = useMemo(
    () => cars.find(c => String(c.id) === String(selectedCarId)) || null,
    [cars, selectedCarId]
  );

  useEffect(() => {
    fetchCategories();
    fetchAddresses();
    fetchSlotConfig();
  }, []);

  useEffect(() => {
    if (!rebookSourceRequestId) return;
    let active = true;
    setLoadingRebookDraft(true);
    api.get<RebookDraft>(`/customer/requests/${rebookSourceRequestId}/rebook-draft`)
      .then((res) => {
        if (!active) return;
        const draft = res.data;
        setRebookDraft(draft);
        if (draft.vehicleId) {
          setSelectedCarId(String(draft.vehicleId));
        }
        const prefilledCart: CartItem[] = (draft.items || [])
          .filter(i => i.available && i.currentPackage)
          .map(i => ({ pkg: i.currentPackage as ServicePackage, quantity: i.quantity || 1 }));
        setCart(prefilledCart);
        setDropoffType(draft.pickupRequired ? 'PICKUP_DELIVERY' : 'SELF_DROPOFF');
        if (draft.pickupAddressId) {
          setPickupAddressId(String(draft.pickupAddressId));
        } else if (draft.pickupAddressMissing) {
          setPickupAddressId('');
        }
        if (draft.deliveryAddressId) {
          setDeliveryAddressId(String(draft.deliveryAddressId));
          setDeliverToSameAddress(draft.deliveryAddressId === draft.pickupAddressId);
        } else if (draft.deliveryAddressMissing) {
          setDeliveryAddressId('');
          setDeliverToSameAddress(false);
        }
        if (draft.customerNotes) {
          setCustomerNotes(draft.customerNotes);
        }
        setStep(prefilledCart.length > 0 ? 3 : 1);
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err.response?.data?.message || 'Could not load previous booking details for rebooking.');
      })
      .finally(() => {
        if (active) setLoadingRebookDraft(false);
      });
    return () => { active = false; };
  }, [rebookSourceRequestId]);

  const fetchSlotConfig = async () => {
    try {
      const res = await api.get('/slots/config');
      setSlotConfig(res.data);
    } catch (err) {
      console.error('Failed to load slot booking config', err);
    }
  };

  const fetchAddresses = async (preferSelectId?: number, target: 'pickup' | 'delivery' = 'pickup') => {
    setLoadingAddresses(true);
    try {
      const res = await api.get('/addresses');
      const list: Address[] = res.data || [];
      setAddresses(list);
      if (preferSelectId) {
        if (target === 'delivery') {
          setDeliverToSameAddress(false);
          setDeliveryAddressId(String(preferSelectId));
        } else {
          setPickupAddressId(String(preferSelectId));
          if (deliverToSameAddress) setDeliveryAddressId(String(preferSelectId));
        }
      } else if (list.length > 0) {
        const defaultAddr = list.find(a => a.isDefault) || list[0];
        setPickupAddressId(prev => (prev && list.some(a => String(a.id) === prev) ? prev : String(defaultAddr.id)));
        setDeliveryAddressId(prev => (prev && list.some(a => String(a.id) === prev) ? prev : String(defaultAddr.id)));
      }
    } catch (err) {
      console.error('Failed to load saved addresses', err);
    } finally {
      setLoadingAddresses(false);
    }
  };

  useEffect(() => {
    if (cars.length > 0 && !selectedCarId) {
      setSelectedCarId(String(cars[0].id));
    }
  }, [cars]);

  // Re-fetch packages / search when vehicle changes so vehicle-specific pricing updates immediately
  useEffect(() => {
    if (selectedCategory && step === 2) {
      fetchPackagesForCategory(selectedCategory.id, selectedCarId);
    }
    if (step1Search.trim()) {
      runGlobalSearch(step1Search);
    }
  }, [selectedCarId]);

  useEffect(() => {
    if (bookingDate) {
      fetchSlots(bookingDate);
    } else {
      setAvailableSlots([]);
      setBookingTime('');
    }
  }, [bookingDate]);

  const fetchCategories = async () => {
    setLoadingCategories(true);
    try {
      const res = await api.get('/service-categories');
      setCategories(res.data);
    } catch (err) {
      console.error('Failed to load categories', err);
    } finally {
      setLoadingCategories(false);
    }
  };

  const fetchPackagesForCategory = async (categoryId: number, vehicleId: string) => {
    setLoadingPackages(true);
    try {
      const q = vehicleId ? `?vehicleId=${vehicleId}` : '';
      const res = await api.get(`/service-categories/${categoryId}/packages${q}`);
      setPackages(res.data);
      // Also refresh prices for any items already in cart from this category
      setCart(prev =>
        prev.map(ci => {
          const updated = (res.data as ServicePackage[]).find(p => p.id === ci.pkg.id);
          return updated ? { ...ci, pkg: updated } : ci;
        })
      );
    } catch (err) {
      console.error('Failed to load packages', err);
    } finally {
      setLoadingPackages(false);
    }
  };

  const runGlobalSearch = async (query: string) => {
    const q = query.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    try {
      const vq = selectedCarId ? `&vehicleId=${selectedCarId}` : '';
      const res = await api.get(`/service-categories/search?q=${encodeURIComponent(q)}${vq}`);
      setSearchResults(res.data);
    } catch (err) {
      console.error('Search failed', err);
    }
  };

  const fetchSlots = async (date: string) => {
    setLoadingSlots(true);
    try {
      const res = await api.get(`/slots?date=${date}`);
      setAvailableSlots(res.data || []);
      setSelectedSlotId(null);
      setBookingTime('');
    } catch (err) {
      console.error('Failed to load slots', err);
    } finally {
      setLoadingSlots(false);
    }
  };

  const openCategory = (cat: ServiceCategory) => {
    setSelectedCategory(cat);
    setActiveFilterChip('ALL');
    setStep2Search('');
    setStep2SearchOpen(false);
    setStep(2);
    fetchPackagesForCategory(cat.id, selectedCarId);
  };

  const addToCart = (pkg: ServicePackage) => {
    setCart(prev => {
      const existing = prev.find(i => i.pkg.id === pkg.id);
      if (existing) {
        return prev.map(i => (i.pkg.id === pkg.id ? { ...i, pkg, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { pkg, quantity: 1 }];
    });
  };

  const updateCartQty = (packageId: number, delta: number) => {
    setCart(prev =>
      prev
        .map(i => (i.pkg.id === packageId ? { ...i, quantity: i.quantity + delta } : i))
        .filter(i => i.quantity > 0)
    );
  };

  const removeFromCart = (packageId: number) => {
    setCart(prev => prev.filter(i => i.pkg.id !== packageId));
  };

  const getCartQty = (packageId: number) => cart.find(i => i.pkg.id === packageId)?.quantity || 0;

  const totalItems = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);
  const estimatedTotal = useMemo(
    () => cart.reduce((s, i) => s + i.pkg.offerPrice * i.quantity, 0),
    [cart]
  );

  const filterChips = useMemo(() => {
    const tags = Array.from(
      new Set(packages.map(p => p.filterTag).filter((t): t is string => Boolean(t)))
    );
    return ['ALL', ...tags];
  }, [packages]);

  const filteredStep2Packages = useMemo(() => {
    const q = step2Search.trim().toLowerCase();
    return packages.filter(p => {
      const matchesChip = activeFilterChip === 'ALL' || p.filterTag === activeFilterChip;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q);
      return matchesChip && matchesSearch;
    });
  }, [packages, activeFilterChip, step2Search]);

  const handleVideoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setFaultVideo({
        symptomType: faultVideo?.symptomType || 'OTHER',
        fileName: file.name,
        fileUrl: reader.result as string,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedCar) {
      setError('Please select a vehicle first.');
      return;
    }
    if (cart.length === 0) {
      setError('Please select at least one service package.');
      return;
    }
    if (!bookingDate || !selectedSlotId || !bookingTime) {
      setError('Please select a valid booking date and an available time slot.');
      return;
    }
    if (dropoffType === 'PICKUP_DELIVERY') {
      if (addresses.length === 0 || !pickupAddressId) {
        setError('Please add and select a pickup address for Free Pickup & Delivery.');
        return;
      }
      if (!deliverToSameAddress && !deliveryAddressId) {
        setError('Please select a delivery address or check "Deliver to same address".');
        return;
      }
    }

    const chosenPickup = addresses.find(a => String(a.id) === pickupAddressId) || null;
    const chosenDelivery = deliverToSameAddress
      ? chosenPickup
      : (addresses.find(a => String(a.id) === deliveryAddressId) || chosenPickup);

    setSubmitting(true);
    try {
      const endpoint = rebookSourceRequestId ? '/customer/service-requests' : '/service-requests';
      const res = await api.post(endpoint, {
        vehicleId: Number(selectedCar.id),
        slotId: selectedSlotId,
        bookingDate,
        bookingTime,
        dropoffType,
        pickupRequired: dropoffType === 'PICKUP_DELIVERY',
        pickupAddressId: dropoffType === 'PICKUP_DELIVERY' && chosenPickup ? chosenPickup.id : undefined,
        deliveryAddressId: dropoffType === 'PICKUP_DELIVERY' && chosenDelivery ? chosenDelivery.id : undefined,
        pickupAddress: dropoffType === 'PICKUP_DELIVERY' && chosenPickup ? formatAddressText(chosenPickup) : undefined,
        customerNotes: customerNotes.trim() || undefined,
        rebookedFromRequestId: rebookSourceRequestId || undefined,
        items: cart.map(c => ({ packageId: c.pkg.id, quantity: c.quantity })),
        faultVideo: faultVideo?.fileUrl ? faultVideo : undefined,
      });
      onCreated(res.data);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        (typeof err.response?.data === 'string' ? err.response.data : null) ||
        'Failed to submit service request';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const topTwoCategories = categories.slice(0, 2);
  const restCategories = categories.slice(2);

  const selectedBrandName = selectedCar?.carBrand?.name || selectedCar?.brand || '';
  const selectedModelName = selectedCar?.carModel?.name || selectedCar?.customModelName || selectedCar?.model || '';
  const selectedPlate = selectedCar?.numberPlate || selectedCar?.number || '';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 md:p-6 bg-black/90 backdrop-blur-xl overflow-y-auto">
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 16 }}
        className="glass-card w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden border-accent/20 my-auto"
      >
        {/* Top Modal Header */}
        <div className="p-5 md:p-7 border-b border-white/10 flex items-center justify-between gap-4 shrink-0 bg-[#08090c]/80">
          <div className="flex items-center gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(step === 3 ? 2 : 1)}
                className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:border-accent/40 transition-all"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white transition-all"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <p className="text-[10px] font-black text-accent uppercase tracking-[0.25em] flex items-center gap-2">
                <span>Step {step} of 3 • {rebookSourceRequestId ? `Rebooked from #${rebookSourceRequestId}` : 'Request Service'}</span>
              </p>
              <h2 className="text-lg md:text-2xl font-black text-white italic uppercase tracking-tight">
                {step === 1 && 'Service Categories'}
                {step === 2 && (selectedCategory?.name || 'Select Packages')}
                {step === 3 && 'Summary & Slot Booking'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep2SearchOpen(v => !v)}
                className={cn(
                  'p-2.5 rounded-xl border transition-all',
                  step2SearchOpen
                    ? 'bg-accent text-black border-accent'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                )}
                title="Search packages"
              >
                <Search className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2.5 rounded-xl bg-white/5 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 md:p-8 space-y-7">
          {/* No Vehicle Guard */}
          {cars.length === 0 ? (
            <div className="py-16 text-center space-y-6">
              <div className="w-20 h-20 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center mx-auto">
                <CarIcon className="w-10 h-10 text-accent" />
              </div>
              <div>
                <h3 className="text-2xl font-black text-white italic uppercase">No Vehicles in Garage</h3>
                <p className="text-sm text-slate-400 mt-2">
                  Please add a vehicle to My Vehicles first so we can tailor packages and pricing for your car.
                </p>
              </div>
              <button type="button" onClick={onNeedAddVehicle} className="btn-primary py-4 px-10">
                Add a Vehicle First
              </button>
            </div>
          ) : (
            <>
              {/* Selected Vehicle Top Bar */}
              <div className="relative">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <BrandImage
                      src={selectedCar?.carBrand?.logoUrl}
                      name={selectedBrandName}
                      className="w-11 h-11"
                    />
                    <ModelImage
                      src={selectedCar?.carModel?.imageUrl}
                      name={selectedModelName}
                      className="w-16 h-11 hidden sm:block"
                    />
                    <div>
                      <p className="text-[9px] font-black text-accent uppercase tracking-widest">
                        Selected Vehicle
                      </p>
                      <p className="text-sm md:text-base font-black text-white italic uppercase">
                        {selectedBrandName} {selectedModelName}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400">
                        {selectedPlate} {selectedCar?.fuelType ? `• ${selectedCar.fuelType}` : ''}{' '}
                        {selectedCar?.transmission ? `• ${selectedCar.transmission}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowVehiclePicker(v => !v)}
                    className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black text-accent uppercase tracking-widest hover:bg-accent hover:text-black transition-all"
                  >
                    Change
                  </button>
                </div>

                <AnimatePresence>
                  {showVehiclePicker && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="mt-2 p-3 rounded-2xl bg-[#0c0f17] border border-accent/30 grid grid-cols-1 sm:grid-cols-2 gap-2.5 shadow-2xl"
                    >
                      {cars.map(c => {
                        const b = c.carBrand?.name || c.brand;
                        const m = c.carModel?.name || c.customModelName || c.model;
                        const p = c.numberPlate || c.number;
                        const active = String(c.id) === String(selectedCarId);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSelectedCarId(String(c.id));
                              setShowVehiclePicker(false);
                            }}
                            className={cn(
                              'p-3 rounded-xl border text-left flex items-center gap-3 transition-all',
                              active
                                ? 'bg-accent/15 border-accent text-white'
                                : 'bg-white/[0.02] border-white/10 text-slate-300 hover:border-white/30'
                            )}
                          >
                            <BrandImage src={c.carBrand?.logoUrl} name={b} className="w-9 h-9" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-black uppercase italic truncate">
                                {b} {m}
                              </p>
                              <p className="text-[10px] font-mono text-slate-400">
                                {p} • {c.fuelType}
                              </p>
                            </div>
                            {active && <Check className="w-4 h-4 text-accent shrink-0" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {loadingRebookDraft && (
                <div className="p-4 rounded-2xl bg-accent/10 border border-accent/25 text-accent text-xs font-black uppercase tracking-widest animate-pulse">
                  Loading packages, current pricing, and addresses from booking #{rebookSourceRequestId}...
                </div>
              )}

              {rebookSourceRequestId && rebookDraft && (
                <div className="p-4 rounded-2xl bg-accent/[0.06] border border-accent/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-accent uppercase tracking-wider">
                      <RotateCcw className="w-3.5 h-3.5" /> Rebooked from #{rebookDraft.sourceRequestId}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      Current package prices applied • Original booking remains unchanged
                    </span>
                  </div>
                  {rebookDraft.warnings && rebookDraft.warnings.length > 0 && (
                    <ul className="space-y-1.5 pt-1">
                      {rebookDraft.warnings.map((w, idx) => (
                        <li
                          key={idx}
                          className="text-xs text-amber-200 flex items-start gap-2 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* STEP 1 - SERVICE CATEGORIES */}
              {step === 1 && (
                <div className="space-y-7">
                  {/* Search Box */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={step1Search}
                      onChange={(e) => {
                        setStep1Search(e.target.value);
                        runGlobalSearch(e.target.value);
                      }}
                      placeholder="Search service categories or packages (e.g. Standard Service, AC, Brake, Ceramic)..."
                      className="input-field pl-12 py-4 text-sm"
                    />
                  </div>

                  {searchResults ? (
                    <div className="space-y-6">
                      {searchResults.categories.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            Matching Categories ({searchResults.categories.length})
                          </p>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {searchResults.categories.map(cat => (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => openCategory(cat)}
                                className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-accent/40 text-left flex flex-col gap-3 transition-all"
                              >
                                <CategoryIcon src={cat.iconUrl} name={cat.name} />
                                <div>
                                  <p className="text-xs font-black text-white uppercase italic">{cat.name}</p>
                                  {cat.tag && (
                                    <span className="inline-block mt-1 text-[9px] font-black text-accent uppercase">
                                      {cat.tag}
                                    </span>
                                  )}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {searchResults.packages.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            Matching Packages ({searchResults.packages.length})
                          </p>
                          <div className="space-y-3">
                            {searchResults.packages.map(pkg => {
                              const qty = getCartQty(pkg.id);
                              return (
                                <div
                                  key={pkg.id}
                                  className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                                >
                                  <div className="flex items-center gap-4">
                                    <PackageImage src={pkg.imageUrl} name={pkg.name} />
                                    <div>
                                      <p className="text-[9px] font-black text-accent uppercase tracking-widest">
                                        {pkg.categoryName}
                                      </p>
                                      <p className="text-sm font-black text-white uppercase italic">{pkg.name}</p>
                                      <p className="text-xs text-slate-400 mt-0.5">{pkg.description}</p>
                                      <div className="flex items-center gap-2 mt-1.5">
                                        <span className="text-xs line-through text-slate-500">
                                          ₹{pkg.originalPrice.toLocaleString()}
                                        </span>
                                        <span className="text-sm font-black text-accent">
                                          ₹{pkg.offerPrice.toLocaleString()}
                                        </span>
                                        {pkg.discountPercent > 0 && (
                                          <span className="text-[9px] font-black px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                                            {pkg.discountPercent}% OFF
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  {qty === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => addToCart(pkg)}
                                      className="px-5 py-2.5 rounded-xl bg-accent text-black font-black text-[10px] uppercase tracking-widest shrink-0"
                                    >
                                      + ADD
                                    </button>
                                  ) : (
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => updateCartQty(pkg.id, -1)}
                                        className="p-2 rounded-lg bg-white/5 border border-white/10 text-white"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="text-xs font-black text-accent px-2">{qty}</span>
                                      <button
                                        type="button"
                                        onClick={() => updateCartQty(pkg.id, 1)}
                                        className="p-2 rounded-lg bg-white/5 border border-white/10 text-white"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {searchResults.categories.length === 0 && searchResults.packages.length === 0 && (
                        <p className="text-center text-slate-500 text-xs font-black uppercase py-10">
                          No categories or packages found for "{step1Search}"
                        </p>
                      )}
                    </div>
                  ) : loadingCategories ? (
                    <div className="h-56 flex items-center justify-center">
                      <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {/* Two large featured cards on top */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {topTwoCategories.map(cat => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => openCategory(cat)}
                            className="p-6 rounded-3xl bg-gradient-to-br from-accent/10 via-white/[0.03] to-transparent border border-accent/25 hover:border-accent transition-all flex items-center justify-between gap-4 text-left group"
                          >
                            <div className="flex items-center gap-5">
                              <CategoryIcon src={cat.iconUrl} name={cat.name} large />
                              <div>
                                {cat.tag && (
                                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-accent text-black text-[9px] font-black uppercase tracking-widest mb-2">
                                    {cat.tag}
                                  </span>
                                )}
                                <h3 className="text-xl font-black text-white italic uppercase tracking-tight group-hover:text-accent transition-colors">
                                  {cat.name}
                                </h3>
                                <p className="text-[11px] text-slate-400 mt-1">Explore packages & estimates</p>
                              </div>
                            </div>
                            <ChevronRight className="w-5 h-5 text-accent group-hover:translate-x-1 transition-transform shrink-0" />
                          </button>
                        ))}
                      </div>

                      {/* Remaining categories in 2 to 4 column responsive grid */}
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                        {restCategories.map(cat => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => openCategory(cat)}
                            className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-accent/40 hover:bg-white/[0.04] transition-all flex flex-col items-start justify-between gap-3 text-left group"
                          >
                            <div className="flex items-start justify-between w-full gap-2">
                              <CategoryIcon src={cat.iconUrl} name={cat.name} />
                              {cat.tag && (
                                <span className="px-2 py-0.5 rounded-full bg-accent/10 border border-accent/20 text-[8px] font-black text-accent uppercase tracking-wider">
                                  {cat.tag}
                                </span>
                              )}
                            </div>
                            <div className="w-full flex items-center justify-between gap-2">
                              <span className="text-xs font-black text-white uppercase italic tracking-tight group-hover:text-accent transition-colors">
                                {cat.name}
                              </span>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-accent shrink-0" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2 - PACKAGE LIST */}
              {step === 2 && (
                <div className="space-y-6">
                  {step2SearchOpen && (
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={step2Search}
                        onChange={(e) => setStep2Search(e.target.value)}
                        placeholder={`Filter packages in ${selectedCategory?.name}...`}
                        className="input-field pl-11 py-3 text-sm"
                        autoFocus
                      />
                    </div>
                  )}

                  {/* Horizontally scrollable filter chips */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
                    {filterChips.map(chip => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setActiveFilterChip(chip)}
                        className={cn(
                          'px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border whitespace-nowrap transition-all shrink-0',
                          activeFilterChip === chip
                            ? 'bg-accent text-black border-accent'
                            : 'bg-white/[0.03] text-slate-400 border-white/10 hover:text-white'
                        )}
                      >
                        {chip === 'ALL' ? 'All Packages' : chip}
                      </button>
                    ))}
                  </div>

                  {/* Benefit Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-accent/[0.04] border border-accent/15">
                    {[
                      { icon: ShieldCheck, label: 'Genuine Spares' },
                      { icon: Sparkles, label: 'Transparent Pricing' },
                      { icon: Truck, label: 'Free Pickup & Drop' },
                      { icon: Wrench, label: 'Mechanic-verified' },
                    ].map((b, i) => (
                      <div key={i} className="flex items-center gap-2 text-[10px] font-black text-slate-200 uppercase tracking-wider">
                        <b.icon className="w-3.5 h-3.5 text-accent shrink-0" />
                        <span>{b.label}</span>
                      </div>
                    ))}
                  </div>

                  {/* Package Cards */}
                  {loadingPackages ? (
                    <div className="h-48 flex items-center justify-center">
                      <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredStep2Packages.map(pkg => {
                        const qty = getCartQty(pkg.id);
                        const isExpanded = Boolean(expandedInclusions[pkg.id]);
                        return (
                          <div
                            key={pkg.id}
                            className={cn(
                              'p-5 md:p-6 rounded-3xl border bg-white/[0.02] relative overflow-hidden transition-all',
                              qty > 0
                                ? 'border-accent/50 bg-accent/[0.03]'
                                : 'border-white/10 hover:border-white/20'
                            )}
                          >
                            {pkg.isRecommended && (
                              <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-accent text-black text-[9px] font-black uppercase tracking-widest mb-3">
                                <Sparkles className="w-3 h-3" /> Recommended
                              </div>
                            )}

                            <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                              <div className="flex items-start gap-4 flex-1">
                                <PackageImage src={pkg.imageUrl} name={pkg.name} />
                                <div className="space-y-2 flex-1">
                                  <h3 className="text-lg font-black text-white italic uppercase tracking-tight">
                                    {pkg.name}
                                  </h3>
                                  {pkg.description && (
                                    <p className="text-xs text-slate-400 leading-relaxed">{pkg.description}</p>
                                  )}

                                  {/* Bullet metadata */}
                                  <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-300 font-semibold pt-1">
                                    {(pkg.intervalKm || pkg.intervalMonths) && (
                                      <li className="flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                                        Every {pkg.intervalKm ? `${pkg.intervalKm.toLocaleString()} km` : ''}{' '}
                                        {pkg.intervalKm && pkg.intervalMonths ? '/ ' : ''}
                                        {pkg.intervalMonths ? `${pkg.intervalMonths} months` : ''}
                                      </li>
                                    )}
                                    {pkg.durationHours && (
                                      <li className="flex items-center gap-1">
                                        <Clock className="w-3 h-3 text-accent" />
                                        {pkg.durationHours} hrs
                                      </li>
                                    )}
                                    {pkg.warrantyText && (
                                      <li className="flex items-center gap-1">
                                        <ShieldCheck className="w-3 h-3 text-emerald-400" />
                                        {pkg.warrantyText}
                                      </li>
                                    )}
                                    {pkg.servicesCount && (
                                      <li className="flex items-center gap-1 text-accent font-black">
                                        • {pkg.servicesCount} Services Included
                                      </li>
                                    )}
                                  </ul>
                                </div>
                              </div>

                              {/* Price + ADD / Stepper */}
                              <div className="flex md:flex-col items-center md:items-end justify-between gap-3 shrink-0">
                                <div className="text-left md:text-right">
                                  <div className="flex items-center md:justify-end gap-2">
                                    {pkg.originalPrice > pkg.offerPrice && (
                                      <span className="text-xs line-through text-slate-500">
                                        ₹{pkg.originalPrice.toLocaleString()}
                                      </span>
                                    )}
                                    {pkg.discountPercent > 0 && (
                                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] font-black uppercase">
                                        {pkg.discountPercent}% OFF
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-2xl font-black text-accent italic mt-0.5">
                                    ₹{pkg.offerPrice.toLocaleString()}
                                  </p>
                                  {pkg.perVehiclePricingApplied && (
                                    <p className="text-[9px] font-black text-sky-400 uppercase tracking-wider">
                                      Vehicle-specific rate
                                    </p>
                                  )}
                                </div>

                                {qty === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => addToCart(pkg)}
                                    className="px-6 py-2.5 rounded-xl bg-accent text-black font-black text-[11px] uppercase tracking-widest hover:bg-accent-hover transition-all shadow-[0_0_20px_rgba(217,255,63,0.2)]"
                                  >
                                    ADD
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <div className="flex items-center bg-white/5 border border-accent/40 rounded-xl overflow-hidden">
                                      <button
                                        type="button"
                                        onClick={() => updateCartQty(pkg.id, -1)}
                                        className="px-3 py-2 text-white hover:bg-white/10"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="px-3 text-xs font-black text-accent">{qty}</span>
                                      <button
                                        type="button"
                                        onClick={() => updateCartQty(pkg.id, 1)}
                                        className="px-3 py-2 text-white hover:bg-white/10"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => removeFromCart(pkg.id)}
                                      className="p-2 rounded-xl text-rose-400 hover:bg-rose-500/10"
                                      title="Remove"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Expandable What's included checklist */}
                            {pkg.inclusions && pkg.inclusions.length > 0 && (
                              <div className="mt-4 pt-3 border-t border-white/5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedInclusions(prev => ({
                                      ...prev,
                                      [pkg.id]: !prev[pkg.id],
                                    }))
                                  }
                                  className="flex items-center gap-2 text-[10px] font-black text-accent uppercase tracking-widest hover:underline"
                                >
                                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  What's included ({pkg.inclusions.length})
                                </button>
                                {isExpanded && (
                                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                    {pkg.inclusions.map((inc, idx) => (
                                      <div key={idx} className="flex items-center gap-2 text-xs text-slate-300">
                                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                        <span>{inc}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {filteredStep2Packages.length === 0 && (
                        <p className="text-center text-slate-500 text-xs font-black uppercase py-12">
                          No packages match this filter.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3 - SUMMARY AND SLOT */}
              {step === 3 && (
                <form id="service-request-submit-form" onSubmit={handleSubmitRequest} className="space-y-6">
                  {error && (
                    <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Selected Packages Summary */}
                  <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-white uppercase italic">
                        Selected Packages ({totalItems})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="text-[10px] font-black text-accent uppercase tracking-widest hover:underline"
                      >
                        + Add More Services
                      </button>
                    </div>
                    <div className="divide-y divide-white/5">
                      {cart.map(item => (
                        <div key={item.pkg.id} className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-bold text-white">{item.pkg.name}</p>
                            <p className="text-[10px] text-slate-500 uppercase">
                              {item.pkg.categoryName} • Qty {item.quantity} × ₹{item.pkg.offerPrice.toLocaleString()}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-black text-accent">
                              ₹{(item.pkg.offerPrice * item.quantity).toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.pkg.id)}
                              className="p-1.5 text-slate-500 hover:text-rose-400"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                      <span className="text-xs font-black text-white uppercase italic">Estimated Total</span>
                      <span className="text-2xl font-black text-accent italic">
                        ₹{estimatedTotal.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Estimate Notice */}
                  <div className="p-4 rounded-2xl bg-amber-400/10 border border-amber-400/20 flex items-start gap-3">
                    <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-200 leading-relaxed">
                      <strong>Estimate Only (No Online Payment):</strong> The final cost may change after the
                      mechanic's physical inspection. If extra work is needed, you will approve or reject the
                      revised estimate before repairs proceed.
                    </p>
                  </div>

                  {/* Pickup & Delivery vs Self Drop-off */}
                  <div className="space-y-3">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      Vehicle Handover Mode
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => setDropoffType('SELF_DROPOFF')}
                        className={cn(
                          'p-4 rounded-2xl border text-left flex items-center gap-3 transition-all',
                          dropoffType === 'SELF_DROPOFF'
                            ? 'bg-accent/10 border-accent text-white'
                            : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white'
                        )}
                      >
                        <Building2 className="w-5 h-5 text-accent shrink-0" />
                        <div>
                          <p className="text-xs font-black uppercase italic">I'll drop it off myself</p>
                          <p className="text-[10px] text-slate-400">Drop your car at our workshop bay</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDropoffType('PICKUP_DELIVERY')}
                        className={cn(
                          'p-4 rounded-2xl border text-left flex items-center gap-3 transition-all',
                          dropoffType === 'PICKUP_DELIVERY'
                            ? 'bg-accent/10 border-accent text-white'
                            : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white'
                        )}
                      >
                        <Truck className="w-5 h-5 text-accent shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-black uppercase italic">Free Pickup & Delivery</p>
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                              Free
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400">Doorstep pickup & return at zero fee</p>
                        </div>
                      </button>
                    </div>

                    {dropoffType === 'PICKUP_DELIVERY' && (
                      <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4">
                        {loadingAddresses ? (
                          <p className="text-xs text-slate-400">Loading your saved addresses...</p>
                        ) : addresses.length === 0 ? (
                          <div className="p-5 rounded-2xl bg-amber-400/10 border border-amber-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <p className="text-xs font-black text-amber-200 uppercase italic">
                                No saved address found
                              </p>
                              <p className="text-[11px] text-amber-200/80">
                                Add at least one pickup address before enabling Free Pickup & Delivery. Your booking progress will be kept safe.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setAddressModalTarget('pickup')}
                              className="btn-primary py-2.5 px-5 text-[10px] shrink-0 flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Address
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                  Pickup Address*
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setAddressModalTarget('pickup')}
                                  className="text-[10px] font-black text-accent uppercase tracking-widest hover:underline flex items-center gap-1"
                                >
                                  <Plus className="w-3 h-3" /> Add new address
                                </button>
                              </div>
                              <select
                                value={pickupAddressId}
                                onChange={(e) => {
                                  setPickupAddressId(e.target.value);
                                  if (deliverToSameAddress) setDeliveryAddressId(e.target.value);
                                }}
                                className="input-field py-3 text-xs"
                              >
                                {addresses.map((addr) => (
                                  <option key={addr.id} value={addr.id} className="bg-[#08090c] text-white">
                                    [{addr.label}{addr.isDefault ? ' • Default' : ''}] {formatAddressText(addr)}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <label className="flex items-center gap-2.5 text-xs font-bold text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={deliverToSameAddress}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setDeliverToSameAddress(checked);
                                  if (checked) {
                                    setDeliveryAddressId(pickupAddressId);
                                  } else if (!deliveryAddressId && addresses.length > 0) {
                                    setDeliveryAddressId(String((addresses.find(a => String(a.id) !== pickupAddressId) || addresses[0]).id));
                                  }
                                }}
                                className="w-4 h-4 accent-[#d9ff3f]"
                              />
                              Deliver to same address
                            </label>

                            {!deliverToSameAddress && (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                    Delivery Address*
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => setAddressModalTarget('delivery')}
                                    className="text-[10px] font-black text-accent uppercase tracking-widest hover:underline flex items-center gap-1"
                                  >
                                    <Plus className="w-3 h-3" /> Add new address
                                  </button>
                                </div>
                                <select
                                  value={deliveryAddressId}
                                  onChange={(e) => setDeliveryAddressId(e.target.value)}
                                  className="input-field py-3 text-xs"
                                >
                                  {addresses.map((addr) => (
                                    <option key={addr.id} value={addr.id} className="bg-[#08090c] text-white">
                                      [{addr.label}{addr.isDefault ? ' • Default' : ''}] {formatAddressText(addr)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {/* Selected Pickup & Delivery Summary */}
                            {(() => {
                              const pickupObj = addresses.find(a => String(a.id) === pickupAddressId);
                              const deliveryObj = deliverToSameAddress
                                ? pickupObj
                                : addresses.find(a => String(a.id) === deliveryAddressId);
                              if (!pickupObj) return null;
                              return (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                                  <div className="p-3.5 rounded-xl bg-accent/[0.05] border border-accent/25 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[9px] font-black text-accent uppercase tracking-widest flex items-center gap-1">
                                        <MapPin className="w-3 h-3" /> Pickup: {pickupObj.label} (Free)
                                      </span>
                                      {pickupObj.latitude != null && pickupObj.longitude != null && (
                                        <a
                                          href={`https://www.google.com/maps?q=${pickupObj.latitude},${pickupObj.longitude}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-[9px] font-black text-accent uppercase flex items-center gap-1 hover:underline"
                                        >
                                          Maps <ExternalLink className="w-2.5 h-2.5" />
                                        </a>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-white leading-snug">{formatAddressText(pickupObj)}</p>
                                    <p className="text-[10px] text-slate-400 font-mono">
                                      {pickupObj.contactName} • {pickupObj.contactPhone}
                                    </p>
                                    {pickupObj.instructions && (
                                      <p className="text-[10px] text-slate-400 italic">"{pickupObj.instructions}"</p>
                                    )}
                                  </div>

                                  {deliveryObj && (
                                    <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 space-y-1.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                                          <Truck className="w-3 h-3" /> Delivery: {deliveryObj.label} (Free)
                                        </span>
                                        {deliveryObj.latitude != null && deliveryObj.longitude != null && (
                                          <a
                                            href={`https://www.google.com/maps?q=${deliveryObj.latitude},${deliveryObj.longitude}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-[9px] font-black text-accent uppercase flex items-center gap-1 hover:underline"
                                          >
                                            Maps <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                        )}
                                      </div>
                                      <p className="text-[11px] text-white leading-snug">
                                        {formatAddressText(deliveryObj)}
                                        {deliverToSameAddress && (
                                          <span className="ml-1.5 text-[9px] text-slate-400 uppercase">(Same as pickup)</span>
                                        )}
                                      </p>
                                      <p className="text-[10px] text-slate-400 font-mono">
                                        {deliveryObj.contactName} • {deliveryObj.contactPhone}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Date & Slot Selection */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-accent" /> Select Date*
                      </label>
                      <input
                        type="date"
                        min={slotConfig?.minDate || new Date().toISOString().split('T')[0]}
                        max={slotConfig?.maxDate}
                        value={bookingDate}
                        onChange={(e) => setBookingDate(e.target.value)}
                        className="input-field py-3.5 [color-scheme:dark]"
                      />
                      <p className="text-[10px] text-slate-500">
                        Bookings open for the next {slotConfig?.maxAdvanceDays ?? 30} days
                        {slotConfig?.blockSundays ? ' (closed Sundays)' : ''}.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-accent" />{' '}
                        {dropoffType === 'PICKUP_DELIVERY'
                          ? 'Select Pickup Time Window*'
                          : 'Select Time Slot*'}
                      </label>
                      {!bookingDate ? (
                        <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 text-xs text-slate-500">
                          Choose a date first to view the 5 daily time slots.
                        </div>
                      ) : loadingSlots ? (
                        <div className="p-3.5 text-xs text-slate-400">Checking available slots...</div>
                      ) : availableSlots.length === 0 ? (
                        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
                          Unable to load slots for {bookingDate}.
                        </div>
                      ) : availableSlots.every((s) => !s.available && s.blockedReason && s.blockedReason !== 'Full' && s.blockedReason !== 'Start time has passed') ? (
                        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 font-bold">
                          {availableSlots[0].blockedReason}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {availableSlots.map(slot => {
                            const disabled = !slot.available;
                            const chosen = selectedSlotId === slot.id;
                            const statusLabel = slot.past
                              ? 'Time passed'
                              : slot.remaining === 0
                              ? 'Full'
                              : `${slot.remaining} spots left`;
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                disabled={disabled}
                                onClick={() => {
                                  setSelectedSlotId(slot.id);
                                  setBookingTime(slot.label);
                                }}
                                className={cn(
                                  'py-3 px-3.5 rounded-xl border text-left transition-all',
                                  disabled
                                    ? 'bg-white/[0.01] border-white/5 text-slate-600 cursor-not-allowed'
                                    : chosen
                                    ? 'bg-accent text-black border-accent shadow-[0_0_20px_rgba(217,255,63,0.2)]'
                                    : 'bg-white/[0.03] border-white/10 text-white hover:border-accent/40'
                                )}
                              >
                                <span className={cn('block text-[11px] font-black tracking-wide', disabled && 'line-through')}>
                                  {slot.label}
                                </span>
                                <span
                                  className={cn(
                                    'block text-[9px] font-bold uppercase tracking-wider mt-0.5',
                                    chosen
                                      ? 'text-black/80'
                                      : disabled
                                      ? 'text-rose-400/80'
                                      : 'text-emerald-400'
                                  )}
                                >
                                  {statusLabel}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Optional Notes & Optional Fault Video */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Additional Notes (Optional)
                      </label>
                      <textarea
                        value={customerNotes}
                        onChange={(e) => setCustomerNotes(e.target.value)}
                        placeholder="Mention unusual sounds, vibrations, or specific instructions..."
                        className="input-field min-h-[100px] py-3 text-sm"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5 text-accent" /> Fault Video (Optional • Visual Diagnostics)
                      </label>
                      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                        <select
                          value={faultVideo?.symptomType || 'OTHER'}
                          onChange={(e) =>
                            setFaultVideo(prev =>
                              prev
                                ? { ...prev, symptomType: e.target.value as SymptomType }
                                : { symptomType: e.target.value as SymptomType, fileName: '', fileUrl: '' }
                            )
                          }
                          className="input-field py-2.5 text-xs"
                        >
                          <option value="EXHAUST">Exhaust Smoke</option>
                          <option value="FLUID_LEAK">Fluid Leak</option>
                          <option value="TYRE_WEAR">Tyre Wear</option>
                          <option value="ENGINE_BAY">Engine Bay Noise</option>
                          <option value="OTHER">Other Visual Symptom</option>
                        </select>
                        <input
                          type="file"
                          accept="video/*"
                          onChange={handleVideoPick}
                          className="text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:bg-accent/15 file:text-accent file:font-black file:text-[10px] file:uppercase"
                        />
                        {faultVideo?.fileName && (
                          <p className="text-[10px] text-emerald-400 font-bold">
                            Attached: {faultVideo.fileName}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </>
          )}
        </div>

        {/* Sticky Bottom Cart / Submit Bar */}
        {cars.length > 0 && (step === 1 || step === 2) && totalItems > 0 && (
          <div className="p-4 md:px-8 border-t border-accent/20 bg-[#0b0e16] flex items-center justify-between gap-4 shrink-0">
            <div>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                {totalItems} {totalItems === 1 ? 'item' : 'items'} selected
              </p>
              <p className="text-xl font-black text-accent italic">
                ₹{estimatedTotal.toLocaleString()}{' '}
                <span className="text-[10px] text-slate-400 not-italic font-bold">est.</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="btn-primary py-3.5 px-8 flex items-center gap-2"
            >
              Continue <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {cars.length > 0 && step === 3 && (
          <div className="p-4 md:px-8 border-t border-white/10 bg-[#0b0e16] flex items-center justify-between gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-6 py-3.5 rounded-2xl bg-white/5 border border-white/10 text-[10px] font-black text-slate-300 uppercase tracking-widest hover:text-white"
            >
              Back
            </button>
            <button
              type="submit"
              form="service-request-submit-form"
              disabled={submitting || cart.length === 0}
              className="btn-primary py-3.5 px-10"
            >
              {submitting ? 'Submitting Request...' : 'Submit Request'}
            </button>
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {addressModalTarget && (
          <AddressFormModal
            defaultContactName={defaultContactName}
            defaultContactPhone={defaultContactPhone}
            onClose={() => setAddressModalTarget(null)}
            onSaved={async (saved) => {
              const target = addressModalTarget;
              setAddressModalTarget(null);
              setError('');
              await fetchAddresses(saved.id, target);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
