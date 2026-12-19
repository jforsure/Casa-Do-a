import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CreditCard,
  FileEdit,
  Mail,
  Printer,
  QrCode,
  Receipt,
  Smartphone,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  OFFICIAL_LOGO_URL,
  ROOM_STATUS_META,
  type BookingRecord,
  type LivePearlPlaceData,
  type LivePlacePhotoAttribution,
  type PaymentMethod,
  type PhotoSlot,
  type ResortSettings,
  type RoomOperationalStatus,
  type RoomType,
} from '../data/resortData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { compressImageToDataUrl } from '../utils/imageCompressor';
import {
  submitBookingToServer,
  submitGuestChangeOrCancelRequest,
  type GuestRequestType,
} from '../utils/mailSender';
import { ResilientPhoto } from './ResilientPhoto';
import { Reveal } from './MotionPrimitives';
import { ResortFloorplan } from './ResortFloorplan';
import { QrPassCard } from './QrCheckInPanel';

type BookingStep = 1 | 2 | 3 | 4;

interface BookingSectionProps {
  rooms: RoomType[];
  selectedRoomId: string;
  onSelectRoom: (roomId: string) => void;
  checkIn: string;
  checkOut: string;
  onDatesChange: (checkIn: string, checkOut: string) => void;
  adults: number;
  children: number;
  onGuestsChange: (adults: number, children: number) => void;
  photoSlots: PhotoSlot[];
  resortSettings: ResortSettings;
  currentUserUid: string;
  livePlace: LivePearlPlaceData | null;
  mapsAvailable: boolean;
  navigationTrigger?: { key: number; targetStep?: BookingStep } | null;
}

const PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  label: string;
  subtitle: string;
  instruction: string;
}> = [
  {
    id: 'gcash',
    label: 'GCash Reservation Deposit Only',
    subtitle: 'Send a partial reservation deposit only — remaining balance is paid at the counter',
    instruction:
      'Deposit-Only Policy: Send only your reservation deposit via GCash (full online payment is not accepted). Your remaining stay balance must be settled in person at the Main Entrance reception counter upon check-in.',
  },
  {
    id: 'bank-transfer',
    label: 'Bank Transfer Deposit Only (BDO / BPI)',
    subtitle: 'Transfer a partial reservation deposit only — remaining balance is paid at the counter',
    instruction:
      'Deposit-Only Policy: Transfer only your reservation deposit via BDO / BPI (full online payment is not accepted). Your remaining stay balance must be settled in person at the Main Entrance reception counter upon check-in.',
  },
  {
    id: 'pay-on-arrival',
    label: 'Pay at the Counter Upon Arrival (Pencil Booking)',
    subtitle: 'Counts as a tentative Pencil Booking — pay directly at the Main Entrance counter',
    instruction:
      'Selecting Pay at the Counter logs your reservation as a tentative Pencil Booking. No online transfer is made now; guests with verified reservation deposits receive priority if dates reach full occupancy.',
  },
];

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return getLocalTodayYmd();
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function generateBookingRef(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `POM-${new Date().getFullYear()}-${suffix}`;
}

