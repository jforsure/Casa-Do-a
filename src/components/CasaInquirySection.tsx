import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  loadSavedInquiries,
  saveInquiries,
  type CasaProfile,
  type SavedInquiry,
} from '../data/casaData';
import { CasaQrPass } from './CasaQrPass';
import { BrassDivider } from './CasaEmblem';

interface CasaInquirySectionProps {
  profile: CasaProfile;
  selectedSpaceId: string;
  onSelectSpaceId: (id: string) => void;
}

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultRange() {
  const start = new Date();
  start.setDate(start.getDate() + 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { checkIn: toLocalYmd(start), checkOut: toLocalYmd(end) };
}

function calcNights(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00Z`).getTime();
  const e = new Date(`${end}T00:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return Math.max(0, Math.round((e - s) / 86400000));
}

function createRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  const suffix = Array.from(buf, (b) => chars[b % chars.length]).join('');
  return `CDL-${new Date().getFullYear()}-${suffix}`;
}

function formatInquiryMessage(resortName: string, item: SavedInquiry): string {
  const schedule =
    item.stayType === 'Day Tour'
      ? `${item.checkIn} (Day Tour)`
      : `${item.checkIn} to ${item.checkOut} (${item.nights} night${item.nights > 1 ? 's' : ''})`;
  const lines = [
    `Hello ${resortName},`,
    `I would like to inquire about availability and rates.`,
    ``,
    `Reference: ${item.bookingRef}`,
    `Stay Type: ${item.stayType}`,
    `Preferred Space: ${item.spaceName}`,
    `Dates: ${schedule}`,
    `Guests: ${item.guests}`,
    `Name: ${item.guestName}`,
    `Phone: ${item.guestPhone}`,
    item.guestEmail ? `Email: ${item.guestEmail}` : '',
    item.notes ? `Notes: ${item.notes}` : '',
  ].filter(Boolean);
  return lines.join('\n');
}

