import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  ImageUp,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { SavedInquiry } from '../data/casaData';

type InquiryStatus = 'pending' | 'confirmed' | 'cancelled';

interface CasaQrPayload {
  resort?: string;
  ref?: string;
  stay?: string;
  space?: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  guest?: string;
}

interface ScanOutcome {
  raw: string;
  scannedAt: string;
  source: 'camera' | 'image' | 'manual';
  parsedRef: string | null;
  payload: CasaQrPayload | null;
  matchedInquiry: SavedInquiry | null;
}

interface CasaQrScannerProps {
  resortName: string;
  inquiries: SavedInquiry[];
  onUpdateStatus: (bookingRef: string, status: InquiryStatus) => void;
  onUpdateStaffNotes: (bookingRef: string, notes: string) => void;
  onImportInquiry: (entry: SavedInquiry) => void;
  onCopyReply: (item: SavedInquiry) => void;
  onShowQrPass: (item: SavedInquiry) => void;
  copiedRef: string;
}

function statusLabel(status: InquiryStatus): string {
  if (status === 'confirmed') return 'Confirmed';
  if (status === 'cancelled') return 'Cancelled';
  return 'Pending';
}

function statusToneClass(status: InquiryStatus): string {
  if (status === 'confirmed') {
    return 'bg-[#E5F1EA] text-[#14432C] border-[#B6D4C2]';
  }
  if (status === 'cancelled') {
    return 'bg-[#FBEAEA] text-[#8B2C2C] border-[#E8C2C2]';
  }
  return 'bg-[#F7EFE0] text-[#7A5B22] border-[#E0CFA8]';
}

function parseCasaPayload(rawText: string): {
  parsedRef: string | null;
  payload: CasaQrPayload | null;
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { parsedRef: null, payload: null };

  // 1. JSON payload from CasaQrPass
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const refCandidate =
        typeof obj.ref === 'string'
          ? obj.ref
          : typeof obj.bookingRef === 'string'
          ? obj.bookingRef
          : null;
      const payload: CasaQrPayload = {
        resort: typeof obj.resort === 'string' ? obj.resort : undefined,
        ref: refCandidate || undefined,
        stay: typeof obj.stay === 'string' ? obj.stay : undefined,
        space: typeof obj.space === 'string' ? obj.space : undefined,
        checkIn: typeof obj.checkIn === 'string' ? obj.checkIn : undefined,
        checkOut: typeof obj.checkOut === 'string' ? obj.checkOut : undefined,
        guests:
          typeof obj.guests === 'number' && Number.isFinite(obj.guests)
            ? obj.guests
            : undefined,
        guest: typeof obj.guest === 'string' ? obj.guest : undefined,
      };
      return {
        parsedRef: refCandidate ? refCandidate.trim().toUpperCase() : null,
        payload,
      };
    } catch {
      // Fall through to plain-text / regex detection
    }
  }

  // 2. Reference code inside a URL or plain text (e.g. CDL-2026-AB12CD or CDL-SAMPLE-01)
  const refMatch = trimmed.match(/CDL-[A-Z0-9-]+/i);
  if (refMatch) {
    return { parsedRef: refMatch[0].toUpperCase(), payload: null };
  }

  return { parsedRef: trimmed.toUpperCase(), payload: null };
}

function isValidStayType(val?: string): SavedInquiry['stayType'] {
  if (val === 'Day Tour' || val === 'Private Event' || val === 'Overnight Stay') {
    return val;
  }
  return 'Overnight Stay';
}

