import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BedDouble,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Flag,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  DEFAULT_GOOGLE_SCRIPT_URL,
  DEFAULT_RESORT_SETTINGS,
  OFFICIAL_LOGO_URL,
  RESORT_ROOMS,
  ROOM_STATUS_META,
  type BookingCheckInStatus,
  type PaymentReceiptRecord,
  type ReceiptVerificationStatus,
  type RoomOperationalStatus,
  type RoomType,
} from '../data/resortData';
import {
  ADMIN_AUTH_EMAIL,
  auth,
  db,
  RECEPTIONIST_AUTH_EMAIL,
  signInWithStaffPassword,
  signOutUser,
} from '../firebase';
import { sendGuestNotificationViaGoogleScript } from '../utils/mailSender';
import { StaffRoomStatusPanel } from './StaffRoomStatusPanel';
import { StaffCalendarPanel, type CalendarBookingItem } from './StaffCalendarPanel';
import {
  QrCheckInScannerModal,
  QrPassModal,
  type QrBookingSummary,
} from './QrCheckInPanel';

type StaffRole = 'receptionist' | 'admin';
type BookingStatus = 'pending' | 'confirmed' | 'cancelled';

interface StaffBookingItem {
  bookingRef: string;
  roomId: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  roomsCount: number;
  addons: string[];
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  arrivalTime: string;
  specialRequests: string;
  status: BookingStatus;
  mailStatus: 'sent' | 'not_configured' | 'failed';
  paymentMethod: string;
  payerAccountName: string;
  paymentReference: string;
  receiptStatus: ReceiptVerificationStatus;
  checkInStatus?: BookingCheckInStatus;
  checkedInAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface AdminBookingSummary {
  bookingRef: string;
  guestName: string;
  roomId?: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  nights?: number;
  roomsCount?: number;
  adults?: number;
  children?: number;
  paymentMethod?: string;
  receiptStatus?: string;
  checkInStatus?: BookingCheckInStatus;
  createdAt?: string;
  status: BookingStatus;
  replied: boolean;
  repliedLabel: string;
}

interface StaffPortalStatus {
  configured: boolean;
  receptionistConfigured: boolean;
  adminConfigured: boolean;
  usingEnvPasswords: boolean;
}

type NotificationTemplateId =
  | 'booking_confirmed'
  | 'pencil_reminder'
  | 'payment_verified'
  | 'checkin_directions'
  | 'custom_note';

const NOTIFICATION_TEMPLATE_OPTIONS: Array<{
  id: NotificationTemplateId;
  title: string;
  description: string;
}> = [
  {
    id: 'booking_confirmed',
    title: 'Booking Confirmed & Check-In Steps',
    description:
      'Sends a styled confirmation email with the 4 basic check-in steps and resort arrival guidelines.',
  },
  {
    id: 'pencil_reminder',
    title: 'Pencil Booking Reminder (Pay in Person)',
    description:
      'Reminds pay-in-person guests that their booking is held tentatively as a Pencil Booking pending confirmation.',
  },
  {
    id: 'payment_verified',
    title: 'Payment Receipt Verified',
    description:
      'Notifies the guest that their payment reference has been verified and shares arrival steps.',
  },
  {
    id: 'checkin_directions',
    title: 'Check-In Day & Travel Directions',
    description:
      'Emails SCTEX / Subic-Tipo driving directions to the Main Entrance along with check-in steps.',
  },
  {
    id: 'custom_note',
    title: 'Custom Front-Desk Message',
    description:
      'Sends a personalized Pearl of Morong front-desk message directly to the guest email.',
  },
];

interface StaffPortalPageProps {
  onBackToResort: () => void;
}

function isSafeImageSrc(url: string | undefined): url is string {
  if (!url) return false;
  return url.startsWith('data:image/') || url.startsWith('https://');
}

function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof (val as Timestamp)?.toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return '';
}

function getPaymentLabel(method: string): string {
  if (method === 'bank-transfer') return 'Bank Transfer Deposit (Balance at Counter)';
  if (method === 'pay-on-arrival') return 'Pay at Counter Upon Arrival (Pencil Booking)';
  return 'GCash Deposit (Balance Paid at Counter)';
}

