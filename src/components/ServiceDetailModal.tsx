import React, { useState, useEffect } from 'react';
import {
  X,
  Wrench,
  Clock,
  CheckCircle2,
  ThumbsUp,
  ThumbsDown,
  Star,
  Film,
  FileText,
  ShieldCheck,
  MessageSquare,
  History,
  CalendarClock,
  RotateCcw
} from 'lucide-react';
import { motion } from 'motion/react';
import { ServiceJobDetailResponse, UserRole } from '../types';
import { api } from '../lib/api';
import { StatusBadge } from './StatusBadge';
import { RepairProofGallery } from './RepairProofGallery';
import { PickupDeliveryInfoCard } from './PickupDeliveryInfoCard';
import { CustomerOtpCard, PickupDeliveryTimeline } from './OtpHandoverWidgets';
import { HandoverVideoReviewCard } from './HandoverVideoReviewCard';
import { BillPaymentCard } from './BillPaymentCard';
import { cn } from '../lib/utils';

interface ServiceDetailModalProps {
  serviceId: string;
  viewerRole: UserRole;
  onClose: () => void;
  onUpdated?: () => void;
}

const SELF_WORKFLOW_STEPS = [
  'REQUESTED',
  'ASSIGNED',
  'INSPECTION',
  'ESTIMATE_SENT',
  'ESTIMATE_APPROVED',
  'IN_PROGRESS',
  'COMPLETED',
  'CLOSED',
];

const PICKUP_WORKFLOW_STEPS = [
  'REQUESTED',
  'ASSIGNED',
  'PICKUP_SCHEDULED',
  'PICKED_UP',
  'INSPECTION',
  'ESTIMATE_SENT',
  'ESTIMATE_APPROVED',
  'IN_PROGRESS',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CLOSED',
];

