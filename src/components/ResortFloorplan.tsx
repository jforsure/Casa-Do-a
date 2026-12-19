import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { ArrowRight, Compass, ExternalLink, MapPin, Layers, Satellite } from 'lucide-react';
import {
  FLOORPLAN_ZONE_CONFIGS,
  MORONG_COAST_FALLBACK_CENTER,
  RESORT_LANDMARKS,
  ROOM_STATUS_META,
  type LivePearlPlaceData,
  type ResortLandmark,
  type RoomOperationalStatus,
  type RoomType,
} from '../data/resortData';

interface ResortFloorplanProps {
  rooms: RoomType[];
  selectedRoomId: string;
  onSelectRoom: (roomId: string) => void;
  onFocusBookingForm: () => void;
  livePlace: LivePearlPlaceData | null;
  mapsAvailable: boolean;
}

function MapCameraSync({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  const lat = center.lat;
  const lng = center.lng;

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng]);

  return null;
}

function ResortAnchorPin({
  position,
  livePlace,
}: {
  position: { lat: number; lng: number };
  livePlace: LivePearlPlaceData | null;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={livePlace?.displayName || 'Pearl of Morong Beach Resort'}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Pin background="#081B33" borderColor="#C59B38" glyphColor="#E4C572" scale={1.15} />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={() => setOpen(false)}>
          <div className="p-1 text-[#081B33]">
            <p className="text-xs font-semibold">
              {livePlace?.displayName || 'Pearl of Morong Beach Resort'}
            </p>
            <p className="text-[11px] text-[#42546B] mt-0.5 leading-snug">
              {livePlace?.formattedAddress ||
                'Sitio Crossing, Brgy. Nagbalayong, Morong, Bataan'}
            </p>
            {typeof livePlace?.rating === 'number' && (
              <p className="text-[11px] text-[#8E6D20] font-medium mt-1">
                Google Rating: {livePlace.rating.toFixed(1)}
                {livePlace.userRatingCount ? ` (${livePlace.userRatingCount} reviews)` : ''}
              </p>
            )}
            {livePlace?.googleMapsURI && (
              <a
                href={livePlace.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#081B33] hover:underline mt-1.5"
              >
                Open in Google Maps
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function ResortFloorplan({
  rooms,
  selectedRoomId,
  onSelectRoom,
  onFocusBookingForm,
  livePlace,
  mapsAvailable,
}: ResortFloorplanProps) {
  const [viewMode, setViewMode] = useState<'floorplan' | 'satellite'>('floorplan');
  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null);
  const [activeLandmark, setActiveLandmark] = useState<ResortLandmark | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) || rooms[0];
  const center = livePlace?.location || MORONG_COAST_FALLBACK_CENTER;

  const findRoomById = (roomId: string): RoomType | undefined =>
    rooms.find((r) => r.id === roomId);

  const findZoneByRoomId = (roomId: string) =>
    FLOORPLAN_ZONE_CONFIGS.find((z) => z.roomId === roomId);

  const customRooms = rooms.filter(
    (room) => !FLOORPLAN_ZONE_CONFIGS.some((z) => z.roomId === room.id)
  );

  const handleSelectWing = (roomId: string) => {
    setActiveLandmark(null);
    onSelectRoom(roomId);
  };

  const handleKeyDownAction = (e: React.KeyboardEvent, action: () => void) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      action();
    }
  };

  return (
    <div className="border border-[#DFD8C5] rounded-xl bg-white overflow-hidden">
      {/* Top Bar of Creative Floorplan Panel */}
      <div className="px-5 sm:px-7 py-4 bg-[#081B33] border-b border-[#C59B38]/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#E4C572]">
            Interactive Resort Floorplan · Based on Morong Bay Coastline
          </p>
          <h3 className="text-lg sm:text-xl font-semibold text-white mt-0.5">
            Select Your Room Wing Directly on the Map
          </h3>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-white/10 backdrop-blur-md border border-white/20 rounded-lg self-start md:self-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
          <button
            type="button"
            onClick={() => setViewMode('floorplan')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-all duration-150 cursor-pointer whitespace-nowrap ${
              viewMode === 'floorplan'
                ? 'btn-glass-gold font-semibold'
                : 'text-[#DCE4F0] hover:text-white hover:bg-white/10'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Resort Floorplan
          </button>
          <button
            type="button"
            onClick={() => setViewMode('satellite')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-all duration-150 cursor-pointer whitespace-nowrap ${
              viewMode === 'satellite'
                ? 'btn-glass-gold font-semibold'
                : 'text-[#DCE4F0] hover:text-white hover:bg-white/10'
            }`}
          >
            <Satellite className="w-3.5 h-3.5" />
            Google Maps Satellite
          </button>
        </div>
      </div>

      {/* Interactive Canvas */}
      {viewMode === 'floorplan' ? (
        <div className="p-4 sm:p-6 bg-[#FAF9F5]">
          <div className="relative rounded-lg border border-[#DFD8C5] bg-white overflow-hidden">
            <svg
              viewBox="0 0 980 440"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Interactive Pearl of Morong Beach Resort architectural site floorplan"
            >
              {/* West Philippine Sea / Morong Bay Water (West Edge) */}
              <rect x="0" y="0" width="112" height="440" fill="#D5E3F2" />
              <path
                d="M104,0 C118,80 98,165 114,245 C128,320 102,380 112,440 L0,440 L0,0 Z"
                fill="#C2D6EC"
              />
              <path
                d="M82,0 C94,90 74,180 88,265 C100,335 76,390 84,440"
                fill="none"
                stroke="#8BB0D8"
                strokeWidth="2"
                strokeDasharray="6 6"
              />
              <text
                x="46"
                y="220"
                transform="rotate(-90 46 220)"
                textAnchor="middle"
                fill="#081B33"
                fontSize="12"
                fontWeight="600"
                letterSpacing="2"
              >
                WEST PHILIPPINE SEA · MORONG BAY
              </text>

              {/* Golden Sand Shoreline */}
              <path
                d="M104,0 C118,80 98,165 114,245 C128,320 102,380 112,440 L192,440 L192,0 Z"
                fill="#F5EEDB"
              />
              <text
                x="150"
                y="46"
                textAnchor="middle"
                fill="#8E6D20"
                fontSize="9.5"
                fontWeight="600"
                letterSpacing="1.2"
              >
                GOLDEN SHORE
              </text>
              <path
                d="M148,74 C156,155 142,245 154,335 C160,375 148,405 152,424"
                fill="none"
                stroke="#DECBA1"
                strokeWidth="1.5"
                strokeDasharray="4 5"
              />
              <text
                x="150"
                y="220"
                transform="rotate(-90 150 220)"
                textAnchor="middle"
                fill="#8E6D20"
                fontSize="9"
                fontWeight="500"
                letterSpacing="1.5"
              >
                COASTAL SUNSET SHORELINE
              </text>

              {/* Main Resort Grounds */}
              <rect x="192" y="0" width="718" height="440" fill="#FCFBF8" />
              <line x1="192" y1="0" x2="192" y2="440" stroke="#DFD8C5" strokeWidth="1.5" />

              {/* Courtyard Walkways */}
              <path
                d="M411,24 L411,420 M681,24 L681,420 M411,258 L681,258"
                stroke="#EAE4D5"
                strokeWidth="8"
                strokeLinecap="round"
              />

              {/* Sitio Crossing Road & Main Entrance Highway Edge (East Boundary) */}
              <rect x="910" y="0" width="70" height="440" fill="#E8ECEF" />
              <line
                x1="945"
                y1="10"
                x2="945"
                y2="430"
                stroke="#B8C3D4"
                strokeWidth="1.5"
                strokeDasharray="8 8"
              />
              <text
                x="945"
                y="220"
                transform="rotate(90 945 220)"
                textAnchor="middle"
                fill="#081B33"
                fontSize="10"
                fontWeight="600"
                letterSpacing="1.4"
              >
                SITIO CROSSING COASTAL ROAD
              </text>

              {/* Main Entrance Access Arrow into Secured Guest Parking */}
              <path
                d="M926,245 L892,245 M899,238 L890,245 L899,252"
                fill="none"
                stroke="#C59B38"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Compass Rose Top-Right */}
              <g transform="translate(888, 22)">
                <circle cx="0" cy="0" r="13" fill="#081B33" stroke="#C59B38" strokeWidth="1.2" />
                <path d="M0,-8 L3.2,2 L0,0 L-3.2,2 Z" fill="#E4C572" />
                <text x="0" y="9" textAnchor="middle" fill="#FFFFFF" fontSize="6.5" fontWeight="600">
                  N
                </text>
              </g>

              {/* LANDMARK 1 (Beachfront Zone — Full Height Scenic Coastal Deck): Relaxation & Photo Spot */}
              <g
                role="button"
                tabIndex={0}
                onClick={() => setActiveLandmark(RESORT_LANDMARKS[0])}
                onKeyDown={(e) => handleKeyDownAction(e, () => setActiveLandmark(RESORT_LANDMARKS[0]))}
                className="cursor-pointer"
              >
                <rect
                  x="204"
                  y="38"
                  width="196"
                  height="372"
                  rx="12"
                  fill="#FAF6EB"
                  stroke={activeLandmark?.id === 'landmark-relaxation' ? '#081B33' : '#C59B38'}
                  strokeWidth={activeLandmark?.id === 'landmark-relaxation' ? '2.6' : '1.5'}
                />
                <rect x="220" y="54" width="164" height="24" rx="4" fill="#EFE7D1" />
                <text x="302" y="70" textAnchor="middle" fill="#8E6D20" fontSize="8.5" fontWeight="600">
                  BEACHFRONT ZONE
                </text>

                {/* Scenic Sunset Viewfinder & Coastal Lounge Graphic */}
                <rect
                  x="228"
                  y="102"
                  width="148"
                  height="112"
                  rx="8"
                  fill="#FFFFFF"
                  stroke="#DFD8C5"
                  strokeWidth="1.2"
                />
                <circle cx="302" cy="148" r="22" fill="#FAF0D2" stroke="#C59B38" strokeWidth="1.4" />
                <path
                  d="M242,188 Q272,172 302,186 T362,184"
                  fill="none"
                  stroke="#7AA4CE"
                  strokeWidth="2"
                />
                <text x="302" y="204" textAnchor="middle" fill="#081B33" fontSize="8.5" fontWeight="600">
                  MORONG BAY VIEW
                </text>

                <text x="302" y="252" textAnchor="middle" fill="#081B33" fontSize="13" fontWeight="600">
                  Relaxation Spot
                </text>
                <text x="302" y="272" textAnchor="middle" fill="#081B33" fontSize="13" fontWeight="600">
                  &amp; Photo Spot
                </text>
                <text x="302" y="302" textAnchor="middle" fill="#42546B" fontSize="9.5">
                  Sunset swing &amp; loungers
                </text>
                <text x="302" y="318" textAnchor="middle" fill="#42546B" fontSize="9.5">
                  Scenic coastal backdrop
                </text>
                <rect x="234" y="346" width="136" height="30" rx="5" fill="#081B33" />
                <text x="302" y="365" textAnchor="middle" fill="#E4C572" fontSize="9" fontWeight="600">
                  Open to Resort Guests
                </text>
              </g>

              {/* LANDMARK 2 (Center Courtyard): Large Swimming Pool with Kiddy Pool on Upper-Right Half */}
              <g
                role="button"
                tabIndex={0}
                onClick={() => setActiveLandmark(RESORT_LANDMARKS[1])}
                onKeyDown={(e) => handleKeyDownAction(e, () => setActiveLandmark(RESORT_LANDMARKS[1]))}
                className="cursor-pointer"
              >
                <rect
                  x="422"
                  y="38"
                  width="248"
                  height="212"
                  rx="10"
                  fill="#FFFFFF"
                  stroke={activeLandmark?.id === 'landmark-pool' ? '#081B33' : '#CBD3E0'}
                  strokeWidth={activeLandmark?.id === 'landmark-pool' ? '2.4' : '1.4'}
                />
                {/* Main Large Pool Basin */}
                <rect
                  x="436"
                  y="54"
                  width="220"
                  height="168"
                  rx="8"
                  fill="#CDE0F5"
                  stroke="#7AA4CE"
                  strokeWidth="1.2"
                />
                {/* Kiddy Pool integrated strictly on the UPPER-RIGHT HALF of the Large Pool */}
                <rect
                  x="546"
                  y="54"
                  width="110"
                  height="84"
                  rx="6"
                  fill="#E4F0FC"
                  stroke="#081B33"
                  strokeWidth="1.3"
                  strokeDasharray="4 3"
                />
                <text x="601" y="91" textAnchor="middle" fill="#081B33" fontSize="10" fontWeight="600">
                  Kiddy Pool
                </text>
                <text x="601" y="106" textAnchor="middle" fill="#163B66" fontSize="8">
                  Upper-Right Half
                </text>

                {/* Main Large Pool Label */}
                <text x="515" y="176" textAnchor="middle" fill="#081B33" fontSize="12" fontWeight="600">
                  Large Swimming Pool
                </text>
                <text x="515" y="194" textAnchor="middle" fill="#163B66" fontSize="9">
                  Sun Deck &amp; Courtyard Lounge
                </text>
                <text x="546" y="238" textAnchor="middle" fill="#42546B" fontSize="8.5">
                  Room 1-4 Wing bordering courtyard below ↓
                </text>
              </g>

              {/* LANDMARK 3 (Right-Middle Road Access): MAIN ENTRANCE · Secured Guest Parking */}
              <g
                role="button"
                tabIndex={0}
                onClick={() => setActiveLandmark(RESORT_LANDMARKS[2])}
                onKeyDown={(e) => handleKeyDownAction(e, () => setActiveLandmark(RESORT_LANDMARKS[2]))}
                className="cursor-pointer"
              >
                <rect
                  x="692"
                  y="192"
                  width="204"
                  height="218"
                  rx="10"
                  fill="#081B33"
                  stroke={activeLandmark?.id === 'landmark-parking' ? '#E4C572' : '#C59B38'}
                  strokeWidth={activeLandmark?.id === 'landmark-parking' ? '2.6' : '1.6'}
                />
                <rect x="708" y="210" width="172" height="22" rx="4" fill="#C59B38" />
                <text x="794" y="225" textAnchor="middle" fill="#061426" fontSize="9" fontWeight="700" letterSpacing="0.8">
                  MAIN ENTRANCE GATE
                </text>

                {[0, 1, 2, 3].map((slot) => (
                  <rect
                    key={slot}
                    x={708 + slot * 44}
                    y="248"
                    width="34"
                    height="48"
                    rx="4"
                    fill="rgba(255,255,255,0.12)"
                    stroke="rgba(228,197,114,0.45)"
                    strokeWidth="1"
                  />
                ))}
                <text x="794" y="334" textAnchor="middle" fill="#FFFFFF" fontSize="12.5" fontWeight="600">
                  Secured Guest Parking
                </text>
                <text x="794" y="354" textAnchor="middle" fill="#E4C572" fontSize="9">
                  24/7 Guarded Main Entrance
                </text>
                <text x="794" y="372" textAnchor="middle" fill="#DCE4F0" fontSize="8.5">
                  Direct drop-off to Front Building &amp; Room 1-4
                </text>
              </g>

              {/* CLICKABLE ROOM ZONE 1 (Top-Right Front): Front Building Rooms (F1-F6) */}
              {(() => {
                const room = findRoomById('front-building-rooms');
                if (!room) return null;
                const isSelected = selectedRoom?.id === room.id;
                const isHovered = hoveredRoomId === room.id;
                const opStatus: RoomOperationalStatus =
                  room.operationalStatus ||
                  (room.isAvailable && room.availableUnits > 0 ? 'available' : 'occupied');
                const avail =
                  room.isAvailable &&
                  room.availableUnits > 0 &&
                  opStatus !== 'occupied' &&
                  opStatus !== 'cleaning' &&
                  opStatus !== 'maintenance';
                const statusLabel = ROOM_STATUS_META[opStatus]?.label || 'Occupied';
                return (
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`Select ${room.name} on resort floorplan`}
                    onClick={() => handleSelectWing(room.id)}
                    onMouseEnter={() => setHoveredRoomId(room.id)}
                    onMouseLeave={() => setHoveredRoomId(null)}
                    onKeyDown={(e) => handleKeyDownAction(e, () => handleSelectWing(room.id))}
                    className="cursor-pointer"
                  >
                    <rect
                      x="692"
                      y="38"
                      width="204"
                      height="140"
                      rx="10"
                      fill={isSelected ? '#081B33' : isHovered ? '#F2ECE0' : '#FFFFFF'}
                      stroke={isSelected ? '#C59B38' : isHovered ? '#081B33' : '#C59B38'}
                      strokeWidth={isSelected ? '2.6' : '1.6'}
                    />
                    {[0, 1, 2, 3, 4, 5].map((unit) => (
                      <rect
                        key={unit}
                        x={704 + (unit % 3) * 62}
                        y={unit < 3 ? 47 : 70}
                        width="54"
                        height="18"
                        rx="3"
                        fill={isSelected ? 'rgba(228,197,114,0.16)' : '#FAF9F5'}
                        stroke={isSelected ? 'rgba(228,197,114,0.45)' : '#DFD8C5'}
                        strokeWidth="1"
                      />
                    ))}
                    <text
                      x="794"
                      y="113"
                      textAnchor="middle"
                      fill={isSelected ? '#FFFFFF' : '#081B33'}
                      fontSize="12"
                      fontWeight="600"
                    >
                      {room.name}
                    </text>
                    <text
                      x="794"
                      y="130"
                      textAnchor="middle"
                      fill={isSelected ? '#DCE4F0' : '#42546B'}
                      fontSize="9"
                    >
                      Front Building · F1–F6 · Aircon
                    </text>
                    <text
                      x="794"
                      y="157"
                      textAnchor="middle"
                      fill={isSelected ? '#E4C572' : avail ? '#081B33' : '#B91C1C'}
                      fontSize="10"
                      fontWeight="600"
                    >
                      {isSelected
                        ? `Selected · ${avail ? `${statusLabel} (${room.availableUnits})` : statusLabel}`
                        : avail
                        ? `${statusLabel} · ${room.availableUnits} Open`
                        : statusLabel}
                    </text>
                  </g>
                );
              })()}

              {/* CLICKABLE ROOM ZONE 2 (Bottom Courtyard Wing): Room 1-4 */}
              {(() => {
                const room = findRoomById('room-1-4');
                if (!room) return null;
                const isSelected = selectedRoom?.id === room.id;
                const isHovered = hoveredRoomId === room.id;
                const opStatus: RoomOperationalStatus =
                  room.operationalStatus ||
                  (room.isAvailable && room.availableUnits > 0 ? 'available' : 'occupied');
                const avail =
                  room.isAvailable &&
                  room.availableUnits > 0 &&
                  opStatus !== 'occupied' &&
                  opStatus !== 'cleaning' &&
                  opStatus !== 'maintenance';
                const statusLabel = ROOM_STATUS_META[opStatus]?.label || 'Occupied';
                return (
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`Select ${room.name} on resort floorplan`}
                    onClick={() => handleSelectWing(room.id)}
                    onMouseEnter={() => setHoveredRoomId(room.id)}
                    onMouseLeave={() => setHoveredRoomId(null)}
                    onKeyDown={(e) => handleKeyDownAction(e, () => handleSelectWing(room.id))}
                    className="cursor-pointer"
                  >
                    <rect
                      x="422"
                      y="266"
                      width="248"
                      height="144"
                      rx="10"
                      fill={isSelected ? '#081B33' : isHovered ? '#F2ECE0' : '#FFFFFF'}
                      stroke={isSelected ? '#C59B38' : isHovered ? '#081B33' : '#C59B38'}
                      strokeWidth={isSelected ? '2.6' : '1.6'}
                    />
                    {[0, 1, 2, 3].map((unit) => (
                      <g key={unit}>
                        <rect
                          x={434 + unit * 57}
                          y="278"
                          width="52"
                          height="34"
                          rx="4"
                          fill={isSelected ? 'rgba(228,197,114,0.16)' : '#FAF9F5'}
                          stroke={isSelected ? 'rgba(228,197,114,0.45)' : '#DFD8C5'}
                          strokeWidth="1"
                        />
                        <text
                          x={460 + unit * 57}
                          y="299"
                          textAnchor="middle"
                          fill={isSelected ? '#E4C572' : '#081B33'}
                          fontSize="8.5"
                          fontWeight="600"
                        >
                          Room {unit + 1}
                        </text>
                      </g>
                    ))}
                    <text
                      x="546"
                      y="340"
                      textAnchor="middle"
                      fill={isSelected ? '#FFFFFF' : '#081B33'}
                      fontSize="12.5"
                      fontWeight="600"
                    >
                      {room.name}
                    </text>
                    <text
                      x="546"
                      y="358"
                      textAnchor="middle"
                      fill={isSelected ? '#DCE4F0' : '#42546B'}
                      fontSize="9.5"
                    >
                      Ground-Level Courtyard Wing · Rooms 1–4
                    </text>
                    <text
                      x="546"
                      y="386"
                      textAnchor="middle"
                      fill={isSelected ? '#E4C572' : avail ? '#081B33' : '#B91C1C'}
                      fontSize="10"
                      fontWeight="600"
                    >
                      {isSelected
                        ? `Selected · ${avail ? `${statusLabel} (${room.availableUnits})` : statusLabel}`
                        : avail
                        ? `${statusLabel} · ${room.availableUnits} Open`
                        : statusLabel}
                    </text>
                  </g>
                );
              })()}
            </svg>
          </div>

          {/* Floorplan Legend & Custom Room Annex */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#42546B]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#081B33]" />
                Select Front Building Rooms or Room 1-4 to book
              </span>
              <span aria-hidden="true" className="text-[#C59B38]">·</span>
              <span>Select Main Entrance Parking, Large Pool &amp; Kiddy Pool, or Relaxation Photo Spot to inspect</span>
            </div>
            <span className="font-semibold text-[#081B33]">
              Selected: {selectedRoom?.name}
            </span>
          </div>

          {customRooms.length > 0 && (
            <div className="mt-4 pt-4 border-t border-[#DFD8C5]">
              <p className="text-xs font-medium text-[#64748B] mb-2">
                Additional Resort Rooms
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {customRooms.map((room) => {
                  const isSelected = selectedRoom?.id === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => handleSelectWing(room.id)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#081B33] text-white border-[#C59B38]'
                          : 'bg-white text-[#081B33] border-[#DFD8C5] hover:border-[#081B33]'
                      }`}
                    >
                      <p className="text-sm font-semibold">{room.name}</p>
                      <p className={`text-xs mt-0.5 ${isSelected ? 'text-[#E4C572]' : 'text-[#64748B]'}`}>
                        {room.isAvailable && room.availableUnits > 0
                          ? `Available · ${room.availableUnits} open`
                          : 'Currently Booked'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 sm:p-6 bg-[#FAF9F5]">
          {mapsAvailable ? (
            <div className="relative h-[430px] w-full rounded-lg overflow-hidden border border-[#DFD8C5] bg-[#EFF2F6]">
              <GoogleMap
                defaultCenter={center}
                defaultZoom={18}
                mapTypeId="hybrid"
                mapId="DEMO_MAP_ID"
                gestureHandling="cooperative"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                <MapCameraSync center={center} />
                <ResortAnchorPin position={center} livePlace={livePlace} />

                {rooms.map((room) => {
                  const zone = findZoneByRoomId(room.id);
                  if (!zone) return null;
                  const isSelected = selectedRoom?.id === room.id;
                  const pinPos = {
                    lat: center.lat + zone.mapOffsetLat,
                    lng: center.lng + zone.mapOffsetLng,
                  };
                  return (
                    <AdvancedMarker
                      key={room.id}
                      position={pinPos}
                      title={`${room.name} (${zone.zoneCode})`}
                      onClick={() => handleSelectWing(room.id)}
                    >
                      <div
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium shadow-sm border transition-transform hover:scale-105 whitespace-nowrap cursor-pointer ${
                          isSelected
                            ? 'bg-[#081B33] text-[#E4C572] border-[#C59B38]'
                            : 'bg-white text-[#081B33] border-[#DFD8C5]'
                        }`}
                      >
                        {zone.zoneCode} · {room.name}
                      </div>
                    </AdvancedMarker>
                  );
                })}
              </GoogleMap>
            </div>
          ) : (
            <div className="h-[320px] rounded-lg border border-[#DFD8C5] bg-white flex flex-col items-center justify-center p-6 text-center">
              <MapPin className="w-7 h-7 text-[#081B33] mb-2" />
              <p className="text-sm font-semibold text-[#081B33]">
                Google Maps Satellite Preview Unavailable
              </p>
              <p className="text-xs text-[#64748B] mt-1 max-w-md">
                Switch back to the Interactive Resort Floorplan to select Front Building Rooms or Room 1-4 directly.
              </p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#42546B]">
            <span>
              Click any wing marker on the satellite map to select that room category.
            </span>
            {livePlace?.googleMapsURI && (
              <a
                href={livePlace.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#081B33] hover:underline"
              >
                View Pearl of Morong on Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* Active Selection / Landmark Detail Strip */}
      <div className="px-5 sm:px-7 py-4 bg-white border-t border-[#DFD8C5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {activeLandmark ? (
          <>
            <div>
              <p className="text-xs font-medium text-[#8E6D20]">
                Resort Facility Landmark
              </p>
              <p className="text-base font-semibold text-[#081B33]">
                {activeLandmark.name}
              </p>
              <p className="text-xs text-[#42546B] mt-0.5">{activeLandmark.detail}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveLandmark(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg btn-glass-pearl cursor-pointer self-start sm:self-auto whitespace-nowrap"
            >
              Return to Selected Room
            </button>
          </>
        ) : (
          selectedRoom && (() => {
            const selOpStatus: RoomOperationalStatus =
              selectedRoom.operationalStatus ||
              (selectedRoom.isAvailable && selectedRoom.availableUnits > 0 ? 'available' : 'occupied');
            const selBookable =
              selectedRoom.isAvailable &&
              selectedRoom.availableUnits > 0 &&
              selOpStatus !== 'occupied' &&
              selOpStatus !== 'cleaning' &&
              selOpStatus !== 'maintenance';
            const selStatusLabel = ROOM_STATUS_META[selOpStatus]?.label || 'Occupied';
            return (
              <>
                <div>
                  <p className="text-xs text-[#8E6D20] font-medium">
                    {findZoneByRoomId(selectedRoom.id)?.wingLabel || selectedRoom.kicker}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
                    <p className="text-base font-semibold text-[#081B33]">{selectedRoom.name}</p>
                    <span className="text-[#C59B38]" aria-hidden="true">·</span>
                    <span className="text-xs text-[#42546B]">{selectedRoom.bedConfig}</span>
                    <span className="text-[#C59B38]" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-medium ${
                        selBookable ? 'text-[#081B33]' : 'text-red-700'
                      }`}
                    >
                      {selBookable
                        ? `${selStatusLabel} · ${selectedRoom.availableUnits} open`
                        : selStatusLabel}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!selBookable}
                  onClick={onFocusBookingForm}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg btn-glass-gold cursor-pointer self-start sm:self-auto whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {selBookable ? (
                    <>
                      <span>Next: Dates &amp; Guests ({selectedRoom.name})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <span>Room Wing {selStatusLabel}</span>
                  )}
                </button>
              </>
            );
          })()
        )}
      </div>

      {/* Live Google Maps Photos Strip (when available, with mandatory author attributions) */}
      {livePlace && livePlace.photos.length > 0 && (
        <div className="px-5 sm:px-7 py-5 bg-[#FAF9F5] border-t border-[#DFD8C5]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs font-medium text-[#42546B]">
              Verified Resort Photos via Google Maps Places ({livePlace.displayName})
            </p>
            <span className="text-[11px] text-[#64748B]">
              {activePhotoIndex + 1} / {Math.min(4, livePlace.photos.length)}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {livePlace.photos.slice(0, 4).map((photo, idx) => {
              const attr = photo.attributions[0];
              return (
                <div
                  key={`${photo.uri}-${idx}`}
                  onClick={() => setActivePhotoIndex(idx)}
                  className={`rounded-lg overflow-hidden border bg-white cursor-pointer transition-colors ${
                    activePhotoIndex === idx
                      ? 'border-[#C59B38]'
                      : 'border-[#DFD8C5] hover:border-[#081B33]'
                  }`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFF2F6]">
                    <img
                      src={photo.uri}
                      alt={`${livePlace.displayName} view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-2.5 py-1.5 text-[10px] text-[#64748B] truncate">
                    {attr?.uri ? (
                      <a
                        href={attr.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        Photo: {attr.displayName}
                      </a>
                    ) : (
                      <span>Photo: {attr?.displayName || 'Google Maps Contributor'}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