export function StaffPortalPage({ onBackToResort }: StaffPortalPageProps) {
  // Auth state strictly held in React memory (never persisted to localStorage/sessionStorage)
  const [sessionToken, setSessionToken] = useState<string>('');
  const [sessionRole, setSessionRole] = useState<StaffRole | null>(null);

  const [portalStatus, setPortalStatus] = useState<StaffPortalStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // First-time password setup state
  const [setupReceptionistPass, setSetupReceptionistPass] = useState('');
  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [setupSaving, setSetupSaving] = useState(false);

  // Login form state
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Receptionist data (Detailed All Bookings)
  const [bookings, setBookings] = useState<StaffBookingItem[]>([]);
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<'all' | BookingStatus>('all');
  const [updatingBookingRef, setUpdatingBookingRef] = useState<string | null>(null);

  // Admin data (Payment Receipts + Non-Detailed Bookings Summary)
  const [receipts, setReceipts] = useState<PaymentReceiptRecord[]>([]);
  const [bookingSummaries, setBookingSummaries] = useState<AdminBookingSummary[]>([]);
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptFilter, setReceiptFilter] = useState<'all' | ReceiptVerificationStatus>('all');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [updatingReceiptRef, setUpdatingReceiptRef] = useState<string | null>(null);
  const [expandedReceiptRef, setExpandedReceiptRef] = useState<string | null>(null);

  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Receptionist Customer Notification Modal State
  const [notifyTargetBooking, setNotifyTargetBooking] = useState<StaffBookingItem | null>(null);
  const [notifyTemplateId, setNotifyTemplateId] =
    useState<NotificationTemplateId>('booking_confirmed');
  const [notifyCustomMessage, setNotifyCustomMessage] = useState('');
  const [sendingNotify, setSendingNotify] = useState(false);
  const [notifyModalError, setNotifyModalError] = useState('');

  // Google Apps Script Mailer Configuration State
  const [showMailerPanel, setShowMailerPanel] = useState(false);
  const [mailerConfigured, setMailerConfigured] = useState(false);
  const [mailerSource, setMailerSource] = useState<'portal' | 'env' | 'client' | 'none'>('none');
  const [mailerScriptUrl, setMailerScriptUrl] = useState('');
  const [mailerEmails, setMailerEmails] = useState('');
  const [mailerSaving, setMailerSaving] = useState(false);
  const [mailerTesting, setMailerTesting] = useState(false);
  const [mailerFeedback, setMailerFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const [cloudMode, setCloudMode] = useState(false);

  // Receptionist Multi-Tasking Side Panels & QR Check-In State
  const [showRoomDock, setShowRoomDock] = useState(true);
  const [showCalendarDock, setShowCalendarDock] = useState(false);
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const [roomsList, setRoomsList] = useState<RoomType[]>(RESORT_ROOMS);
  const [updatingRoomId, setUpdatingRoomId] = useState<string | null>(null);
  const [checkingInBookingRef, setCheckingInBookingRef] = useState<string | null>(null);
  const [showQrScannerModal, setShowQrScannerModal] = useState(false);
  const [qrPassBooking, setQrPassBooking] = useState<QrBookingSummary | null>(null);

  const fetchCloudData = useCallback(async (role: StaffRole) => {
    setDataLoading(true);
    setDataError('');
    try {
      const bookingsSnap = await getDocs(
        query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(200))
      );
      const loadedBookings: StaffBookingItem[] = bookingsSnap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const status = (raw.status as BookingStatus) || 'pending';
        const mailStatus = (raw.mailStatus as 'sent' | 'not_configured' | 'failed') || 'not_configured';
        return {
          bookingRef: String(raw.bookingRef || d.id),
          roomId: String(raw.roomId || ''),
          roomName: String(raw.roomName || ''),
          checkIn: String(raw.checkIn || ''),
          checkOut: String(raw.checkOut || ''),
          nights: Number(raw.nights || 1),
          adults: Number(raw.adults || 1),
          children: Number(raw.children || 0),
          roomsCount: Number(raw.roomsCount || 1),
          addons: Array.isArray(raw.addons) ? (raw.addons as string[]) : [],
          guestName: String(raw.guestName || ''),
          guestEmail: String(raw.guestEmail || ''),
          guestPhone: String(raw.guestPhone || ''),
          arrivalTime: String(raw.arrivalTime || ''),
          specialRequests: String(raw.specialRequests || ''),
          status,
          mailStatus,
          paymentMethod: String(raw.paymentMethod || 'gcash'),
          payerAccountName: String(raw.payerAccountName || ''),
          paymentReference: String(raw.paymentReference || ''),
          receiptStatus: (raw.receiptStatus as ReceiptVerificationStatus) || 'pending',
          checkInStatus: (raw.checkInStatus as BookingCheckInStatus) || 'awaiting',
          checkedInAt: String(raw.checkedInAt || ''),
          createdAt: toIsoString(raw.createdAt),
          updatedAt: toIsoString(raw.updatedAt),
        };
      });
      setBookings(loadedBookings);
      setBookingSummaries(
        loadedBookings.map((b) => ({
          bookingRef: b.bookingRef,
          guestName: b.guestName,
          roomId: b.roomId,
          roomName: b.roomName,
          checkIn: b.checkIn,
          checkOut: b.checkOut,
          nights: b.nights,
          roomsCount: b.roomsCount,
          adults: b.adults,
          children: b.children,
          paymentMethod: b.paymentMethod,
          receiptStatus: b.receiptStatus,
          checkInStatus: b.checkInStatus || 'awaiting',
          createdAt: b.createdAt,
          status: b.status,
          replied: b.mailStatus === 'sent',
          repliedLabel:
            b.mailStatus === 'sent'
              ? 'Replied · Guest & Staff Emailed'
              : b.status === 'confirmed'
              ? 'Confirmed (Pending Reply)'
              : 'Awaiting Reply',
        }))
      );

      if (role === 'admin') {
        const receiptsSnap = await getDocs(
          query(collection(db, 'payment_receipts'), orderBy('createdAt', 'desc'), limit(200))
        );
        const loadedReceipts: PaymentReceiptRecord[] = receiptsSnap.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            bookingRef: String(raw.bookingRef || d.id),
            roomName: String(raw.roomName || ''),
            checkIn: String(raw.checkIn || ''),
            checkOut: String(raw.checkOut || ''),
            paymentMethod: (raw.paymentMethod as PaymentReceiptRecord['paymentMethod']) || 'gcash',
            paymentLabel: String(raw.paymentLabel || ''),
            payerAccountName: String(raw.payerAccountName || ''),
            paymentReference: String(raw.paymentReference || ''),
            amountNote: String(raw.amountNote || ''),
            receiptImageUrl: String(raw.receiptImageUrl || ''),
            verificationStatus:
              (raw.verificationStatus as ReceiptVerificationStatus) || 'pending',
            adminNotes: String(raw.adminNotes || ''),
            submittedAt: String(raw.submittedAt || toIsoString(raw.createdAt)),
          };
        });
        setReceipts(loadedReceipts);
        const nextDrafts: Record<string, string> = {};
        loadedReceipts.forEach((item) => {
          nextDrafts[item.bookingRef] = item.adminNotes || '';
        });
        setNotesDraft(nextDrafts);
      } else {
        setReceipts([]);
      }

      if (role === 'receptionist') {
        try {
          const roomsSnap = await getDocs(
            query(collection(db, 'rooms'), orderBy('displayOrder', 'asc'), limit(30))
          );
          const remoteMap = new Map<string, RoomType>();
          roomsSnap.docs.forEach((d) => {
            const data = d.data() as RoomType;
            remoteMap.set(data.id, data);
          });
          const mergedRooms = RESORT_ROOMS.map((r) => {
            const remote = remoteMap.get(r.id);
            return remote
              ? {
                  ...r,
                  ...remote,
                  operationalStatus:
                    remote.operationalStatus ||
                    (remote.isAvailable && remote.availableUnits > 0 ? 'available' : 'occupied'),
                }
              : r;
          });
          setRoomsList(mergedRooms);
        } catch {
          setRoomsList(RESORT_ROOMS);
        }
      }

      try {
        const cfgSnap = await getDoc(doc(db, 'resort_settings', 'public_config'));
        const cfg = cfgSnap.exists() ? (cfgSnap.data() as Record<string, unknown>) : {};
        const url = String(
          cfg.googleScriptUrl ||
            import.meta.env.VITE_GOOGLE_SCRIPT_URL ||
            DEFAULT_GOOGLE_SCRIPT_URL
        ).trim();
        const emails = String(cfg.resortEmail || DEFAULT_RESORT_SETTINGS.resortEmail).trim();
        setMailerScriptUrl(url);
        setMailerEmails(emails);
        setMailerConfigured(Boolean(url));
        setMailerSource(url ? 'portal' : 'none');
      } catch {
        // Non-fatal
      }
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Unable to load Firestore records. Check Firestore rules and password account setup.'
      );
    } finally {
      setDataLoading(false);
    }
  }, []);

  const fetchPortalStatus = useCallback(async () => {
    setLoadingStatus(true);
    setAuthError('');
    try {
      const res = await fetch('/api/staff/status');
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        setCloudMode(true);
        setPortalStatus(null);
        return;
      }
      const data = (await res.json()) as StaffPortalStatus;
      setCloudMode(false);
      setPortalStatus(data);
    } catch {
      setCloudMode(true);
      setPortalStatus(null);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const fetchRoleData = useCallback(
    async (role: StaffRole, token: string) => {
      if (cloudMode || token.startsWith('firebase-')) {
        await fetchCloudData(role);
        return;
      }
      setDataLoading(true);
      setDataError('');
      try {
        const endpoint =
          role === 'receptionist' ? '/api/staff/bookings' : '/api/staff/receipts';
        const res = await fetch(endpoint, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.status === 401 || res.status === 403) {
          setSessionToken('');
          setSessionRole(null);
          setAuthError('Session expired or locked. Please enter your password again.');
          return;
        }
        if (!res.ok) {
          throw new Error('Unable to load records from the resort server.');
        }
        if (role === 'receptionist') {
          const json = (await res.json()) as { bookings?: StaffBookingItem[] };
          setBookings(Array.isArray(json.bookings) ? json.bookings : []);
        } else {
          const json = (await res.json()) as {
            receipts?: PaymentReceiptRecord[];
            bookingSummaries?: AdminBookingSummary[];
          };
          const items = Array.isArray(json.receipts) ? json.receipts : [];
          setReceipts(items);
          setBookingSummaries(
            Array.isArray(json.bookingSummaries) ? json.bookingSummaries : []
          );
          const nextDrafts: Record<string, string> = {};
          items.forEach((item) => {
            nextDrafts[item.bookingRef] = item.adminNotes || '';
          });
          setNotesDraft(nextDrafts);
        }

        if (role === 'receptionist') {
          try {
            const roomsRes = await fetch('/api/staff/rooms', {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (roomsRes.ok) {
              const roomsJson = (await roomsRes.json()) as {
                roomStatuses?: Record<
                  string,
                  {
                    operationalStatus?: RoomOperationalStatus;
                    isAvailable?: boolean;
                    availableUnits?: number;
                  }
                >;
              };
              const map = roomsJson.roomStatuses || {};
              setRoomsList(
                RESORT_ROOMS.map((r) => {
                  const ov = map[r.id];
                  if (!ov) return r;
                  return {
                    ...r,
                    operationalStatus: ov.operationalStatus || r.operationalStatus,
                    isAvailable:
                      typeof ov.isAvailable === 'boolean' ? ov.isAvailable : r.isAvailable,
                    availableUnits:
                      typeof ov.availableUnits === 'number' ? ov.availableUnits : r.availableUnits,
                  };
                })
              );
            }
          } catch {
            // Non-fatal
          }
        }

        try {
          const mailerRes = await fetch('/api/staff/mailer-config', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (mailerRes.ok) {
            const mailerJson = (await mailerRes.json()) as {
              configured?: boolean;
              source?: 'portal' | 'env' | 'client' | 'none';
              scriptUrl?: string;
              designatedBookingEmails?: string;
            };
            setMailerConfigured(Boolean(mailerJson.configured));
            setMailerSource(mailerJson.source || 'none');
            setMailerScriptUrl(mailerJson.scriptUrl || '');
            setMailerEmails(mailerJson.designatedBookingEmails || '');
          }
        } catch {
          // Non-fatal: primary role data already loaded
        }
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'Failed to load data.');
      } finally {
        setDataLoading(false);
      }
    },
    [cloudMode, fetchCloudData]
  );

  useEffect(() => {
    if (!cloudMode) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const email = user?.email?.toLowerCase() || '';
      if (email === RECEPTIONIST_AUTH_EMAIL) {
        setAuthError('');
        setSessionToken('firebase-receptionist');
        setSessionRole('receptionist');
      } else if (email === ADMIN_AUTH_EMAIL) {
        setAuthError('');
        setSessionToken('firebase-admin');
        setSessionRole('admin');
      }
    });
    return () => unsubscribe();
  }, [cloudMode]);

  useEffect(() => {
    if (sessionToken && sessionRole) {
      void fetchRoleData(sessionRole, sessionToken);
    } else if (!cloudMode) {
      void fetchPortalStatus();
    }
  }, [sessionRole, sessionToken, cloudMode, fetchPortalStatus, fetchRoleData]);

  useEffect(() => {
    if (!notifyTargetBooking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifyTargetBooking(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notifyTargetBooking]);

  const handleLockAndSignOut = async () => {
    if (cloudMode) {
      await signOutUser().catch(() => {});
    }
    setSessionToken('');
    setSessionRole(null);
    setPassword('');
    setBookings([]);
    setReceipts([]);
    setBookingSummaries([]);
    setExpandedReceiptRef(null);
    setNotifyTargetBooking(null);
    setShowMailerPanel(false);
    setMailerFeedback(null);
    setActionBanner(null);
    setShowRoomDock(true);
    setShowCalendarDock(false);
    setCalendarExpanded(false);
    setShowQrScannerModal(false);
    setQrPassBooking(null);
    setBookingSearch('');
    setBookingStatusFilter('all');
    setReceiptSearch('');
    setReceiptFilter('all');
    setAuthError('');
    setDataError('');
    if (!cloudMode) {
      void fetchPortalStatus();
    }
  };

  const handleSetupPasswords = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (setupReceptionistPass.trim().length < 6 || setupAdminPass.trim().length < 6) {
      setAuthError('Both passwords must be at least 6 characters long.');
      return;
    }
    if (setupReceptionistPass.trim() === setupAdminPass.trim()) {
      setAuthError('Use two different passwords for Receptionist and Administrator.');
      return;
    }

    setSetupSaving(true);
    try {
      const res = await fetch('/api/staff/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receptionistPassword: setupReceptionistPass.trim(),
          adminPassword: setupAdminPass.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setAuthError(json.error || 'Could not save staff passwords.');
        return;
      }
      setSetupReceptionistPass('');
      setSetupAdminPass('');
      await fetchPortalStatus();
    } catch {
      setAuthError('Network error while saving passwords.');
    } finally {
      setSetupSaving(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const trimmed = password.trim();
    if (!trimmed) {
      setAuthError('Enter your portal password.');
      return;
    }

    setAuthSubmitting(true);
    try {
      if (cloudMode) {
        let firstCode = '';
        try {
          await signInWithStaffPassword(RECEPTIONIST_AUTH_EMAIL, trimmed);
          setPassword('');
          setSessionToken('firebase-receptionist');
          setSessionRole('receptionist');
          return;
        } catch (err) {
          firstCode = (err as { code?: string })?.code || '';
          if (firstCode === 'auth/operation-not-allowed') {
            setAuthError(
              'Enable Email/Password sign-in in Firebase Console → Authentication → Sign-in method.'
            );
            return;
          }
          if (firstCode === 'auth/too-many-requests') {
            setAuthError('Too many failed attempts. Please wait a moment and try again.');
            return;
          }
          if (firstCode === 'auth/network-request-failed') {
            setAuthError('Network error while connecting to Firebase Authentication. Check your internet connection.');
            return;
          }
        }

        try {
          await signInWithStaffPassword(ADMIN_AUTH_EMAIL, trimmed);
          setPassword('');
          setSessionToken('firebase-admin');
          setSessionRole('admin');
          return;
        } catch (err2) {
          const secondCode = (err2 as { code?: string })?.code || '';
          if (secondCode === 'auth/operation-not-allowed') {
            setAuthError(
              'Enable Email/Password sign-in in Firebase Console → Authentication → Sign-in method.'
            );
            return;
          }
          if (secondCode === 'auth/network-request-failed') {
            setAuthError('Network error while connecting to Firebase Authentication. Check your internet connection.');
            return;
          }
          if (firstCode === 'auth/user-not-found' && secondCode === 'auth/user-not-found') {
            setAuthError(
              'Staff password accounts are not created yet in Firebase Console → Authentication → Users.'
            );
            return;
          }
          setAuthError('Incorrect portal password.');
          return;
        }
      }

      const res = await fetch('/api/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: trimmed,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        role?: StaffRole;
        token?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.token || !json.role) {
        setAuthError(json.error || 'Incorrect portal password.');
        return;
      }
      setPassword('');
      setSessionToken(json.token);
      setSessionRole(json.role);
    } catch {
      setAuthError('Unable to sign in. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleBookingStatusChange = async (bookingRef: string, status: BookingStatus) => {
    if (!sessionToken || sessionRole !== 'receptionist') return;
    setUpdatingBookingRef(bookingRef);
    setDataError('');
    setActionBanner(null);
    try {
      if (cloudMode) {
        const target = bookings.find((b) => b.bookingRef === bookingRef);
        if (!target) {
          setDataError('Booking not found.');
          return;
        }
        let nextMailStatus = target.mailStatus;
        let mailMsg = '';
        if (status === 'confirmed') {
          const paymentLabel = getPaymentLabel(target.paymentMethod);
          const mailRes = await sendGuestNotificationViaGoogleScript(
            mailerScriptUrl || DEFAULT_GOOGLE_SCRIPT_URL,
            {
              emailType: 'booking_confirmed',
              templateId: 'booking_confirmed',
              bookingRef: target.bookingRef,
              roomName: target.roomName,
              checkIn: target.checkIn,
              checkOut: target.checkOut,
              nights: target.nights,
              adults: target.adults,
              children: target.children,
              roomsCount: target.roomsCount,
              guestName: target.guestName,
              guestEmail: target.guestEmail,
              guestPhone: target.guestPhone,
              arrivalTime: target.arrivalTime,
              paymentMethod: target.paymentMethod,
              paymentLabel,
              payerAccountName: target.payerAccountName,
              paymentReference: target.paymentReference,
              resortEmail: mailerEmails || DEFAULT_RESORT_SETTINGS.resortEmail,
            }
          );
          nextMailStatus = mailRes.status;
          mailMsg = mailRes.message;
        }
        await updateDoc(doc(db, 'bookings', bookingRef), {
          status,
          mailStatus: nextMailStatus,
          updatedAt: serverTimestamp(),
        });
        setBookings((prev) =>
          prev.map((item) =>
            item.bookingRef === bookingRef
              ? { ...item, status, mailStatus: nextMailStatus, updatedAt: new Date().toISOString() }
              : item
          )
        );
        setActionBanner({
          tone: status === 'confirmed' && nextMailStatus === 'sent' ? 'success' : 'info',
          text:
            status === 'confirmed'
              ? mailMsg || `Booking ${bookingRef} confirmed for ${target.guestEmail}.`
              : `Booking ${bookingRef} status updated to ${status}.`,
        });
        return;
      }

      const res = await fetch(`/api/staff/bookings/${encodeURIComponent(bookingRef)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        booking?: StaffBookingItem;
        mailStatus?: 'sent' | 'not_configured' | 'failed';
        mailMessage?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.booking) {
        setDataError(json.error || 'Failed to update booking status.');
        return;
      }
      setBookings((prev) =>
        prev.map((item) => (item.bookingRef === bookingRef ? json.booking! : item))
      );
      if (status === 'confirmed') {
        setActionBanner({
          tone: json.mailStatus === 'sent' ? 'success' : 'info',
          text:
            json.mailMessage ||
            `Booking ${bookingRef} confirmed for ${json.booking.guestEmail}.`,
        });
      } else {
        setActionBanner({
          tone: 'info',
          text: `Booking ${bookingRef} status updated to ${status}.`,
        });
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Could not update booking status.');
    } finally {
      setUpdatingBookingRef(null);
    }
  };

  const openNotifyDialog = (booking: StaffBookingItem) => {
    setNotifyTargetBooking(booking);
    setNotifyTemplateId(
      booking.paymentMethod === 'pay-on-arrival' && booking.status === 'pending'
        ? 'pencil_reminder'
        : 'booking_confirmed'
    );
    setNotifyCustomMessage('');
    setNotifyModalError('');
  };

  const handleSendGuestNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || sessionRole !== 'receptionist' || !notifyTargetBooking) return;

    if (notifyTemplateId === 'custom_note' && !notifyCustomMessage.trim()) {
      setNotifyModalError('Please enter your message before sending a custom note.');
      return;
    }

    setSendingNotify(true);
    setNotifyModalError('');
    try {
      if (cloudMode) {
        const paymentLabel = getPaymentLabel(notifyTargetBooking.paymentMethod);
        const mailRes = await sendGuestNotificationViaGoogleScript(
          mailerScriptUrl || DEFAULT_GOOGLE_SCRIPT_URL,
          {
            emailType:
              notifyTemplateId === 'booking_confirmed'
                ? 'booking_confirmed'
                : 'guest_notification',
            templateId: notifyTemplateId,
            customMessage: notifyCustomMessage.trim(),
            bookingRef: notifyTargetBooking.bookingRef,
            roomName: notifyTargetBooking.roomName,
            checkIn: notifyTargetBooking.checkIn,
            checkOut: notifyTargetBooking.checkOut,
            nights: notifyTargetBooking.nights,
            adults: notifyTargetBooking.adults,
            children: notifyTargetBooking.children,
            roomsCount: notifyTargetBooking.roomsCount,
            guestName: notifyTargetBooking.guestName,
            guestEmail: notifyTargetBooking.guestEmail,
            guestPhone: notifyTargetBooking.guestPhone,
            arrivalTime: notifyTargetBooking.arrivalTime,
            paymentMethod: notifyTargetBooking.paymentMethod,
            paymentLabel,
            payerAccountName: notifyTargetBooking.payerAccountName,
            paymentReference: notifyTargetBooking.paymentReference,
            resortEmail: mailerEmails || DEFAULT_RESORT_SETTINGS.resortEmail,
          }
        );
        if (!mailRes.ok) {
          setNotifyModalError(mailRes.message);
          return;
        }
        await updateDoc(doc(db, 'bookings', notifyTargetBooking.bookingRef), {
          mailStatus: mailRes.status,
          updatedAt: serverTimestamp(),
        });
        setBookings((prev) =>
          prev.map((item) =>
            item.bookingRef === notifyTargetBooking.bookingRef
              ? { ...item, mailStatus: mailRes.status, updatedAt: new Date().toISOString() }
              : item
          )
        );
        setActionBanner({
          tone: mailRes.status === 'sent' ? 'success' : 'info',
          text: mailRes.message,
        });
        setNotifyTargetBooking(null);
        setNotifyCustomMessage('');
        return;
      }

      const res = await fetch(
        `/api/staff/bookings/${encodeURIComponent(notifyTargetBooking.bookingRef)}/notify`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({
            templateId: notifyTemplateId,
            customMessage: notifyCustomMessage.trim(),
          }),
        }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        mailStatus?: 'sent' | 'not_configured' | 'failed';
        message?: string;
        booking?: StaffBookingItem;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setNotifyModalError(json.error || 'Unable to send notification email.');
        return;
      }
      if (json.booking) {
        setBookings((prev) =>
          prev.map((item) =>
            item.bookingRef === json.booking!.bookingRef ? json.booking! : item
          )
        );
      }
      setActionBanner({
        tone: json.mailStatus === 'sent' ? 'success' : 'info',
        text:
          json.message ||
          `Email dispatch processed for ${notifyTargetBooking.guestEmail}.`,
      });
      setNotifyTargetBooking(null);
      setNotifyCustomMessage('');
    } catch {
      setNotifyModalError('Network error while contacting notification mailer.');
    } finally {
      setSendingNotify(false);
    }
  };

  const handleSaveMailerConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setMailerSaving(true);
    setMailerFeedback(null);
    try {
      if (cloudMode) {
        if (!auth.currentUser) {
          setMailerFeedback({ tone: 'error', text: 'Unlock the portal with your password first.' });
          return;
        }
        const cfgRef = doc(db, 'resort_settings', 'public_config');
        const snap = await getDoc(cfgRef);
        const existing = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
        const nextUrl = (mailerScriptUrl.trim() || DEFAULT_GOOGLE_SCRIPT_URL).slice(0, 500);
        const nextEmail = (mailerEmails.trim() || DEFAULT_RESORT_SETTINGS.resortEmail).slice(0, 120);
        if (nextUrl && !nextUrl.startsWith('https://script.google.com/macros/s/')) {
          setMailerFeedback({
            tone: 'error',
            text: 'Enter a valid deployed Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).',
          });
          return;
        }
        if (nextEmail.length < 3) {
          setMailerFeedback({
            tone: 'error',
            text: 'Enter a valid designated resort email address.',
          });
          return;
        }
        await setDoc(cfgRef, {
          googleScriptUrl: nextUrl,
          resortEmail: nextEmail,
          resortPhone: String(existing.resortPhone || DEFAULT_RESORT_SETTINGS.resortPhone).slice(0, 40),
          checkInTime: String(existing.checkInTime || DEFAULT_RESORT_SETTINGS.checkInTime).slice(0, 40),
          checkOutTime: String(existing.checkOutTime || DEFAULT_RESORT_SETTINGS.checkOutTime).slice(0, 40),
          depositNotice: String(existing.depositNotice || DEFAULT_RESORT_SETTINGS.depositNotice).slice(0, 300),
          promoNotice: String(existing.promoNotice || DEFAULT_RESORT_SETTINGS.promoNotice).slice(0, 240),
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
        setMailerConfigured(Boolean(nextUrl));
        setMailerSource('portal');
        setMailerScriptUrl(nextUrl);
        setMailerEmails(nextEmail);
        setMailerFeedback({
          tone: 'success',
          text: 'Apps Script mailer settings saved to Firestore.',
        });
        return;
      }

      const res = await fetch('/api/staff/mailer-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          scriptUrl: mailerScriptUrl.trim(),
          designatedBookingEmails: mailerEmails.trim(),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        configured?: boolean;
        source?: 'portal' | 'env' | 'client' | 'none';
        scriptUrl?: string;
        designatedBookingEmails?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setMailerFeedback({
          tone: 'error',
          text: json.error || 'Could not save mailer configuration.',
        });
        return;
      }
      setMailerConfigured(Boolean(json.configured));
      setMailerSource(json.source || 'none');
      setMailerScriptUrl(json.scriptUrl || '');
      setMailerEmails(json.designatedBookingEmails || '');
      setMailerFeedback({
        tone: 'success',
        text: json.configured
          ? 'Apps Script mailer settings saved. All booking confirmations and guest notifications will use this deployment.'
          : 'Mailer URL cleared.',
      });
    } catch (err) {
      setMailerFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Error while saving mailer configuration.',
      });
    } finally {
      setMailerSaving(false);
    }
  };

  const handleTestMailerConfig = async () => {
    if (!sessionToken) return;
    setMailerTesting(true);
    setMailerFeedback(null);
    try {
      if (cloudMode) {
        const targetUrl = (mailerScriptUrl || DEFAULT_GOOGLE_SCRIPT_URL).trim();
        const res = await fetch(targetUrl);
        const text = await res.text();
        if (/<!doctype|<html|ServiceLogin|accounts\.google\.com/i.test(text)) {
          setMailerFeedback({
            tone: 'error',
            text: 'Google Apps Script returned a login/HTML page. Set "Execute as: Me" and "Who has access: Anyone", then redeploy.',
          });
          return;
        }
        const json = JSON.parse(text) as {
          ok?: boolean;
          service?: string;
          version?: string;
          remainingDailyMailQuota?: number | null;
        };
        if (!res.ok || !json.ok) {
          setMailerFeedback({
            tone: 'error',
            text: 'Apps Script connection test did not return ok.',
          });
          return;
        }
        const quotaNote =
          typeof json.remainingDailyMailQuota === 'number'
            ? ` Remaining daily Gmail quota: ${json.remainingDailyMailQuota}.`
            : '';
        setMailerFeedback({
          tone: 'success',
          text: `Connected to ${json.service || 'Apps Script Mailer'}${
            json.version ? ` (${json.version})` : ''
          }.${quotaNote}`,
        });
        return;
      }

      const res = await fetch('/api/staff/mailer-config/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ scriptUrl: mailerScriptUrl.trim() }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        service?: string;
        version?: string;
        remainingDailyMailQuota?: number | null;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setMailerFeedback({
          tone: 'error',
          text: json.error || 'Apps Script connection test failed.',
        });
        return;
      }
      const quotaNote =
        typeof json.remainingDailyMailQuota === 'number'
          ? ` Remaining daily Gmail quota: ${json.remainingDailyMailQuota}.`
          : '';
      setMailerFeedback({
        tone: 'success',
        text: `Connected to ${json.service || 'Apps Script Mailer'}${
          json.version ? ` (${json.version})` : ''
        }.${quotaNote}`,
      });
    } catch {
      setMailerFeedback({
        tone: 'error',
        text: 'Network error while testing Google Apps Script URL.',
      });
    } finally {
      setMailerTesting(false);
    }
  };

  const handleReceiptUpdate = async (
    bookingRef: string,
    verificationStatus: ReceiptVerificationStatus
  ) => {
    if (!sessionToken || sessionRole !== 'admin') return;
    setUpdatingReceiptRef(bookingRef);
    setDataError('');
    setActionBanner(null);
    try {
      const adminNotes = (notesDraft[bookingRef] || '').trim().slice(0, 240);
      if (cloudMode) {
        await updateDoc(doc(db, 'payment_receipts', bookingRef), {
          verificationStatus,
          adminNotes,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'bookings', bookingRef), {
          receiptStatus: verificationStatus,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        setReceipts((prev) =>
          prev.map((item) =>
            item.bookingRef === bookingRef
              ? { ...item, verificationStatus, adminNotes }
              : item
          )
        );
        setActionBanner({
          tone: verificationStatus === 'flagged' ? 'info' : 'success',
          text: `Receipt ${bookingRef} updated (${verificationStatus}${
            adminNotes ? ' · note saved' : ''
          }).`,
        });
        return;
      }

      const res = await fetch(`/api/staff/receipts/${encodeURIComponent(bookingRef)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ verificationStatus, adminNotes }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        receipt?: PaymentReceiptRecord;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.receipt) {
        setDataError(json.error || 'Failed to update payment receipt.');
        return;
      }
      setReceipts((prev) =>
        prev.map((item) => (item.bookingRef === bookingRef ? json.receipt! : item))
      );
      setActionBanner({
        tone: verificationStatus === 'flagged' ? 'info' : 'success',
        text: `Receipt ${bookingRef} updated (${verificationStatus}${
          adminNotes ? ' · note saved' : ''
        }).`,
      });
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Could not update receipt verification.'
      );
    } finally {
      setUpdatingReceiptRef(null);
    }
  };

  const handleUpdateRoomStatus = async (
    room: RoomType,
    operationalStatus: RoomOperationalStatus,
    availableUnits: number,
    options?: { suppressBanner?: boolean }
  ): Promise<boolean> => {
    if (!sessionToken || !sessionRole) return false;
    setUpdatingRoomId(room.id);
    setDataError('');
    if (!options?.suppressBanner) {
      setActionBanner(null);
    }
    const cleanUnits = Number.isFinite(availableUnits)
      ? Math.min(100, Math.max(0, Math.floor(availableUnits)))
      : 0;
    const nextIsAvailable =
      operationalStatus === 'available' ||
      (operationalStatus === 'reserved' && cleanUnits > 0);
    try {
      if (cloudMode) {
        const uid = auth.currentUser?.uid || '';
        if (!uid) {
          setDataError('Session expired. Unlock portal again.');
          return false;
        }
        await setDoc(doc(db, 'rooms', room.id), {
          id: room.id.slice(0, 64),
          slotKey: room.slotKey.slice(0, 64),
          name: room.name.slice(0, 100),
          kicker: room.kicker.slice(0, 80),
          description: room.description.slice(0, 600),
          capacityLabel: room.capacityLabel.slice(0, 120),
          sizeSqm: Math.max(1, Math.min(1000, Number(room.sizeSqm) || 32)),
          bedConfig: room.bedConfig.slice(0, 100),
          maxAdults: Math.max(1, Math.min(30, Number(room.maxAdults) || 2)),
          maxChildren: Math.max(0, Math.min(30, Number(room.maxChildren) || 0)),
          nightlyRate: Math.max(0, Math.min(500000, Number(room.nightlyRate) || 0)),
          inclusions: (room.inclusions || []).slice(0, 10).map((item) => item.slice(0, 120)),
          isAvailable: nextIsAvailable,
          availableUnits: cleanUnits,
          operationalStatus,
          imageUrl: (room.imageUrl || '').slice(0, 350000),
          displayOrder: Math.max(0, Math.min(100, Number(room.displayOrder) || 0)),
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        const res = await fetch(`/api/staff/rooms/${encodeURIComponent(room.id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({
            operationalStatus,
            availableUnits: cleanUnits,
            isAvailable: nextIsAvailable,
          }),
        });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(j.error || 'Could not update room status.');
        }
      }

      setRoomsList((prev) =>
        prev.map((item) =>
          item.id === room.id
            ? {
                ...item,
                operationalStatus,
                availableUnits: cleanUnits,
                isAvailable: nextIsAvailable,
              }
            : item
        )
      );
      if (!options?.suppressBanner) {
        setActionBanner({
          tone: 'success',
          text: `${room.name} updated to ${ROOM_STATUS_META[operationalStatus].label} (${cleanUnits} open units). Live on guest booking page.`,
        });
      }
      return true;
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to update room status.');
      return false;
    } finally {
      setUpdatingRoomId(null);
    }
  };

  const handleRecordArrival = async (
    bookingRef: string,
    markRoomOccupied: boolean
  ): Promise<boolean> => {
    if (!sessionToken || sessionRole !== 'receptionist') return false;
    setCheckingInBookingRef(bookingRef);
    setDataError('');
    setActionBanner(null);
    const nowIso = new Date().toISOString();
    try {
      if (cloudMode) {
        const target = bookings.find((b) => b.bookingRef === bookingRef);
        if (!target) {
          setDataError('Booking not found.');
          return false;
        }
        await updateDoc(doc(db, 'bookings', bookingRef), {
          status: 'confirmed',
          checkInStatus: 'checked-in',
          checkedInAt: nowIso,
          updatedAt: serverTimestamp(),
        });
        setBookings((prev) =>
          prev.map((b) =>
            b.bookingRef === bookingRef
              ? {
                  ...b,
                  status: 'confirmed',
                  checkInStatus: 'checked-in',
                  checkedInAt: nowIso,
                  updatedAt: nowIso,
                }
              : b
          )
        );
        let roomSyncFailed = false;
        if (markRoomOccupied) {
          const room = roomsList.find((r) => r.id === target.roomId);
          if (room) {
            const nextUnits = Math.max(
              0,
              (room.availableUnits || 0) - Math.max(1, target.roomsCount || 1)
            );
            const nextStatus: RoomOperationalStatus =
              nextUnits === 0
                ? 'occupied'
                : room.operationalStatus === 'available' || room.operationalStatus === 'reserved'
                ? room.operationalStatus
                : 'reserved';
            const roomOk = await handleUpdateRoomStatus(room, nextStatus, nextUnits, {
              suppressBanner: true,
            });
            roomSyncFailed = !roomOk;
          }
        }
        setActionBanner({
          tone: roomSyncFailed ? 'info' : 'success',
          text: roomSyncFailed
            ? `Guest arrival checked in for ${bookingRef} (${target.guestName}), but room unit sync failed.`
            : `Guest arrival checked in for ${bookingRef} (${target.guestName}).`,
        });
        return true;
      }

      const res = await fetch(
        `/api/staff/bookings/${encodeURIComponent(bookingRef)}/checkin`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({ markRoomOccupied }),
        }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        booking?: StaffBookingItem;
        roomStatuses?: Record<
          string,
          {
            operationalStatus?: RoomOperationalStatus;
            isAvailable?: boolean;
            availableUnits?: number;
          }
        >;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.booking) {
        setDataError(json.error || 'Could not record QR check-in arrival.');
        return false;
      }
      setBookings((prev) =>
        prev.map((b) => (b.bookingRef === bookingRef ? json.booking! : b))
      );
      if (json.roomStatuses) {
        const rs = json.roomStatuses;
        setRoomsList((prev) =>
          prev.map((r) =>
            rs[r.id]
              ? {
                  ...r,
                  operationalStatus: rs[r.id].operationalStatus || r.operationalStatus,
                  isAvailable:
                    typeof rs[r.id].isAvailable === 'boolean'
                      ? rs[r.id].isAvailable!
                      : r.isAvailable,
                  availableUnits:
                    typeof rs[r.id].availableUnits === 'number'
                      ? rs[r.id].availableUnits!
                      : r.availableUnits,
                }
              : r
          )
        );
      }
      setActionBanner({
        tone: 'success',
        text: `Guest arrival checked in for ${bookingRef} (${json.booking.guestName}).`,
      });
      return true;
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Check-in failed.');
      return false;
    } finally {
      setCheckingInBookingRef(null);
    }
  };

  const calendarBookings: CalendarBookingItem[] = useMemo(
    () =>
      bookings.map((b) => ({
        bookingRef: b.bookingRef,
        roomId: b.roomId,
        roomName: b.roomName,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        nights: b.nights,
        adults: b.adults,
        children: b.children,
        roomsCount: b.roomsCount,
        status: b.status,
        paymentMethod: b.paymentMethod,
        receiptStatus: b.receiptStatus,
        checkInStatus: b.checkInStatus,
        createdAt: b.createdAt,
      })),
    [bookings]
  );

  const openRoomUnitsCount = useMemo(
    () =>
      roomsList.reduce((sum, room) => {
        const st = room.operationalStatus || (room.isAvailable ? 'available' : 'occupied');
        if (st === 'occupied' || st === 'cleaning' || st === 'maintenance') return sum;
        return sum + Math.max(0, room.availableUnits || 0);
      }, 0),
    [roomsList]
  );

  const checkedInCount = useMemo(
    () => bookings.filter((b) => b.checkInStatus === 'checked-in' && b.status !== 'cancelled').length,
    [bookings]
  );

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (bookingStatusFilter !== 'all' && b.status !== bookingStatusFilter) return false;
      if (!q) return true;
      return (
        b.bookingRef.toLowerCase().includes(q) ||
        b.guestName.toLowerCase().includes(q) ||
        b.guestEmail.toLowerCase().includes(q) ||
        b.guestPhone.toLowerCase().includes(q) ||
        b.roomName.toLowerCase().includes(q)
      );
    });
  }, [bookings, bookingSearch, bookingStatusFilter]);

  const bookingCounts = useMemo(
    () => ({
      total: bookings.length,
      pending: bookings.filter((b) => b.status === 'pending').length,
      confirmed: bookings.filter((b) => b.status === 'confirmed').length,
      cancelled: bookings.filter((b) => b.status === 'cancelled').length,
    }),
    [bookings]
  );

  const filteredReceipts = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return receipts.filter((r) => {
      if (receiptFilter !== 'all' && r.verificationStatus !== receiptFilter) return false;
      if (!q) return true;
      return (
        r.bookingRef.toLowerCase().includes(q) ||
        r.payerAccountName.toLowerCase().includes(q) ||
        r.paymentReference.toLowerCase().includes(q) ||
        r.roomName.toLowerCase().includes(q) ||
        r.paymentLabel.toLowerCase().includes(q)
      );
    });
  }, [receipts, receiptSearch, receiptFilter]);

  const receiptCounts = useMemo(
    () => ({
      total: receipts.length,
      pending: receipts.filter((r) => r.verificationStatus === 'pending').length,
      verified: receipts.filter((r) => r.verificationStatus === 'verified').length,
      flagged: receipts.filter((r) => r.verificationStatus === 'flagged').length,
    }),
    [receipts]
  );

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#081B33] flex flex-col">
      {/* Dedicated Portal Header Bar */}
      <header className="sticky top-0 z-40 bg-[#081B33]/95 backdrop-blur-xl text-white border-b border-[#C59B38]/40 shadow-[0_8px_24px_-12px_rgba(6,20,38,0.5)]">
        <div className="max-w-[1200px] mx-auto px-6 h-[76px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-[#FAF9F5] border border-[#C59B38]/80 p-1 flex items-center justify-center shrink-0">
              <img
                src={OFFICIAL_LOGO_URL}
                alt="Pearl of Morong Seal"
                className="w-full h-full object-contain mix-blend-multiply"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium tracking-wider uppercase text-[#E4C572] truncate">
                {sessionRole === 'receptionist'
                  ? 'Receptionist Desk · All Bookings'
                  : sessionRole === 'admin'
                  ? 'Administrator Vault · Receipts & Booking Status'
                  : 'Pearl of Morong · Password-Locked Portal'}
              </p>
              <h1 className="text-base sm:text-lg font-semibold text-white truncate">
                Pearl of Morong Staff Portal
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {sessionToken && sessionRole && (
              <>
                <button
                  type="button"
                  onClick={() => void fetchRoleData(sessionRole, sessionToken)}
                  disabled={dataLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-glass-light cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLockAndSignOut()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Lock Portal</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onBackToResort}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-glass-light cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#E4C572]" />
              <span>Back to Resort</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Dedicated Webpage Body */}
      <main
        className={`flex-1 w-full mx-auto px-6 py-8 sm:py-10 ${
          sessionRole === 'receptionist' && (showRoomDock || showCalendarDock)
            ? 'max-w-[1380px]'
            : 'max-w-[1200px]'
        }`}
      >
        {!sessionToken || !sessionRole ? (
          <div className="max-w-md mx-auto py-8">
            {loadingStatus && !portalStatus ? (
              <div className="text-center py-12 text-sm text-[#42546B]">
                Checking portal security status...
              </div>
            ) : !cloudMode && portalStatus && !portalStatus.configured ? (
              <form
                onSubmit={handleSetupPasswords}
                className="bg-white/85 backdrop-blur-md border border-[#DFD8C5] rounded-2xl p-7 sm:p-8 space-y-5 shadow-[0_18px_40px_-18px_rgba(8,27,51,0.18)]"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#081B33] text-[#E4C572] flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
                      First-Time Portal Lock Setup
                    </p>
                    <h2 className="text-xl font-semibold text-[#081B33] mt-0.5">
                      Create Staff &amp; Admin Passwords
                    </h2>
                    <p className="text-xs text-[#42546B] mt-1 leading-relaxed">
                      Set distinct passwords for Receptionist (detailed bookings) and Administrator (payment receipts &amp; booking status).
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-receptionist-pass"
                    className="block text-xs font-medium text-[#42546B] mb-1.5"
                  >
                    Receptionist Password (min. 6 characters)
                  </label>
                  <input
                    id="setup-receptionist-pass"
                    type="password"
                    required
                    minLength={6}
                    value={setupReceptionistPass}
                    onChange={(e) => setSetupReceptionistPass(e.target.value)}
                    placeholder="Enter Receptionist password"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="setup-admin-pass"
                    className="block text-xs font-medium text-[#42546B] mb-1.5"
                  >
                    Administrator Password (min. 6 characters, distinct)
                  </label>
                  <input
                    id="setup-admin-pass"
                    type="password"
                    required
                    minLength={6}
                    value={setupAdminPass}
                    onChange={(e) => setSetupAdminPass(e.target.value)}
                    placeholder="Enter Administrator password"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>

                {authError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={setupSaving}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl btn-glass-gold cursor-pointer disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" />
                  <span>{setupSaving ? 'Saving Passwords...' : 'Save Passwords & Lock Portal'}</span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleLogin}
                className="bg-white/85 backdrop-blur-md border border-[#DFD8C5] rounded-2xl p-7 sm:p-8 space-y-5 shadow-[0_18px_40px_-18px_rgba(8,27,51,0.18)]"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#081B33] text-[#E4C572] flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
                      Restricted Access
                    </p>
                    <h2 className="text-xl font-semibold text-[#081B33] mt-0.5">
                      Unlock Resort Portal
                    </h2>
                    <p className="text-xs text-[#42546B] mt-1 leading-relaxed">
                      Enter your assigned password to open the bookings desk or administrator page.
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="portal-password"
                    className="block text-xs font-medium text-[#42546B] mb-1.5"
                  >
                    Portal Password
                  </label>
                  <div className="relative">
                    <input
                      id="portal-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoFocus
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password for your page"
                      className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#081B33] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {authError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl btn-glass-gold cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{authSubmitting ? 'Verifying...' : 'Unlock Portal'}</span>
                </button>
              </form>
            )}
          </div>
        ) : sessionRole === 'receptionist' ? (
          /* SIMPLIFIED MULTI-TASKING RECEPTIONIST DESK */
          <div className="space-y-5">
            {/* Compact Toolbar & Multi-Task Dock Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#DFD8C5]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E6D20]">
                  Receptionist Multi-Task Desk
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-1">
                  <h2 className="text-2xl font-semibold text-[#081B33]">Bookings &amp; Front Desk</h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#42546B]">
                    <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#DFD8C5] font-mono tabular-nums">
                      <strong className="text-[#081B33]">{bookingCounts.pending}</strong> pending
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#DFD8C5] font-mono tabular-nums">
                      <strong className="text-emerald-700">{bookingCounts.confirmed}</strong> confirmed
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#DFD8C5] font-mono tabular-nums">
                      <strong className="text-[#081B33]">{checkedInCount}</strong> checked in
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#DFD8C5] font-mono tabular-nums">
                      <strong className="text-[#8E6D20]">{openRoomUnitsCount}</strong> open units
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowQrScannerModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl btn-glass-gold cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR Check-In</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowRoomDock((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl cursor-pointer whitespace-nowrap ${
                    showRoomDock ? 'btn-glass-dark' : 'btn-glass-pearl'
                  }`}
                >
                  <BedDouble className="w-3.5 h-3.5" />
                  <span>Room Status</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCalendarDock((prev) => {
                      const next = !prev;
                      if (!next) setCalendarExpanded(false);
                      return next;
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl cursor-pointer whitespace-nowrap ${
                    showCalendarDock ? 'btn-glass-dark' : 'btn-glass-pearl'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Calendar</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMailerFeedback(null);
                    setShowMailerPanel((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl btn-glass-pearl cursor-pointer whitespace-nowrap"
                >
                  <Mail className="w-3.5 h-3.5 text-[#8E6D20]" />
                  <span>{mailerConfigured ? 'Mailer' : 'Setup Mailer'}</span>
                </button>

                <button
                  type="button"
                  disabled={bookings.length === 0}
                  onClick={() => {
                    const target = filteredBookings[0] || bookings[0];
                    if (target) openNotifyDialog(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl btn-glass-pearl cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <Bell className="w-3.5 h-3.5 text-[#8E6D20]" />
                  <span>Email Guest</span>
                </button>
              </div>
            </div>

            {showMailerPanel && (
              <form
                onSubmit={handleSaveMailerConfig}
                className="bg-white/95 border border-[#C59B38]/60 rounded-xl p-5 space-y-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6D20]">
                      Google Apps Script Web App Integration ({mailerConfigured ? `Active via ${mailerSource}` : 'Not Configured'})
                    </p>
                    <p className="text-xs text-[#42546B] mt-0.5">
                      Paste your deployed <code className="font-mono">/exec</code> Google Apps Script Web App URL so booking confirmations and guest notifications send automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMailerPanel(false)}
                    aria-label="Close mailer settings"
                    className="p-1 text-[#64748B] hover:text-[#081B33] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="staff-gas-url"
                      className="block text-xs font-medium text-[#42546B] mb-1.5"
                    >
                      Apps Script Web App URL (/exec)
                    </label>
                    <input
                      id="staff-gas-url"
                      type="url"
                      value={mailerScriptUrl}
                      onChange={(e) => setMailerScriptUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="staff-gas-emails"
                      className="block text-xs font-medium text-[#42546B] mb-1.5"
                    >
                      Designated Resort Desk Emails (Comma-Separated)
                    </label>
                    <input
                      id="staff-gas-emails"
                      type="text"
                      value={mailerEmails}
                      onChange={(e) => setMailerEmails(e.target.value)}
                      placeholder="frontdesk@pearlofmorong.ph, manager@pearlofmorong.ph"
                      className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                  </div>
                </div>

                {mailerFeedback && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                      mailerFeedback.tone === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {mailerFeedback.tone === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{mailerFeedback.text}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={mailerTesting || !mailerScriptUrl.trim()}
                    onClick={() => void handleTestMailerConfig()}
                    className="px-4 py-2 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer disabled:opacity-50"
                  >
                    {mailerTesting ? 'Testing Connection...' : 'Test Apps Script Connection'}
                  </button>
                  <button
                    type="submit"
                    disabled={mailerSaving}
                    className="px-4 py-2 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-50"
                  >
                    {mailerSaving ? 'Saving...' : 'Save Mailer Settings'}
                  </button>
                </div>
              </form>
            )}

            {actionBanner && (
              <div
                className={`p-3 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                  actionBanner.tone === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : actionBanner.tone === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-start gap-2">
                  <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{actionBanner.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionBanner(null)}
                  aria-label="Dismiss notification banner"
                  className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {dataError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{dataError}</span>
              </div>
            )}

            {showCalendarDock && calendarExpanded && (
              <div className="bg-white/95 border border-[#C59B38]/60 rounded-2xl p-5">
                <StaffCalendarPanel
                  bookings={calendarBookings}
                  compact={false}
                  onToggleExpand={() => setCalendarExpanded(false)}
                  onInspectBooking={(ref) => {
                    setBookingSearch(ref);
                    setBookingStatusFilter('all');
                    setCalendarExpanded(false);
                  }}
                  onOpenQrPass={(ref) => {
                    const found = bookings.find((b) => b.bookingRef === ref);
                    if (found) setQrPassBooking(found);
                  }}
                />
              </div>
            )}

            {/* Split Multitasking Grid: Left = Bookings Queue, Right = Sidekick Dock (Room Status & Calendar) */}
            <div
              className={`grid grid-cols-1 gap-6 items-start ${
                showRoomDock || (showCalendarDock && !calendarExpanded)
                  ? 'lg:grid-cols-12'
                  : ''
              }`}
            >
              {/* Left / Main Column: Bookings Queue */}
              <div
                className={`space-y-4 ${
                  showRoomDock || (showCalendarDock && !calendarExpanded)
                    ? 'lg:col-span-7'
                    : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bookingSearch}
                      onChange={(e) => setBookingSearch(e.target.value)}
                      placeholder="Search ref, guest, email, phone..."
                      className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-[#DFD8C5] rounded-xl text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                    {bookingSearch && (
                      <button
                        type="button"
                        onClick={() => setBookingSearch('')}
                        aria-label="Clear booking search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#081B33] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl glass-segmented shrink-0">
                    {(['all', 'pending', 'confirmed', 'cancelled'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setBookingStatusFilter(status)}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer transition-all ${
                          bookingStatusFilter === status
                            ? 'btn-glass-dark'
                            : 'text-[#42546B] hover:text-[#081B33]'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                {dataLoading && bookings.length === 0 ? (
                  <div className="text-center py-12 text-sm text-[#42546B]">
                    Loading resort bookings...
                  </div>
                ) : filteredBookings.length === 0 ? (
                  <div className="bg-white/80 border border-[#DFD8C5] rounded-xl p-8 text-center">
                    <p className="text-sm font-medium text-[#081B33]">No bookings match this filter.</p>
                    <p className="text-xs text-[#64748B] mt-1">
                      New guest reservations will appear here automatically upon submission.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredBookings.map((booking) => {
                      const isUpdating = updatingBookingRef === booking.bookingRef;
                      return (
                        <article
                          key={booking.bookingRef}
                          className="bg-white/95 border border-[#DFD8C5] rounded-xl p-4 sm:p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#EFEAD9]">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono-num font-semibold text-[#081B33]">
                                  {booking.bookingRef}
                                </span>
                                <span
                                  className={`font-semibold uppercase tracking-wide ${
                                    booking.status === 'confirmed'
                                      ? 'text-emerald-700'
                                      : booking.status === 'cancelled'
                                      ? 'text-red-700'
                                      : 'text-[#8E6D20]'
                                  }`}
                                >
                                  · {booking.status}
                                </span>
                                {booking.checkInStatus === 'checked-in' && (
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
                                    Checked In
                                  </span>
                                )}
                              </div>
                              <h3 className="text-base font-semibold text-[#081B33] mt-0.5 truncate">
                                {booking.guestName}
                              </h3>
                              <p className="text-xs text-[#42546B] truncate">
                                {booking.guestEmail} · <span className="font-mono-num">{booking.guestPhone}</span>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isUpdating || booking.status === 'confirmed'}
                                onClick={() => void handleBookingStatusChange(booking.bookingRef, 'confirmed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-45"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Confirm
                              </button>
                              {booking.status !== 'cancelled' &&
                                booking.checkInStatus !== 'checked-in' && (
                                  <button
                                    type="button"
                                    disabled={checkingInBookingRef === booking.bookingRef}
                                    onClick={() => void handleRecordArrival(booking.bookingRef, false)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg btn-glass-dark cursor-pointer disabled:opacity-45"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#E4C572]" />
                                    {checkingInBookingRef === booking.bookingRef ? 'Checking In...' : 'Check In'}
                                  </button>
                                )}
                              {booking.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => setQrPassBooking(booking)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer"
                                >
                                  <QrCode className="w-3.5 h-3.5 text-[#8E6D20]" />
                                  QR
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openNotifyDialog(booking)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer"
                              >
                                <Bell className="w-3.5 h-3.5 text-[#8E6D20]" />
                                Notify
                              </button>
                              <button
                                type="button"
                                disabled={isUpdating || booking.status === 'pending'}
                                onClick={() => void handleBookingStatusChange(booking.bookingRef, 'pending')}
                                className="px-2.5 py-1.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer disabled:opacity-45"
                              >
                                Pending
                              </button>
                              <button
                                type="button"
                                disabled={isUpdating || booking.status === 'cancelled'}
                                onClick={() => void handleBookingStatusChange(booking.bookingRef, 'cancelled')}
                                className="px-2.5 py-1.5 text-xs font-medium rounded-lg btn-glass-pearl text-red-700 hover:border-red-300 cursor-pointer disabled:opacity-45"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            <div>
                              <p className="text-[#64748B]">Room Wing</p>
                              <p className="font-medium text-[#081B33] mt-0.5">
                                {booking.roomName} × {booking.roomsCount}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#64748B]">Dates &amp; Arrival</p>
                              <p className="font-mono-num font-medium text-[#081B33] mt-0.5">
                                {booking.checkIn} → {booking.checkOut} ({booking.nights}n)
                              </p>
                            </div>
                            <div>
                              <p className="text-[#64748B]">Party &amp; Payment</p>
                              <p className="text-[#081B33] mt-0.5 capitalize">
                                {booking.adults}A/{booking.children}C ·{' '}
                                {booking.paymentMethod === 'pay-on-arrival'
                                  ? 'Pay in Person'
                                  : booking.paymentMethod.replace('-', ' ')}
                              </p>
                            </div>
                          </div>

                          {booking.specialRequests && (
                            <div className="pt-2.5 border-t border-[#EFEAD9] text-xs text-[#42546B]">
                              <span className="font-semibold text-[#081B33]">Notes: </span>
                              {booking.specialRequests}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Side-by-Side Multitask Dock (Room Status + Calendar) */}
              {(showRoomDock || (showCalendarDock && !calendarExpanded)) && (
                <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-[92px]">
                  {showRoomDock && (
                    <div className="bg-[#FAF9F5] border border-[#DFD8C5] rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6DFCE]">
                        <div className="flex items-center gap-2">
                          <BedDouble className="w-4 h-4 text-[#8E6D20]" />
                          <h3 className="text-sm font-semibold text-[#081B33]">
                            Live Room Status
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowRoomDock(false)}
                          aria-label="Hide room status dock"
                          className="p-1 text-[#64748B] hover:text-[#081B33] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <StaffRoomStatusPanel
                        rooms={roomsList}
                        updatingRoomId={updatingRoomId}
                        compact={true}
                        onUpdateRoomStatus={async (room, opStatus, units) => {
                          await handleUpdateRoomStatus(room, opStatus, units);
                        }}
                      />
                    </div>
                  )}

                  {showCalendarDock && !calendarExpanded && (
                    <div className="bg-[#FAF9F5] border border-[#DFD8C5] rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6DFCE]">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-[#8E6D20]" />
                          <h3 className="text-sm font-semibold text-[#081B33]">
                            Reservation Calendar
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowCalendarDock(false)}
                          aria-label="Hide calendar dock"
                          className="p-1 text-[#64748B] hover:text-[#081B33] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <StaffCalendarPanel
                        bookings={calendarBookings}
                        compact={true}
                        onToggleExpand={() => setCalendarExpanded(true)}
                        onInspectBooking={(ref) => {
                          setBookingSearch(ref);
                          setBookingStatusFilter('all');
                        }}
                        onOpenQrPass={(ref) => {
                          const found = bookings.find((b) => b.bookingRef === ref);
                          if (found) setQrPassBooking(found);
                        }}
                      />
                    </div>
                  )}
                </aside>
              )}
            </div>
          </div>
        ) : (
          /* ADMINISTRATOR VAULT — NO EXTRA TABS (ORIGINAL RECEIPTS & SUMMARY VIEW) */
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="w-12 h-[1.5px] bg-[#C59B38] mb-2.5" />
                <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
                  Administrator Vault
                </p>
                <h2 className="text-2xl sm:text-3xl font-semibold text-[#081B33]">
                  Payment Receipts &amp; Booking Status
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMailerFeedback(null);
                    setShowMailerPanel((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl btn-glass-pearl cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 text-[#8E6D20]" />
                  {mailerConfigured ? 'Mailer Settings (Active)' : 'Configure Email Mailer'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl btn-glass-pearl cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Admin Report
                </button>
              </div>
            </div>

            {showMailerPanel && (
              <form
                onSubmit={handleSaveMailerConfig}
                className="bg-white/95 border border-[#C59B38]/60 rounded-xl p-5 sm:p-6 space-y-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6D20]">
                      Google Apps Script Web App Integration ({mailerConfigured ? `Active via ${mailerSource}` : 'Not Configured'})
                    </p>
                    <p className="text-xs text-[#42546B] mt-0.5">
                      Paste your deployed <code className="font-mono">/exec</code> Google Apps Script Web App URL so booking confirmations and guest notifications send automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMailerPanel(false)}
                    aria-label="Close mailer settings"
                    className="p-1 text-[#64748B] hover:text-[#081B33] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="admin-gas-url"
                      className="block text-xs font-medium text-[#42546B] mb-1.5"
                    >
                      Apps Script Web App URL (/exec)
                    </label>
                    <input
                      id="admin-gas-url"
                      type="url"
                      value={mailerScriptUrl}
                      onChange={(e) => setMailerScriptUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-gas-emails"
                      className="block text-xs font-medium text-[#42546B] mb-1.5"
                    >
                      Designated Resort Desk Emails (Comma-Separated)
                    </label>
                    <input
                      id="admin-gas-emails"
                      type="text"
                      value={mailerEmails}
                      onChange={(e) => setMailerEmails(e.target.value)}
                      placeholder="frontdesk@pearlofmorong.ph, manager@pearlofmorong.ph"
                      className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                    />
                  </div>
                </div>

                {mailerFeedback && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                      mailerFeedback.tone === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {mailerFeedback.tone === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{mailerFeedback.text}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={mailerTesting || !mailerScriptUrl.trim()}
                    onClick={() => void handleTestMailerConfig()}
                    className="px-4 py-2 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer disabled:opacity-50"
                  >
                    {mailerTesting ? 'Testing Connection...' : 'Test Apps Script Connection'}
                  </button>
                  <button
                    type="submit"
                    disabled={mailerSaving}
                    className="px-4 py-2 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-50"
                  >
                    {mailerSaving ? 'Saving...' : 'Save Mailer Settings'}
                  </button>
                </div>
              </form>
            )}

            {actionBanner && (
              <div
                className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                  actionBanner.tone === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : actionBanner.tone === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{actionBanner.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionBanner(null)}
                  aria-label="Dismiss notification banner"
                  className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {dataError && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{dataError}</span>
              </div>
            )}

            {/* Section 1: Compact Non-Detailed Bookings List (Always Marked Already Replied) */}
                <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-[#081B33]">
                    Bookings Summary
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Compact reservation overview and response status ({bookingSummaries.length} total).
                  </p>
                </div>
              </div>

              {bookingSummaries.length === 0 ? (
                <div className="bg-white/80 border border-[#DFD8C5] rounded-xl p-6 text-center text-xs text-[#64748B]">
                  No reservations recorded yet.
                </div>
              ) : (
                <div className="bg-white/90 backdrop-blur-md border border-[#DFD8C5] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#FAF9F5] border-b border-[#DFD8C5] text-[#64748B] uppercase tracking-wider text-[11px]">
                          <th className="py-3 px-4 font-semibold">Booking Ref</th>
                          <th className="py-3 px-4 font-semibold">Guest</th>
                          <th className="py-3 px-4 font-semibold">Room Wing</th>
                          <th className="py-3 px-4 font-semibold">Dates</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Reply Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E2D4]">
                        {bookingSummaries.map((item) => (
                          <tr key={item.bookingRef} className="hover:bg-[#FAF9F5]/70">
                            <td className="py-3 px-4 font-mono-num font-semibold text-[#081B33] whitespace-nowrap">
                              {item.bookingRef}
                            </td>
                            <td className="py-3 px-4 font-medium text-[#081B33]">
                              {item.guestName}
                            </td>
                            <td className="py-3 px-4 text-[#42546B]">{item.roomName}</td>
                            <td className="py-3 px-4 font-mono-num text-[#42546B] whitespace-nowrap">
                              {item.checkIn} → {item.checkOut}
                            </td>
                            <td className="py-3 px-4 capitalize font-medium text-[#081B33]">
                              {item.status}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                                <MailCheck className="w-3.5 h-3.5 shrink-0" />
                                Already Replied
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            {/* Section 2: Payment Receipts Verification */}
            <section className="space-y-5 pt-4 border-t border-[#DFD8C5]">
              <div>
                <h3 className="text-lg font-semibold text-[#081B33]">
                  Payment Receipts Verification
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Review uploaded deposit screenshots, payer accounts, and reference numbers.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Total Receipts', value: receiptCounts.total },
                  { label: 'Pending Review', value: receiptCounts.pending },
                  { label: 'Verified Receipts', value: receiptCounts.verified },
                  { label: 'Flagged', value: receiptCounts.flagged },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-white/85 backdrop-blur-md border border-[#DFD8C5] rounded-xl px-4 py-3.5"
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                      {stat.label}
                    </p>
                    <p className="font-mono-num text-2xl font-semibold text-[#081B33] mt-1">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={receiptSearch}
                    onChange={(e) => setReceiptSearch(e.target.value)}
                    placeholder="Search reference no., payer account, wing..."
                    className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-white border border-[#DFD8C5] rounded-xl text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                  />
                </div>

                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl glass-segmented">
                  {(['all', 'pending', 'verified', 'flagged'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setReceiptFilter(status)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer transition-all ${
                        receiptFilter === status
                          ? 'btn-glass-dark'
                          : 'text-[#42546B] hover:text-[#081B33]'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {dataLoading && receipts.length === 0 ? (
                <div className="text-center py-12 text-sm text-[#42546B]">
                  Loading payment receipts...
                </div>
              ) : filteredReceipts.length === 0 ? (
                <div className="bg-white/80 border border-[#DFD8C5] rounded-xl p-10 text-center">
                  <p className="text-sm font-medium text-[#081B33]">No payment receipts found.</p>
                  <p className="text-xs text-[#64748B] mt-1">
                    Submitted deposit slips, GCash references, and bank transfer receipts appear here for Administrator review.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredReceipts.map((receipt) => {
                    const isUpdating = updatingReceiptRef === receipt.bookingRef;
                    const hasSafeImage = isSafeImageSrc(receipt.receiptImageUrl);
                    const isExpanded = expandedReceiptRef === receipt.bookingRef;
                    return (
                      <article
                        key={receipt.bookingRef}
                        className="bg-white/90 backdrop-blur-md border border-[#DFD8C5] rounded-xl p-5 sm:p-6 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E8E2D4]">
                          <div>
                            <div className="flex flex-wrap items-center gap-2.5 text-xs">
                              <span className="font-mono-num font-semibold text-[#081B33]">
                                {receipt.bookingRef}
                              </span>
                              <span className="text-[#8E6D20]">·</span>
                              <span
                                className={`font-semibold uppercase tracking-wide ${
                                  receipt.verificationStatus === 'verified'
                                    ? 'text-emerald-700'
                                    : receipt.verificationStatus === 'flagged'
                                    ? 'text-red-700'
                                    : 'text-[#8E6D20]'
                                }`}
                              >
                                {receipt.verificationStatus}
                              </span>
                              <span className="text-[#8E6D20]">·</span>
                              <span className="text-[#64748B]">
                                Submitted {formatDateTime(receipt.submittedAt)}
                              </span>
                            </div>
                            <h4 className="text-base sm:text-lg font-semibold text-[#081B33] mt-1">
                              {receipt.paymentLabel}
                            </h4>
                            <p className="text-xs text-[#42546B] mt-0.5">
                              {receipt.roomName} ·{' '}
                              <span className="font-mono-num">
                                {receipt.checkIn} → {receipt.checkOut}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isUpdating || receipt.verificationStatus === 'verified'}
                              onClick={() => void handleReceiptUpdate(receipt.bookingRef, 'verified')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-45"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Verify Receipt
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating || receipt.verificationStatus === 'flagged'}
                              onClick={() => void handleReceiptUpdate(receipt.bookingRef, 'flagged')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg btn-glass-pearl text-red-700 hover:border-red-300 cursor-pointer disabled:opacity-45"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              Flag
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating || receipt.verificationStatus === 'pending'}
                              onClick={() => void handleReceiptUpdate(receipt.bookingRef, 'pending')}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer disabled:opacity-45"
                            >
                              Reset Pending
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                            <div>
                              <p className="text-[#64748B]">Payer / Account Name</p>
                              <p className="font-medium text-[#081B33] mt-0.5">
                                {receipt.payerAccountName || 'Not provided'}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#64748B]">Payment Reference No.</p>
                              <p className="font-mono-num font-medium text-[#081B33] mt-0.5">
                                {receipt.paymentReference || 'Awaiting transfer'}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#64748B]">Amount / Deposit Note</p>
                              <p className="font-mono-num font-medium text-[#081B33] mt-0.5">
                                {receipt.amountNote || 'Standard deposit notice'}
                              </p>
                            </div>

                            <div className="sm:col-span-3 pt-2">
                              <label
                                htmlFor={`admin-note-${receipt.bookingRef}`}
                                className="block text-[11px] font-medium text-[#64748B] mb-1"
                              >
                                Administrator Verification Note
                              </label>
                              <div className="flex gap-2">
                                <input
                                  id={`admin-note-${receipt.bookingRef}`}
                                  type="text"
                                  maxLength={240}
                                  value={notesDraft[receipt.bookingRef] ?? ''}
                                  onChange={(e) =>
                                    setNotesDraft((prev) => ({
                                      ...prev,
                                      [receipt.bookingRef]: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional internal audit note (e.g., Matched GCash ref)"
                                  className="flex-1 px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                                />
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() =>
                                    void handleReceiptUpdate(
                                      receipt.bookingRef,
                                      receipt.verificationStatus
                                    )
                                  }
                                  className="px-3.5 py-2 text-xs font-medium rounded-lg btn-glass-dark cursor-pointer shrink-0"
                                >
                                  Save Note
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="md:col-span-4">
                            {hasSafeImage ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedReceiptRef(isExpanded ? null : receipt.bookingRef)
                                }
                                className="group relative w-full h-32 rounded-xl overflow-hidden border border-[#DFD8C5] hover:border-[#C59B38] bg-[#FAF9F5] cursor-pointer text-left"
                              >
                                <img
                                  src={receipt.receiptImageUrl}
                                  alt={`Payment receipt for ${receipt.bookingRef}`}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                                <div className="absolute inset-x-0 bottom-0 px-3 py-1.5 bg-[#081B33]/80 backdrop-blur-sm text-[11px] font-medium text-[#F5E6B8] flex items-center justify-between">
                                  <span>{isExpanded ? 'Collapse Receipt Slip' : 'Expand Receipt Slip'}</span>
                                  <FileCheck2 className="w-3.5 h-3.5" />
                                </div>
                              </button>
                            ) : (
                              <div className="w-full h-32 rounded-xl border border-dashed border-[#DFD8C5] bg-[#FAF9F5] flex flex-col items-center justify-center p-3 text-center">
                                <Receipt className="w-5 h-5 text-[#94A3B8] mb-1.5" />
                                <p className="text-[11px] text-[#64748B]">
                                  No receipt screenshot uploaded
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        {isExpanded && hasSafeImage && (
                          <div className="pt-4 border-t border-[#E8E2D4]">
                            <div className="rounded-xl bg-[#FAF9F5] border border-[#DFD8C5] p-4 flex justify-center">
                              <img
                                src={receipt.receiptImageUrl}
                                alt={`Full receipt slip for ${receipt.bookingRef}`}
                                className="max-w-full max-h-[520px] object-contain rounded-lg"
                              />
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Receptionist Customer Email Notification Modal */}
      {notifyTargetBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reception-notify-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061426]/65 backdrop-blur-md"
        >
          <form
            onSubmit={handleSendGuestNotification}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#FAF9F5] border border-[#C59B38]/70 rounded-2xl shadow-[0_24px_60px_-16px_rgba(6,20,38,0.6)]"
          >
            <div className="bg-[#081B33] px-6 py-5 border-b-2 border-[#C59B38] flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#E4C572]">
                  Receptionist Notification Mailer
                </p>
                <h3
                  id="reception-notify-title"
                  className="text-lg font-semibold text-white mt-0.5"
                >
                  Choose Email to Send Customer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNotifyTargetBooking(null)}
                aria-label="Close notification composer"
                className="p-1.5 rounded-lg text-[#B8C7DE] hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <label
                  htmlFor="notify-guest-select"
                  className="block text-xs font-medium text-[#42546B] mb-1.5"
                >
                  Recipient Guest Booking
                </label>
                <select
                  id="notify-guest-select"
                  value={notifyTargetBooking.bookingRef}
                  onChange={(e) => {
                    const next = bookings.find((b) => b.bookingRef === e.target.value);
                    if (next) {
                      setNotifyTargetBooking(next);
                      setNotifyModalError('');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                >
                  {bookings.map((b) => (
                    <option key={b.bookingRef} value={b.bookingRef}>
                      {b.bookingRef} — {b.guestName} ({b.guestEmail})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#42546B]">
                  Select Notification Template
                </p>
                {NOTIFICATION_TEMPLATE_OPTIONS.map((opt) => {
                  const selected = notifyTemplateId === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-white border-[#C59B38]'
                          : 'bg-white/70 border-[#DFD8C5] hover:border-[#081B33]/40'
                      }`}
                    >
                      <input
                        type="radio"
                        name="notify-template"
                        value={opt.id}
                        checked={selected}
                        onChange={() => setNotifyTemplateId(opt.id)}
                        className="mt-0.5 h-4 w-4 accent-[#081B33]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-semibold text-[#081B33]">
                          {opt.title}
                        </p>
                        <p className="text-[11px] sm:text-xs text-[#42546B] mt-0.5 leading-relaxed">
                          {opt.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="notify-custom-message"
                  className="block text-xs font-medium text-[#42546B] mb-1.5"
                >
                  {notifyTemplateId === 'custom_note'
                    ? 'Front Desk Message (Required)'
                    : 'Optional Additional Note for Guest'}
                </label>
                <textarea
                  id="notify-custom-message"
                  rows={3}
                  maxLength={500}
                  value={notifyCustomMessage}
                  onChange={(e) => setNotifyCustomMessage(e.target.value)}
                  placeholder={
                    notifyTemplateId === 'custom_note'
                      ? 'Write the message to send to the customer...'
                      : 'Optional note included inside the Pearl of Morong email...'
                  }
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#DFD8C5] rounded-lg text-[#081B33] focus:outline-none focus:ring-2 focus:ring-[#C59B38]"
                />
              </div>

              {notifyModalError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notifyModalError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#DFD8C5]">
                <button
                  type="button"
                  onClick={() => setNotifyTargetBooking(null)}
                  className="px-4 py-2.5 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingNotify}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {sendingNotify
                      ? 'Sending Email...'
                      : `Send to ${notifyTargetBooking.guestEmail}`}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* QR Code Check-In Scanner Modal (Receptionist) */}
      {showQrScannerModal && (
        <QrCheckInScannerModal
          bookings={bookings}
          onClose={() => setShowQrScannerModal(false)}
          onRecordArrival={handleRecordArrival}
        />
      )}

      {/* Printable/Downloadable QR Pass Modal */}
      {qrPassBooking && (
        <QrPassModal
          booking={qrPassBooking}
          onClose={() => setQrPassBooking(null)}
        />
      )}
    </div>
  );
}
