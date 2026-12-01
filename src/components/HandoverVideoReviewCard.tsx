import React, { useEffect, useState } from 'react';
import { Video, ThumbsUp, ThumbsDown, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../lib/api';
import { HandoverVideoDto } from '../types';

interface HandoverVideoReviewCardProps {
  requestId: number | string;
  viewerRole: 'CUSTOMER' | 'MECHANIC' | 'ADMIN';
  sideBySide?: boolean;
  onUpdated?: () => void;
}

export const HandoverVideoReviewCard: React.FC<HandoverVideoReviewCardProps> = ({
  requestId,
  viewerRole,
  sideBySide = false,
  onUpdated,
}) => {
  const [videos, setVideos] = useState<HandoverVideoDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadVideos = async () => {
    setLoading(true);
    try {
      const res = await api.get<HandoverVideoDto[]>(`/handover-videos/request/${requestId}`);
      setVideos(res.data || []);
      setError(null);
    } catch {
      setVideos([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVideos();
  }, [requestId]);

  const handleVerify = async (videoId: number, decision: 'APPROVED' | 'REJECTED') => {
    if (decision === 'REJECTED' && !rejectReason.trim()) {
      setError('Please enter a reason when rejecting the video.');
      return;
    }
    setBusyId(videoId);
    setError(null);
    try {
      const endpoint =
        viewerRole === 'ADMIN'
          ? `/admin/videos/${videoId}/verify`
          : `/customer/videos/${videoId}/verify`;
      await api.post(endpoint, {
        decision,
        reason: decision === 'REJECTED' ? rejectReason.trim() : null,
      });
      setRejectingId(null);
      setRejectReason('');
      await loadVideos();
      onUpdated?.();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to submit video verification.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 text-xs text-slate-400">
        Loading handover condition videos...
      </div>
    );
  }

  if (videos.length === 0) return null;

  const latestPickup = videos.find((v) => v.leg === 'PICKUP');
  const latestDelivery = videos.find((v) => v.leg === 'DELIVERY');
  const displayList = sideBySide
    ? [latestPickup, latestDelivery].filter((v): v is HandoverVideoDto => Boolean(v))
    : videos;

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          {error}
        </div>
      )}

      <div className={sideBySide ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-4'}>
        {displayList.map((v) => {
          const canCustomerReview =
            viewerRole === 'CUSTOMER' &&
            v.status === 'PENDING_VERIFICATION' &&
            v.customerDecision === 'PENDING';
          const canAdminReview =
            viewerRole === 'ADMIN' &&
            (v.status === 'PENDING_VERIFICATION' || v.status === 'CONFLICT') &&
            v.adminDecision === 'PENDING';
          const canReview = canCustomerReview || canAdminReview;

          return (
            <div key={v.id} className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-accent" />
                  <span className="text-xs font-black text-white uppercase tracking-wider">
                    {v.leg} Condition Video · Attempt #{v.attemptNo}
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-white/5 border border-white/10 text-accent">
                  {v.status.replace(/_/g, ' ')}
                </span>
              </div>

              {v.signedUrl ? (
                <video
                  src={v.signedUrl}
                  controls
                  playsInline
                  className="w-full max-h-64 rounded-xl bg-black border border-white/10"
                />
              ) : (
                <div className="p-4 rounded-xl bg-black/50 text-xs text-slate-400">
                  Signed video URL unavailable.
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                <span>Duration: {v.durationSeconds}s</span>
                <span>Recorded: {new Date(v.recordedAt).toLocaleString()}</span>
                <span className="flex items-center gap-1">
                  {v.customerDecision === 'APPROVED' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  Customer: <strong className="text-white">{v.customerDecision}</strong>
                </span>
                <span className="flex items-center gap-1">
                  {v.adminDecision === 'APPROVED' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  Admin: <strong className="text-white">{v.adminDecision}</strong>
                </span>
              </div>

              {canReview && (
                <div className="pt-2 space-y-3 border-t border-white/10">
                  <p className="text-xs text-slate-300 font-medium">
                    Review the vehicle condition video. Approve to unlock the 6-digit OTP, or reject with a reason.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === v.id}
                      onClick={() => handleVerify(v.id, 'APPROVED')}
                      className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-black uppercase tracking-wider flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" /> Approve Video
                    </button>
                    <button
                      type="button"
                      disabled={busyId === v.id}
                      onClick={() => setRejectingId(rejectingId === v.id ? null : v.id)}
                      className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
                    >
                      <ThumbsDown className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>

                  {rejectingId === v.id && (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Reason for rejection (required)..."
                        className="input-field py-2.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyId === v.id}
                        onClick={() => handleVerify(v.id, 'REJECTED')}
                        className="px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-black uppercase tracking-wider"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
