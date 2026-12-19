import QRCode from 'qrcode';
import jsQR from 'jsqr';

export function buildCheckInQrPayload(booking: {
  bookingRef: string;
  roomId: string;
  checkIn: string;
}): string {
  return `POM-CHECKIN|${booking.bookingRef}|${booking.roomId}|${booking.checkIn}`;
}

export function parseQrBookingRef(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('POM-CHECKIN|')) {
    const parts = trimmed.split('|');
    return (parts[1] || '').trim().toUpperCase();
  }
  const refMatch = trimmed.match(/\bPOM-\d{4}-[A-Z0-9]{4,12}\b/i);
  if (refMatch) {
    return refMatch[0].toUpperCase();
  }
  return trimmed.toUpperCase();
}

export async function generateCheckInQrDataUrl(booking: {
  bookingRef: string;
  roomId: string;
  checkIn: string;
}): Promise<string> {
  const payload = buildCheckInQrPayload(booking);
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    color: {
      dark: '#081B33',
      light: '#FAF9F5',
    },
    errorCorrectionLevel: 'M',
  });
}

export async function decodeQrFromImageFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Unable to read image canvas context.');
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imageData.data, imageData.width, imageData.height);
  if (!decoded || !decoded.data) {
    throw new Error('No QR code detected in this image.');
  }
  return decoded.data;
}