function computeNights(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 0;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

export function BookingSection({
  rooms,
  selectedRoomId,
  onSelectRoom,
  checkIn,
  checkOut,
  onDatesChange,
  adults,
  children,
  onGuestsChange,
  photoSlots,
  resortSettings,
  currentUserUid,
  livePlace,
  mapsAvailable,
  navigationTrigger,
}: BookingSectionProps) {
  const sectionTopRef = useRef<HTMLElement>(null);
  const todayYmd = useMemo(() => getLocalTodayYmd(), []);

  const [currentStep, setCurrentStep] = useState<BookingStep>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<BookingStep>(1);

  const [roomsCount, setRoomsCount] = useState(1);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [arrivalTime, setArrivalTime] = useState('2:00 PM - 4:00 PM');
  const [specialRequests, setSpecialRequests] = useState('');

  // Step 4: Payment & Receipt state
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('gcash');
  const [payerAccountName, setPayerAccountName] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [amountNote, setAmountNote] = useState('');
  const [receiptImageUrl, setReceiptImageUrl] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const receiptFileInputRef = useRef<HTMLInputElement>(null);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [showPencilNoticeModal, setShowPencilNoticeModal] = useState(false);

  // Guest Self-Service: Manage Booking / QR Pass / Request Change or Cancellation
  const [showGuestManagePanel, setShowGuestManagePanel] = useState(false);
  const [manageMode, setManageMode] = useState<'request' | 'qr'>('request');
  const [manageRef, setManageRef] = useState('');
  const [manageEmail, setManageEmail] = useState('');
  const [manageName, setManageName] = useState('');
  const [manageRoomId, setManageRoomId] = useState(rooms[0]?.id || 'front-building-rooms');
  const [manageCheckIn, setManageCheckIn] = useState(checkIn || getLocalTodayYmd());
  const [manageCheckOut, setManageCheckOut] = useState(checkOut || addDaysYmd(getLocalTodayYmd(), 1));
  const [manageRequestType, setManageRequestType] =
    useState<GuestRequestType>('booking_modified');
  const [manageNotes, setManageNotes] = useState('');
  const [managePayRef, setManagePayRef] = useState('');
  const [manageAmountNote, setManageAmountNote] = useState('');
  const [manageReceiptUrl, setManageReceiptUrl] = useState('');
  const [manageUploading, setManageUploading] = useState(false);
  const [manageSubmitting, setManageSubmitting] = useState(false);
  const [manageFeedback, setManageFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [generatedQrPass, setGeneratedQrPass] = useState<{
    bookingRef: string;
    roomId: string;
    roomName: string;
    guestName: string;
    checkIn: string;
    checkOut: string;
  } | null>(null);
  const manageReceiptInputRef = useRef<HTMLInputElement>(null);

  const handleSelectPaymentMethod = (method: PaymentMethod) => {
    setPaymentMethod(method);
    if (method === 'pay-on-arrival') {
      setShowPencilNoticeModal(true);
    }
  };

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<{
    record: BookingRecord;
    mailMessage: string;
    paymentLabel: string;
    paymentReference: string;
    hasReceiptImage: boolean;
  } | null>(null);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || rooms[0],
    [rooms, selectedRoomId]
  );

  useEffect(() => {
    if (!navigationTrigger) return;
    setConfirmedBooking(null);
    setFormError('');
    const target = navigationTrigger.targetStep || 1;
    setCurrentStep(target);
    setMaxUnlockedStep((prev) => (target > prev ? target : prev));
  }, [navigationTrigger]);

  useEffect(() => {
    const maxUnits = Math.max(1, selectedRoom?.availableUnits || 1);
    if (roomsCount > maxUnits) {
      setRoomsCount(maxUnits);
    }
  }, [selectedRoom?.availableUnits, roomsCount]);

  useEffect(() => {
    if (!showPencilNoticeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPencilNoticeModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPencilNoticeModal]);

  const roomPhotoSlot = useMemo(() => {
    const found = photoSlots.find((s) => s.slotKey === selectedRoom?.slotKey) || photoSlots[0];
    if (selectedRoom?.imageUrl) {
      return {
        imageUrl: selectedRoom.imageUrl,
        fallbackUrl: selectedRoom.fallbackUrl || found?.fallbackUrl || '',
        title: selectedRoom.name,
        attribution: null as LivePlacePhotoAttribution | null,
      };
    }

    const idx = Math.max(0, rooms.findIndex((r) => r.id === selectedRoom?.id));
    const livePhoto = livePlace?.photos?.[idx];
    return {
      imageUrl: found?.imageUrl || livePhoto?.uri || '',
      fallbackUrl: found?.fallbackUrl || '',
      title: selectedRoom?.name || 'Pearl of Morong Room',
      attribution: null as LivePlacePhotoAttribution | null,
    };
  }, [livePlace, photoSlots, rooms, selectedRoom]);

  const selectedOpStatus: RoomOperationalStatus =
    selectedRoom?.operationalStatus ||
    (selectedRoom?.isAvailable && (selectedRoom?.availableUnits || 0) > 0
      ? 'available'
      : 'occupied');
  const isSelectedRoomBookable = Boolean(
    selectedRoom &&
      selectedRoom.isAvailable &&
      selectedRoom.availableUnits > 0 &&
      selectedOpStatus !== 'occupied' &&
      selectedOpStatus !== 'cleaning' &&
      selectedOpStatus !== 'maintenance'
  );

  const nights = useMemo(() => computeNights(checkIn, checkOut), [checkIn, checkOut]);

  const scrollToStepTop = () => {
    sectionTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goToStep = (next: BookingStep) => {
    setFormError('');
    setCurrentStep(next);
    setMaxUnlockedStep((prev) => (next > prev ? next : prev));
    scrollToStepTop();
  };

  const handleContinueFromFloorplan = () => {
    if (!selectedRoom || !isSelectedRoomBookable) {
      setFormError('Please select an available room wing on the floorplan to continue.');
      return;
    }
    goToStep(2);
  };

  const handleContinueFromDates = () => {
    setFormError('');
    if (!selectedRoom || !isSelectedRoomBookable) {
      setFormError('Please choose an available room wing.');
      return;
    }
    if (roomsCount > selectedRoom.availableUnits) {
      setFormError(
        `Only ${selectedRoom.availableUnits} room(s) remain available in ${selectedRoom.name}.`
      );
      return;
    }
    if (!checkIn || checkIn < todayYmd) {
      setFormError('Check-in date cannot be in the past.');
      return;
    }
    if (nights < 1 || nights > 60) {
      setFormError('Check-out must be between 1 and 60 nights after check-in.');
      return;
    }
    goToStep(3);
  };

  const handleContinueFromGuestDetails = () => {
    setFormError('');
    if (guestName.trim().length < 2) {
      setFormError('Please enter the primary guest full name.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(guestEmail.trim())) {
      setFormError('Please enter a valid email address for reservation confirmation.');
      return;
    }
    if (guestPhone.trim().length < 6) {
      setFormError('Please enter an active mobile or WhatsApp number.');
      return;
    }
    if (!payerAccountName.trim()) {
      setPayerAccountName(guestName.trim());
    }
    goToStep(4);
  };

  const handleReceiptFileUpload = async (file: File) => {
    setFormError('');
    setUploadingReceipt(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      if (compressed.length > 340000) {
        setFormError('Receipt image is too large even after optimization. Please choose a smaller screenshot.');
        return;
      }
      setReceiptImageUrl(compressed);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to process receipt image.'
      );
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSubmitReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!selectedRoom || !isSelectedRoomBookable) {
      setFormError('The selected room wing is currently booked. Return to Step 1 to select another wing.');
      return;
    }
    if (!checkIn || checkIn < todayYmd) {
      setFormError('Check-in date cannot be in the past. Please adjust your dates in Step 2.');
      return;
    }
    if (nights < 1 || nights > 60) {
      setFormError('Check-out must be between 1 and 60 nights after check-in.');
      return;
    }
    if (!agreedTerms) {
      setFormError('Please confirm your reservation & payment notice acknowledgment before submitting.');
      return;
    }

    const chosenPayment =
      PAYMENT_OPTIONS.find((p) => p.id === paymentMethod) || PAYMENT_OPTIONS[0];
    const isPayAtCounter = paymentMethod === 'pay-on-arrival';
    const cleanPayer = isPayAtCounter
      ? guestName.trim().slice(0, 120)
      : (payerAccountName.trim() || guestName.trim()).slice(0, 120);
    const cleanRef = isPayAtCounter ? '' : paymentReference.trim().slice(0, 80);
    const cleanAmount = isPayAtCounter
      ? 'Pay at Counter (Pencil Booking)'
      : amountNote.trim().slice(0, 80);

    if (
      !isPayAtCounter &&
      /\b(full\s*payment|paid\s*in\s*full|in\s*full|full\s*amount|100\s*%)\b/i.test(cleanAmount)
    ) {
      setFormError(
        'Online transfers are for Reservation Deposits only (full payment is not allowed online). Remaining balance is paid at the resort counter.'
      );
      return;
    }

    const paymentTag = `[Payment: ${chosenPayment.label}${
      cleanPayer ? ` · Payer: ${cleanPayer}` : ''
    }${cleanRef ? ` · Ref: ${cleanRef}` : ''}${
      cleanAmount ? ` · Note: ${cleanAmount}` : ''
    }]`;

    const combinedRequests = [specialRequests.trim(), paymentTag]
      .filter(Boolean)
      .join(' ')
      .slice(0, 600);

    const bookingRef = generateBookingRef();
    const submittedIso = new Date().toISOString();

    const baseRecord: BookingRecord = {
      bookingRef,
      roomId: selectedRoom.id,
      roomName: selectedRoom.name,
      checkIn,
      checkOut,
      nights,
      adults,
      children,
      roomsCount,
      addons: [],
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim(),
      guestPhone: guestPhone.trim(),
      arrivalTime,
      specialRequests: combinedRequests,
      nightlyRate: 0,
      addonsTotal: 0,
      taxAmount: 0,
      totalAmount: 0,
      depositAmount: 0,
      status: 'pending',
      mailStatus: 'not_configured',
      userId: currentUserUid || '',
      paymentMethod,
      payerAccountName: cleanPayer,
      paymentReference: cleanRef,
      receiptStatus: 'pending',
    };

    setSubmitting(true);
    try {
      const mailResult = await submitBookingToServer({
        bookingRef,
        roomId: selectedRoom.id,
        roomName: selectedRoom.name,
        checkIn,
        checkOut,
        nights,
        adults,
        children,
        roomsCount,
        addons: [],
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        guestPhone: guestPhone.trim(),
        arrivalTime,
        specialRequests: combinedRequests,
        paymentMethod,
        paymentLabel: chosenPayment.label,
        payerAccountName: cleanPayer,
        paymentReference: cleanRef,
        amountNote: cleanAmount,
        receiptImageUrl: isPayAtCounter ? '' : receiptImageUrl,
        scriptUrl: resortSettings.googleScriptUrl,
        resortEmail: resortSettings.resortEmail,
      });

      if (!mailResult.ok) {
        setFormError(mailResult.message);
        return;
      }

      const firestoreBookingPayload = {
        bookingRef,
        roomId: selectedRoom.id.slice(0, 64),
        roomName: selectedRoom.name.slice(0, 100),
        checkIn,
        checkOut,
        nights,
        adults: Math.floor(adults),
        children: Math.floor(children),
        roomsCount: Math.floor(roomsCount),
        addons: [],
        guestName: guestName.trim().slice(0, 120),
        guestEmail: guestEmail.trim().slice(0, 120),
        guestPhone: guestPhone.trim().slice(0, 40),
        arrivalTime: arrivalTime.slice(0, 40),
        specialRequests: combinedRequests.slice(0, 600),
        nightlyRate: 0,
        addonsTotal: 0,
        taxAmount: 0,
        totalAmount: 0,
        depositAmount: 0,
        status: 'pending' as const,
        mailStatus: mailResult.status,
        userId: currentUserUid || '',
        paymentMethod,
        payerAccountName: cleanPayer,
        paymentReference: cleanRef,
        receiptStatus: 'pending' as const,
        checkInStatus: 'awaiting' as const,
        checkedInAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const firestoreReceiptPayload = {
        bookingRef,
        roomName: selectedRoom.name,
        checkIn,
        checkOut,
        paymentMethod,
        paymentLabel: chosenPayment.label.slice(0, 80),
        payerAccountName: cleanPayer,
        paymentReference: cleanRef,
        amountNote: cleanAmount,
        receiptImageUrl: isPayAtCounter ? '' : receiptImageUrl,
        verificationStatus: 'pending' as const,
        adminNotes: '',
        submittedAt: submittedIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'bookings', bookingRef), firestoreBookingPayload);
        batch.set(doc(db, 'payment_receipts', bookingRef), firestoreReceiptPayload);
        await batch.commit();
      } catch (fsError) {
        try {
          handleFirestoreError(fsError, OperationType.WRITE, `bookings/${bookingRef}`);
        } catch (loggedErr) {
          // Booking and receipt are already saved on the server; do not block guest confirmation.
          console.warn('Firestore mirror write failed:', loggedErr);
        }
      }

      setConfirmedBooking({
        record: { ...baseRecord, mailStatus: mailResult.status },
        mailMessage: mailResult.message,
        paymentLabel: chosenPayment.label,
        paymentReference: cleanRef,
        hasReceiptImage: Boolean(!isPayAtCounter && receiptImageUrl),
      });
      scrollToStepTop();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your reservation request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetWizard = () => {
    setConfirmedBooking(null);
    setCurrentStep(1);
    setMaxUnlockedStep(1);
    setRoomsCount(1);
    setSpecialRequests('');
    setPaymentMethod('gcash');
    setPayerAccountName('');
    setReceiptImageUrl('');
    setAmountNote('');
    setPaymentReference('');
    setAgreedTerms(false);
    setFormError('');
    scrollToStepTop();
  };

  if (confirmedBooking) {
    const { record, mailMessage, paymentLabel, paymentReference: savedRef } = confirmedBooking;
    return (
      <section ref={sectionTopRef} id="booking" className="py-24 px-6 bg-[#FAF9F5] border-t border-[#DFD8C5]">
        <div className="max-w-[900px] mx-auto">
          <div className="border border-[#DFD8C5] rounded-xl p-8 sm:p-10 bg-white">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#E8E2D4]">
              <div className="flex items-center gap-4">
                <img
                  src={OFFICIAL_LOGO_URL}
                  alt="Pearl of Morong Official Seal"
                  className="w-14 h-14 object-contain mix-blend-multiply shrink-0"
                />
                <div>
                  <p className="text-xs font-medium tracking-wider uppercase text-[#8E6D20]">
                    Reservation Request Complete
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-semibold text-[#081B33] mt-0.5">
                    Thank you, {record.guestName}
                  </h2>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-xs text-[#64748B]">Booking Reference</p>
                <p className="font-mono-num text-xl font-semibold text-[#081B33]">
                  {record.bookingRef}
                </p>
              </div>
            </div>

            <div className="mt-6 p-4 rounded-lg bg-[#FAF9F5] border border-[#DFD8C5] flex items-start gap-3">
              <Mail className="w-5 h-5 text-[#081B33] shrink-0 mt-0.5" />
              <div className="text-sm text-[#081B33]">
                <p className="font-medium text-[#081B33]">
                  {record.mailStatus === 'sent'
                    ? 'Email Confirmation Dispatched via Google Apps Script'
                    : 'Saved to Pearl of Morong Reservations Queue'}
                </p>
                <p className="text-[#42546B] mt-0.5">{mailMessage}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
              <div className="bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg p-5 space-y-3 text-sm">
                <h3 className="font-semibold text-[#081B33]">Stay Itinerary</h3>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Room Wing</span>
                  <span className="font-medium text-[#081B33] text-right">
                    {record.roomName} × {record.roomsCount}
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Check-in</span>
                  <span className="font-mono-num text-[#081B33]">
                    {record.checkIn} ({resortSettings.checkInTime})
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Check-out</span>
                  <span className="font-mono-num text-[#081B33]">
                    {record.checkOut} ({resortSettings.checkOutTime})
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Duration</span>
                  <span className="font-mono-num text-[#081B33]">
                    {record.nights} Night{record.nights > 1 ? 's' : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Party</span>
                  <span className="text-[#081B33]">
                    {record.adults} Adult(s), {record.children} Child(ren)
                  </span>
                </div>
              </div>

              <div className="bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg p-5 space-y-3 text-sm">
                <h3 className="font-semibold text-[#081B33]">Guest &amp; Payment Arrangement</h3>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Email</span>
                  <span className="text-[#081B33] text-right">{record.guestEmail}</span>
                </div>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Contact Number</span>
                  <span className="text-[#081B33] text-right">{record.guestPhone}</span>
                </div>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Payment Arrangement</span>
                  <span className="text-[#081B33] font-medium text-right">{paymentLabel}</span>
                </div>
                <div className="flex justify-between gap-4 text-[#42546B]">
                  <span>Remaining Balance</span>
                  <span className="text-[#081B33] font-medium text-right">
                    Paid at Resort Counter upon Check-In
                  </span>
                </div>
                {savedRef && (
                  <div className="flex justify-between gap-4 text-[#42546B]">
                    <span>Deposit Reference</span>
                    <span className="font-mono-num text-[#081B33] text-right">{savedRef}</span>
                  </div>
                )}
                <p className="text-xs text-[#64748B] pt-2 border-t border-[#E8E2D4] leading-relaxed">
                  Online transfers accept reservation deposits only (not full payment). Remaining balance is settled in person at our Main Entrance counter.
                </p>
              </div>
            </div>

            <div className="mt-6">
              <QrPassCard
                bookingRef={record.bookingRef}
                roomId={record.roomId}
                roomName={record.roomName}
                guestName={record.guestName}
                checkIn={record.checkIn}
                checkOut={record.checkOut}
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg btn-glass-pearl cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Summary
              </button>
              <button
                type="button"
                onClick={resetWizard}
                className="px-5 py-2.5 text-sm font-semibold rounded-lg btn-glass-gold cursor-pointer"
              >
                Start Another Reservation
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const steps: Array<{ num: BookingStep; title: string; subtitle: string }> = [
    { num: 1, title: '01. Floorplan', subtitle: 'Select room wing' },
    { num: 2, title: '02. Dates & Guests', subtitle: 'Schedule & party' },
    { num: 3, title: '03. Guest Details', subtitle: 'Contact info' },
    { num: 4, title: '04. Payment', subtitle: 'Settlement option' },
  ];

  const activePaymentOption =
    PAYMENT_OPTIONS.find((p) => p.id === paymentMethod) || PAYMENT_OPTIONS[0];

  return (
    <section
      ref={sectionTopRef}
      id="booking"
      className="py-24 px-6 bg-[#FAF9F5] border-t border-[#DFD8C5] scroll-mt-16"
    >
      <div className="max-w-[1200px] mx-auto">
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div className="max-w-2xl">
              <div className="w-12 h-[1.5px] bg-[#C59B38] mb-3" />
              <p className="text-xs font-medium tracking-wider uppercase text-[#8E6D20] mb-2">
                Reservations · Step {currentStep} of 4
              </p>
              <h2 className="text-3xl sm:text-5xl font-semibold text-[#081B33] tracking-tight text-balance">
                {currentStep === 1 && 'Select Your Wing on the Resort Floorplan'}
                {currentStep === 2 && 'Choose Your Check-in Dates & Guests'}
                {currentStep === 3 && 'Primary Guest Information'}
                {currentStep === 4 && 'Payment Option & Reservation Review'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setManageFeedback(null);
                setShowGuestManagePanel((prev) => !prev);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl btn-glass-pearl cursor-pointer self-start lg:self-auto whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-[#8E6D20]" />
              <span>
                {showGuestManagePanel
                  ? 'Hide Guest Self-Service'
                  : 'QR Check-In Pass & Booking Changes'}
              </span>
            </button>
          </div>
        </Reveal>

        {showGuestManagePanel && (
          <div className="mb-8 bg-white border border-[#C59B38]/70 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#EFEAD9]">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
                  Guest Self-Service Desk
                </p>
                <h3 className="text-lg font-semibold text-[#081B33] mt-0.5">
                  Already Reserved? Retrieve QR Pass or Notify Staff
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-segmented">
                  <button
                    type="button"
                    onClick={() => setManageMode('request')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                      manageMode === 'request'
                        ? 'btn-glass-dark'
                        : 'text-[#42546B] hover:text-[#081B33]'
                    }`}
                  >
                    <FileEdit className="w-3.5 h-3.5" />
                    Request Change / Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => setManageMode('qr')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                      manageMode === 'qr'
                        ? 'btn-glass-dark'
                        : 'text-[#42546B] hover:text-[#081B33]'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Generate QR Pass
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuestManagePanel(false)}
                  aria-label="Close guest self-service panel"
                  className="p-1.5 text-[#64748B] hover:text-[#081B33] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {manageMode === 'request' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setManageFeedback(null);
                  const cleanRef = manageRef.trim().toUpperCase();
                  const cleanEmail = manageEmail.trim();
                  if (!/^[A-Z0-9-]{4,32}$/.test(cleanRef)) {
                    setManageFeedback({
                      tone: 'error',
                      text: 'Enter a valid Booking Reference (e.g., POM-2026-AB12CD).',
                    });
                    return;
                  }
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                    setManageFeedback({
                      tone: 'error',
                      text: 'Enter the email address used for your reservation.',
                    });
                    return;
                  }
                  if (manageRequestType !== 'receipt_uploaded' && manageNotes.trim().length < 5) {
                    setManageFeedback({
                      tone: 'error',
                      text: 'Please describe the requested change or cancellation reason.',
                    });
                    return;
                  }

                  const chosenRoom = rooms.find((r) => r.id === manageRoomId) || rooms[0];
                  setManageSubmitting(true);
                  const res = await submitGuestChangeOrCancelRequest({
                    type: manageRequestType,
                    bookingRef: cleanRef,
                    guestName: manageName.trim() || 'Resort Guest',
                    guestEmail: cleanEmail,
                    roomName: chosenRoom?.name || 'Pearl of Morong Room',
                    requestedUpdates: manageNotes.trim(),
                    paymentReference: managePayRef.trim(),
                    amountNote: manageAmountNote.trim(),
                    receiptImageUrl: manageReceiptUrl,
                    scriptUrl: resortSettings.googleScriptUrl,
                    resortEmail: resortSettings.resortEmail,
                  });
                  setManageSubmitting(false);
                  setManageFeedback({
                    tone: res.ok ? 'success' : 'error',
                    text: res.message,
                  });
                  if (res.ok) {
                    setManageNotes('');
                    setManageReceiptUrl('');
                    setManagePayRef('');
                    setManageAmountNote('');
                  }
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Booking Reference
                    </label>
                    <input
                      type="text"
                      required
                      value={manageRef}
                      onChange={(e) => setManageRef(e.target.value)}
                      placeholder="POM-2026-XXXXXX"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg font-mono text-[#081B33]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Guest Email
                    </label>
                    <input
                      type="email"
                      required
                      value={manageEmail}
                      onChange={(e) => setManageEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Request Type
                    </label>
                    <select
                      value={manageRequestType}
                      onChange={(e) =>
                        setManageRequestType(e.target.value as GuestRequestType)
                      }
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33]"
                    >
                      <option value="booking_modified">Change Booking Details / Dates</option>
                      <option value="receipt_uploaded">Upload Late Deposit Receipt</option>
                      <option value="cancellation_request">Request Cancellation</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Guest Full Name
                    </label>
                    <input
                      type="text"
                      value={manageName}
                      onChange={(e) => setManageName(e.target.value)}
                      placeholder="e.g., Clarisse Mendoza"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Reserved Room Wing
                    </label>
                    <select
                      value={manageRoomId}
                      onChange={(e) => setManageRoomId(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33]"
                    >
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {manageRequestType === 'receipt_uploaded' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 p-3.5 rounded-lg bg-[#FAF9F5] border border-[#DFD8C5]">
                    <div>
                      <label className="block text-xs font-medium text-[#42546B] mb-1">
                        GCash / Bank Reference No.
                      </label>
                      <input
                        type="text"
                        value={managePayRef}
                        onChange={(e) => setManagePayRef(e.target.value)}
                        placeholder="Ref number"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#DFD8C5] rounded-lg font-mono text-[#081B33]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#42546B] mb-1">
                        Deposit Amount Sent
                      </label>
                      <input
                        type="text"
                        value={manageAmountNote}
                        onChange={(e) => setManageAmountNote(e.target.value)}
                        placeholder="e.g., PHP 2,500 Deposit"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#DFD8C5] rounded-lg font-mono text-[#081B33]"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        disabled={manageUploading}
                        onClick={() => manageReceiptInputRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {manageUploading
                            ? 'Processing...'
                            : manageReceiptUrl
                            ? 'Receipt Attached ✓'
                            : 'Attach Receipt Screenshot'}
                        </span>
                      </button>
                      <input
                        ref={manageReceiptInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setManageUploading(true);
                          try {
                            const url = await compressImageToDataUrl(f);
                            setManageReceiptUrl(url);
                          } catch (err) {
                            setManageFeedback({
                              tone: 'error',
                              text:
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to process screenshot.',
                            });
                          } finally {
                            setManageUploading(false);
                          }
                        }}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#42546B] mb-1">
                    {manageRequestType === 'cancellation_request'
                      ? 'Cancellation Details / Reason'
                      : manageRequestType === 'receipt_uploaded'
                      ? 'Optional Deposit Note'
                      : 'Requested Booking Modifications (New Dates, Guest Count, or Wing)'}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={manageNotes}
                    onChange={(e) => setManageNotes(e.target.value)}
                    placeholder={
                      manageRequestType === 'cancellation_request'
                        ? 'Please share your reason for requesting cancellation...'
                        : 'Describe what you would like updated on your booking...'
                    }
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33]"
                  />
                </div>

                {manageFeedback && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                      manageFeedback.tone === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{manageFeedback.text}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={manageSubmitting}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {manageSubmitting ? 'Sending Alert to Staff...' : 'Send Request to Staff'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Confirmed Booking Ref
                    </label>
                    <input
                      type="text"
                      value={manageRef}
                      onChange={(e) => setManageRef(e.target.value)}
                      placeholder="POM-2026-XXXXXX"
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg font-mono text-[#081B33]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Guest Name
                    </label>
                    <input
                      type="text"
                      value={manageName}
                      onChange={(e) => setManageName(e.target.value)}
                      placeholder="Guest full name"
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Room Wing
                    </label>
                    <select
                      value={manageRoomId}
                      onChange={(e) => setManageRoomId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33]"
                    >
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#42546B] mb-1">
                      Check-In Date
                    </label>
                    <input
                      type="date"
                      value={manageCheckIn}
                      onChange={(e) => {
                        const val = e.target.value;
                        setManageCheckIn(val);
                        if (val) {
                          setManageCheckOut(addDaysYmd(val, 1));
                        }
                      }}
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg font-mono text-[#081B33]"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const cleanRef = manageRef.trim().toUpperCase();
                      if (!/^[A-Z0-9-]{4,32}$/.test(cleanRef)) {
                        setManageFeedback({
                          tone: 'error',
                          text: 'Enter a valid Booking Reference to generate your QR check-in pass.',
                        });
                        return;
                      }
                      setManageFeedback(null);
                      const chosenRoom = rooms.find((r) => r.id === manageRoomId) || rooms[0];
                      setGeneratedQrPass({
                        bookingRef: cleanRef,
                        roomId: chosenRoom?.id || manageRoomId,
                        roomName: chosenRoom?.name || 'Pearl of Morong Room',
                        guestName: manageName.trim() || 'Resort Guest',
                        checkIn: manageCheckIn,
                        checkOut: manageCheckOut,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Generate Check-In QR Pass</span>
                  </button>
                </div>

                {manageFeedback && (
                  <div className="p-3 rounded-lg border bg-red-50 border-red-200 text-red-800 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{manageFeedback.text}</span>
                  </div>
                )}

                {generatedQrPass && (
                  <QrPassCard
                    bookingRef={generatedQrPass.bookingRef}
                    roomId={generatedQrPass.roomId}
                    roomName={generatedQrPass.roomName}
                    guestName={generatedQrPass.guestName}
                    checkIn={generatedQrPass.checkIn}
                    checkOut={generatedQrPass.checkOut}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* Multi-Page Navigation Stepper (Future pages locked until prior step completed) */}
        <div
          role="tablist"
          aria-label="Reservation Steps"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8"
        >
          {steps.map((step) => {
            const isActive = currentStep === step.num;
            const isUnlocked = step.num <= maxUnlockedStep;
            const isDone = step.num < currentStep;

            return (
              <button
                key={step.num}
                type="button"
                role="tab"
                aria-selected={isActive}
                disabled={!isUnlocked}
                onClick={() => {
                  if (isUnlocked) goToStep(step.num);
                }}
                className={`text-left px-4 py-3.5 rounded-xl border transition-all duration-150 ${
                  isActive
                    ? 'bg-[#081B33]/92 backdrop-blur-md border-[#C59B38] text-white shadow-[0_10px_22px_-10px_rgba(8,27,51,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : isUnlocked
                    ? 'bg-white/80 backdrop-blur-md border-[#DFD8C5] hover:border-[#C59B38] text-[#081B33] cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]'
                    : 'bg-white/50 border-[#E8E2D4] text-[#94A3B8] cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      isActive
                        ? 'text-[#E4C572]'
                        : isDone
                        ? 'text-[#8E6D20]'
                        : isUnlocked
                        ? 'text-[#081B33]'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    {step.title}
                  </span>
                  {isDone && <Check className="w-3.5 h-3.5 text-[#C59B38] shrink-0" />}
                </div>
                <p
                  className={`text-[11px] mt-0.5 truncate ${
                    isActive ? 'text-[#DCE4F0]' : 'text-[#64748B]'
                  }`}
                >
                  {step.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* PAGE 1: FLOORPLAN ONLY (Other steps hidden until chosen) */}
        {currentStep === 1 && (
          <div>
            <ResortFloorplan
              rooms={rooms}
              selectedRoomId={selectedRoom?.id || ''}
              onSelectRoom={onSelectRoom}
              onFocusBookingForm={handleContinueFromFloorplan}
              livePlace={livePlace}
              mapsAvailable={mapsAvailable}
            />

            {formError && (
              <div className="mt-4 p-3.5 rounded-md bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}
          </div>
        )}

        {/* PAGE 2: STAY DATES & GUESTS */}
        {currentStep === 2 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 border border-[#DFD8C5] rounded-xl p-6 sm:p-8 bg-white">
              <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-[#E8E2D4]">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
                    Page 2 of 4
                  </p>
                  <h3 className="text-lg font-semibold text-[#081B33] mt-0.5">
                    Stay Dates &amp; Party Size
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#081B33] hover:text-[#8E6D20] cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Change Wing on Floorplan
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="booking-room" className="block text-xs font-medium text-[#42546B] mb-1.5">
                    Selected Wing (Chosen on Floorplan)
                  </label>
                  <select
                    id="booking-room"
                    value={selectedRoom?.id || ''}
                    onChange={(e) => onSelectRoom(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  >
                    {rooms.map((room) => {
                      const opStatus: RoomOperationalStatus =
                        room.operationalStatus ||
                        (room.isAvailable && room.availableUnits > 0 ? 'available' : 'occupied');
                      const bookable =
                        room.isAvailable &&
                        room.availableUnits > 0 &&
                        opStatus !== 'occupied' &&
                        opStatus !== 'cleaning' &&
                        opStatus !== 'maintenance';
                      const statusLabel = ROOM_STATUS_META[opStatus]?.label || 'Occupied';
                      const availText = bookable
                        ? `${statusLabel} (${room.availableUnits} open)`
                        : statusLabel;
                      return (
                        <option key={room.id} value={room.id}>
                          {room.name} · {room.capacityLabel} · {availText}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label htmlFor="booking-checkin" className="block text-xs font-medium text-[#42546B] mb-1.5">
                    Check-in Date
                  </label>
                  <input
                    id="booking-checkin"
                    type="date"
                    required
                    min={todayYmd}
                    value={checkIn}
                    onChange={(e) => {
                      const nextIn = e.target.value;
                      const nextOut =
                        nextIn && (!checkOut || checkOut <= nextIn)
                          ? addDaysYmd(nextIn, 1)
                          : checkOut;
                      onDatesChange(nextIn, nextOut);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md font-mono-num text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>

                <div>
                  <label htmlFor="booking-checkout" className="block text-xs font-medium text-[#42546B] mb-1.5">
                    Check-out Date
                  </label>
                  <input
                    id="booking-checkout"
                    type="date"
                    required
                    min={addDaysYmd(checkIn || todayYmd, 1)}
                    value={checkOut}
                    onChange={(e) => onDatesChange(checkIn, e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md font-mono-num text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                  <div>
                    <label htmlFor="booking-adults" className="block text-xs font-medium text-[#42546B] mb-1.5">
                      Adults
                    </label>
                    <input
                      id="booking-adults"
                      type="number"
                      min={1}
                      max={24}
                      value={adults}
                      onChange={(e) => onGuestsChange(Math.max(1, Math.min(24, Math.floor(Number(e.target.value) || 1))), children)}
                      className="w-full px-3 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md font-mono-num text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                  </div>
                  <div>
                    <label htmlFor="booking-children" className="block text-xs font-medium text-[#42546B] mb-1.5">
                      Children
                    </label>
                    <input
                      id="booking-children"
                      type="number"
                      min={0}
                      max={24}
                      value={children}
                      onChange={(e) => onGuestsChange(adults, Math.max(0, Math.min(24, Math.floor(Number(e.target.value) || 0))))}
                      className="w-full px-3 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md font-mono-num text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                  </div>
                  <div>
                    <label htmlFor="booking-units" className="block text-xs font-medium text-[#42546B] mb-1.5">
                      Rooms
                    </label>
                    <input
                      id="booking-units"
                      type="number"
                      min={1}
                      max={Math.max(1, selectedRoom?.availableUnits || 10)}
                      value={roomsCount}
                      onChange={(e) => {
                        const maxUnits = Math.max(1, selectedRoom?.availableUnits || 10);
                        setRoomsCount(Math.min(maxUnits, Math.max(1, Math.floor(Number(e.target.value) || 1))));
                      }}
                      className="w-full px-3 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md font-mono-num text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                  </div>
                </div>
              </div>

              {formError && (
                <div className="mt-5 p-3 rounded-md bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="mt-7 pt-5 border-t border-[#E8E2D4] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Floorplan
                </button>
                <button
                  type="button"
                  onClick={handleContinueFromDates}
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 text-xs sm:text-sm font-semibold rounded-lg btn-glass-gold cursor-pointer whitespace-nowrap"
                >
                  <span>Next: Guest Details</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Live Wing Card */}
            <div className="lg:col-span-5 border border-[#DFD8C5] rounded-xl bg-white overflow-hidden">
              <div className="aspect-[16/9] w-full">
                <ResilientPhoto
                  imageUrl={roomPhotoSlot.imageUrl}
                  fallbackUrl={roomPhotoSlot.fallbackUrl}
                  alt={roomPhotoSlot.title}
                  attribution={roomPhotoSlot.attribution}
                  className="w-full h-full"
                />
              </div>
              {selectedRoom && (
                <div className="p-6">
                  <p className="text-xs font-medium text-[#8E6D20]">{selectedRoom.kicker}</p>
                  <h3 className="text-xl font-semibold text-[#081B33] mt-1">
                    {selectedRoom.name}
                  </h3>
                  <p className="text-xs text-[#64748B] mt-1">{selectedRoom.capacityLabel}</p>
                  <ul className="mt-4 pt-4 border-t border-[#E8E2D4] space-y-1.5 text-xs text-[#42546B]">
                    {selectedRoom.inclusions.map((inc) => (
                      <li key={inc} className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-[#C59B38] shrink-0" />
                        <span>{inc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PAGE 3: PRIMARY GUEST DETAILS */}
        {currentStep === 3 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 border border-[#DFD8C5] rounded-xl p-6 sm:p-8 bg-white">
              <div className="pb-5 mb-6 border-b border-[#E8E2D4]">
                <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
                  Page 3 of 4
                </p>
                <h3 className="text-lg font-semibold text-[#081B33] mt-0.5">
                  Primary Guest Contact Details
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="guest-name" className="block text-xs font-medium text-[#42546B] mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="guest-name"
                    type="text"
                    required
                    maxLength={120}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g., Clarisse Mendoza"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>

                <div>
                  <label htmlFor="guest-email" className="block text-xs font-medium text-[#42546B] mb-1.5">
                    Email Address (Confirmation Sent Here)
                  </label>
                  <input
                    id="guest-email"
                    type="email"
                    required
                    maxLength={120}
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>

                <div>
                  <label htmlFor="guest-phone" className="block text-xs font-medium text-[#42546B] mb-1.5">
                    Mobile / WhatsApp Number
                  </label>
                  <input
                    id="guest-phone"
                    type="tel"
                    required
                    maxLength={40}
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="+63 917 000 0000"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="arrival-time" className="block text-xs font-medium text-[#42546B] mb-1.5">
                    Estimated Arrival Window
                  </label>
                  <select
                    id="arrival-time"
                    value={arrivalTime}
                    onChange={(e) => setArrivalTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  >
                    <option value="Early Drop-off (11:00 AM - 2:00 PM)">Early Drop-off (11:00 AM - 2:00 PM)</option>
                    <option value="2:00 PM - 4:00 PM">Standard Check-in (2:00 PM - 4:00 PM)</option>
                    <option value="4:00 PM - 7:00 PM">Late Afternoon (4:00 PM - 7:00 PM)</option>
                    <option value="After 7:00 PM">Evening Arrival (After 7:00 PM)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="special-requests" className="block text-xs font-medium text-[#42546B] mb-1.5">
                    Special Requests or Notes
                  </label>
                  <textarea
                    id="special-requests"
                    rows={3}
                    maxLength={480}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Family gathering notes, function hall or stage inquiry, or arrival requests..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>
              </div>

              {formError && (
                <div className="mt-5 p-3 rounded-md bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="mt-7 pt-5 border-t border-[#E8E2D4] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Dates
                </button>
                <button
                  type="button"
                  onClick={handleContinueFromGuestDetails}
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 text-xs sm:text-sm font-semibold rounded-lg btn-glass-gold cursor-pointer whitespace-nowrap"
                >
                  <span>Next: Payment Page</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Stay Recap */}
            <div className="lg:col-span-5 border border-[#DFD8C5] rounded-xl bg-white p-6 space-y-4 text-sm">
              <h3 className="font-semibold text-[#081B33] pb-3 border-b border-[#E8E2D4]">
                Stay Summary So Far
              </h3>
              <div className="flex justify-between gap-4 text-[#42546B]">
                <span>Room Wing</span>
                <span className="font-medium text-[#081B33] text-right">{selectedRoom?.name}</span>
              </div>
              <div className="flex justify-between gap-4 text-[#42546B]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#C59B38]" />
                  Dates
                </span>
                <span className="font-mono-num text-[#081B33]">
                  {checkIn} → {checkOut}
                </span>
              </div>
              <div className="flex justify-between gap-4 text-[#42546B]">
                <span>Duration &amp; Rooms</span>
                <span className="font-mono-num text-[#081B33]">
                  {Math.max(1, nights)} night{nights !== 1 ? 's' : ''} · {roomsCount} room
                  {roomsCount > 1 ? 's' : ''}
                </span>
              </div>
              <div className="flex justify-between gap-4 text-[#42546B]">
                <span>Party</span>
                <span className="text-[#081B33]">
                  {adults} Adult(s), {children} Child(ren)
                </span>
              </div>
            </div>
          </div>
        )}

        {/* PAGE 4: FINAL PAYMENT PAGE (Frontend-Only Settlement Options) */}
        {currentStep === 4 && (
          <form
            onSubmit={handleSubmitReservation}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <div className="lg:col-span-7 border border-[#DFD8C5] rounded-xl p-6 sm:p-8 bg-white">
              <div className="pb-5 mb-5 border-b border-[#E8E2D4]">
                <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
                  Final Step · Page 4 of 4
                </p>
                <h3 className="text-lg font-semibold text-[#081B33] mt-0.5">
                  Deposit Only &amp; Pay at the Counter
                </h3>
                <p className="text-xs text-[#42546B] mt-1 leading-relaxed">
                  To protect our guests, full payment is not accepted online. Send only a reservation deposit via GCash or bank transfer (balance paid at the resort counter), or pay at the counter upon arrival as a Pencil Booking.
                </p>
              </div>

              <div className="mb-5 p-3.5 rounded-lg bg-[#FAF9F5] border border-[#C59B38]/70 text-xs text-[#081B33] leading-relaxed">
                <span className="font-semibold text-[#8E6D20]">Deposit-Only Policy: </span>
                Online transfers are for reservation deposits only — never full stay payment. Any remaining balance is always settled at the Main Entrance reception counter upon check-in.
              </div>

              <div className="space-y-3">
                {PAYMENT_OPTIONS.map((opt) => {
                  const selected = paymentMethod === opt.id;
                  const Icon =
                    opt.id === 'gcash'
                      ? Smartphone
                      : opt.id === 'bank-transfer'
                      ? Building2
                      : Wallet;
                  return (
                    <label
                      key={opt.id}
                      onClick={() => {
                        if (opt.id === 'pay-on-arrival' && paymentMethod === 'pay-on-arrival') {
                          setShowPencilNoticeModal(true);
                        }
                      }}
                      className={`flex items-start gap-3.5 p-4 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#FAF9F5] border-[#C59B38]'
                          : 'bg-white border-[#DFD8C5] hover:border-[#081B33]/50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment-method"
                        value={opt.id}
                        checked={selected}
                        onChange={() => handleSelectPaymentMethod(opt.id)}
                        className="mt-1 h-4 w-4 accent-[#081B33]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4 text-[#8E6D20] shrink-0" />
                          <span className="text-sm font-semibold text-[#081B33]">
                            {opt.label}
                          </span>
                        </div>
                        <p className="text-xs text-[#42546B] mt-1">{opt.subtitle}</p>
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Settlement Details Panel for Chosen Method */}
              <div className="mt-5 p-4 rounded-lg bg-[#081B33] text-white border border-[#C59B38]/40 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#E4C572]">
                  <CreditCard className="w-4 h-4" />
                  <span>{activePaymentOption.label} Details</span>
                </div>
                <p className="text-xs text-[#DCE4F0] leading-relaxed">
                  {activePaymentOption.instruction}
                </p>
              </div>

              {paymentMethod !== 'pay-on-arrival' && (
                <div className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label
                        htmlFor="payer-account-name"
                        className="block text-xs font-medium text-[#42546B] mb-1.5"
                      >
                        Sender / Account Name
                      </label>
                      <input
                        id="payer-account-name"
                        type="text"
                        maxLength={80}
                        value={payerAccountName}
                        onChange={(e) => setPayerAccountName(e.target.value)}
                        placeholder={guestName || 'Account holder name'}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="payment-reference"
                        className="block text-xs font-medium text-[#42546B] mb-1.5"
                      >
                        Reference No. (Optional)
                      </label>
                      <input
                        id="payment-reference"
                        type="text"
                        maxLength={60}
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="e.g., GCash / Bank Ref"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md font-mono-num text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="payment-amount"
                        className="block text-xs font-medium text-[#42546B] mb-1.5"
                      >
                        Deposit Amount Sent (Deposit Only)
                      </label>
                      <input
                        id="payment-amount"
                        type="text"
                        maxLength={60}
                        value={amountNote}
                        onChange={(e) => setAmountNote(e.target.value)}
                        placeholder="e.g., PHP 2,500 Deposit Only"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-md font-mono-num text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-[#64748B]">
                    Send reservation deposit only — do not pay in full online. The remaining balance is settled in person at the resort counter.
                  </p>

                  {/* Receipt Screenshot Upload */}
                  <div className="p-4 rounded-lg border border-dashed border-[#C59B38]/60 bg-[#FAF9F5]/80">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Receipt className="w-4 h-4 text-[#8E6D20] shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-[#081B33]">
                            Attach Deposit Receipt (Optional)
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            Upload your GCash or bank deposit slip for administrator verification (balance paid at counter).
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={uploadingReceipt}
                          onClick={() => receiptFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer disabled:opacity-50"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingReceipt
                            ? 'Processing...'
                            : receiptImageUrl
                            ? 'Replace Receipt'
                            : 'Upload Receipt'}
                        </button>
                        {receiptImageUrl && (
                          <button
                            type="button"
                            onClick={() => setReceiptImageUrl('')}
                            aria-label="Remove receipt screenshot"
                            className="p-2 text-[#64748B] hover:text-red-700 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <input
                        ref={receiptFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleReceiptFileUpload(file);
                          e.target.value = '';
                        }}
                      />
                    </div>

                    {receiptImageUrl && (
                      <div className="mt-3 flex items-center gap-3 pt-3 border-t border-[#E8E2D4]">
                        <img
                          src={receiptImageUrl}
                          alt="Uploaded deposit receipt preview"
                          className="w-16 h-16 rounded-md object-cover border border-[#DFD8C5]"
                        />
                        <span className="text-xs text-[#081B33] font-medium">
                          Deposit receipt attached for administrator verification.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <label className="mt-6 pt-5 border-t border-[#E8E2D4] flex items-start gap-2.5 text-xs text-[#081B33] cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#081B33] rounded"
                />
                <span className="leading-relaxed">
                  I confirm my reservation details and understand online transfers accept <strong>reservation deposits only</strong> (remaining balance is paid at the resort counter), with instructions sent to{' '}
                  <span className="font-semibold">{guestEmail}</span>.
                </span>
              </label>

              {formError && (
                <div className="mt-5 p-3 rounded-md bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="mt-7 pt-5 border-t border-[#E8E2D4] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Guest Details
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs sm:text-sm font-semibold rounded-lg btn-glass-gold cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  {submitting ? 'Submitting Reservation...' : 'Confirm & Send Booking Request'}
                </button>
              </div>
            </div>

            {/* Complete Reservation Summary */}
            <div className="lg:col-span-5 border border-[#DFD8C5] rounded-xl bg-white overflow-hidden">
              <div className="aspect-[16/9] w-full">
                <ResilientPhoto
                  imageUrl={roomPhotoSlot.imageUrl}
                  fallbackUrl={roomPhotoSlot.fallbackUrl}
                  alt={roomPhotoSlot.title}
                  attribution={roomPhotoSlot.attribution}
                  className="w-full h-full"
                />
              </div>
              <div className="p-6 space-y-3 text-sm">
                <p className="text-xs font-medium text-[#8E6D20]">{selectedRoom?.kicker}</p>
                <h3 className="text-xl font-semibold text-[#081B33]">{selectedRoom?.name}</h3>
                <div className="pt-3 border-t border-[#E8E2D4] space-y-2 text-xs text-[#42546B]">
                  <div className="flex justify-between">
                    <span>Guest</span>
                    <span className="font-medium text-[#081B33]">{guestName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Check-in → Out</span>
                    <span className="font-mono-num text-[#081B33]">
                      {checkIn} → {checkOut}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Party &amp; Rooms</span>
                    <span className="text-[#081B33]">
                      {adults}A, {children}C · {roomsCount} room(s)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Arrival Window</span>
                    <span className="text-[#081B33]">{arrivalTime}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Balance Settlement</span>
                    <span className="font-medium text-[#081B33]">Paid at Resort Counter</span>
                  </div>
                </div>
                <p className="text-xs text-[#64748B] pt-3 border-t border-[#E8E2D4] leading-relaxed">
                  Online transfers accept reservation deposits only (not full payment). Remaining balance is paid at our Main Entrance counter.
                </p>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Pencil Booking Notification Popup (Pay in Person) */}
      {showPencilNoticeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pencil-booking-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061426]/65 backdrop-blur-md"
        >
          <div className="w-full max-w-md bg-[#FAF9F5] border border-[#C59B38]/70 rounded-2xl shadow-[0_24px_60px_-16px_rgba(6,20,38,0.6)] overflow-hidden">
            <div className="bg-[#081B33] px-6 py-5 border-b-2 border-[#C59B38] flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#E4C572]">
                  Pay-in-Person Notice
                </p>
                <h3
                  id="pencil-booking-title"
                  className="text-lg font-semibold text-white mt-0.5"
                >
                  Booking Counts as a Pencil Booking
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPencilNoticeModal(false)}
                aria-label="Close pencil booking notice"
                className="p-1.5 rounded-lg text-[#B8C7DE] hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 rounded-xl bg-white border border-[#DFD8C5] flex items-start gap-3">
                <Wallet className="w-5 h-5 text-[#8E6D20] shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-xs sm:text-sm text-[#42546B] leading-relaxed">
                  <p className="font-semibold text-[#081B33]">
                    Your reservation will be recorded as a tentative Pencil Booking.
                  </p>
                  <p>
                    Because payment will be made in person at the Secured Guest Parking Main Entrance, your room wing is held tentatively until front-desk confirmation. Guests with verified GCash or bank deposits receive priority if dates reach full occupancy.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('gcash');
                    setShowPencilNoticeModal(false);
                  }}
                  className="px-4 py-2.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer"
                >
                  Switch to GCash / Deposit
                </button>
                <button
                  type="button"
                  onClick={() => setShowPencilNoticeModal(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Got It, Continue as Pencil Booking</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