export function CasaInquirySection({
  profile,
  selectedSpaceId,
  onSelectSpaceId,
}: CasaInquirySectionProps) {
  const defaults = useMemo(() => getDefaultRange(), []);
  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);

  const [stayType, setStayType] = useState<'Overnight Stay' | 'Day Tour' | 'Private Event'>(
    'Overnight Stay'
  );
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);
  const [guests, setGuests] = useState(6);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [notes, setNotes] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeInquiry, setActiveInquiry] = useState<SavedInquiry | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedList, setSavedList] = useState<SavedInquiry[]>(() => loadSavedInquiries());

  useEffect(() => {
    saveInquiries(savedList);
  }, [savedList]);

  const selectedSpace =
    profile.spaces.find((s) => s.id === selectedSpaceId) || profile.spaces[0];

  const nights = stayType === 'Day Tour' ? 1 : calcNights(checkIn, checkOut);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (guestName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (guestPhone.trim().length < 6) {
      setError('Please enter a contact number.');
      return;
    }
    if (guestEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim())) {
      setError('Please enter a valid email address, or leave it blank.');
      return;
    }
    if (!checkIn || checkIn < todayYmd) {
      setError('Please choose a check-in date from today onward.');
      return;
    }
    if (stayType !== 'Day Tour' && (!checkOut || nights < 1 || nights > 30)) {
      setError('Check-out must be between 1 and 30 nights after check-in.');
      return;
    }

    const inquiry: SavedInquiry = {
      bookingRef: createRef(),
      stayType,
      spaceName: selectedSpace?.name || 'Private Resort Stay',
      checkIn,
      checkOut: stayType === 'Day Tour' ? checkIn : checkOut,
      nights: stayType === 'Day Tour' ? 0 : nights,
      guests: Math.min(100, Math.max(1, Number(guests) || 1)),
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim(),
      guestPhone: guestPhone.trim(),
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };

    setSubmitting(true);
    try {
      // Optional best-effort sync to Express backend if email is present
      if (inquiry.guestEmail && inquiry.nights >= 1) {
        await fetch('/api/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookingRef: inquiry.bookingRef,
            roomId: selectedSpace?.id || 'main-villa-suites',
            roomName: `${profile.name} — ${inquiry.spaceName}`,
            checkIn: inquiry.checkIn,
            checkOut: inquiry.checkOut,
            nights: inquiry.nights,
            adults: inquiry.guests,
            children: 0,
            roomsCount: 1,
            guestName: inquiry.guestName,
            guestEmail: inquiry.guestEmail,
            guestPhone: inquiry.guestPhone,
            arrivalTime: profile.checkInTime,
            specialRequests: `[${inquiry.stayType}] ${inquiry.notes}`.trim(),
            paymentMethod: 'pay-on-arrival',
          }),
        }).catch(() => undefined);
      }
    } finally {
      setSubmitting(false);
    }

    setActiveInquiry(inquiry);
    setSavedList((prev) => [inquiry, ...prev.filter((i) => i.bookingRef !== inquiry.bookingRef)]);
    setCopied(false);
  };

  const handleCopy = async (item: SavedInquiry) => {
    const text = formatInquiryMessage(profile.name, item);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="reserve"
      className="relative py-24 sm:py-28 px-6 bg-[#F1F3EE] border-y border-[#C9A86A]/35 scroll-mt-16 overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-1/4 w-[420px] h-[420px] rounded-full bg-[radial-gradient(circle,rgba(201,168,106,0.12)_0%,transparent_70%)]"
      />
      <div className="relative max-w-[1200px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left column: Quiet context & guidelines */}
          <div className="lg:col-span-5 space-y-8">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#9E7E47] mb-3">
                Reservations
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-normal text-[#12261F] tracking-tight leading-[1.08] text-balance">
                Request your dates directly
              </h2>
              <BrassDivider className="my-5 justify-start" />
              <p className="text-sm sm:text-[15px] text-[#43544E] leading-relaxed max-w-[46ch]">
                Prepare a clean reservation inquiry in seconds. Copy the summary to message our Facebook page directly for live availability and exact rates.
              </p>
            </div>

            <div className="pt-6 border-t border-[#C9A86A]/30 space-y-4 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-[#43544E] uppercase tracking-[0.08em] text-[11px]">Check-in</span>
                <span className="text-[#12261F] font-medium text-right">{profile.checkInTime}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#43544E] uppercase tracking-[0.08em] text-[11px]">Check-out</span>
                <span className="text-[#12261F] font-medium text-right">{profile.checkOutTime}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#43544E] uppercase tracking-[0.08em] text-[11px]">Day Tour</span>
                <span className="text-[#12261F] font-medium text-right">{profile.dayTourHours}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#43544E] uppercase tracking-[0.08em] text-[11px]">Rates</span>
                <span className="text-[#12261F] font-medium text-right">{profile.overnightNote}</span>
              </div>
            </div>

            <p className="text-xs text-[#43544E] leading-relaxed border-t border-[#C9A86A]/30 pt-5">
              {profile.policyNote}
            </p>

            {savedList.filter((i) => !i.bookingRef.startsWith('CDL-SAMPLE-')).length > 0 && (
              <div className="pt-5 border-t border-[#C9A86A]/30 space-y-3">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#12261F]">
                  Saved Inquiries
                </p>
                <div className="space-y-2">
                  {savedList
                    .filter((i) => !i.bookingRef.startsWith('CDL-SAMPLE-'))
                    .slice(0, 3)
                    .map((item) => (
                    <div
                      key={item.bookingRef}
                      className="flex items-center justify-between gap-3 py-2 border-b border-[#C9A86A]/25 last:border-b-0"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveInquiry(item)}
                        className="text-left min-w-0 cursor-pointer group"
                      >
                        <p className="text-xs font-medium text-[#12261F] group-hover:text-[#9E7E47] transition-colors tabular-nums truncate">
                          {item.bookingRef} · {item.spaceName}
                        </p>
                        <p className="text-xs text-[#43544E] tabular-nums">
                          {item.checkIn} · {item.guests} guest{item.guests > 1 ? 's' : ''}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove inquiry ${item.bookingRef}`}
                        onClick={() => {
                          setSavedList((prev) =>
                            prev.filter((row) => row.bookingRef !== item.bookingRef)
                          );
                          if (activeInquiry?.bookingRef === item.bookingRef) {
                            setActiveInquiry(null);
                          }
                        }}
                        className="glass-btn-light p-2 rounded-full cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right column: Double-matted heritage inquiry card */}
          <div className="lg:col-span-7">
            <div className="p-2 bg-white border border-[#C9A86A]/45 rounded-lg shadow-[0_24px_55px_-30px_rgba(18,38,31,0.22)]">
              <div className="bg-[#FAF8F4] border border-[#C9A86A]/25 rounded-md p-6 sm:p-10">
              {activeInquiry ? (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#C9A86A]/30">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#9E7E47]">
                        Inquiry Ready
                      </p>
                      <h3 className="font-display text-3xl text-[#12261F] mt-1">
                        Thank you, {activeInquiry.guestName}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveInquiry(null);
                        setNotes('');
                      }}
                      className="glass-btn-light px-4 py-2 text-[11px] font-medium uppercase tracking-[0.1em] rounded-full cursor-pointer"
                    >
                      New inquiry
                    </button>
                  </div>

                  <pre className="p-4 bg-[#F1F3EE] border border-[#C9A86A]/30 rounded-md text-xs leading-relaxed text-[#12261F] whitespace-pre-wrap font-sans">
                    {formatInquiryMessage(profile.name, activeInquiry)}
                  </pre>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeInquiry)}
                      className="glass-btn-pine inline-flex items-center gap-2 px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.1em] rounded-full cursor-pointer whitespace-nowrap"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#D4BA8A]" />
                          Copied for Messenger
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#D4BA8A]" />
                          Copy Summary
                        </>
                      )}
                    </button>

                    <a
                      href={profile.facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-btn-light inline-flex items-center gap-2 px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.1em] rounded-full whitespace-nowrap"
                    >
                      Open Facebook Page
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="glass-btn-light inline-flex items-center gap-2 px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.1em] rounded-full cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print
                    </button>
                  </div>

                  <CasaQrPass inquiry={activeInquiry} resortName={profile.name} />
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6" noValidate>
                  {/* Stay type segmented switch with brass underline */}
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-[0.14em] text-[#43544E] mb-3">
                      Stay Type
                    </label>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {(['Overnight Stay', 'Day Tour', 'Private Event'] as const).map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setStayType(type)}
                          className={`px-4 py-2 text-[11px] uppercase tracking-[0.08em] font-medium rounded-full cursor-pointer whitespace-nowrap ${
                            stayType === type
                              ? 'glass-btn-pine'
                              : 'glass-btn-light'
                          }`}
                        >
                          {type}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Space & Guests */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="casa-space"
                        className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                      >
                        Preferred Space
                      </label>
                      <select
                        id="casa-space"
                        value={selectedSpace?.id || ''}
                        onChange={(e) => onSelectSpaceId(e.target.value)}
                        className="w-full h-11 px-3 text-sm bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F]"
                      >
                        {profile.spaces.map((space) => (
                          <option key={space.id} value={space.id}>
                            {space.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="casa-guests"
                        className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                      >
                        Guests
                      </label>
                      <input
                        id="casa-guests"
                        type="number"
                        min={1}
                        max={100}
                        value={guests}
                        onChange={(e) => setGuests(Number(e.target.value))}
                        className="w-full h-11 px-3 text-sm bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F] tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Dates */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="casa-checkin"
                        className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                      >
                        {stayType === 'Day Tour' ? 'Visit Date' : 'Check-in Date'}
                      </label>
                      <input
                        id="casa-checkin"
                        type="date"
                        min={todayYmd}
                        value={checkIn}
                        onChange={(e) => setCheckIn(e.target.value)}
                        className="w-full h-11 px-3 text-sm bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F] tabular-nums"
                      />
                    </div>

                    {stayType !== 'Day Tour' && (
                      <div>
                        <label
                          htmlFor="casa-checkout"
                          className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                        >
                          Check-out Date
                        </label>
                        <input
                          id="casa-checkout"
                          type="date"
                          min={checkIn || todayYmd}
                          value={checkOut}
                          onChange={(e) => setCheckOut(e.target.value)}
                          className="w-full h-11 px-3 text-sm bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F] tabular-nums"
                        />
                      </div>
                    )}
                  </div>

                  {/* Guest contact */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="casa-name"
                        className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                      >
                        Full Name
                      </label>
                      <input
                        id="casa-name"
                        type="text"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Your name"
                        className="w-full h-11 px-3 text-sm bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="casa-phone"
                        className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                      >
                        Mobile Number
                      </label>
                      <input
                        id="casa-phone"
                        type="tel"
                        required
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="09XX XXX XXXX"
                        className="w-full h-11 px-3 text-sm bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F] tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="casa-email"
                      className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                    >
                      Email Address <span className="font-normal normal-case tracking-normal opacity-75">(optional)</span>
                    </label>
                    <input
                      id="casa-email"
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3 text-sm bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="casa-notes"
                      className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#43544E] mb-1.5"
                    >
                      Requests or Occasion <span className="font-normal normal-case tracking-normal opacity-75">(optional)</span>
                    </label>
                    <textarea
                      id="casa-notes"
                      rows={3}
                      maxLength={400}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Family reunion, early arrival request, bed preferences..."
                      className="w-full px-3 py-2.5 text-sm bg-white border border-[#C9A86A]/35 focus:border-[#9E7E47] focus:outline-none rounded-md text-[#12261F]"
                    />
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-[#8B2C2C] bg-[#FDF2F2] border border-[#F2D5D5] rounded-md px-3.5 py-2.5"
                    >
                      {error}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#C9A86A]/25">
                    <p className="text-xs text-[#43544E] tabular-nums">
                      {stayType === 'Day Tour'
                        ? `Day tour · ${guests || 1} guest${guests === 1 ? '' : 's'}`
                        : nights > 0
                        ? `${nights} night${nights > 1 ? 's' : ''} · ${guests || 1} guest${guests === 1 ? '' : 's'}`
                        : 'Select valid check-in and check-out dates'}
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="glass-btn-pine px-7 py-3 text-[11px] font-medium uppercase tracking-[0.12em] rounded-full cursor-pointer whitespace-nowrap"
                    >
                      {submitting ? 'Preparing…' : 'Prepare Inquiry'}
                    </button>
                  </div>
                </form>
              )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
