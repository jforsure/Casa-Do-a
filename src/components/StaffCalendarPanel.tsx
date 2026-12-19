import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Maximize2, Minimize2, QrCode } from 'lucide-react';
import type { BookingCheckInStatus } from '../data/resortData';

export interface CalendarBookingItem {
  bookingRef: string;
  roomId: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  roomsCount: number;
  status: 'pending' | 'confirmed' | 'cancelled';
  paymentMethod?: string;
  receiptStatus?: string;
  checkInStatus?: BookingCheckInStatus;
  createdAt?: string;
}

interface StaffCalendarPanelProps {
  bookings: CalendarBookingItem[];
  compact?: boolean;
  onToggleExpand?: () => void;
  onInspectBooking?: (bookingRef: string) => void;
  onOpenQrPass?: (bookingRef: string) => void;
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

function startOfWeekSunday(date: Date): Date {
  const day = date.getDay();
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - day);
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function StaffCalendarPanel({
  bookings,
  compact = false,
  onToggleExpand,
  onInspectBooking,
  onOpenQrPass,
}: StaffCalendarPanelProps) {
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayYmd = useMemo(() => toYmd(today), [today]);

  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => today);
  const [selectedYmd, setSelectedYmd] = useState<string>(() => todayYmd);

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status !== 'cancelled'),
    [bookings]
  );

  const calendarDays = useMemo(() => {
    if (viewMode === 'week') {
      const start = startOfWeekSunday(cursorDate);
      return Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i);
        return { date: d, ymd: toYmd(d), inCurrentMonth: true };
      });
    }

    const firstOfMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const gridStart = startOfWeekSunday(firstOfMonth);
    return Array.from({ length: 42 }, (_, i) => {
      const d = addDays(gridStart, i);
      return {
        date: d,
        ymd: toYmd(d),
        inCurrentMonth: d.getMonth() === cursorDate.getMonth(),
      };
    });
  }, [cursorDate, viewMode]);

  const dayEventsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        checkIns: CalendarBookingItem[];
        checkOuts: CalendarBookingItem[];
        occupied: CalendarBookingItem[];
        tentative: CalendarBookingItem[];
      }
    >();

    calendarDays.forEach(({ ymd }) => {
      const checkIns: CalendarBookingItem[] = [];
      const checkOuts: CalendarBookingItem[] = [];
      const occupied: CalendarBookingItem[] = [];
      const tentative: CalendarBookingItem[] = [];

      activeBookings.forEach((b) => {
        if (!b.checkIn || !b.checkOut) return;
        if (b.checkIn === ymd) checkIns.push(b);
        if (b.checkOut === ymd) checkOuts.push(b);
        if (b.checkIn <= ymd && b.checkOut > ymd) {
          if (b.status === 'confirmed') occupied.push(b);
          else tentative.push(b);
        }
      });

      map.set(ymd, { checkIns, checkOuts, occupied, tentative });
    });

    return map;
  }, [activeBookings, calendarDays]);

  const selectedDayData = useMemo(() => {
    const checkIns: CalendarBookingItem[] = [];
    const checkOuts: CalendarBookingItem[] = [];
    const occupied: CalendarBookingItem[] = [];
    const tentative: CalendarBookingItem[] = [];

    activeBookings.forEach((b) => {
      if (!b.checkIn || !b.checkOut) return;
      if (b.checkIn === selectedYmd) checkIns.push(b);
      if (b.checkOut === selectedYmd) checkOuts.push(b);
      if (b.checkIn <= selectedYmd && b.checkOut > selectedYmd) {
        if (b.status === 'confirmed') occupied.push(b);
        else tentative.push(b);
      }
    });

    return { checkIns, checkOuts, occupied, tentative };
  }, [activeBookings, selectedYmd]);

  const headerTitle = useMemo(() => {
    if (viewMode === 'month') {
      return cursorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }
    const start = startOfWeekSunday(cursorDate);
    const end = addDays(start, 6);
    return `${start.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    })} – ${end.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
  }, [cursorDate, viewMode]);

  const stepCursor = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() + dir, 1));
    } else {
      setCursorDate(addDays(cursorDate, dir * 7));
    }
  };

  return (
    <section className={compact ? 'space-y-3' : 'space-y-5'}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {!compact && (
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
              Front Desk Schedule
            </p>
            <h3 className="text-xl sm:text-2xl font-semibold text-[#081B33]">
              Reservation Calendar
            </h3>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-segmented">
            {(['month', 'week'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg capitalize cursor-pointer whitespace-nowrap ${
                  viewMode === mode
                    ? 'btn-glass-dark'
                    : 'text-[#42546B] hover:text-[#081B33]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 bg-white border border-[#DFD8C5] rounded-xl p-1">
            <button
              type="button"
              onClick={() => stepCursor(-1)}
              aria-label="Previous period"
              className="p-1.5 rounded-lg text-[#081B33] hover:bg-[#FAF9F5] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCursorDate(today);
                setSelectedYmd(todayYmd);
              }}
              className="px-2.5 py-1 text-xs font-medium text-[#081B33] hover:bg-[#FAF9F5] rounded-lg cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => stepCursor(1)}
              aria-label="Next period"
              className="p-1.5 rounded-lg text-[#081B33] hover:bg-[#FAF9F5] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              title={compact ? 'Expand calendar' : 'Dock calendar beside bookings'}
              className="p-2 rounded-xl bg-white border border-[#DFD8C5] text-[#081B33] hover:border-[#C59B38] cursor-pointer"
            >
              {compact ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Calendar Header & Legend */}
      <div className="bg-white border border-[#DFD8C5] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#081B33] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-[#E4C572]" />
            <span className="text-sm font-semibold">{headerTitle}</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#DCE4F0]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-emerald-400" />
              IN Check-In
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-sky-400" />
              OUT Check-Out
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#E4C572]" />
              OCC Confirmed Stay
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-amber-400" />
              TENT Tentative
            </span>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 bg-[#FAF9F5] border-b border-[#DFD8C5]">
          {WEEKDAY_LABELS.map((label) => (
            <div
              key={label}
              className="py-2 px-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
            >
              {label}
            </div>
          ))}
        </div>

        {/* Day Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-[#EFEAD9]">
          {calendarDays.map(({ date, ymd, inCurrentMonth }) => {
            const ev = dayEventsMap.get(ymd) || {
              checkIns: [],
              checkOuts: [],
              occupied: [],
              tentative: [],
            };
            const isSelected = selectedYmd === ymd;
            const isToday = ymd === todayYmd;

            return (
              <button
                key={ymd}
                type="button"
                onClick={() => setSelectedYmd(ymd)}
                className={`text-left transition-colors cursor-pointer flex flex-col justify-between ${
                  compact ? 'p-1.5 min-h-[58px]' : 'p-2 sm:p-2.5 min-h-[92px]'
                } ${viewMode === 'week' && !compact ? '!min-h-[150px]' : ''} ${
                  isSelected
                    ? 'bg-[#FAF6EB] ring-1 ring-inset ring-[#C59B38]'
                    : inCurrentMonth
                    ? 'bg-white hover:bg-[#FAF9F5]'
                    : 'bg-[#FAF9F5]/60 text-[#94A3B8] hover:bg-[#FAF9F5]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={`text-xs font-mono tabular-nums font-semibold ${
                      isToday
                        ? 'px-1.5 py-0.5 rounded bg-[#081B33] text-[#E4C572]'
                        : inCurrentMonth
                        ? 'text-[#081B33]'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    {date.getDate()}
                  </span>
                  {(ev.occupied.length > 0 || ev.tentative.length > 0) && (
                    <span className="text-[10px] font-mono tabular-nums text-[#64748B]">
                      {ev.occupied.length + ev.tentative.length} rm
                    </span>
                  )}
                </div>

                <div className="mt-1.5 space-y-1 w-full">
                  {ev.checkIns.slice(0, viewMode === 'week' ? 3 : 1).map((b) => (
                    <div
                      key={`in-${b.bookingRef}`}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200 truncate font-medium"
                    >
                      IN · {b.roomName.split(' ')[0]}
                    </div>
                  ))}
                  {ev.checkOuts.slice(0, viewMode === 'week' ? 2 : 1).map((b) => (
                    <div
                      key={`out-${b.bookingRef}`}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200 truncate"
                    >
                      OUT · {b.bookingRef.slice(-4)}
                    </div>
                  ))}
                  {ev.occupied.length > 0 && (
                    <div className="text-[10px] px-1.5 py-0.5 rounded bg-[#081B33] text-[#E4C572] truncate font-medium tabular-nums">
                      OCC {ev.occupied.length}
                    </div>
                  )}
                  {ev.tentative.length > 0 && (
                    <div className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 truncate tabular-nums">
                      TENT {ev.tentative.length}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Agenda */}
      <div className="bg-white border border-[#DFD8C5] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFEAD9]">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#8E6D20]">
              Day Operations Agenda
            </p>
            <h4 className="text-base sm:text-lg font-semibold text-[#081B33] font-mono tabular-nums">
              {selectedYmd}
            </h4>
          </div>
          <p className="text-xs text-[#42546B] tabular-nums">
            {selectedDayData.checkIns.length} check-in · {selectedDayData.checkOuts.length} check-out ·{' '}
            {selectedDayData.occupied.length} occupied · {selectedDayData.tentative.length} tentative
          </p>
        </div>

        {selectedDayData.checkIns.length === 0 &&
        selectedDayData.checkOuts.length === 0 &&
        selectedDayData.occupied.length === 0 &&
        selectedDayData.tentative.length === 0 ? (
          <p className="text-xs text-[#64748B] py-4 text-center">
            No scheduled check-ins, check-outs, or stays on {selectedYmd}.
          </p>
        ) : (
          <div className={compact ? 'space-y-2.5' : 'grid md:grid-cols-2 gap-3.5'}>
            {[
              { title: 'Arriving (Check-In)', list: selectedDayData.checkIns, tag: 'IN' },
              { title: 'Departing (Check-Out)', list: selectedDayData.checkOuts, tag: 'OUT' },
              { title: 'Occupied (Confirmed Stay)', list: selectedDayData.occupied, tag: 'OCC' },
              { title: 'Tentative Reservations', list: selectedDayData.tentative, tag: 'TENT' },
            ]
              .filter((group) => group.list.length > 0)
              .map((group) => (
                <div
                  key={group.title}
                  className="bg-[#FAF9F5] border border-[#E6DFCE] rounded-lg p-3.5 space-y-2.5"
                >
                  <p className="text-xs font-semibold text-[#081B33]">
                    {group.title} ({group.list.length})
                  </p>
                  <div className="space-y-2">
                    {group.list.map((b) => (
                      <div
                        key={`${group.tag}-${b.bookingRef}`}
                        className="bg-white border border-[#DFD8C5] rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#081B33] truncate">
                            {b.roomName} · {b.roomsCount} unit{b.roomsCount > 1 ? 's' : ''}
                          </p>
                          <p className="text-[#42546B] font-mono tabular-nums truncate">
                            {b.bookingRef} · {b.checkIn} → {b.checkOut}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {onOpenQrPass && b.status === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => onOpenQrPass(b.bookingRef)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded btn-glass-pearl cursor-pointer"
                            >
                              <QrCode className="w-3 h-3 text-[#8E6D20]" />
                              QR
                            </button>
                          )}
                          {onInspectBooking && (
                            <button
                              type="button"
                              onClick={() => onInspectBooking(b.bookingRef)}
                              className="px-2.5 py-1 text-[11px] font-medium rounded btn-glass-dark cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </section>
  );
}