export function CasaQrScanner({
  resortName,
  inquiries,
  onUpdateStatus,
  onUpdateStaffNotes,
  onImportInquiry,
  onCopyReply,
  onShowQrPass,
  copiedRef,
}: CasaQrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScannedRawRef = useRef<string>('');
  const lastScanTimeRef = useRef<number>(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [manualRef, setManualRef] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [history, setHistory] = useState<ScanOutcome[]>([]);

  // Keep matched inquiry fresh when statuses or staff notes update
  const activeMatchedInquiry = outcome?.parsedRef
    ? inquiries.find((i) => i.bookingRef.toUpperCase() === outcome.parsedRef) || null
    : null;

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  const recordDecoded = useCallback(
    (raw: string, source: ScanOutcome['source']) => {
      const { parsedRef, payload } = parseCasaPayload(raw);
      const matched = parsedRef
        ? inquiries.find((i) => i.bookingRef.toUpperCase() === parsedRef) || null
        : null;
      const next: ScanOutcome = {
        raw,
        scannedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        source,
        parsedRef,
        payload,
        matchedInquiry: matched,
      };
      setOutcome(next);
      setHistory((prev) => [next, ...prev.slice(0, 7)]);
    },
    [inquiries]
  );

  // Store latest callback in ref so animation loop stays fresh without restarting camera
  const recordDecodedRef = useRef(recordDecoded);
  useEffect(() => {
    recordDecodedRef.current = recordDecoded;
  }, [recordDecoded]);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        if (code && code.data) {
          const now = Date.now();
          if (
            code.data !== lastScannedRawRef.current ||
            now - lastScanTimeRef.current > 3000
          ) {
            lastScannedRawRef.current = code.data;
            lastScanTimeRef.current = now;
            recordDecodedRef.current(code.data, 'camera');
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrame);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError('');
      setUploadError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Camera access is unavailable in this browser. Upload a QR pass image or enter the reference code instead.'
        );
        return;
      }

      stopCamera();
      setCameraStarting(true);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          await videoRef.current.play();
        }

        setCameraStarting(false);
        setCameraActive(true);
        lastScannedRawRef.current = '';
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        stopCamera();
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser settings, or upload a QR image below.'
            : 'Could not open a camera on this device. You can still upload a saved QR pass image or type the booking reference.';
        setCameraError(message);
      }
    },
    [facingMode, scanFrame, stopCamera]
  );

  const toggleFacingMode = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    if (cameraActive) {
      void startCamera(nextMode);
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError('');
    setCameraError('');

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = canvasRef.current || document.createElement('canvas');
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setUploadError('Could not process this image.');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        if (code && code.data) {
          recordDecoded(code.data, 'image');
        } else {
          setUploadError(
            'No QR code was detected in that image. Try a clearer or closer screenshot of the guest QR pass.'
          );
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setUploadError('Could not read that image file. Please select a PNG or JPG photo.');
    };
    img.src = objectUrl;
  };

  const handleManualVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualRef.trim();
    if (!cleaned) return;
    setUploadError('');
    recordDecoded(cleaned, 'manual');
  };

  const handleImportScanned = (status: InquiryStatus) => {
    if (!outcome?.parsedRef || !outcome.payload) return;
    const stayType = isValidStayType(outcome.payload.stay);
    const checkIn = outcome.payload.checkIn || new Date().toISOString().slice(0, 10);
    const checkOut =
      stayType === 'Day Tour'
        ? checkIn
        : outcome.payload.checkOut || checkIn;
    const startMs = new Date(`${checkIn}T00:00:00Z`).getTime();
    const endMs = new Date(`${checkOut}T00:00:00Z`).getTime();
    const nights =
      stayType === 'Day Tour' || Number.isNaN(startMs) || Number.isNaN(endMs)
        ? 0
        : Math.max(1, Math.round((endMs - startMs) / 86400000));

    const imported: SavedInquiry = {
      bookingRef: outcome.parsedRef,
      stayType,
      spaceName: outcome.payload.space || 'Private Resort Stay',
      checkIn,
      checkOut,
      nights,
      guests: Math.max(1, outcome.payload.guests || 1),
      guestName: outcome.payload.guest || 'Guest',
      guestEmail: '',
      guestPhone: '',
      notes: 'Imported from QR pass scan.',
      status,
      staffNotes: `Checked via QR scanner on ${new Date().toLocaleDateString()}.`,
      createdAt: new Date().toISOString(),
    };
    onImportInquiry(imported);
  };

  const sampleRefs = inquiries
    .filter((i) => i.bookingRef.startsWith('CDL-SAMPLE-'))
    .slice(0, 3);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Live Camera / Upload Viewfinder */}
        <div className="lg:col-span-6 space-y-5">
          <div className="p-2 bg-white border border-[#C9A86A]/45 rounded-lg shadow-[0_20px_46px_-28px_rgba(18,38,31,0.28)]">
            <div className="relative bg-[#0D1B16] rounded-md overflow-hidden aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                muted
                playsInline
                className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {/* Viewfinder corner brackets */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div className="relative w-52 h-52 sm:w-56 sm:h-56">
                  <span className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-[#D4BA8A] rounded-tl-sm" />
                  <span className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-[#D4BA8A] rounded-tr-sm" />
                  <span className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-[#D4BA8A] rounded-bl-sm" />
                  <span className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-[#D4BA8A] rounded-br-sm" />
                  {cameraActive && (
                    <span className="absolute inset-x-2 top-1/2 h-[2px] bg-[#E5CFA0]/85 shadow-[0_0_12px_rgba(229,207,160,0.9)] animate-pulse" />
                  )}
                </div>
              </div>

              {!cameraActive && (
                <div className="relative z-10 text-center px-8 space-y-3">
                  <div className="w-12 h-12 rounded-full border border-[#D4BA8A]/40 bg-white/8 backdrop-blur-md flex items-center justify-center mx-auto">
                    <QrCode className="w-5 h-5 text-[#E5CFA0]" />
                  </div>
                  <p className="font-display text-2xl text-[#FAF8F4]">
                    {cameraStarting ? 'Starting camera…' : 'Ready to Scan'}
                  </p>
                  <p className="text-xs text-[#C7D1CC] max-w-xs mx-auto leading-relaxed">
                    Start the camera to scan a guest&apos;s {resortName} QR pass, or upload a saved QR image.
                  </p>
                </div>
              )}

              {cameraActive && (
                <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
                  <span className="glass-panel-dark px-3 py-1.5 rounded-full text-[11px] uppercase tracking-[0.1em] text-[#F0DFB8]">
                    Scanning live
                  </span>
                  <button
                    type="button"
                    onClick={toggleFacingMode}
                    aria-label="Switch camera"
                    className="glass-btn w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Primary glass controls */}
          <div className="flex flex-wrap items-center gap-3">
            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="glass-btn-pine inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap"
              >
                <CameraOff className="w-3.5 h-3.5 text-[#D4BA8A]" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                disabled={cameraStarting}
                onClick={() => void startCamera(facingMode)}
                className="glass-btn-pine inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-[#D4BA8A]" />
                {cameraStarting ? 'Opening…' : 'Start Camera'}
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="glass-btn-light inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap"
            >
              <ImageUp className="w-3.5 h-3.5" />
              Upload QR Image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
          </div>

          {cameraError && (
            <p
              role="alert"
              className="text-xs text-[#8B2C2C] bg-[#FDF2F2] border border-[#F2D5D5] rounded-md px-4 py-3 leading-relaxed"
            >
              {cameraError}
            </p>
          )}
          {uploadError && (
            <p
              role="alert"
              className="text-xs text-[#8B2C2C] bg-[#FDF2F2] border border-[#F2D5D5] rounded-md px-4 py-3 leading-relaxed"
            >
              {uploadError}
            </p>
          )}

          {/* Manual reference lookup */}
          <form
            onSubmit={handleManualVerify}
            className="p-5 bg-[#F1F3EE] border border-[#C9A86A]/35 rounded-lg space-y-3"
          >
            <label
              htmlFor="casa-qr-manual"
              className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#43544E]"
            >
              Manual Reference Check
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#43544E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="casa-qr-manual"
                  type="text"
                  value={manualRef}
                  onChange={(e) => setManualRef(e.target.value)}
                  placeholder="Enter reference (e.g. CDL-SAMPLE-01)"
                  className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-full text-[#12261F] tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="glass-btn-pine px-5 h-10 text-xs font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap"
              >
                Verify
              </button>
            </div>

            {sampleRefs.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] text-[#4C5F57]">Quick test:</span>
                {sampleRefs.map((sample) => (
                  <button
                    key={sample.bookingRef}
                    type="button"
                    onClick={() => {
                      setManualRef(sample.bookingRef);
                      recordDecoded(sample.bookingRef, 'manual');
                    }}
                    className="glass-btn-light px-3 py-1 text-[11px] rounded-full cursor-pointer tabular-nums"
                  >
                    {sample.bookingRef}
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>

        {/* Right: Verification Result & Session History */}
        <div className="lg:col-span-6 space-y-6">
          <div className="p-2 bg-white border border-[#C9A86A]/45 rounded-lg shadow-[0_20px_46px_-28px_rgba(18,38,31,0.22)]">
            <div className="bg-[#FAF8F4] border border-[#C9A86A]/25 rounded-md p-6 sm:p-7 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#C9A86A]/30">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#9E7E47]">
                    Verification Result
                  </p>
                  <h2 className="font-display text-3xl text-[#12261F] mt-1">
                    {activeMatchedInquiry
                      ? activeMatchedInquiry.guestName
                      : outcome?.payload?.guest
                      ? outcome.payload.guest
                      : outcome
                      ? 'Scanned QR Code'
                      : 'Awaiting Scan'}
                  </h2>
                </div>
                {outcome && (
                  <button
                    type="button"
                    onClick={() => setOutcome(null)}
                    aria-label="Clear scan result"
                    className="glass-btn-light p-2 rounded-full cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {!outcome && (
                <div className="py-10 text-center space-y-2.5">
                  <Sparkles className="w-5 h-5 text-[#9E7E47] mx-auto" />
                  <p className="text-sm text-[#12261F] font-medium">
                    Point a QR pass at the camera or upload a PNG
                  </p>
                  <p className="text-xs text-[#4C5F57] max-w-sm mx-auto leading-relaxed">
                    Every QR pass generated from the booking form or the Admin Panel can be verified and checked in here.
                  </p>
                </div>
              )}

              {outcome && activeMatchedInquiry && (() => {
                const st: InquiryStatus = activeMatchedInquiry.status || 'pending';
                return (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span
                        className={`px-3 py-1 rounded-full border font-medium uppercase tracking-[0.06em] text-[11px] ${statusToneClass(st)}`}
                      >
                        {statusLabel(st)}
                      </span>
                      <span className="text-[#12261F] font-medium tabular-nums">
                        {activeMatchedInquiry.bookingRef}
                      </span>
                      <span className="text-[#4C5F57]">
                        · via {outcome.source} at {outcome.scannedAt}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs bg-[#F1F3EE] border border-[#C9A86A]/30 rounded-md p-4">
                      <div>
                        <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                          Stay Type
                        </p>
                        <p className="text-[#12261F] font-medium mt-0.5">
                          {activeMatchedInquiry.stayType}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                          Space
                        </p>
                        <p className="text-[#12261F] font-medium mt-0.5">
                          {activeMatchedInquiry.spaceName}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                          Dates
                        </p>
                        <p className="text-[#12261F] font-medium mt-0.5 tabular-nums">
                          {activeMatchedInquiry.checkIn}
                          {activeMatchedInquiry.stayType !== 'Day Tour'
                            ? ` to ${activeMatchedInquiry.checkOut}`
                            : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                          Guests
                        </p>
                        <p className="text-[#12261F] font-medium mt-0.5 tabular-nums">
                          {activeMatchedInquiry.guests} guest
                          {activeMatchedInquiry.guests === 1 ? '' : 's'}
                        </p>
                      </div>
                      {activeMatchedInquiry.guestPhone && (
                        <div>
                          <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                            Phone
                          </p>
                          <p className="text-[#12261F] font-medium mt-0.5 tabular-nums">
                            {activeMatchedInquiry.guestPhone}
                          </p>
                        </div>
                      )}
                      {activeMatchedInquiry.notes && (
                        <div className="sm:col-span-2">
                          <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                            Guest Note
                          </p>
                          <p className="text-[#12261F] mt-0.5 leading-relaxed">
                            {activeMatchedInquiry.notes}
                          </p>
                        </div>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="casa-scan-staff-note"
                        className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                      >
                        Check-in / Staff Note
                      </label>
                      <input
                        id="casa-scan-staff-note"
                        type="text"
                        value={activeMatchedInquiry.staffNotes || ''}
                        onChange={(e) =>
                          onUpdateStaffNotes(activeMatchedInquiry.bookingRef, e.target.value)
                        }
                        placeholder="e.g., Checked in at 2:05 PM, deposit verified..."
                        className="w-full h-10 px-3 text-xs bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(activeMatchedInquiry.bookingRef, 'confirmed')}
                        className={`${
                          st === 'confirmed' ? 'glass-btn-pine' : 'glass-btn-light'
                        } inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(activeMatchedInquiry.bookingRef, 'pending')}
                        className={`${
                          st === 'pending' ? 'glass-btn-pine' : 'glass-btn-light'
                        } px-4 py-2 text-[11px] font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap`}
                      >
                        Pending
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(activeMatchedInquiry.bookingRef, 'cancelled')}
                        className={`${
                          st === 'cancelled' ? 'glass-btn-pine' : 'glass-btn-light'
                        } px-4 py-2 text-[11px] font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap`}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyReply(activeMatchedInquiry)}
                        className="glass-btn-light inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap"
                      >
                        {copiedRef === activeMatchedInquiry.bookingRef ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy Reply
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onShowQrPass(activeMatchedInquiry)}
                        className="glass-btn-light inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer whitespace-nowrap"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        QR Pass
                      </button>
                    </div>
                  </div>
                );
              })()}

              {outcome && !activeMatchedInquiry && outcome.payload && outcome.parsedRef && (
                <div className="space-y-4">
                  <p className="text-xs text-[#7A5B22] bg-[#F7EFE0] border border-[#E0CFA8] rounded-md px-3.5 py-2.5 leading-relaxed">
                    Valid {resortName} QR pass detected, but <strong>{outcome.parsedRef}</strong> is not yet saved in this browser&apos;s inquiry list.
                  </p>
                  <div className="grid grid-cols-2 gap-3 text-xs bg-[#F1F3EE] border border-[#C9A86A]/30 rounded-md p-4">
                    <div>
                      <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                        Reference
                      </p>
                      <p className="text-[#12261F] font-medium mt-0.5 tabular-nums">
                        {outcome.parsedRef}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                        Stay Type
                      </p>
                      <p className="text-[#12261F] font-medium mt-0.5">
                        {outcome.payload.stay || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                        Space
                      </p>
                      <p className="text-[#12261F] font-medium mt-0.5">
                        {outcome.payload.space || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                        Guests
                      </p>
                      <p className="text-[#12261F] font-medium mt-0.5 tabular-nums">
                        {outcome.payload.guests ?? '—'}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-[#4C5F57] uppercase tracking-[0.08em] text-[10px]">
                        Dates
                      </p>
                      <p className="text-[#12261F] font-medium mt-0.5 tabular-nums">
                        {outcome.payload.checkIn || '—'}
                        {outcome.payload.checkOut && outcome.payload.checkOut !== outcome.payload.checkIn
                          ? ` to ${outcome.payload.checkOut}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleImportScanned('confirmed')}
                      className="glass-btn-pine inline-flex items-center gap-1.5 px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#D4BA8A]" />
                      Save &amp; Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => handleImportScanned('pending')}
                      className="glass-btn-light px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.08em] rounded-full cursor-pointer"
                    >
                      Save as Pending
                    </button>
                  </div>
                </div>
              )}

              {outcome && !activeMatchedInquiry && !outcome.payload && (
                <div className="space-y-3">
                  <p className="text-xs text-[#8B2C2C] bg-[#FDF2F2] border border-[#F2D5D5] rounded-md px-3.5 py-2.5">
                    No matching reservation found for <strong>{outcome.parsedRef || outcome.raw}</strong>.
                  </p>
                  <pre className="p-3 bg-[#F1F3EE] border border-[#C9A86A]/30 rounded-md text-xs text-[#12261F] whitespace-pre-wrap break-all font-sans">
                    {outcome.raw}
                  </pre>
                </div>
              )}
            </div>
          </div>

          {/* Session scan history */}
          {history.length > 0 && (
            <div className="bg-[#F1F3EE] border border-[#C9A86A]/35 rounded-lg p-5 space-y-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#12261F]">
                Recent Scans
              </p>
              <div className="space-y-2">
                {history.map((item, idx) => (
                  <button
                    key={`${item.raw}-${idx}`}
                    type="button"
                    onClick={() => setOutcome(item)}
                    className="w-full text-left flex items-center justify-between gap-3 py-2 px-3 rounded-md bg-white/75 hover:bg-white border border-[#C9A86A]/25 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#12261F] truncate tabular-nums">
                        {item.parsedRef || item.raw}
                        {item.payload?.guest ? ` · ${item.payload.guest}` : ''}
                      </p>
                      <p className="text-[11px] text-[#4C5F57] capitalize">
                        {item.source} · {item.scannedAt}
                      </p>
                    </div>
                    <span className="text-[10px] uppercase tracking-[0.08em] text-[#9E7E47] shrink-0">
                      View
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
