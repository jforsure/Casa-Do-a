import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  decodeQrFromImageFile,
  generateCheckInQrDataUrl,
  parseQrBookingRef,
} from '../utils/qrCheckIn';
import type { BookingCheckInStatus } from '../data/resortData';

export interface QrBookingSummary {
  bookingRef: string;
  roomId: string;
  roomName: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  roomsCount: number;
  arrivalTime: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  receiptStatus: string;
  checkInStatus?: BookingCheckInStatus;
  checkedInAt?: string;
}

export function QrPassCard({
  bookingRef,
  roomId,
  roomName,
  guestName,
  checkIn,
  checkOut,
}: {
  bookingRef: string;
  roomId: string;
  roomName: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    void generateCheckInQrDataUrl({ bookingRef, roomId, checkIn })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [bookingRef, roomId, checkIn]);

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `PearlOfMorong-QR-${bookingRef}.png`;
    link.click();
  };

  return (
    <div className="bg-[#FAF9F5] border border-[#C59B38]/60 rounded-xl p-5 flex flex-col sm:flex-row items-center gap-5">
      <div className="w-40 h-40 rounded-xl bg-white border border-[#DFD8C5] p-2 flex items-center justify-center shrink-0">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Check-in QR pass for ${bookingRef}`}
            className="w-full h-full object-contain"
          />
        ) : (
          <QrCode className="w-10 h-10 text-[#081B33]/40" />
        )}
      </div>

      <div className="flex-1 space-y-2 text-center sm:text-left">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E6D20]">
          Official QR Check-In Pass
        </p>
        <h4 className="text-base font-semibold text-[#081B33]">
          {guestName} · <span className="font-mono tabular-nums">{bookingRef}</span>
        </h4>
        <p className="text-xs text-[#42546B] leading-relaxed">
          Present this QR pass at the Secured Guest Parking Main Entrance desk on{' '}
          <span className="font-mono tabular-nums font-medium text-[#081B33]">{checkIn}</span> (until{' '}
          <span className="font-mono tabular-nums">{checkOut}</span>) for instant arrival check-in to{' '}
          <strong className="text-[#081B33]">{roomName}</strong>.
        </p>
        <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download QR PNG</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Pass</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function QrPassModal({
  booking,
  onClose,
}: {
  booking: QrBookingSummary;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-pass-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061426]/65 backdrop-blur-md"
    >
      <div className="w-full max-w-lg bg-white border border-[#C59B38]/70 rounded-2xl overflow-hidden shadow-[0_24px_60px_-16px_rgba(6,20,38,0.6)]">
        <div className="bg-[#081B33] px-6 py-4 border-b-2 border-[#C59B38] flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#E4C572]">
              Guest Arrival Pass
            </p>
            <h3 id="qr-pass-modal-title" className="text-base font-semibold text-white">
              QR Code · {booking.bookingRef}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR pass dialog"
            className="p-1.5 rounded-lg text-[#B8C7DE] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          <QrPassCard
            bookingRef={booking.bookingRef}
            roomId={booking.roomId}
            roomName={booking.roomName}
            guestName={booking.guestName}
            checkIn={booking.checkIn}
            checkOut={booking.checkOut}
          />
        </div>
      </div>
    </div>
  );
}

export function QrCheckInScannerModal({
  bookings,
  onClose,
  onRecordArrival,
}: {
  bookings: QrBookingSummary[];
  onClose: () => void;
  onRecordArrival: (bookingRef: string, markRoomOccupied: boolean) => Promise<boolean>;
}) {
  const [scanInput, setScanInput] = useState('');
  const [matchedRef, setMatchedRef] = useState('');
  const [markRoomOccupied, setMarkRoomOccupied] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [permissionBlocked, setPermissionBlocked] = useState(false);
  const [scanError, setScanError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [successNote, setSuccessNote] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      stopCamera();
    };
  }, [onClose, stopCamera]);

  const handleResolveText = useCallback(
    (raw: string) => {
      setScanError('');
      setSuccessNote('');
      const parsedRef = parseQrBookingRef(raw);
      if (!parsedRef) {
        setScanError('Could not detect a valid Pearl of Morong booking code.');
        return;
      }
      setScanInput(parsedRef);
      const found = bookings.find((b) => b.bookingRef.toUpperCase() === parsedRef);
      if (!found) {
        setMatchedRef('');
        setScanError(`No reservation found matching "${parsedRef}".`);
        return;
      }
      setMatchedRef(found.bookingRef);
    },
    [bookings]
  );

  // Attach MediaStream AFTER <video> element mounts and run jsQR scan loop
  useEffect(() => {
    if (!cameraActive || !streamRef.current) return;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = streamRef.current;
    video.setAttribute('playsinline', 'true');
    void video.play().catch(() => {});

    let cancelled = false;
    const tick = () => {
      if (cancelled || !streamRef.current) return;
      const v = videoRef.current;
      const canvas = canvasRef.current;
      if (v && canvas && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imgData.data, imgData.width, imgData.height);
          if (code && code.data) {
            stopCamera();
            handleResolveText(code.data);
            return;
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [cameraActive, handleResolveText, stopCamera]);

  const startCamera = async (overrideDeviceId?: string) => {
    setScanError('');
    setSuccessNote('');
    setPermissionBlocked(false);

    if (!window.isSecureContext) {
      setScanError(
        'Camera scanning requires HTTPS. Open the site over https:// or scan a QR image below.'
      );
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanError(
        'Camera API is unavailable in this browser. Upload a QR screenshot or type the Booking Ref below.'
      );
      return;
    }

    stopCamera();
    setCameraBusy(true);

    try {
      if (navigator.permissions?.query) {
        try {
          const perm = await navigator.permissions.query({
            name: 'camera' as PermissionName,
          });
          if (perm.state === 'denied') {
            setPermissionBlocked(true);
            setScanError(
              'Camera access is currently blocked in your browser site settings. Allow Camera permission for this site, or upload the QR image below.'
            );
            setCameraBusy(false);
            return;
          }
        } catch {
          // Permissions API camera query unsupported in Safari/Firefox; proceed directly to getUserMedia
        }
      }

      const targetDevice = overrideDeviceId ?? selectedDeviceId;
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: targetDevice
            ? { deviceId: { exact: targetDevice } }
            : {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
          audio: false,
        });
      } catch (firstErr) {
        const firstName = (firstErr as DOMException)?.name || '';
        if (firstName === 'NotAllowedError' || firstName === 'SecurityError') {
          throw firstErr;
        }
        // Fallback to any available video device if ideal/facingMode constraints fail
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      if (navigator.mediaDevices.enumerateDevices) {
        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          if (!mountedRef.current) return;
          const cams = allDevices.filter((d) => d.kind === 'videoinput');
          setVideoDevices(cams);
          const activeTrackId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
          if (activeTrackId) setSelectedDeviceId(activeTrackId);
        } catch {
          // Ignore enumeration error
        }
      }

      if (!mountedRef.current) return;
      setCameraActive(true);
    } catch (err) {
      if (!mountedRef.current) return;
      stopCamera();
      const errName = (err as DOMException)?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setPermissionBlocked(true);
        const insideIframe = window.self !== window.top;
        setScanError(
          insideIframe
            ? 'Camera permission was blocked inside the preview frame or browser settings. Allow Camera for this site or open in a full browser tab, or upload a QR screenshot.'
            : 'Camera permission was denied. Tap the lock/camera icon in your address bar to allow camera access, then tap Retry Camera.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setScanError(
          'No camera was detected on this device. Upload a QR screenshot or type the Booking Ref below.'
        );
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setScanError(
          'Your camera is already in use by another app or tab. Close the other camera app and tap Retry Camera.'
        );
      } else {
        setScanError(
          'Unable to start camera. Allow camera permission in browser settings, upload a QR screenshot, or enter the Booking Ref manually.'
        );
      }
    } finally {
      if (mountedRef.current) {
        setCameraBusy(false);
      }
    }
  };

  const handleImageUpload = async (file: File) => {
    setScanError('');
    setSuccessNote('');
    try {
      const decoded = await decodeQrFromImageFile(file);
      handleResolveText(decoded);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to read QR code from image.');
    }
  };

  const matchedBooking = bookings.find((b) => b.bookingRef === matchedRef) || null;

  const handleCheckInSubmit = async () => {
    if (!matchedBooking) return;
    setProcessing(true);
    setScanError('');
    const ok = await onRecordArrival(matchedBooking.bookingRef, markRoomOccupied);
    setProcessing(false);
    if (ok) {
      setSuccessNote(
        `Arrival recorded for ${matchedBooking.guestName} (${matchedBooking.bookingRef}).`
      );
    }
  };

  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061426]/65 backdrop-blur-md"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#FAF9F5] border border-[#C59B38]/70 rounded-2xl shadow-[0_24px_60px_-16px_rgba(6,20,38,0.6)]">
        <div className="bg-[#081B33] px-6 py-4 border-b-2 border-[#C59B38] flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#E4C572]">
              Receptionist Check-In Desk
            </p>
            <h3 id="qr-scanner-modal-title" className="text-lg font-semibold text-white">
              QR Code Check-In Scanner
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close QR scanner"
            className="p-1.5 rounded-lg text-[#B8C7DE] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Scan Actions Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            {!cameraActive ? (
              <button
                type="button"
                disabled={cameraBusy}
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-60"
              >
                {permissionBlocked ? (
                  <RefreshCw className="w-4 h-4" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>
                  {cameraBusy
                    ? 'Requesting Camera...'
                    : permissionBlocked
                    ? 'Retry Camera Permission'
                    : 'Start Camera Scanner'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Stop Camera</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Scan QR Image File</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImageUpload(file);
                e.target.value = '';
              }}
            />

            {cameraActive && videoDevices.length > 1 && (
              <select
                aria-label="Select camera"
                value={selectedDeviceId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedDeviceId(id);
                  void startCamera(id);
                }}
                className="px-2.5 py-2 text-xs bg-white border border-[#DFD8C5] rounded-lg text-[#081B33]"
              >
                {videoDevices.map((cam, idx) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>

          {cameraActive && (
            <div className="relative rounded-xl overflow-hidden border border-[#C59B38] bg-[#061426]">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="w-full max-h-64 object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />
              <div className="px-3 py-2 bg-[#081B33]/90 text-[11px] text-[#E4C572] text-center">
                Point camera at the guest QR pass — it will retrieve booking details automatically.
              </div>
            </div>
          )}

          {/* Manual / Paste Booking Ref Lookup */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleResolveText(scanInput);
                  }
                }}
                placeholder="Enter or paste Booking Ref (e.g., POM-2026-AB12CD)"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-[#DFD8C5] rounded-lg font-mono text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
              />
            </div>
            <button
              type="button"
              onClick={() => handleResolveText(scanInput)}
              className="px-4 py-2 text-xs font-semibold rounded-lg btn-glass-dark cursor-pointer whitespace-nowrap"
            >
              Retrieve Booking
            </button>
          </div>

          {scanError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 space-y-2 text-xs text-red-800">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{scanError}</span>
              </div>
              {permissionBlocked && inIframe && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline text-[#081B33]"
                >
                  <span>Open Portal in Full Browser Tab for Camera</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {successNote && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successNote}</span>
            </div>
          )}

          {matchedBooking && (
            <div className="bg-white border border-[#DFD8C5] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#EFEAD9]">
                <div>
                  <p className="text-xs font-mono tabular-nums font-semibold text-[#8E6D20]">
                    {matchedBooking.bookingRef} · {matchedBooking.status.toUpperCase()}
                  </p>
                  <h4 className="text-lg font-semibold text-[#081B33] mt-0.5">
                    {matchedBooking.guestName}
                  </h4>
                  <p className="text-xs text-[#42546B]">
                    {matchedBooking.guestEmail} · {matchedBooking.guestPhone}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border ${
                    matchedBooking.checkInStatus === 'checked-in'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {matchedBooking.checkInStatus === 'checked-in'
                    ? 'Already Checked In'
                    : 'Awaiting Arrival'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-[#64748B]">Room Wing</p>
                  <p className="font-semibold text-[#081B33]">
                    {matchedBooking.roomName} × {matchedBooking.roomsCount}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Stay Dates</p>
                  <p className="font-mono tabular-nums font-medium text-[#081B33]">
                    {matchedBooking.checkIn} → {matchedBooking.checkOut} ({matchedBooking.nights}n)
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Party Size</p>
                  <p className="text-[#081B33]">
                    {matchedBooking.adults} Adult(s), {matchedBooking.children} Child(ren)
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Deposit Receipt</p>
                  <p className="capitalize text-[#081B33] font-medium">
                    {matchedBooking.receiptStatus || 'pending'}
                  </p>
                </div>
              </div>

              {matchedBooking.status === 'cancelled' ? (
                <p className="text-xs text-red-700 font-medium">
                  This reservation was cancelled and cannot be checked in.
                </p>
              ) : (
                <div className="pt-3 border-t border-[#EFEAD9] space-y-3">
                  <label className="flex items-center gap-2 text-xs text-[#081B33] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markRoomOccupied}
                      onChange={(e) => setMarkRoomOccupied(e.target.checked)}
                      className="h-4 w-4 accent-[#081B33]"
                    />
                    <span>Update room wing units / mark occupied upon arrival check-in</span>
                  </label>

                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => void handleCheckInSubmit()}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {processing
                        ? 'Recording Arrival...'
                        : matchedBooking.checkInStatus === 'checked-in'
                        ? 'Re-Confirm Arrival Check-In'
                        : 'Record Guest Arrival & Check In'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