export const ServiceDetailModal = ({
  serviceId,
  viewerRole,
  onClose,
  onUpdated,
}: ServiceDetailModalProps) => {
  const [details, setDetails] = useState<ServiceJobDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetchDetails();
  }, [serviceId]);

  const fetchDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/services/${serviceId}/details`);
      setDetails(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load service details');
    } finally {
      setLoading(false);
    }
  };

  const handleEstimateDecision = async (approve: boolean) => {
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/services/${serviceId}/estimate/${approve ? 'approve' : 'reject'}`);
      await fetchDetails();
      onUpdated?.();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to submit estimate decision');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/services/${serviceId}/review`, { rating, comment });
      await fetchDetails();
      onUpdated?.();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  const req = details?.serviceRequest;
  const activeWorkflowSteps = req?.pickupRequired ? PICKUP_WORKFLOW_STEPS : SELF_WORKFLOW_STEPS;
  const currentStepIndex = req
    ? activeWorkflowSteps.indexOf(req.status === 'ESTIMATE_REJECTED' ? 'ESTIMATE_SENT' : req.status)
    : -1;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/90 backdrop-blur-2xl">
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.94, opacity: 0, y: 16 }}
        className="glass-card w-full max-w-5xl max-h-[90vh] overflow-y-auto p-8 md:p-10 space-y-8"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <p className="text-[10px] font-black text-accent uppercase tracking-[0.25em]">
              Service Record • SR-{serviceId}
            </p>
            <h2 className="text-2xl md:text-3xl font-black text-white italic uppercase tracking-tight mt-1">
              {req ? req.serviceType : 'Loading Service Details...'}
            </h2>
            {req?.car && (
              <p className="text-xs text-slate-400 font-mono mt-1">
                {req.car.brand} {req.car.model} ({req.car.number}) • {req.bookingDate} {req.bookingTime}
              </p>
            )}
          </div>
          <div className="flex items-center flex-wrap gap-2">
            {req && (req.rescheduleCount ?? 0) > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1">
                <CalendarClock className="w-3 h-3" /> Rescheduled ({req.rescheduleCount})
              </span>
            )}
            {req?.rebookedFromRequestId && (
              <span className="px-2.5 py-1 rounded-full bg-purple-500/15 border border-purple-500/35 text-purple-300 text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1">
                <RotateCcw className="w-3 h-3" /> Rebooked from #{req.rebookedFromRequestId}
              </span>
            )}
            {req && <StatusBadge status={req.status} />}
            <button
              onClick={onClose}
              className="p-3 rounded-2xl bg-white/5 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold">
            {error}
          </div>
        )}

        {loading || !req ? (
          <div className="h-48 flex items-center justify-center">
            <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-8">
            {/* Workflow Stepper */}
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 overflow-x-auto">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">
                Live Workflow Pipeline
              </p>
              <div className="flex items-center justify-between min-w-[680px] gap-2">
                {activeWorkflowSteps.map((step, idx) => {
                  const isDone = currentStepIndex >= idx;
                  const isCurrent = req.status === step || (req.status === 'ESTIMATE_REJECTED' && step === 'ESTIMATE_APPROVED');
                  const label = req.status === 'ESTIMATE_REJECTED' && step === 'ESTIMATE_APPROVED'
                    ? 'ESTIMATE REJECTED'
                    : step.replace(/_/g, ' ');
                  return (
                    <div key={step} className="flex-1 flex flex-col items-center text-center gap-2">
                      <div
                        className={cn(
                          'w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black border',
                          req.status === 'ESTIMATE_REJECTED' && step === 'ESTIMATE_APPROVED'
                            ? 'bg-rose-500/20 border-rose-500 text-rose-400'
                            : isCurrent
                            ? 'bg-accent text-black border-accent shadow-[0_0_20px_rgba(217,255,63,0.4)]'
                            : isDone
                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                            : 'bg-white/5 border-white/10 text-slate-600'
                        )}
                      >
                        {idx + 1}
                      </div>
                      <span
                        className={cn(
                          'text-[8px] font-black uppercase tracking-wider leading-tight',
                          isDone ? 'text-white' : 'text-slate-600'
                        )}
                      >
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {req.pickupRequired && (
              <div className="space-y-4">
                <PickupDeliveryTimeline status={req.status} />
                {viewerRole === 'CUSTOMER' && (
                  <CustomerOtpCard
                    request={req}
                    onUpdated={() => {
                      fetchDetails();
                      onUpdated?.();
                    }}
                  />
                )}
              </div>
            )}

            {['COMPLETED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CLOSED'].includes(req.status) && (
              <BillPaymentCard
                requestId={serviceId}
                viewerRole={viewerRole}
                onUpdated={() => {
                  fetchDetails();
                  onUpdated?.();
                }}
              />
            )}

            {/* Reschedule History */}
            {details?.rescheduleHistory && details.rescheduleHistory.length > 0 && (
              <div className="p-6 rounded-2xl bg-sky-500/[0.04] border border-sky-500/20 space-y-3">
                <div className="flex items-center gap-2 text-[10px] font-black text-sky-300 uppercase tracking-widest">
                  <History className="w-3.5 h-3.5" /> Reschedule History ({details.rescheduleHistory.length})
                </div>
                <div className="space-y-2">
                  {details.rescheduleHistory.map((h) => (
                    <div
                      key={h.id}
                      className="p-3.5 rounded-xl bg-black/30 border border-white/10 text-xs flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div>
                          <span className="text-slate-400">
                            {h.oldDate} ({h.oldSlotLabel || 'Previous'})
                          </span>
                          <span className="text-accent font-black mx-2">→</span>
                          <span className="text-white font-bold">
                            {h.newDate} ({h.newSlotLabel || 'New'})
                          </span>
                        </div>
                        {h.reason && (
                          <p className="text-[11px] text-slate-400">Reason: {h.reason}</p>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {new Date(h.rescheduledAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Selected Packages & Logistics Summary */}
            {((req.items && req.items.length > 0) || req.dropoffType || req.pickupRequired || req.pickupAddressSnapshot || req.customerNotes) && (
              <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    <FileText className="w-3.5 h-3.5 text-accent" /> Selected Packages & Handover
                  </div>
                  {(req.pickupRequired || req.dropoffType) && (
                    <span className="text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-accent/10 border border-accent/20 text-accent">
                      {req.pickupRequired || req.dropoffType === 'PICKUP_DELIVERY'
                        ? 'Free Pickup & Delivery'
                        : 'Self Drop-off'}
                    </span>
                  )}
                </div>

                {req.items && req.items.length > 0 && (
                  <div className="space-y-2">
                    {req.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-xs"
                      >
                        <div className="font-bold text-white">
                          {item.servicePackage?.name || item.packageName || 'Service Package'}
                          {item.quantity > 1 && (
                            <span className="ml-2 text-accent font-black">×{item.quantity}</span>
                          )}
                        </div>
                        <span className="font-black text-accent">
                          ₹{Math.round((item.priceAtBooking || 0) * (item.quantity || 1)).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <PickupDeliveryInfoCard request={req} />

                {req.customerNotes && (
                  <p className="text-xs text-slate-300 bg-white/[0.02] p-3 rounded-xl border border-white/5">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">
                      Customer Notes
                    </span>
                    {req.customerNotes}
                  </p>
                )}
              </div>
            )}

            {/* Summary Cards: Mechanic & Estimate */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
                <div className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest">
                  <Wrench className="w-3.5 h-3.5 text-accent" /> Assigned Mechanic
                </div>
                {req.mechanic ? (
                  <div>
                    <p className="text-lg font-black text-white italic">{req.mechanic.name}</p>
                    <p className="text-xs text-accent font-bold">
                      {req.mechanic.specialization || 'Certified Technician'} •{' '}
                      {req.mechanic.experienceYears ?? 0} yrs exp
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">{req.mechanic.phone || req.mechanic.email}</p>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 italic">Awaiting coordinator assignment</p>
                )}
                {req.faultVerified && (
                  <div className="mt-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-[9px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" /> Fault Verified by Mechanic
                    </p>
                    <p className="text-xs text-slate-200 mt-1">{req.faultVerificationNotes}</p>
                  </div>
                )}
              </div>

              <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
                <div className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest">
                  <FileText className="w-3.5 h-3.5 text-accent" /> Cost & Estimate Summary
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-[9px] text-slate-500 uppercase font-black">Initial Booking Est.</p>
                    <p className="text-lg font-black text-white">
                      {req.cost ? `₹${req.cost.toLocaleString()}` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] text-slate-500 uppercase font-black">Mechanic Estimate</p>
                    <p className="text-lg font-black text-accent">
                      {req.estimateAmount ? `₹${req.estimateAmount.toLocaleString()}` : '—'}
                    </p>
                  </div>
                </div>
                {req.estimateStatus && req.estimateStatus !== 'NONE' && (
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Estimate Status:{' '}
                    <span
                      className={cn(
                        req.estimateStatus === 'APPROVED'
                          ? 'text-emerald-400'
                          : req.estimateStatus === 'REJECTED'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      )}
                    >
                      {req.estimateStatus}
                    </span>
                  </p>
                )}
                {req.technicianNotes && (
                  <p className="text-xs text-slate-300 bg-white/[0.02] p-3 rounded-xl border border-white/5">
                    {req.technicianNotes}
                  </p>
                )}

                {/* Customer Estimate Approve / Reject CTA */}
                {viewerRole === 'CUSTOMER' && req.status === 'ESTIMATE_SENT' && (
                  <div className="pt-3 flex gap-3">
                    <button
                      disabled={submitting}
                      onClick={() => handleEstimateDecision(true)}
                      className="flex-1 py-3 px-4 rounded-xl bg-accent text-black font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-accent-hover transition-all"
                    >
                      <ThumbsUp className="w-4 h-4" /> Approve Estimate
                    </button>
                    <button
                      disabled={submitting}
                      onClick={() => handleEstimateDecision(false)}
                      className="flex-1 py-3 px-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-rose-500/20 transition-all"
                    >
                      <ThumbsDown className="w-4 h-4" /> Reject
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Job Progress Timeline */}
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white uppercase italic tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-accent" /> Job Progress Timeline
                </h3>
                <span className="text-[10px] font-black text-slate-500 uppercase">
                  {details.jobUpdates.length} updates
                </span>
              </div>

              {details.jobUpdates.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-4">No stage updates recorded yet.</p>
              ) : (
                <div className="space-y-4">
                  {details.jobUpdates.map((upd) => (
                    <div
                      key={upd.id}
                      className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge status={upd.statusAtUpdate} />
                        <span className="text-[10px] font-mono text-slate-500">
                          {new Date(upd.createdAt).toLocaleString()}
                          {upd.mechanic ? ` • ${upd.mechanic.name}` : ''}
                        </span>
                      </div>
                      <p className="text-sm text-slate-200">{upd.note}</p>
                      {upd.mediaUrl && (
                        <div className="pt-2">
                          {upd.mediaUrl.startsWith('data:video') || /\.(mp4|webm|mov)(\?|$)/i.test(upd.mediaUrl) ? (
                            <video src={upd.mediaUrl} controls className="max-h-60 rounded-xl border border-white/10" />
                          ) : (
                            <img
                              src={upd.mediaUrl}
                              alt="Progress attachment"
                              className="max-h-60 rounded-xl border border-white/10 object-cover"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Repair Proof Vault */}
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
              <h3 className="text-sm font-black text-white uppercase italic tracking-wider flex items-center gap-2">
                <Film className="w-4 h-4 text-accent" /> Repair Evidence Vault
              </h3>
              <HandoverVideoReviewCard requestId={serviceId} viewerRole={viewerRole} sideBySide />
              <RepairProofGallery serviceId={serviceId} />
            </div>

            {/* Service Summary & Review Section */}
            {['COMPLETED', 'DELIVERED', 'CLOSED'].includes(req.status) && (
              <div className="p-6 rounded-2xl bg-accent/[0.03] border border-accent/20 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white uppercase italic tracking-wider flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-accent" /> Service Summary & Customer Review
                  </h3>
                  {req.status === 'CLOSED' && (
                    <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Closed
                    </span>
                  )}
                </div>

                {details.review ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={cn(
                            'w-5 h-5',
                            n <= details.review!.rating ? 'text-accent fill-current' : 'text-slate-700'
                          )}
                        />
                      ))}
                      <span className="ml-2 text-xs font-black text-white">{details.review.rating}/5</span>
                    </div>
                    {details.review.comment && (
                      <p className="text-sm text-slate-300 italic">"{details.review.comment}"</p>
                    )}
                  </div>
                ) : viewerRole === 'CUSTOMER' &&
                  (req.status === 'CLOSED' ||
                    (!req.pickupRequired && req.status === 'COMPLETED') ||
                    (req.pickupRequired && req.status === 'DELIVERED')) ? (
                  <form onSubmit={handleSubmitReview} className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                        Rate Your Mechanic
                      </label>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setRating(n)}
                            className="p-1.5 rounded-lg hover:bg-white/5 transition-colors"
                          >
                            <Star
                              className={cn(
                                'w-7 h-7 transition-colors',
                                n <= rating ? 'text-accent fill-current' : 'text-slate-600'
                              )}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                        Review Comment
                      </label>
                      <textarea
                        className="input-field min-h-[90px] py-3"
                        placeholder="Share feedback on inspection, communication, and repair quality..."
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button type="submit" disabled={submitting} className="btn-primary py-3.5 px-8">
                        {submitting ? 'Submitting...' : 'Submit Review & Close Service'}
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={async () => {
                          setSubmitting(true);
                          try {
                            await api.post(`/customer/requests/${serviceId}/close`);
                            await fetchDetails();
                            onUpdated?.();
                          } catch (err: any) {
                            setError(err.response?.data?.message || 'Failed to close service');
                          } finally {
                            setSubmitting(false);
                          }
                        }}
                        className="px-6 py-3.5 rounded-2xl bg-white/5 border border-white/10 text-[10px] font-black text-slate-300 uppercase tracking-widest hover:text-white"
                      >
                        Close Without Review
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="text-xs text-slate-400 italic">Awaiting customer review.</p>
                )}
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};
