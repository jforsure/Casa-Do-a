import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';

type StaffRole = 'receptionist' | 'admin';
type BookingStatus = 'pending' | 'confirmed' | 'cancelled';
type ReceiptVerificationStatus = 'pending' | 'verified' | 'flagged';
type PaymentMethod = 'gcash' | 'bank-transfer' | 'pay-on-arrival';

type BookingCheckInStatus = 'awaiting' | 'checked-in' | 'checked-out';
type RoomOperationalStatus =
  | 'available'
  | 'reserved'
  | 'occupied'
  | 'cleaning'
  | 'maintenance';

interface StoredBooking {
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
  paymentMethod: PaymentMethod;
  payerAccountName: string;
  paymentReference: string;
  receiptStatus: ReceiptVerificationStatus;
  checkInStatus?: BookingCheckInStatus;
  checkedInAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredPaymentReceipt {
  bookingRef: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  paymentMethod: PaymentMethod;
  paymentLabel: string;
  payerAccountName: string;
  paymentReference: string;
  amountNote: string;
  receiptImageUrl: string;
  verificationStatus: ReceiptVerificationStatus;
  adminNotes: string;
  submittedAt: string;
  updatedAt: string;
}

interface StoredRoomStatus {
  roomId: string;
  operationalStatus: RoomOperationalStatus;
  isAvailable: boolean;
  availableUnits: number;
  updatedAt: string;
}

interface StaffCredentialHash {
  salt: string;
  hash: string;
}

interface StaffAuthStore {
  receptionist?: StaffCredentialHash;
  admin?: StaffCredentialHash;
  claimedAt?: string;
}

interface ResortDataStore {
  bookings: StoredBooking[];
  receipts: StoredPaymentReceipt[];
  roomStatuses?: Record<string, StoredRoomStatus>;
}

interface RuntimeMailerSettings {
  googleScriptUrl?: string;
  designatedBookingEmails?: string;
  updatedAt?: string;
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const DATA_DIR = path.resolve(process.cwd(), '.data');
const AUTH_STORE_FILE = path.join(DATA_DIR, 'staff-auth.json');
const DATA_STORE_FILE = path.join(DATA_DIR, 'resort-store.json');
const SETTINGS_STORE_FILE = path.join(DATA_DIR, 'resort-settings.json');

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, value: unknown): void {
  ensureDataDir();
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(value, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function hashPassword(password: string): StaffCredentialHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordHash(password: string, record: StaffCredentialHash): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const expected = Buffer.from(record.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function getEnvPassword(role: StaffRole): string {
  return role === 'admin'
    ? (process.env.ADMIN_PANEL_PASSWORD || '').trim()
    : (process.env.RECEPTIONIST_PANEL_PASSWORD || '').trim();
}

function isRoleConfigured(role: StaffRole, store: StaffAuthStore): boolean {
  if (getEnvPassword(role).length > 0) return true;
  return Boolean(role === 'admin' ? store.admin?.hash : store.receptionist?.hash);
}

function signSessionToken(role: StaffRole): string {
  const payload = Buffer.from(
    JSON.stringify({
      role,
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
    'utf-8'
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

function verifySessionToken(token: string): { role: StaffRole; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      exp?: number;
    };
    if (
      (parsed.role !== 'admin' && parsed.role !== 'receptionist') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { role: parsed.role, exp: parsed.exp };
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  staffRole?: StaffRole;
}

function requireStaffRole(requiredRole: StaffRole) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const session = verifySessionToken(token);
    if (!session) {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }
    if (session.role !== requiredRole) {
      return res.status(403).json({
        error:
          requiredRole === 'admin'
            ? 'Administrator access required to view payment receipts.'
            : 'Receptionist access required to view all bookings.',
      });
    }
    req.staffRole = session.role;
    next();
  };
}

function requireAnyStaffRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  req.staffRole = session.role;
  next();
}

function readRuntimeMailerSettings(): RuntimeMailerSettings {
  return readJsonFile<RuntimeMailerSettings>(SETTINGS_STORE_FILE, {});
}

function isValidYmdDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function computeDateNights(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  return Math.round((end - start) / (1000 * 60 * 60 * 24));
}

function isAllowedGoogleScriptUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^AKfycb[A-Za-z0-9_-]{20,140}$/.test(trimmed)) {
    return `https://script.google.com/macros/s/${trimmed}/exec`;
  }
  try {
    const parsed = new URL(trimmed);
    const allowedHosts = ['script.google.com', 'script.googleusercontent.com'];
    if (
      parsed.protocol !== 'https:' ||
      !allowedHosts.includes(parsed.hostname.toLowerCase()) ||
      !parsed.pathname.startsWith('/macros/s/') ||
      parsed.pathname.endsWith('/dev')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function parseDesignatedEmails(extraEmail?: string): string[] {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const runtimeSettings = readRuntimeMailerSettings();
  const rawList = [
    ...(process.env.DESIGNATED_BOOKING_EMAILS || '').split(','),
    ...(runtimeSettings.designatedBookingEmails || '').split(','),
    extraEmail || '',
  ]
    .map((e) => e.trim().toLowerCase())
    .filter((e) => emailRegex.test(e));
  return Array.from(new Set(rawList)).slice(0, 10);
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

type NotificationTemplateId =
  | 'booking_confirmed'
  | 'pencil_reminder'
  | 'payment_verified'
  | 'checkin_directions'
  | 'custom_note';

const ALLOWED_NOTIFICATION_TEMPLATES = new Set<NotificationTemplateId>([
  'booking_confirmed',
  'pencil_reminder',
  'payment_verified',
  'checkin_directions',
  'custom_note',
]);

function formatPaymentMethodLabel(method: PaymentMethod): string {
  if (method === 'bank-transfer') {
    return 'Bank Transfer Deposit Only (BDO / BPI · Balance Paid at Counter)';
  }
  if (method === 'pay-on-arrival') {
    return 'Pay at the Counter Upon Arrival (Pencil Booking)';
  }
  return 'GCash Reservation Deposit Only (Balance Paid at Counter)';
}

interface MailDispatchResult {
  status: 'sent' | 'not_configured' | 'failed';
  message: string;
}

const DEFAULT_GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxQIYuybFmo5BkMs-yD2hsA6szLPQWKu-YPL89gL7p1vA7N5nOijhmp2j-TslbriMAuvA/exec';

function resolveEffectiveGoogleScriptUrl(overrideScriptUrl?: string): {
  rawUrl: string;
  verifiedUrl: string | null;
  source: 'portal' | 'env' | 'client' | 'none';
} {
  const runtime = readRuntimeMailerSettings();
  const runtimeUrl = (runtime.googleScriptUrl || '').trim();
  const envUrl = (process.env.GOOGLE_SCRIPT_URL || process.env.VITE_GOOGLE_SCRIPT_URL || '').trim();
  const clientUrl = (overrideScriptUrl || '').trim();

  if (runtimeUrl) {
    return { rawUrl: runtimeUrl, verifiedUrl: isAllowedGoogleScriptUrl(runtimeUrl), source: 'portal' };
  }
  if (runtime.updatedAt && runtime.googleScriptUrl === '') {
    return { rawUrl: '', verifiedUrl: null, source: 'none' };
  }
  if (envUrl) {
    return { rawUrl: envUrl, verifiedUrl: isAllowedGoogleScriptUrl(envUrl), source: 'env' };
  }
  if (clientUrl) {
    return { rawUrl: clientUrl, verifiedUrl: isAllowedGoogleScriptUrl(clientUrl), source: 'client' };
  }
  return {
    rawUrl: DEFAULT_GOOGLE_SCRIPT_URL,
    verifiedUrl: isAllowedGoogleScriptUrl(DEFAULT_GOOGLE_SCRIPT_URL),
    source: 'env',
  };
}

async function dispatchAppsScriptMail(
  payload: Record<string, unknown>,
  overrideScriptUrl?: string
): Promise<MailDispatchResult> {
  const { rawUrl: candidateScriptUrl, verifiedUrl: verifiedScriptUrl } =
    resolveEffectiveGoogleScriptUrl(overrideScriptUrl);

  if (!verifiedScriptUrl) {
    if (candidateScriptUrl.trim()) {
      return {
        status: 'failed',
        message:
          'Configured Google Apps Script URL must be a deployed https://script.google.com/macros/s/.../exec endpoint (not /dev).',
      };
    }
    return {
      status: 'not_configured',
      message: 'Google Apps Script URL is not configured yet. Configure it in the Staff Portal Mailer Settings or Environment Secrets.',
    };
  }

  const guestEmail = sanitizeString(payload.guestEmail, 120);
  const emailType = sanitizeString(payload.emailType, 40) || 'booking_inquiry';

  try {
    const gasResponse = await fetch(verifiedScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify(payload),
    });

    const responseText = await gasResponse.text();
    let gasOk = false;
    let gasError = '';
    try {
      const parsed = JSON.parse(responseText) as { ok?: boolean; error?: string };
      gasOk = gasResponse.ok && parsed.ok === true;
      if (typeof parsed.error === 'string' && parsed.error) {
        gasError = parsed.error;
      }
    } catch {
      const trimmed = responseText.trim();
      if (/<!doctype|<html|ServiceLogin|accounts\.google\.com/i.test(trimmed)) {
        gasError =
          'Google Apps Script returned an HTML/login page instead of JSON. Redeploy the Web App as "Execute as: Me" and "Who has access: Anyone".';
      } else {
        gasError = 'Google Apps Script returned an unexpected non-JSON response.';
      }
    }

    if (gasOk) {
      if (emailType === 'booking_confirmed') {
        return {
          status: 'sent',
          message: `Confirmation & check-in steps email sent to ${guestEmail}.`,
        };
      }
      if (emailType === 'guest_notification') {
        return {
          status: 'sent',
          message: `Notification email sent to ${guestEmail}.`,
        };
      }
      return {
        status: 'sent',
        message: `Confirmation email sent to ${guestEmail} and designated resort desk emails.`,
      };
    }

    return {
      status: 'failed',
      message: gasError
        ? `Google Apps Script error: ${gasError}`
        : 'Google Apps Script returned an error while sending email.',
    };
  } catch (err) {
    console.error('Server Google Apps Script dispatch failed:', err);
    return {
      status: 'failed',
      message: 'Could not reach Google Apps Script mailer.',
    };
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'casa-dona-private-resort' });
  });

  // --- Staff Password Lock & Session APIs ---
  app.get('/api/staff/status', (_req, res) => {
    const store = readJsonFile<StaffAuthStore>(AUTH_STORE_FILE, {});
    const receptionistConfigured = isRoleConfigured('receptionist', store);
    const adminConfigured = isRoleConfigured('admin', store);
    res.json({
      configured: receptionistConfigured && adminConfigured,
      receptionistConfigured,
      adminConfigured,
      usingEnvPasswords: Boolean(getEnvPassword('admin') || getEnvPassword('receptionist')),
    });
  });

  app.post('/api/staff/setup', (req, res) => {
    const store = readJsonFile<StaffAuthStore>(AUTH_STORE_FILE, {});
    if (isRoleConfigured('receptionist', store) && isRoleConfigured('admin', store)) {
      return res.status(409).json({
        error: 'Staff passwords are already configured. Sign in with your role password.',
      });
    }

    const receptionistPassword =
      typeof req.body?.receptionistPassword === 'string'
        ? req.body.receptionistPassword.trim()
        : '';
    const adminPassword =
      typeof req.body?.adminPassword === 'string' ? req.body.adminPassword.trim() : '';

    if (receptionistPassword.length < 6 || adminPassword.length < 6) {
      return res.status(400).json({
        error: 'Both Receptionist and Administrator passwords must be at least 6 characters.',
      });
    }
    if (receptionistPassword === adminPassword) {
      return res.status(400).json({
        error: 'Use distinct passwords for Receptionist and Administrator panels.',
      });
    }

    const nextStore: StaffAuthStore = {
      receptionist: store.receptionist || hashPassword(receptionistPassword),
      admin: store.admin || hashPassword(adminPassword),
      claimedAt: new Date().toISOString(),
    };
    writeJsonFile(AUTH_STORE_FILE, nextStore);

    return res.json({ ok: true, message: 'Staff passwords saved securely.' });
  });

  app.post('/api/staff/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!password) {
      return res.status(400).json({ error: 'Enter your portal password.' });
    }

    const store = readJsonFile<StaffAuthStore>(AUTH_STORE_FILE, {});
    const adminConfigured = isRoleConfigured('admin', store);
    const receptionistConfigured = isRoleConfigured('receptionist', store);

    if (!adminConfigured && !receptionistConfigured) {
      return res.status(412).json({
        error: 'Staff passwords have not been set up yet. Complete first-time setup first.',
      });
    }

    const verifyForRole = (role: StaffRole): boolean => {
      const envPass = getEnvPassword(role);
      if (envPass.length > 0) {
        return constantTimeStringMatch(password, envPass);
      }
      const record = role === 'admin' ? store.admin : store.receptionist;
      return record ? verifyPasswordHash(password, record) : false;
    };

    const matchesAdmin = verifyForRole('admin');
    const matchesReceptionist = verifyForRole('receptionist');
    const matchedRole: StaffRole | null = matchesAdmin
      ? 'admin'
      : matchesReceptionist
      ? 'receptionist'
      : null;

    if (!matchedRole) {
      return res.status(401).json({ error: 'Incorrect portal password.' });
    }

    const token = signSessionToken(matchedRole);
    return res.json({
      ok: true,
      role: matchedRole,
      token,
      expiresInMs: TOKEN_TTL_MS,
    });
  });

  app.get('/api/staff/session', (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ authenticated: false });
    }
    const session = verifySessionToken(authHeader.slice('Bearer '.length).trim());
    if (!session) {
      return res.status(401).json({ authenticated: false });
    }
    return res.json({ authenticated: true, role: session.role, exp: session.exp });
  });

  // --- Staff Mailer Configuration & Health Check ---
  app.get('/api/staff/mailer-config', requireAnyStaffRole, (_req, res) => {
    const runtime = readRuntimeMailerSettings();
    const resolved = resolveEffectiveGoogleScriptUrl();
    const envEmails = (process.env.DESIGNATED_BOOKING_EMAILS || '').trim();
    const runtimeEmails = (runtime.designatedBookingEmails || '').trim();
    return res.json({
      configured: Boolean(resolved.verifiedUrl),
      source: resolved.source,
      scriptUrl: resolved.rawUrl,
      designatedBookingEmails: runtimeEmails || envEmails,
      effectiveRecipients: parseDesignatedEmails(),
      updatedAt: runtime.updatedAt || null,
    });
  });

  app.put('/api/staff/mailer-config', requireAnyStaffRole, (req, res) => {
    const rawUrl = sanitizeString(req.body?.scriptUrl, 500);
    const rawEmails = sanitizeString(req.body?.designatedBookingEmails, 500);

    let normalizedUrl = '';
    if (rawUrl) {
      const checked = isAllowedGoogleScriptUrl(rawUrl);
      if (!checked) {
        return res.status(400).json({
          error:
            'Enter a valid deployed Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec, not /dev).',
        });
      }
      normalizedUrl = checked;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const cleanedEmails = rawEmails
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const invalidEmail = cleanedEmails.find((e) => !emailRegex.test(e));
    if (invalidEmail) {
      return res.status(400).json({
        error: `Invalid notification email address: ${invalidEmail}`,
      });
    }

    const nextSettings: RuntimeMailerSettings = {
      googleScriptUrl: normalizedUrl,
      designatedBookingEmails: Array.from(new Set(cleanedEmails)).slice(0, 10).join(', '),
      updatedAt: new Date().toISOString(),
    };
    writeJsonFile(SETTINGS_STORE_FILE, nextSettings);

    const resolved = resolveEffectiveGoogleScriptUrl();
    return res.json({
      ok: true,
      configured: Boolean(resolved.verifiedUrl),
      source: resolved.source,
      scriptUrl: resolved.rawUrl,
      designatedBookingEmails:
        nextSettings.designatedBookingEmails || (process.env.DESIGNATED_BOOKING_EMAILS || '').trim(),
      effectiveRecipients: parseDesignatedEmails(),
      updatedAt: nextSettings.updatedAt,
    });
  });

  app.post('/api/staff/mailer-config/test', requireAnyStaffRole, async (req, res) => {
    const bodyUrl = sanitizeString(req.body?.scriptUrl, 500);
    const resolved = bodyUrl
      ? { rawUrl: bodyUrl, verifiedUrl: isAllowedGoogleScriptUrl(bodyUrl) }
      : resolveEffectiveGoogleScriptUrl();

    if (!resolved.verifiedUrl) {
      return res.status(400).json({
        error:
          'Provide a valid deployed Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec) to test.',
      });
    }

    try {
      const gasRes = await fetch(resolved.verifiedUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      });
      const text = await gasRes.text();
      if (/<!doctype|<html|ServiceLogin|accounts\.google\.com/i.test(text)) {
        return res.status(502).json({
          error:
            'Google Apps Script returned a login/HTML page. In Apps Script, set "Execute as: Me" and "Who has access: Anyone", then create a new deployment.',
        });
      }
      const parsed = JSON.parse(text) as {
        ok?: boolean;
        service?: string;
        version?: string;
        remainingDailyMailQuota?: number;
      };
      if (!gasRes.ok || !parsed.ok) {
        return res.status(502).json({
          error: 'Google Apps Script health check did not return { ok: true }.',
        });
      }
      return res.json({
        ok: true,
        service: parsed.service || 'Google Apps Script Mailer',
        version: parsed.version || '',
        remainingDailyMailQuota:
          typeof parsed.remainingDailyMailQuota === 'number'
            ? parsed.remainingDailyMailQuota
            : null,
      });
    } catch {
      return res.status(502).json({
        error: 'Could not reach the Google Apps Script Web App URL. Verify the /exec URL and deployment permissions.',
      });
    }
  });

  // --- Guest Booking + Payment Receipt Submission + Google Apps Script Mailer ---
  app.post('/api/bookings', async (req, res) => {
    const body = req.body || {};
    const bookingRef = sanitizeString(body.bookingRef, 32).toUpperCase();
    const roomId = sanitizeString(body.roomId, 64);
    const roomName = sanitizeString(body.roomName, 100);
    const checkIn = sanitizeString(body.checkIn, 10);
    const checkOut = sanitizeString(body.checkOut, 10);
    const guestName = sanitizeString(body.guestName, 120);
    const guestEmail = sanitizeString(body.guestEmail, 120);
    const guestPhone = sanitizeString(body.guestPhone, 40);
    const arrivalTime = sanitizeString(body.arrivalTime, 40);
    const specialRequests = sanitizeString(body.specialRequests, 600);

    const paymentMethodRaw = sanitizeString(body.paymentMethod, 32);
    const paymentMethod: PaymentMethod =
      paymentMethodRaw === 'bank-transfer' || paymentMethodRaw === 'pay-on-arrival'
        ? paymentMethodRaw
        : 'gcash';
    const isPayAtCounter = paymentMethod === 'pay-on-arrival';
    const paymentLabel =
      sanitizeString(body.paymentLabel, 80) || formatPaymentMethodLabel(paymentMethod);
    const payerAccountName = isPayAtCounter
      ? guestName
      : sanitizeString(body.payerAccountName, 120);
    const paymentReference = isPayAtCounter ? '' : sanitizeString(body.paymentReference, 80);
    const amountNote = isPayAtCounter
      ? 'Pay at Counter (Pencil Booking)'
      : sanitizeString(body.amountNote, 80);
    const receiptImageUrl = isPayAtCounter ? '' : sanitizeString(body.receiptImageUrl, 350000);

    if (
      !isPayAtCounter &&
      /\b(full\s*payment|paid\s*in\s*full|in\s*full|full\s*amount|100\s*%)\b/i.test(amountNote)
    ) {
      return res.status(400).json({
        error:
          'Online transfers are for Reservation Deposits only (full payment is not accepted online). Remaining balance is paid at the resort counter.',
      });
    }

    if (
      !/^[A-Z0-9-]+$/.test(bookingRef) ||
      bookingRef.length < 6 ||
      !roomId ||
      !roomName ||
      !isValidYmdDate(checkIn) ||
      !isValidYmdDate(checkOut) ||
      guestName.length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail) ||
      guestPhone.length < 6
    ) {
      return res.status(400).json({ error: 'Invalid booking request details.' });
    }

    const computedNights = computeDateNights(checkIn, checkOut);
    if (computedNights < 1 || computedNights > 60) {
      return res.status(400).json({
        error: 'Check-out date must be between 1 and 60 nights after the check-in date.',
      });
    }

    if (
      receiptImageUrl &&
      !receiptImageUrl.startsWith('data:image/') &&
      !receiptImageUrl.startsWith('https://')
    ) {
      return res.status(400).json({ error: 'Invalid payment receipt attachment format.' });
    }

    const nights = computedNights;
    const adults = Math.min(24, Math.max(1, Math.floor(Number(body.adults) || 1)));
    const children = Math.min(24, Math.max(0, Math.floor(Number(body.children) || 0)));
    const roomsCount = Math.min(10, Math.max(1, Math.floor(Number(body.roomsCount) || 1)));
    const addons = Array.isArray(body.addons)
      ? body.addons
          .filter((item: unknown): item is string => typeof item === 'string')
          .map((item: string) => item.trim().slice(0, 100))
          .slice(0, 10)
      : [];

    const resortEmail = sanitizeString(body.resortEmail, 120);
    const designatedEmails = parseDesignatedEmails(resortEmail);
    const bodyScriptUrl = sanitizeString(body.scriptUrl, 500);

    const mailResult = await dispatchAppsScriptMail(
      {
        emailType: 'booking_inquiry',
        bookingRef,
        roomId,
        roomName,
        checkIn,
        checkOut,
        nights,
        adults,
        children,
        roomsCount,
        addons,
        guestName,
        guestEmail,
        guestPhone,
        arrivalTime,
        specialRequests,
        paymentMethod,
        paymentLabel,
        payerAccountName,
        paymentReference,
        amountNote,
        hasReceiptAttachment: Boolean(receiptImageUrl),
        designatedEmails,
        submittedAt: new Date().toISOString(),
      },
      bodyScriptUrl
    );
    const mailStatus = mailResult.status;
    const mailMessage =
      mailResult.status === 'not_configured'
        ? 'Google Apps Script URL is not configured yet. Reservation was saved for resort review.'
        : mailResult.status === 'failed'
        ? `${mailResult.message} Reservation is safely recorded.`
        : mailResult.message;

    const nowIso = new Date().toISOString();
    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });

    const newBooking: StoredBooking = {
      bookingRef,
      roomId,
      roomName,
      checkIn,
      checkOut,
      nights,
      adults,
      children,
      roomsCount,
      addons,
      guestName,
      guestEmail,
      guestPhone,
      arrivalTime,
      specialRequests,
      status: 'pending',
      mailStatus,
      paymentMethod,
      payerAccountName,
      paymentReference,
      receiptStatus: 'pending',
      checkInStatus: 'awaiting',
      checkedInAt: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const newReceipt: StoredPaymentReceipt = {
      bookingRef,
      roomName,
      checkIn,
      checkOut,
      paymentMethod,
      paymentLabel,
      payerAccountName: payerAccountName || guestName,
      paymentReference,
      amountNote,
      receiptImageUrl,
      verificationStatus: 'pending',
      adminNotes: '',
      submittedAt: nowIso,
      updatedAt: nowIso,
    };

    dataStore.bookings = [
      newBooking,
      ...dataStore.bookings.filter((b) => b.bookingRef !== bookingRef),
    ].slice(0, 500);
    dataStore.receipts = [
      newReceipt,
      ...dataStore.receipts.filter((r) => r.bookingRef !== bookingRef),
    ].slice(0, 500);
    writeJsonFile(DATA_STORE_FILE, dataStore);

    return res.json({
      ok: true,
      bookingRef,
      mailStatus,
      mailMessage,
    });
  });

  // --- Public Room Operational Statuses & Guest Request Endpoint ---
  app.get('/api/rooms', (_req, res) => {
    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    res.json({ roomStatuses: dataStore.roomStatuses || {} });
  });

  app.post('/api/bookings/guest-request', async (req, res) => {
    const body = req.body || {};
    const typeRaw = sanitizeString(body.type, 40) as
      | 'receipt_uploaded'
      | 'cancellation_request'
      | 'booking_modified';
    if (
      typeRaw !== 'receipt_uploaded' &&
      typeRaw !== 'cancellation_request' &&
      typeRaw !== 'booking_modified'
    ) {
      return res.status(400).json({ error: 'Invalid guest request type.' });
    }

    const bookingRef = sanitizeString(body.bookingRef, 32).toUpperCase();
    const guestEmail = sanitizeString(body.guestEmail, 120);
    const guestName = sanitizeString(body.guestName, 120) || 'Resort Guest';
    const roomName = sanitizeString(body.roomName, 100) || 'Casa Doña Private Resort';
    const requestedUpdates = sanitizeString(body.requestedUpdates, 400);
    const receiptImageUrl = sanitizeString(body.receiptImageUrl, 350000);
    const paymentReference = sanitizeString(body.paymentReference, 80);
    const amountNote = sanitizeString(body.amountNote, 80);

    if (
      !/^[A-Z0-9-]+$/.test(bookingRef) ||
      bookingRef.length < 4 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)
    ) {
      return res.status(400).json({ error: 'Enter a valid booking reference and email.' });
    }

    const nowIso = new Date().toISOString();
    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });

    const existingBooking = dataStore.bookings.find((b) => b.bookingRef === bookingRef);
    const resolvedGuestName = existingBooking?.guestName || guestName;
    const resolvedRoomName = existingBooking?.roomName || roomName;

    if (typeRaw === 'receipt_uploaded') {
      const receiptIdx = dataStore.receipts.findIndex((r) => r.bookingRef === bookingRef);
      if (receiptIdx !== -1) {
        dataStore.receipts[receiptIdx] = {
          ...dataStore.receipts[receiptIdx],
          paymentReference: paymentReference || dataStore.receipts[receiptIdx].paymentReference,
          amountNote: amountNote || dataStore.receipts[receiptIdx].amountNote,
          receiptImageUrl: receiptImageUrl || dataStore.receipts[receiptIdx].receiptImageUrl,
          verificationStatus: 'pending',
          updatedAt: nowIso,
        };
        writeJsonFile(DATA_STORE_FILE, dataStore);
      }
    }

    const titleMap = {
      receipt_uploaded: `Receipt Uploaded · ${bookingRef}`,
      cancellation_request: `Cancellation Request · ${bookingRef}`,
      booking_modified: `Booking Change Request · ${bookingRef}`,
    } as const;

    const msgMap = {
      receipt_uploaded: `${resolvedGuestName} uploaded a deposit receipt${paymentReference ? ` (Ref: ${paymentReference})` : ''}.`,
      cancellation_request: `${resolvedGuestName} requested cancellation for ${resolvedRoomName}. ${requestedUpdates}`.trim(),
      booking_modified: `${resolvedGuestName} requested booking changes: ${requestedUpdates}`.trim(),
    } as const;

    const resortEmail = sanitizeString(body.resortEmail, 120);
    const bodyScriptUrl = sanitizeString(body.scriptUrl, 500);
    const mailResult = await dispatchAppsScriptMail(
      {
        emailType: 'booking_inquiry',
        bookingRef,
        roomId: existingBooking?.roomId || 'front-building-rooms',
        roomName: resolvedRoomName,
        checkIn: existingBooking?.checkIn || '',
        checkOut: existingBooking?.checkOut || '',
        nights: existingBooking?.nights || 1,
        adults: existingBooking?.adults || 2,
        children: existingBooking?.children || 0,
        roomsCount: existingBooking?.roomsCount || 1,
        guestName: resolvedGuestName,
        guestEmail,
        guestPhone: existingBooking?.guestPhone || 'See Portal',
        arrivalTime: existingBooking?.arrivalTime || '2:00 PM',
        specialRequests: `[GUEST REQUEST: ${titleMap[typeRaw]}] ${msgMap[typeRaw]}`.slice(0, 600),
        paymentMethod: existingBooking?.paymentMethod || 'gcash',
        paymentReference,
        amountNote,
        hasReceiptAttachment: Boolean(receiptImageUrl),
        designatedEmails: parseDesignatedEmails(resortEmail),
        submittedAt: nowIso,
      },
      bodyScriptUrl
    );

    return res.json({
      ok: true,
      mailStatus: mailResult.status,
      message: 'Your request has been sent to the Casa Doña Private Resort team.',
    });
  });

  // --- Receptionist-Only Endpoint: All Bookings ---
  app.get('/api/staff/bookings', requireStaffRole('receptionist'), (_req, res) => {
    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    res.json({ bookings: dataStore.bookings });
  });

  app.patch('/api/staff/bookings/:bookingRef', requireStaffRole('receptionist'), async (req, res) => {
    const bookingRef = sanitizeString(req.params.bookingRef, 32).toUpperCase();
    const nextStatus = req.body?.status;
    if (nextStatus !== 'pending' && nextStatus !== 'confirmed' && nextStatus !== 'cancelled') {
      return res.status(400).json({ error: 'Invalid booking status.' });
    }

    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    const idx = dataStore.bookings.findIndex((b) => b.bookingRef === bookingRef);
    if (idx === -1) {
      return res.status(404).json({ error: 'Booking not found.' });
    }

    const existingBooking = dataStore.bookings[idx];
    let mailStatus = existingBooking.mailStatus;
    let mailMessage = '';

    if (nextStatus === 'confirmed') {
      const mailResult = await dispatchAppsScriptMail({
        emailType: 'booking_confirmed',
        templateId: 'booking_confirmed',
        bookingRef: existingBooking.bookingRef,
        roomId: existingBooking.roomId,
        roomName: existingBooking.roomName,
        checkIn: existingBooking.checkIn,
        checkOut: existingBooking.checkOut,
        nights: existingBooking.nights,
        adults: existingBooking.adults,
        children: existingBooking.children,
        roomsCount: existingBooking.roomsCount,
        guestName: existingBooking.guestName,
        guestEmail: existingBooking.guestEmail,
        guestPhone: existingBooking.guestPhone,
        arrivalTime: existingBooking.arrivalTime,
        paymentMethod: existingBooking.paymentMethod,
        paymentLabel: formatPaymentMethodLabel(existingBooking.paymentMethod),
        payerAccountName: existingBooking.payerAccountName,
        paymentReference: existingBooking.paymentReference,
        designatedEmails: parseDesignatedEmails(),
        sentAt: new Date().toISOString(),
      });
      if (mailResult.status === 'sent') {
        mailStatus = 'sent';
      } else if (existingBooking.mailStatus !== 'sent') {
        mailStatus = mailResult.status;
      }
      mailMessage = mailResult.message;
    }

    dataStore.bookings[idx] = {
      ...existingBooking,
      status: nextStatus,
      mailStatus,
      updatedAt: new Date().toISOString(),
    };
    writeJsonFile(DATA_STORE_FILE, dataStore);
    return res.json({
      ok: true,
      booking: dataStore.bookings[idx],
      mailStatus,
      mailMessage,
    });
  });

  app.post('/api/staff/bookings/:bookingRef/notify', requireStaffRole('receptionist'), async (req, res) => {
    const bookingRef = sanitizeString(req.params.bookingRef, 32).toUpperCase();
    const templateRaw = sanitizeString(req.body?.templateId, 40) as NotificationTemplateId;
    if (!ALLOWED_NOTIFICATION_TEMPLATES.has(templateRaw)) {
      return res.status(400).json({ error: 'Invalid customer notification option selected.' });
    }

    const customMessage = sanitizeString(req.body?.customMessage, 500);
    if (templateRaw === 'custom_note' && !customMessage) {
      return res.status(400).json({ error: 'Please write a message before sending a custom note.' });
    }

    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    const idx = dataStore.bookings.findIndex((b) => b.bookingRef === bookingRef);
    if (idx === -1) {
      return res.status(404).json({ error: 'Booking not found.' });
    }

    const existingBooking = dataStore.bookings[idx];
    const mailResult = await dispatchAppsScriptMail({
      emailType: 'guest_notification',
      templateId: templateRaw,
      customMessage,
      bookingRef: existingBooking.bookingRef,
      roomId: existingBooking.roomId,
      roomName: existingBooking.roomName,
      checkIn: existingBooking.checkIn,
      checkOut: existingBooking.checkOut,
      nights: existingBooking.nights,
      adults: existingBooking.adults,
      children: existingBooking.children,
      roomsCount: existingBooking.roomsCount,
      guestName: existingBooking.guestName,
      guestEmail: existingBooking.guestEmail,
      guestPhone: existingBooking.guestPhone,
      arrivalTime: existingBooking.arrivalTime,
      paymentMethod: existingBooking.paymentMethod,
      paymentLabel: formatPaymentMethodLabel(existingBooking.paymentMethod),
      paymentReference: existingBooking.paymentReference,
      designatedEmails: parseDesignatedEmails(),
      sentAt: new Date().toISOString(),
    });

    if (mailResult.status === 'sent') {
      dataStore.bookings[idx] = {
        ...existingBooking,
        mailStatus: 'sent',
        updatedAt: new Date().toISOString(),
      };
      writeJsonFile(DATA_STORE_FILE, dataStore);
    }

    return res.json({
      ok: true,
      mailStatus: mailResult.status,
      message: mailResult.message,
      booking: dataStore.bookings[idx],
    });
  });

  // --- Administrator-Only Endpoint: Payment Receipts + Non-Detailed Booking Summaries ---
  app.get('/api/staff/receipts', requireStaffRole('admin'), (_req, res) => {
    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    const bookingSummaries = dataStore.bookings.map((b) => ({
      bookingRef: b.bookingRef,
      guestName: b.guestName,
      roomName: b.roomName,
      roomId: b.roomId,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      nights: b.nights,
      roomsCount: b.roomsCount,
      adults: b.adults,
      children: b.children,
      status: b.status,
      paymentMethod: b.paymentMethod,
      receiptStatus: b.receiptStatus,
      checkInStatus: b.checkInStatus || 'awaiting',
      createdAt: b.createdAt,
      replied: b.mailStatus === 'sent',
      repliedLabel: b.mailStatus === 'sent' ? 'Already Replied' : 'Awaiting Reply',
    }));
    res.json({ receipts: dataStore.receipts, bookingSummaries });
  });

  app.patch('/api/staff/receipts/:bookingRef', requireStaffRole('admin'), (req, res) => {
    const bookingRef = sanitizeString(req.params.bookingRef, 32).toUpperCase();
    const verificationStatus = req.body?.verificationStatus;
    const adminNotes = sanitizeString(req.body?.adminNotes, 240);

    if (
      verificationStatus !== 'pending' &&
      verificationStatus !== 'verified' &&
      verificationStatus !== 'flagged'
    ) {
      return res.status(400).json({ error: 'Invalid receipt verification status.' });
    }

    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    const idx = dataStore.receipts.findIndex((r) => r.bookingRef === bookingRef);
    if (idx === -1) {
      return res.status(404).json({ error: 'Payment receipt not found.' });
    }

    const nowIso = new Date().toISOString();
    dataStore.receipts[idx] = {
      ...dataStore.receipts[idx],
      verificationStatus,
      adminNotes,
      updatedAt: nowIso,
    };

    const bookingIdx = dataStore.bookings.findIndex((b) => b.bookingRef === bookingRef);
    if (bookingIdx !== -1) {
      dataStore.bookings[bookingIdx] = {
        ...dataStore.bookings[bookingIdx],
        receiptStatus: verificationStatus,
        updatedAt: nowIso,
      };
    }

    writeJsonFile(DATA_STORE_FILE, dataStore);
    return res.json({ ok: true, receipt: dataStore.receipts[idx] });
  });

  // --- Receptionist QR Check-In Arrival Recording ---
  app.post('/api/staff/bookings/:bookingRef/checkin', requireStaffRole('receptionist'), (req, res) => {
    const bookingRef = sanitizeString(req.params.bookingRef, 32).toUpperCase();
    const markRoomOccupied = req.body?.markRoomOccupied !== false;
    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    const idx = dataStore.bookings.findIndex((b) => b.bookingRef === bookingRef);
    if (idx === -1) {
      return res.status(404).json({ error: 'Booking reference not found.' });
    }
    const existing = dataStore.bookings[idx];
    if (existing.status === 'cancelled') {
      return res.status(400).json({ error: 'Cancelled reservations cannot be checked in.' });
    }
    const nowIso = new Date().toISOString();
    dataStore.bookings[idx] = {
      ...existing,
      status: 'confirmed',
      checkInStatus: 'checked-in',
      checkedInAt: nowIso,
      updatedAt: nowIso,
    };

    if (markRoomOccupied) {
      dataStore.roomStatuses = dataStore.roomStatuses || {};
      const prevRoom = dataStore.roomStatuses[existing.roomId];
      const defaultUnits = existing.roomId === 'front-building-rooms' ? 6 : 4;
      const currentUnits = prevRoom?.availableUnits ?? defaultUnits;
      const nextUnits = Math.max(0, currentUnits - Math.max(1, existing.roomsCount));
      const nextStatus: RoomOperationalStatus =
        nextUnits === 0
          ? 'occupied'
          : prevRoom?.operationalStatus === 'available' || prevRoom?.operationalStatus === 'reserved'
          ? prevRoom.operationalStatus
          : 'reserved';
      dataStore.roomStatuses[existing.roomId] = {
        roomId: existing.roomId,
        operationalStatus: nextStatus,
        isAvailable: nextUnits > 0,
        availableUnits: nextUnits,
        updatedAt: nowIso,
      };
    }

    writeJsonFile(DATA_STORE_FILE, dataStore);
    return res.json({
      ok: true,
      booking: dataStore.bookings[idx],
      roomStatuses: dataStore.roomStatuses || {},
    });
  });

  // --- Shared Staff Room Status & Notification Endpoints ---
  app.get('/api/staff/rooms', requireAnyStaffRole, (_req, res) => {
    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    res.json({ roomStatuses: dataStore.roomStatuses || {} });
  });

  app.patch('/api/staff/rooms/:roomId', requireAnyStaffRole, (req, res) => {
    const roomId = sanitizeString(req.params.roomId, 64);
    const statusRaw = sanitizeString(req.body?.operationalStatus, 32) as RoomOperationalStatus;
    if (
      statusRaw !== 'available' &&
      statusRaw !== 'reserved' &&
      statusRaw !== 'occupied' &&
      statusRaw !== 'cleaning' &&
      statusRaw !== 'maintenance'
    ) {
      return res.status(400).json({ error: 'Invalid room operational status.' });
    }
    const parsedUnits = Number(req.body?.availableUnits ?? 0);
    const availableUnits = Number.isFinite(parsedUnits)
      ? Math.min(100, Math.max(0, Math.floor(parsedUnits)))
      : 0;
    const isAvailable =
      typeof req.body?.isAvailable === 'boolean'
        ? req.body.isAvailable
        : statusRaw === 'available' || (statusRaw === 'reserved' && availableUnits > 0);
    const nowIso = new Date().toISOString();

    const dataStore = readJsonFile<ResortDataStore>(DATA_STORE_FILE, {
      bookings: [],
      receipts: [],
    });
    dataStore.roomStatuses = dataStore.roomStatuses || {};
    dataStore.roomStatuses[roomId] = {
      roomId,
      operationalStatus: statusRaw,
      isAvailable,
      availableUnits,
      updatedAt: nowIso,
    };
    writeJsonFile(DATA_STORE_FILE, dataStore);
    return res.json({ ok: true, roomStatus: dataStore.roomStatuses[roomId] });
  });

  // --- JSON 404 for unknown API endpoints ---
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // --- Frontend Serving (Vite dev middleware or static dist) ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Casa Doña Private Resort server running at http://${HOST}:${PORT}`);
  });
}

void startServer();
