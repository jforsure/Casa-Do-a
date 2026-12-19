import type { BookingRecord, PaymentMethod } from '../data/resortData';

export type GuestRequestType =
  | 'receipt_uploaded'
  | 'cancellation_request'
  | 'booking_modified';

export interface MailSendResult {
  ok: boolean;
  status: 'sent' | 'not_configured' | 'failed';
  message: string;
}

export interface ServerBookingPayload {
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
  paymentMethod: PaymentMethod;
  paymentLabel: string;
  payerAccountName: string;
  paymentReference: string;
  amountNote: string;
  receiptImageUrl: string;
  scriptUrl: string;
  resortEmail: string;
}

/**
 * Submits booking & receipt details to the Express backend (`/api/bookings`),
 * which stores the booking & isolated payment receipt and dispatches confirmation
 * emails via Google Apps Script to both the guest and designated resort emails.
 */
export async function submitBookingToServer(
  payload: ServerBookingPayload
): Promise<MailSendResult> {
  const fallbackDirectMail = () =>
    sendBookingViaGoogleScript(payload.scriptUrl, {
      bookingRef: payload.bookingRef,
      roomId: payload.roomId,
      roomName: payload.roomName,
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      nights: payload.nights,
      adults: payload.adults,
      children: payload.children,
      roomsCount: payload.roomsCount,
      addons: payload.addons,
      guestName: payload.guestName,
      guestEmail: payload.guestEmail,
      guestPhone: payload.guestPhone,
      arrivalTime: payload.arrivalTime,
      specialRequests: payload.specialRequests,
      nightlyRate: 0,
      addonsTotal: 0,
      taxAmount: 0,
      totalAmount: 0,
      depositAmount: 0,
      status: 'pending',
      mailStatus: 'not_configured',
      userId: '',
      paymentMethod: payload.paymentMethod,
      payerAccountName: payload.payerAccountName,
      paymentReference: payload.paymentReference,
    }, {
      paymentLabel: payload.paymentLabel,
      amountNote: payload.amountNote,
      hasReceiptAttachment: Boolean(payload.receiptImageUrl),
      resortEmail: payload.resortEmail,
    });

  try {
    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const contentType = response.headers.get('content-type') || '';
    if (response.status === 404 || response.status === 405 || !contentType.includes('application/json')) {
      return await fallbackDirectMail();
    }

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      mailStatus?: 'sent' | 'not_configured' | 'failed';
      mailMessage?: string;
      error?: string;
    };

    if (!response.ok || !data.ok) {
      return {
        ok: false,
        status: 'failed',
        message: data.error || 'Server could not process your reservation request.',
      };
    }

    return {
      ok: true,
      status: data.mailStatus || 'not_configured',
      message:
        data.mailMessage ||
        'Booking recorded. Configure Google Apps Script URL for automated emails.',
    };
  } catch (err) {
    console.warn('Server /api/bookings unavailable, falling back to Apps Script:', err);
    return await fallbackDirectMail();
  }
}

/**
 * Direct client-side fallback for Google Apps Script Web App (/exec).
 */
export async function sendBookingViaGoogleScript(
  scriptUrl: string,
  booking: BookingRecord,
  extra?: {
    paymentLabel?: string;
    amountNote?: string;
    hasReceiptAttachment?: boolean;
    resortEmail?: string;
  }
): Promise<MailSendResult> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      status: 'not_configured',
      message: 'Google Apps Script URL is not configured yet. Booking was saved.',
    };
  }

  try {
    new URL(trimmed);
  } catch {
    return {
      ok: false,
      status: 'failed',
      message: 'Configured Google Apps Script URL is invalid.',
    };
  }

  try {
    await fetch(trimmed, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        emailType: 'booking_inquiry',
        bookingRef: booking.bookingRef,
        roomId: booking.roomId,
        roomName: booking.roomName,
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        nights: booking.nights,
        adults: booking.adults,
        children: booking.children,
        roomsCount: booking.roomsCount,
        addons: booking.addons,
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
        guestPhone: booking.guestPhone,
        arrivalTime: booking.arrivalTime,
        specialRequests: booking.specialRequests,
        paymentMethod: booking.paymentMethod || 'gcash',
        paymentLabel: extra?.paymentLabel || '',
        payerAccountName: booking.payerAccountName || booking.guestName,
        paymentReference: booking.paymentReference || '',
        amountNote: extra?.amountNote || '',
        hasReceiptAttachment: Boolean(extra?.hasReceiptAttachment),
        designatedEmails: extra?.resortEmail ? [extra.resortEmail] : [],
        submittedAt: new Date().toISOString(),
      }),
    });

    return {
      ok: true,
      status: 'sent',
      message: `Confirmation request dispatched to ${booking.guestEmail} via Google Apps Script.`,
    };
  } catch (err) {
    console.error('Google Apps Script dispatch failed:', err);
    return {
      ok: false,
      status: 'failed',
      message: 'Could not reach the Google Apps Script endpoint. Your booking is safely stored.',
    };
  }
}

