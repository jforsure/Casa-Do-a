import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_CASA_PROFILE,
  getSampleInquiries,
  loadAdminInquiries,
  saveInquiries,
  type CasaProfile,
  type SavedInquiry,
} from '../data/casaData';
import { CasaQrPass } from './CasaQrPass';
import { CasaQrScanner } from './CasaQrScanner';

type AdminTab = 'inquiries' | 'scanner' | 'settings';
type InquiryStatus = 'pending' | 'confirmed' | 'cancelled';

interface CasaAdminPanelProps {
  profile: CasaProfile;
  onSaveProfile: (next: CasaProfile) => void;
  onBackToSite: () => void;
  initialTab?: AdminTab;
}

function statusLabel(status: InquiryStatus): string {
  if (status === 'confirmed') return 'Confirmed';
  if (status === 'cancelled') return 'Cancelled';
  return 'Pending';
}

function formatMessengerReply(resortName: string, item: SavedInquiry): string {
  const status = item.status || 'pending';
  const schedule =
    item.stayType === 'Day Tour'
      ? `${item.checkIn} (Day Tour)`
      : `${item.checkIn} to ${item.checkOut} (${item.nights} night${item.nights === 1 ? '' : 's'})`;

  if (status === 'confirmed') {
    return [
      `Hello ${item.guestName},`,
      `Your reservation at ${resortName} Private Resort is confirmed.`,
      ``,
      `Reference: ${item.bookingRef}`,
      `Stay: ${item.stayType} · ${item.spaceName}`,
      `Dates: ${schedule}`,
      `Guests: ${item.guests}`,
      item.staffNotes ? `Note: ${item.staffNotes}` : '',
      ``,
      `We look forward to welcoming you in Malolos, Bulacan.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (status === 'cancelled') {
    return [
      `Hello ${item.guestName},`,
      `Your inquiry (${item.bookingRef}) for ${schedule} at ${resortName} Private Resort has been marked as cancelled.`,
      item.staffNotes ? `Note: ${item.staffNotes}` : '',
      `Message us anytime if you would like to rebook new dates.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `Hello ${item.guestName},`,
    `Thank you for inquiring with ${resortName} Private Resort.`,
    `We received your request (${item.bookingRef}) for ${schedule}, ${item.guests} guest${item.guests === 1 ? '' : 's'}.`,
    item.staffNotes ? `Note: ${item.staffNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function makeAdminRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return `CDL-${new Date().getFullYear()}-${Array.from(bytes, (b) => chars[b % chars.length]).join('')}`;
}

export function CasaAdminPanel({
  profile,
  onSaveProfile,
  onBackToSite,
  initialTab = 'inquiries',
}: CasaAdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [inquiries, setInquiries] = useState<SavedInquiry[]>(() => loadAdminInquiries());
  const [statusFilter, setStatusFilter] = useState<'all' | InquiryStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedRef, setCopiedRef] = useState<string>('');
  const [qrInquiry, setQrInquiry] = useState<SavedInquiry | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual booking form state
  const today = new Date().toISOString().slice(0, 10);
  const [mGuestName, setMGuestName] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mStayType, setMStayType] = useState<SavedInquiry['stayType']>('Overnight Stay');
  const [mSpace, setMSpace] = useState(profile.spaces[0]?.name || 'Air-Conditioned Suite');
  const [mCheckIn, setMCheckIn] = useState(today);
  const [mCheckOut, setMCheckOut] = useState(today);
  const [mGuests, setMGuests] = useState(10);
  const [mNotes, setMNotes] = useState('');

  // Resort settings draft state
  const [draft, setDraft] = useState<CasaProfile>(profile);
  const [savedToast, setSavedToast] = useState(false);

  const persistInquiries = (next: SavedInquiry[]) => {
    setInquiries(next);
    saveInquiries(next);
  };

  const updateInquiryStatus = (bookingRef: string, status: InquiryStatus) => {
    persistInquiries(
      inquiries.map((item) => (item.bookingRef === bookingRef ? { ...item, status } : item))
    );
  };

  const updateStaffNotes = (bookingRef: string, staffNotes: string) => {
    persistInquiries(
      inquiries.map((item) => (item.bookingRef === bookingRef ? { ...item, staffNotes } : item))
    );
  };

  const removeInquiry = (bookingRef: string) => {
    persistInquiries(inquiries.filter((item) => item.bookingRef !== bookingRef));
    if (qrInquiry?.bookingRef === bookingRef) setQrInquiry(null);
  };

  const handleCopyReply = async (item: SavedInquiry) => {
    const text = formatMessengerReply(profile.name, item);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRef(item.bookingRef);
      window.setTimeout(() => setCopiedRef(''), 2200);
    } catch {
      setCopiedRef('');
    }
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (mGuestName.trim().length < 2) return;
    const startMs = new Date(`${mCheckIn}T00:00:00Z`).getTime();
    const endMs = new Date(`${mCheckOut}T00:00:00Z`).getTime();
    const nights = mStayType === 'Day Tour' ? 0 : Math.max(1, Math.round((endMs - startMs) / 86400000));
    const entry: SavedInquiry = {
      bookingRef: makeAdminRef(),
      stayType: mStayType,
      spaceName: mSpace,
      checkIn: mCheckIn,
      checkOut: mStayType === 'Day Tour' ? mCheckIn : mCheckOut,
      nights,
      guests: Math.max(1, Number(mGuests) || 1),
      guestName: mGuestName.trim(),
      guestPhone: mPhone.trim(),
      guestEmail: mEmail.trim(),
      notes: mNotes.trim(),
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };
    persistInquiries([entry, ...inquiries]);
    setMGuestName('');
    setMPhone('');
    setMEmail('');
    setMNotes('');
    setShowAddForm(false);
  };

  const handleExportCsv = () => {
    const headers = [
      'Reference',
      'Status',
      'Guest Name',
      'Phone',
      'Email',
      'Stay Type',
      'Space',
      'Check-in',
      'Check-out',
      'Guests',
      'Guest Notes',
      'Staff Notes',
    ];
    const escapeCell = (value: string | number | undefined) =>
      `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = inquiries.map((i) =>
      [
        i.bookingRef,
        statusLabel(i.status || 'pending'),
        i.guestName,
        i.guestPhone,
        i.guestEmail,
        i.stayType,
        i.spaceName,
        i.checkIn,
        i.checkOut,
        i.guests,
        i.notes,
        i.staffNotes || '',
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `casa-dona-inquiries-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inquiries.filter((item) => {
      const st: InquiryStatus = item.status || 'pending';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        item.bookingRef.toLowerCase().includes(q) ||
        item.guestName.toLowerCase().includes(q) ||
        item.guestPhone.toLowerCase().includes(q) ||
        item.spaceName.toLowerCase().includes(q)
      );
    });
  }, [inquiries, statusFilter, searchQuery]);

  const counts = useMemo(() => {
    return inquiries.reduce(
      (acc, item) => {
        const st: InquiryStatus = item.status || 'pending';
        acc.total += 1;
        acc[st] += 1;
        return acc;
      },
      { total: 0, pending: 0, confirmed: 0, cancelled: 0 }
    );
  }, [inquiries]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile(draft);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-[#1B2B26]">
      {/* Clean top bar */}
      <header className="sticky top-0 z-30 bg-[#FAFAF8]/95 backdrop-blur-md border-b border-[#DDE2DD]">
        <div className="max-w-[1200px] mx-auto px-6 h-[72px] flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBackToSite}
              className="glass-btn-light inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Site
            </button>
            <span aria-hidden="true" className="text-[#DDE2DD]">|</span>
            <h1 className="font-display text-2xl text-[#1B2B26] truncate">
              {profile.name} Admin
            </h1>
          </div>

          <nav className="flex items-center gap-1 p-1 bg-[#F2F4F1] rounded-md shrink-0">
            {(
              [
                { id: 'inquiries', label: 'Inquiries' },
                { id: 'scanner', label: 'QR Scanner' },
                { id: 'settings', label: 'Resort Info' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-4 py-1.5 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap ${
                  tab === item.id ? 'glass-btn-pine' : 'glass-btn-light'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-6 py-10 space-y-8">
        {tab === 'inquiries' && (
          <>
            {/* Summary strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Total Inquiries', value: counts.total },
                { label: 'Pending Review', value: counts.pending },
                { label: 'Confirmed', value: counts.confirmed },
                { label: 'Cancelled', value: counts.cancelled },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-[#F2F4F1] border border-[#DDE2DD] rounded-lg px-5 py-4"
                >
                  <p className="text-xs text-[#43544E]">{stat.label}</p>
                  <p className="font-display text-3xl text-[#1B2B26] mt-1 tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#43544E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search guest or ref..."
                    className="h-10 pl-9 pr-3 text-xs bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md w-56"
                  />
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-[#F2F4F1] rounded-md">
                  {(['all', 'pending', 'confirmed', 'cancelled'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap capitalize ${
                        statusFilter === st ? 'glass-btn-pine' : 'glass-btn-light'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setTab('scanner')}
                  className="glass-btn-light inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Scan QR
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const samples = getSampleInquiries();
                    const existingNonSample = inquiries.filter(
                      (i) => !i.bookingRef.startsWith('CDL-SAMPLE-')
                    );
                    persistInquiries([...samples, ...existingNonSample]);
                  }}
                  className="glass-btn-light inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap"
                >
                  Load 3 Samples
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="glass-btn-pine inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Booking
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={inquiries.length === 0}
                  className="glass-btn-light inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
            </div>

            {showAddForm && (
              <form
                onSubmit={handleAddManual}
                className="bg-[#F2F4F1] border border-[#DDE2DD] rounded-lg p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-[#1B2B26]">Log Walk-in or Messenger Booking</p>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="glass-btn-light p-1.5 rounded-full cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    type="text"
                    value={mGuestName}
                    onChange={(e) => setMGuestName(e.target.value)}
                    placeholder="Guest full name"
                    className="h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md"
                  />
                  <input
                    type="tel"
                    value={mPhone}
                    onChange={(e) => setMPhone(e.target.value)}
                    placeholder="Mobile number"
                    className="h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md tabular-nums"
                  />
                  <input
                    type="email"
                    value={mEmail}
                    onChange={(e) => setMEmail(e.target.value)}
                    placeholder="Email (optional)"
                    className="h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <select
                    value={mStayType}
                    onChange={(e) => setMStayType(e.target.value as SavedInquiry['stayType'])}
                    className="h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md"
                  >
                    <option value="Overnight Stay">Overnight Stay</option>
                    <option value="Day Tour">Day Tour</option>
                    <option value="Private Event">Private Event</option>
                  </select>
                  <select
                    value={mSpace}
                    onChange={(e) => setMSpace(e.target.value)}
                    className="h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md"
                  >
                    {profile.spaces.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={mCheckIn}
                    onChange={(e) => setMCheckIn(e.target.value)}
                    className="h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md tabular-nums"
                  />
                  <input
                    type="date"
                    value={mCheckOut}
                    disabled={mStayType === 'Day Tour'}
                    onChange={(e) => setMCheckOut(e.target.value)}
                    className="h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md tabular-nums disabled:opacity-45"
                  />
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={mGuests}
                    onChange={(e) => setMGuests(Number(e.target.value))}
                    placeholder="Guests"
                    className="h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md tabular-nums"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={mNotes}
                    onChange={(e) => setMNotes(e.target.value)}
                    placeholder="Notes (e.g., deposit received via GCash, celebration setup)"
                    className="flex-1 h-10 px-3 text-xs bg-white border border-[#DDE2DD] rounded-md"
                  />
                  <button
                    type="submit"
                    className="glass-btn-pine px-5 h-10 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap"
                  >
                    Save Booking
                  </button>
                </div>
              </form>
            )}

            {/* List */}
            {filtered.length === 0 ? (
              <div className="border border-[#DDE2DD] rounded-lg bg-white p-12 text-center">
                <p className="font-display text-2xl text-[#1B2B26]">No inquiries yet</p>
                <p className="text-xs text-[#43544E] mt-2">
                  Guest inquiries submitted from the booking form—or added manually above—will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filtered.map((item) => {
                  const st: InquiryStatus = item.status || 'pending';
                  return (
                    <article
                      key={item.bookingRef}
                      className="bg-white border border-[#DDE2DD] rounded-lg p-6 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#DDE2DD]">
                        <div>
                          <p className="text-xs text-[#43544E] tabular-nums">
                            <span className="font-medium text-[#1B2B26]">{item.bookingRef}</span>
                            <span aria-hidden="true" className="mx-2 text-[#9E7E47]">·</span>
                            <span className="font-medium text-[#9E7E47]">{statusLabel(st)}</span>
                            <span aria-hidden="true" className="mx-2">·</span>
                            <span>{item.stayType}</span>
                          </p>
                          <h2 className="font-display text-2xl text-[#1B2B26] mt-1">
                            {item.guestName}
                          </h2>
                          <p className="text-xs text-[#43544E] mt-1 tabular-nums">
                            {item.spaceName} · {item.checkIn}
                            {item.stayType !== 'Day Tour' ? ` to ${item.checkOut}` : ''} · {item.guests} guest{item.guests === 1 ? '' : 's'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Status for ${item.bookingRef}`}
                            value={st}
                            onChange={(e) =>
                              updateInquiryStatus(item.bookingRef, e.target.value as InquiryStatus)
                            }
                            className="h-9 px-2.5 text-xs bg-[#FAFAF8] border border-[#DDE2DD] rounded-md text-[#1B2B26]"
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleCopyReply(item)}
                            className="glass-btn-light inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap"
                          >
                            {copiedRef === item.bookingRef ? (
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
                            onClick={() => setQrInquiry(item)}
                            className="glass-btn-light inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            QR Pass
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.bookingRef}`}
                            onClick={() => removeInquiry(item.bookingRef)}
                            className="glass-btn-light h-9 w-9 inline-flex items-center justify-center rounded-full cursor-pointer hover:text-[#8B2C2C]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="space-y-1 text-[#43544E]">
                          <p>
                            <span className="text-[#1B2B26] font-medium">Phone:</span>{' '}
                            <span className="tabular-nums">{item.guestPhone || '—'}</span>
                          </p>
                          {item.guestEmail && (
                            <p>
                              <span className="text-[#1B2B26] font-medium">Email:</span>{' '}
                              {item.guestEmail}
                            </p>
                          )}
                          {item.notes && (
                            <p>
                              <span className="text-[#1B2B26] font-medium">Guest note:</span>{' '}
                              {item.notes}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[#43544E] mb-1">Staff note</label>
                          <input
                            type="text"
                            value={item.staffNotes || ''}
                            onChange={(e) => updateStaffNotes(item.bookingRef, e.target.value)}
                            placeholder="e.g., Deposit verified, gate code sent..."
                            className="w-full h-9 px-3 text-xs bg-[#FAFAF8] border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === 'scanner' && (
          <CasaQrScanner
            resortName={profile.name}
            inquiries={inquiries}
            onUpdateStatus={updateInquiryStatus}
            onUpdateStaffNotes={updateStaffNotes}
            onImportInquiry={(entry) => {
              persistInquiries([
                entry,
                ...inquiries.filter((item) => item.bookingRef !== entry.bookingRef),
              ]);
            }}
            onCopyReply={(item) => void handleCopyReply(item)}
            onShowQrPass={(item) => setQrInquiry(item)}
            copiedRef={copiedRef}
          />
        )}

        {tab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-2xl bg-white border border-[#DDE2DD] rounded-lg p-6 sm:p-8 space-y-6"
          >
            <div>
              <h2 className="font-display text-3xl text-[#1B2B26]">Resort Information</h2>
              <p className="text-xs text-[#43544E] mt-1">
                Changes update the public website immediately and persist in this browser.
              </p>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#43544E] mb-1">Resort Name</label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#43544E] mb-1">Location</label>
                  <input
                    type="text"
                    value={draft.location}
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                    className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#43544E] mb-1">Phone / Viber</label>
                  <input
                    type="text"
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    placeholder="09XX XXX XXXX"
                    className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#43544E] mb-1">Email</label>
                  <input
                    type="email"
                    value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    placeholder="bookings@..."
                    className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#43544E] mb-1">Facebook Page URL</label>
                <input
                  type="url"
                  value={draft.facebookUrl}
                  onChange={(e) => setDraft({ ...draft, facebookUrl: e.target.value })}
                  className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#43544E] mb-1">Check-in Time</label>
                  <input
                    type="text"
                    value={draft.checkInTime}
                    onChange={(e) => setDraft({ ...draft, checkInTime: e.target.value })}
                    className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#43544E] mb-1">Check-out Time</label>
                  <input
                    type="text"
                    value={draft.checkOutTime}
                    onChange={(e) => setDraft({ ...draft, checkOutTime: e.target.value })}
                    className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#43544E] mb-1">Day Tour Hours</label>
                  <input
                    type="text"
                    value={draft.dayTourHours}
                    onChange={(e) => setDraft({ ...draft, dayTourHours: e.target.value })}
                    className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#43544E] mb-1">Rate Note</label>
                  <input
                    type="text"
                    value={draft.overnightNote}
                    onChange={(e) => setDraft({ ...draft, overnightNote: e.target.value })}
                    className="w-full h-10 px-3 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#43544E] mb-1">Booking Policy</label>
                <textarea
                  rows={2}
                  value={draft.policyNote}
                  onChange={(e) => setDraft({ ...draft, policyNote: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[#FAFAF8] border border-[#DDE2DD] rounded-md"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-4 border-t border-[#DDE2DD]">
              <button
                type="button"
                onClick={() => setDraft(DEFAULT_CASA_PROFILE)}
                className="glass-btn-light inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-full cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset defaults
              </button>
              <div className="flex items-center gap-3">
                {savedToast && (
                  <span className="text-xs font-medium text-[#1B2B26]">Saved</span>
                )}
                <button
                  type="submit"
                  className="glass-btn-pine px-5 py-2.5 text-xs font-medium rounded-full cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        )}
      </main>

      {qrInquiry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14211D]/50 p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[#FAFAF8] border border-[#DDE2DD] rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-display text-2xl text-[#1B2B26]">Guest QR Pass</p>
              <button
                type="button"
                onClick={() => setQrInquiry(null)}
                className="glass-btn-light p-2 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <CasaQrPass inquiry={qrInquiry} resortName={profile.name} />
          </div>
        </div>
      )}
    </div>
  );
}
