import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_CASA_PROFILE, type CasaProfile } from '../data/casaData';

interface CasaDetailsDrawerProps {
  open: boolean;
  profile: CasaProfile;
  onClose: () => void;
  onSave: (next: CasaProfile) => void;
}

export function CasaDetailsDrawer({
  open,
  profile,
  onClose,
  onSave,
}: CasaDetailsDrawerProps) {
  const [draft, setDraft] = useState<CasaProfile>(profile);

  useEffect(() => {
    if (open) setDraft(profile);
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const updateField = <K extends keyof CasaProfile>(key: K, value: CasaProfile[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateSpace = (idx: number, key: 'name' | 'summary' | 'detailLine' | 'rateNote', value: string) => {
    setDraft((prev) => ({
      ...prev,
      spaces: prev.spaces.map((space, i) => (i === idx ? { ...space, [key]: value } : space)),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#14211D]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Edit resort details"
    >
      <div className="w-full max-w-lg bg-[#FAFAF8] h-full overflow-y-auto border-l border-[#DDE2DD] p-6 sm:p-8 flex flex-col">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#DDE2DD]">
          <div>
            <p className="text-xs font-medium text-[#9E7E47]">Resort Settings</p>
            <h2 className="font-display text-3xl text-[#1B2B26] mt-0.5">
              Edit Resort Info
            </h2>
            <p className="text-xs text-[#43544E] mt-1 leading-relaxed">
              Paste your exact details from Facebook (address, contact number, rates, and schedules). Saved locally in this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="p-2 text-[#43544E] hover:text-[#1B2B26] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 pt-6 flex-1">
          <div className="space-y-4">
            <p className="text-xs font-semibold text-[#1B2B26]">Identity &amp; Contact</p>
            <div>
              <label className="block text-xs text-[#43544E] mb-1">Resort Name</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-[#43544E] mb-1">Address / Location</label>
              <input
                type="text"
                value={draft.location}
                onChange={(e) => updateField('location', e.target.value)}
                placeholder="Paste exact address from Facebook"
                className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#43544E] mb-1">Phone / Viber</label>
                <input
                  type="text"
                  value={draft.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="09XX XXX XXXX"
                  className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#43544E] mb-1">Email</label>
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="bookings@..."
                  className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#43544E] mb-1">Facebook Page URL</label>
              <input
                type="url"
                value={draft.facebookUrl}
                onChange={(e) => updateField('facebookUrl', e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
              />
            </div>
          </div>

          <div className="pt-5 border-t border-[#DDE2DD] space-y-4">
            <p className="text-xs font-semibold text-[#1B2B26]">Schedules &amp; Rates</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#43544E] mb-1">Check-in Time</label>
                <input
                  type="text"
                  value={draft.checkInTime}
                  onChange={(e) => updateField('checkInTime', e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs text-[#43544E] mb-1">Check-out Time</label>
                <input
                  type="text"
                  value={draft.checkOutTime}
                  onChange={(e) => updateField('checkOutTime', e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#43544E] mb-1">Day Tour Hours</label>
                <input
                  type="text"
                  value={draft.dayTourHours}
                  onChange={(e) => updateField('dayTourHours', e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs text-[#43544E] mb-1">Rate Note</label>
                <input
                  type="text"
                  value={draft.overnightNote}
                  onChange={(e) => updateField('overnightNote', e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#43544E] mb-1">Booking Policy</label>
              <textarea
                rows={2}
                value={draft.policyNote}
                onChange={(e) => updateField('policyNote', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
              />
            </div>
          </div>

          <div className="pt-5 border-t border-[#DDE2DD] space-y-4">
            <p className="text-xs font-semibold text-[#1B2B26]">Spaces &amp; Rate Labels</p>
            {draft.spaces.map((space, idx) => (
              <div key={space.id} className="pb-4 border-b border-[#DDE2DD]/70 last:border-b-0 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={space.name}
                    onChange={(e) => updateSpace(idx, 'name', e.target.value)}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
                  />
                  <input
                    type="text"
                    value={space.rateNote}
                    onChange={(e) => updateSpace(idx, 'rateNote', e.target.value)}
                    placeholder="e.g., ₱12,000 / night"
                    className="w-full h-9 px-2.5 text-xs bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md tabular-nums"
                  />
                </div>
                <input
                  type="text"
                  value={space.detailLine}
                  onChange={(e) => updateSpace(idx, 'detailLine', e.target.value)}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-[#DDE2DD] focus:border-[#9E7E47] focus:outline-none rounded-md"
                />
              </div>
            ))}
          </div>

          <div className="pt-5 border-t border-[#DDE2DD] flex items-center justify-between gap-3 sticky bottom-0 bg-[#FAFAF8] pb-2">
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_CASA_PROFILE)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#43544E] hover:text-[#1B2B26] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#43544E] hover:text-[#1B2B26] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 text-xs font-medium text-[#FAFAF8] bg-[#1B2B26] hover:bg-[#14211D] rounded-md transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
