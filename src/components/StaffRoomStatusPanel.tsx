import { useState } from 'react';
import { BedDouble, Check, RefreshCw, Wrench } from 'lucide-react';
import {
  ROOM_STATUS_META,
  type RoomOperationalStatus,
  type RoomType,
} from '../data/resortData';

interface StaffRoomStatusPanelProps {
  rooms: RoomType[];
  updatingRoomId: string | null;
  compact?: boolean;
  onUpdateRoomStatus: (
    room: RoomType,
    operationalStatus: RoomOperationalStatus,
    availableUnits: number
  ) => Promise<void>;
}

const STATUS_OPTIONS: RoomOperationalStatus[] = [
  'available',
  'reserved',
  'occupied',
  'cleaning',
  'maintenance',
];

function getStatusBadgeClasses(status: RoomOperationalStatus): string {
  switch (status) {
    case 'available':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'reserved':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'occupied':
      return 'bg-[#081B33] text-[#E4C572] border-[#C59B38]/60';
    case 'cleaning':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'maintenance':
      return 'bg-red-50 text-red-800 border-red-200';
  }
}

export function StaffRoomStatusPanel({
  rooms,
  updatingRoomId,
  compact = false,
  onUpdateRoomStatus,
}: StaffRoomStatusPanelProps) {
  const [unitDrafts, setUnitDrafts] = useState<Record<string, number>>({});

  return (
    <section className="space-y-3">
      {!compact && (
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
            Live Wing Sync
          </p>
          <h3 className="text-xl sm:text-2xl font-semibold text-[#081B33]">
            Room Status Management
          </h3>
          <p className="text-xs text-[#42546B] mt-1">
            Mark wings Available, Reserved, Occupied, Cleaning, or Under Maintenance. Changes sync immediately to guest booking.
          </p>
        </div>
      )}

      <div className={compact ? 'space-y-2.5' : 'grid md:grid-cols-2 gap-4'}>
        {rooms.map((room) => {
          const currentStatus: RoomOperationalStatus =
            room.operationalStatus ||
            (room.isAvailable && room.availableUnits > 0 ? 'available' : 'occupied');
          const draftUnits =
            unitDrafts[room.id] !== undefined ? unitDrafts[room.id] : room.availableUnits;
          const isSaving = updatingRoomId === room.id;

          return (
            <article
              key={room.id}
              className={`bg-white border border-[#DFD8C5] rounded-xl ${
                compact ? 'p-3.5 space-y-2.5' : 'p-5 space-y-4'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4
                    className={`font-semibold text-[#081B33] truncate ${
                      compact ? 'text-sm' : 'text-lg'
                    }`}
                  >
                    {room.name}
                  </h4>
                  <p className="text-[11px] text-[#42546B]">
                    {room.isAvailable && room.availableUnits > 0
                      ? `${room.availableUnits} unit${room.availableUnits > 1 ? 's' : ''} open to guests`
                      : `Hidden from new bookings (${ROOM_STATUS_META[currentStatus].label})`}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap shrink-0 ${getStatusBadgeClasses(
                    currentStatus
                  )}`}
                >
                  {currentStatus === 'maintenance' ? (
                    <Wrench className="w-3 h-3" />
                  ) : currentStatus === 'cleaning' ? (
                    <RefreshCw className="w-3 h-3" />
                  ) : (
                    <BedDouble className="w-3 h-3" />
                  )}
                  <span>{ROOM_STATUS_META[currentStatus].label}</span>
                </span>
              </div>

              <div className="flex flex-wrap gap-1">
                {STATUS_OPTIONS.map((statusOption) => {
                  const active = currentStatus === statusOption;
                  const defaultUnits =
                    statusOption === 'available'
                      ? Math.max(1, draftUnits || (room.id === 'front-building-rooms' ? 6 : 4))
                      : statusOption === 'reserved'
                      ? Math.max(0, draftUnits)
                      : 0;
                  return (
                    <button
                      key={statusOption}
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        setUnitDrafts((prev) => {
                          const next = { ...prev };
                          delete next[room.id];
                          return next;
                        });
                        void onUpdateRoomStatus(room, statusOption, defaultUnits);
                      }}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap ${
                        active
                          ? 'bg-[#081B33] text-[#E4C572] border-[#081B33]'
                          : 'bg-[#FAF9F5] text-[#081B33] border-[#DFD8C5] hover:border-[#C59B38]'
                      }`}
                    >
                      {ROOM_STATUS_META[statusOption].label}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#EFEAD9] flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-[#42546B]">
                  <span>Units:</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={draftUnits}
                    onChange={(e) =>
                      setUnitDrafts((prev) => ({
                        ...prev,
                        [room.id]: Math.max(0, Math.min(20, Math.floor(Number(e.target.value) || 0))),
                      }))
                    }
                    className="w-14 px-2 py-0.5 text-xs font-mono tabular-nums bg-[#FAF9F5] border border-[#DFD8C5] rounded text-[#081B33]"
                  />
                </label>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    setUnitDrafts((prev) => {
                      const next = { ...prev };
                      delete next[room.id];
                      return next;
                    });
                    void onUpdateRoomStatus(room, currentStatus, draftUnits);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md btn-glass-gold cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-3 h-3" />
                  <span>{isSaving ? 'Saving...' : 'Save Units'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
