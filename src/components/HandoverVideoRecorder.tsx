import React, { useEffect, useRef, useState } from 'react';
import { Video, Square, RotateCcw, Upload, CheckCircle2, AlertTriangle, MapPin, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';

interface HandoverVideoRecorderProps {
  requestId: number | string;
  leg: 'PICKUP' | 'DELIVERY';
  onUploaded: () => void;
}

const CHECKLIST_ITEMS = [
  'Front bumper & headlights',
  'Rear bumper & tail lamps',
  'Left side panels & mirrors',
  'Right side panels & mirrors',
  'Roof & windshield',
  'Odometer reading',
  'Fuel level gauge',
  'Any existing scratches / dents',
];

const MIN_SECONDS = 30;
const MAX_SECONDS = 120;
const MAX_BYTES = 50 * 1024 * 1024;

export const HandoverVideoRecorder: React.FC<HandoverVideoRecorderProps> = ({
  requestId,
  leg,
  onUploaded,
}) => {
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedDuration, setRecordedDuration] = useState(0);
  const [recordedAtIso, setRecordedAtIso] = useState<string>('');
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('Acquiring GPS...');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setGpsStatus(`GPS locked (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
        },
        () => setGpsStatus('GPS unavailable (allow location permission for address check)'),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setGpsStatus('Geolocation unsupported');
    }
    return () => {
      stopCamera();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, []);

  const startCameraAndRecord = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('In-app camera recording requires HTTPS and a modern browser with MediaRecorder support.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      streamRef.current = stream;
      setCameraReady(true);
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
        videoPreviewRef.current.muted = true;
        await videoPreviewRef.current.play().catch(() => {});
      }

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : 'video/mp4';

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 900_000, // ~0.9 Mbps keeps 2-min video well under 50 MB
      });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType.split(';')[0] });
        if (blob.size > MAX_BYTES) {
          setError('Recorded video exceeds 50 MB limit. Please record a shorter clip.');
          setRecordedBlob(null);
        } else {
          setRecordedBlob(blob);
          const url = URL.createObjectURL(blob);
          setRecordedUrl(url);
        }
        stopCamera();
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setRecordedAtIso(new Date().toISOString());
      setRecordedBlob(null);
      setElapsed(0);
      setRecording(true);

      const startTime = Date.now();
      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startTime) / 1000);
        setElapsed(secs);
        setRecordedDuration(secs);
        if (secs >= MAX_SECONDS) {
          stopRecording();
        }
      }, 500);
    } catch (err: any) {
      setError(err?.message || 'Camera permission denied. Please allow camera and microphone access.');
      stopCamera();
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const resetRecording = () => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(null);
    setRecordedUrl(null);
    setElapsed(0);
    setRecordedDuration(0);
    setError(null);
    setUploadProgress(0);
  };

  const uploadVideo = async () => {
    if (!recordedBlob) return;
    if (recordedDuration < MIN_SECONDS) {
      setError(`Video must be at least ${MIN_SECONDS} seconds (recorded ${recordedDuration}s).`);
      return;
    }
    setUploading(true);
    setError(null);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      const ext = recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
      formData.append('file', recordedBlob, `handover-${leg.toLowerCase()}-${Date.now()}.${ext}`);
      formData.append('durationSeconds', String(Math.max(MIN_SECONDS, recordedDuration)));
      if (coords) {
        formData.append('lat', String(coords.lat));
        formData.append('lng', String(coords.lng));
      }
      if (recordedAtIso) {
        formData.append('recordedAt', recordedAtIso);
      }

      await api.post(`/mechanic/jobs/${requestId}/videos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });
      onUploaded();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Upload failed. Tap Retry Upload to try again.');
    } finally {
      setUploading(false);
    }
  };

  const formatTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="glass-card p-6 sm:p-8 space-y-6 border-accent/30">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-accent">
            {leg} Condition Video Required
          </span>
          <h3 className="text-xl font-black text-white italic uppercase mt-1">
            In-App Guided Video Recording
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Record 30s – 2m walkaround inside the app (gallery uploads disabled). Both Customer &amp; Admin must approve before OTP unlocks.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300 bg-white/5 px-3 py-1.5 rounded-xl border border-white/10">
          <MapPin className="w-3.5 h-3.5 text-accent" />
          <span>{gpsStatus}</span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Camera / Playback Frame with Guided Checklist Overlay */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 relative rounded-2xl overflow-hidden bg-black/80 border border-white/10 aspect-video flex items-center justify-center">
          {recordedUrl ? (
            <video src={recordedUrl} controls className="w-full h-full object-contain" />
          ) : (
            <video ref={videoPreviewRef} playsInline muted className="w-full h-full object-cover" />
          )}

          {!cameraReady && !recordedUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-black/70">
              <Video className="w-12 h-12 text-accent mb-3" />
              <p className="text-sm font-bold text-white">Camera Ready for {leg} Walkaround</p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                Tap Start Recording below and cover all 8 checklist points in 30–120 seconds.
              </p>
            </div>
          )}

          {recording && (
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
              <span className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-black flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                REC {formatTime(elapsed)} / 02:00
              </span>
              <span className="px-3 py-1 rounded-full bg-black/70 text-[10px] font-black text-accent border border-accent/40">
                {elapsed < MIN_SECONDS ? `Min ${MIN_SECONDS - elapsed}s left` : 'Min 30s met'}
              </span>
            </div>
          )}
        </div>

        {/* Guided Checklist */}
        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2.5">
          <div className="flex items-center gap-2 text-[10px] font-black text-accent uppercase tracking-widest mb-2">
            <ShieldCheck className="w-4 h-4" />
            Guided Checklist Overlay
          </div>
          {CHECKLIST_ITEMS.map((item, idx) => (
            <label
              key={idx}
              className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer hover:text-white select-none"
            >
              <input
                type="checkbox"
                checked={!!checkedItems[idx]}
                onChange={() => setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                className="rounded border-white/20 bg-black text-accent focus:ring-accent"
              />
              <span className={checkedItems[idx] ? 'line-through text-slate-500' : ''}>{item}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        {!recording && !recordedBlob && (
          <button type="button" onClick={startCameraAndRecord} className="btn-primary py-3.5 px-7 flex items-center gap-2">
            <Video className="w-4 h-4" /> Start Recording
          </button>
        )}

        {recording && (
          <button
            type="button"
            disabled={elapsed < MIN_SECONDS}
            onClick={stopRecording}
            className="px-6 py-3.5 rounded-2xl bg-rose-500 text-white text-xs font-black uppercase tracking-widest flex items-center gap-2 disabled:opacity-40"
          >
            <Square className="w-4 h-4" />
            {elapsed < MIN_SECONDS ? `Stop (Wait ${MIN_SECONDS - elapsed}s)` : 'Stop & Preview'}
          </button>
        )}

        {recordedBlob && !recording && (
          <>
            <button
              type="button"
              disabled={uploading}
              onClick={uploadVideo}
              className="btn-primary py-3.5 px-7 flex items-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {uploading ? `Uploading ${uploadProgress}%...` : error ? 'Retry Upload' : 'Upload for Verification'}
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={resetRecording}
              className="px-5 py-3.5 rounded-2xl bg-white/5 border border-white/10 text-slate-300 text-xs font-black uppercase tracking-widest flex items-center gap-2 hover:bg-white/10"
            >
              <RotateCcw className="w-4 h-4" /> Re-Record
            </button>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4 text-accent" />
              {recordedDuration}s · {(recordedBlob.size / (1024 * 1024)).toFixed(2)} MB
            </span>
          </>
        )}
      </div>

      {uploading && (
        <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
          <div className="bg-accent h-2 transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
        </div>
      )}
    </div>
  );
};