export async function sendGuestNotificationViaGoogleScript(
  scriptUrl: string,
  payload: {
    emailType: 'booking_confirmed' | 'guest_notification';
    templateId: string;
    customMessage?: string;
    bookingRef: string;
    roomName: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    adults: number;
    children: number;
    roomsCount: number;
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    arrivalTime: string;
    paymentMethod: string;
    paymentLabel?: string;
    payerAccountName?: string;
    paymentReference?: string;
    resortEmail?: string;
  }
): Promise<MailSendResult> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      status: 'not_configured',
      message: 'Google Apps Script URL is not configured yet.',
    };
  }

  try {
    new URL(trimmed);
  } catch {
    return {
      ok: false,
      status: 'failed',
      message: 'Configured Google Apps Script URL is invalid.',
    };
  }

  try {
    await fetch(trimmed, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        ...payload,
        designatedEmails: payload.resortEmail ? [payload.resortEmail] : [],
      }),
    });

    return {
      ok: true,
      status: 'sent',
      message: `Notification email dispatched to ${payload.guestEmail} via Google Apps Script.`,
    };
  } catch (err) {
    console.error('Guest notification dispatch failed:', err);
    return {
      ok: false,
      status: 'failed',
      message: 'Could not reach the Google Apps Script endpoint.',
    };
  }
}

export async function submitGuestChangeOrCancelRequest(payload: {
  type: GuestRequestType;
  bookingRef: string;
  guestName: string;
  guestEmail: string;
  roomName: string;
  requestedUpdates: string;
  paymentReference?: string;
  amountNote?: string;
  receiptImageUrl?: string;
  scriptUrl: string;
  resortEmail: string;
}): Promise<{ ok: boolean; message: string }> {
  const cleanRef = payload.bookingRef.trim().toUpperCase();
  const cleanEmail = payload.guestEmail.trim();
  const cleanUpdates = payload.requestedUpdates.trim().slice(0, 400);

  const titleMap: Record<GuestRequestType, string> = {
    receipt_uploaded: `Receipt Uploaded · ${cleanRef}`,
    cancellation_request: `Cancellation Request · ${cleanRef}`,
    booking_modified: `Booking Change Request · ${cleanRef}`,
  };

  const msgMap: Record<GuestRequestType, string> = {
    receipt_uploaded: `${payload.guestName || 'Guest'} uploaded a payment receipt${
      payload.paymentReference ? ` (Ref: ${payload.paymentReference})` : ''
    }. ${cleanUpdates}`.trim(),
    cancellation_request: `${payload.guestName || 'Guest'} requested cancellation for ${
      payload.roomName || 'Pearl of Morong'
    }. ${cleanUpdates}`.trim(),
    booking_modified: `${payload.guestName || 'Guest'} requested booking changes: ${cleanUpdates}`.trim(),
  };

  let serverHandled = false;
  try {
    const res = await fetch('/api/bookings/guest-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        bookingRef: cleanRef,
        guestEmail: cleanEmail,
        requestedUpdates: cleanUpdates,
      }),
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      serverHandled = true;
    }
  } catch {
    // Fallback to direct Apps Script path
  }

  let mailDispatched = serverHandled;
  if (!serverHandled && payload.scriptUrl.trim()) {
    try {
      await fetch(payload.scriptUrl.trim(), {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          emailType: 'booking_inquiry',
          bookingRef: cleanRef,
          roomId: 'front-building-rooms',
          roomName: payload.roomName || 'Pearl of Morong Room',
          nights: 1,
          adults: 2,
          children: 0,
          roomsCount: 1,
          guestName: payload.guestName || 'Resort Guest',
          guestEmail: cleanEmail,
          guestPhone: 'See Guest Request',
          arrivalTime: '2:00 PM',
          specialRequests: `[GUEST REQUEST: ${titleMap[payload.type]}] ${msgMap[payload.type]}`.slice(0, 600),
          paymentMethod: 'gcash',
          paymentReference: payload.paymentReference || '',
          amountNote: payload.amountNote || '',
          hasReceiptAttachment: Boolean(payload.receiptImageUrl),
          designatedEmails: payload.resortEmail ? [payload.resortEmail] : [],
          submittedAt: new Date().toISOString(),
        }),
      });
      mailDispatched = true;
    } catch {
      // Non-fatal
    }
  }

  if (!mailDispatched) {
    return {
      ok: false,
      message: 'Could not reach the resort reservation mailer. Please try again shortly.',
    };
  }

  return {
    ok: true,
    message: 'Request sent via email to the Pearl of Morong reservations desk.',
  };
}


