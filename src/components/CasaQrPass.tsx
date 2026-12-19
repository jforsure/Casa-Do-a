import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';
import type { SavedInquiry } from '../data/casaData';

interface CasaQrPassProps {
  inquiry: SavedInquiry;
  resortName: string;
}

export function CasaQrPass({ inquiry, resortName }: CasaQrPassProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    const payload = JSON.stringify({
      resort: resortName,
      ref: inquiry.bookingRef,
      stay: inquiry.stayType,
      space: inquiry.spaceName,
      checkIn: inquiry.checkIn,
      checkOut: inquiry.checkOut,
      guests: inquiry.guests,
      guest: inquiry.guestName,
    });

    QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      color: {
        dark: '#1B2B26',
        light: '#FAFAF8',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [inquiry, resortName]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${inquiry.bookingRef}.png`;
    link.click();
  };

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 p-6 bg-[#F2F4F1] border border-[#DDE2DD] rounded-lg">
      <div className="w-36 h-36 bg-[#FAFAF8] border border-[#DDE2DD] rounded-md p-2 flex items-center justify-center shrink-0">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`Reservation QR pass for ${inquiry.bookingRef}`}
            className="w-full h-full object-contain"
          />
        ) : (
          <span className="text-xs text-[#43544E] text-center">Generating pass…</span>
        )}
      </div>

      <div className="flex-1 text-center sm:text-left space-y-1.5">
        <p className="text-xs font-medium text-[#9E7E47]">Inquiry Pass</p>
        <p className="font-display text-2xl text-[#1B2B26] tabular-nums">
          {inquiry.bookingRef}
        </p>
        <p className="text-xs text-[#43544E]">
          {inquiry.stayType} · {inquiry.spaceName} · {inquiry.guests} guest{inquiry.guests > 1 ? 's' : ''}
        </p>
        <p className="text-xs text-[#43544E] tabular-nums">
          {inquiry.checkIn}
          {inquiry.stayType !== 'Day Tour' ? ` to ${inquiry.checkOut}` : ''}
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={!dataUrl}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1B2B26] border border-[#1B2B26]/20 hover:border-[#9E7E47] rounded-md bg-[#FAFAF8] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Save QR Pass
          </button>
        </div>
      </div>
    </div>
  );
}
