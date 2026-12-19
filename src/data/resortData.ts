export type RoomOperationalStatus =
  | 'available'
  | 'reserved'
  | 'occupied'
  | 'cleaning'
  | 'maintenance';

export interface RoomType {
  id: string;
  slotKey: string;
  name: string;
  kicker: string;
  description: string;
  capacityLabel: string;
  sizeSqm: number;
  bedConfig: string;
  maxAdults: number;
  maxChildren: number;
  nightlyRate: number;
  inclusions: string[];
  isAvailable: boolean;
  availableUnits: number;
  operationalStatus?: RoomOperationalStatus;
  imageUrl: string;
  fallbackUrl?: string;
  displayOrder: number;
}

export const ROOM_STATUS_META: Record<
  RoomOperationalStatus,
  { label: string; guestSummary: string; isBookableByDefault: boolean }
> = {
  available: {
    label: 'Available',
    guestSummary: 'Open for reservation',
    isBookableByDefault: true,
  },
  reserved: {
    label: 'Reserved',
    guestSummary: 'Hold in progress · limited units',
    isBookableByDefault: true,
  },
  occupied: {
    label: 'Occupied',
    guestSummary: 'Currently occupied by in-house guests',
    isBookableByDefault: false,
  },
  cleaning: {
    label: 'Cleaning',
    guestSummary: 'Housekeeping turnaround in progress',
    isBookableByDefault: false,
  },
  maintenance: {
    label: 'Under Maintenance',
    guestSummary: 'Temporarily closed for maintenance',
    isBookableByDefault: false,
  },
};

export interface AddonOption {
  id: string;
  label: string;
  description: string;
  price: number;
  unitLabel: string;
}

export type PhotoSection = 'hero' | 'accommodations' | 'experiences' | 'gallery';
export type SlotAspectRatio = '16:9' | '4:3' | '3:4' | '1:1';

export interface PhotoSlot {
  slotKey: string;
  title: string;
  section: PhotoSection;
  caption: string;
  aspectRatio: SlotAspectRatio;
  imageUrl: string;
  fallbackUrl?: string;
  displayOrder: number;
}

export interface ResortSettings {
  googleScriptUrl: string;
  resortEmail: string;
  resortPhone: string;
  checkInTime: string;
  checkOutTime: string;
  depositNotice: string;
  promoNotice: string;
}

export type PaymentMethod = 'gcash' | 'bank-transfer' | 'pay-on-arrival';
export type ReceiptVerificationStatus = 'pending' | 'verified' | 'flagged';
export type BookingCheckInStatus = 'awaiting' | 'checked-in' | 'checked-out';

export interface BookingRecord {
  id?: string;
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
  nightlyRate: number;
  addonsTotal: number;
  taxAmount: number;
  totalAmount: number;
  depositAmount: number;
  status: 'pending' | 'confirmed' | 'cancelled';
  mailStatus: 'sent' | 'not_configured' | 'failed';
  userId: string;
  paymentMethod?: PaymentMethod;
  payerAccountName?: string;
  paymentReference?: string;
  receiptStatus?: ReceiptVerificationStatus;
  checkInStatus?: BookingCheckInStatus;
  checkedInAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentReceiptRecord {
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
  updatedAt?: unknown;
}

export interface LivePlacePhotoAttribution {
  displayName: string;
  uri: string | null;
}

export interface LivePlacePhoto {
  uri: string;
  attributions: LivePlacePhotoAttribution[];
}

export interface LivePearlPlaceData {
  placeId: string;
  displayName: string;
  formattedAddress: string;
  location: { lat: number; lng: number };
  rating?: number;
  userRatingCount?: number;
  googleMapsURI?: string;
  photos: LivePlacePhoto[];
}

export interface FloorplanZoneConfig {
  roomId: string;
  wingLabel: string;
  zoneCode: string;
  subtitle: string;
  mapOffsetLat: number;
  mapOffsetLng: number;
  floorRect: { x: number; y: number; w: number; h: number };
}

export interface ResortLandmark {
  id: string;
  code: string;
  name: string;
  detail: string;
  mapOffsetLat: number;
  mapOffsetLng: number;
}

export const OFFICIAL_LOGO_URL =
  '/assets/aistudio/Messenger_creation_5F53B8BA-B848-40C6-8364-61AD44134B75_bc8df0a2.png';

export const PEARL_GOOGLE_PHOTO_URL =
  'https://lh5.googleusercontent.com/p/AF1QipOBZTwDTN9SFAuI-IHfAR7dmBm_mq_WRSnVLTs8=s1600-k-no';

export const MORONG_COAST_FALLBACK_CENTER = {
  lat: 14.6765,
  lng: 120.2631,
};

export const DEFAULT_GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxQIYuybFmo5BkMs-yD2hsA6szLPQWKu-YPL89gL7p1vA7N5nOijhmp2j-TslbriMAuvA/exec';

export const DEFAULT_RESORT_SETTINGS: ResortSettings = {
  googleScriptUrl: import.meta.env.VITE_GOOGLE_SCRIPT_URL || DEFAULT_GOOGLE_SCRIPT_URL,
  resortEmail: 'reservations.pearlofmorong@gmail.com',
  resortPhone: '+63 917 842 3091',
  checkInTime: '2:00 PM',
  checkOutTime: '12:00 NN',
  depositNotice:
    'Online transfers are for Reservation Deposits only (full payment is not accepted online). Remaining stay balances are settled in person at the resort counter upon check-in.',
  promoNotice:
    'Large swimming pool with upper-right kiddy pool, beachfront relaxation & photo spot, rooftop sunset deck, and secured main-entrance parking.',
};

export const CLEAN_RESORT_PHOTOS = {
  bayfrontPool: '/src/assets/images/clean_bayfront_pool_1796687074989.jpg',
  poolStepsShower: '/src/assets/images/clean_pool_steps_1796687072930.jpg',
  cabanaPoolView: '/src/assets/images/clean_cabana_poolview_1796687074626.jpg',
  courtyardCabanas: '/src/assets/images/clean_courtyard_cabanas_1796687073628.jpg',
  grillPavilion: '/src/assets/images/clean_grill_pavilion_1796687073752.jpg',
  frontBuilding: '/src/assets/images/clean_front_building_1796687075315.jpg',
  room14Main: '/src/assets/images/clean_room14_entrance_1796687458133.jpg',
  room14Row: '/src/assets/images/clean_room14_row_1796687457294.jpg',
} as const;

export const RESORT_ROOMS: RoomType[] = [
  {
    id: 'front-building-rooms',
    slotKey: 'front_building_rooms',
    name: 'Front Building Rooms',
    kicker: 'Main Front Building · Ocean Corridor',
    description:
      'Well-appointed air-conditioned guest rooms in the main front building, steps from the secured parking main entrance, rooftop sunset deck, function hall, and courtyard walkways.',
    capacityLabel: '2–4 Guests · Main Front Building · Air-Conditioned & Private Bath',
    sizeSqm: 38,
    bedConfig: 'Queen or Double Beds',
    maxAdults: 4,
    maxChildren: 2,
    nightlyRate: 0,
    inclusions: [
      'Air-conditioned building suite with cable TV and private bath',
      'Direct access to rooftop sunset viewing deck & function hall',
      'Full access to the large swimming pool, upper-right kiddy pool & beachfront photo spot',
    ],
    isAvailable: true,
    availableUnits: 6,
    operationalStatus: 'available',
    imageUrl: CLEAN_RESORT_PHOTOS.frontBuilding,
    fallbackUrl: CLEAN_RESORT_PHOTOS.frontBuilding,
    displayOrder: 1,
  },
  {
    id: 'room-1-4',
    slotKey: 'room_1_4',
    name: 'Room 1-4',
    kicker: 'Ground-Level Courtyard Wing · Rooms 1 to 4',
    description:
      'Four air-conditioned ground-level rooms (Room 1 to Room 4) set along the resort courtyard pavers beside the front building—steps away from the large swimming pool, kiddy pool, and beachfront relaxation spot.',
    capacityLabel: '2–5 Guests · Ground-Level Rooms 1–4 · Air-Conditioned',
    sizeSqm: 42,
    bedConfig: 'Queen / Double Beds',
    maxAdults: 4,
    maxChildren: 2,
    nightlyRate: 0,
    inclusions: [
      'Ground-level access along the clean courtyard walkway next to the front building',
      'Air-conditioned interior with private bath and window view',
      'Steps from the large swimming pool, upper-right kiddy pool & beachfront photo spot',
    ],
    isAvailable: true,
    availableUnits: 4,
    operationalStatus: 'available',
    imageUrl: CLEAN_RESORT_PHOTOS.room14Main,
    fallbackUrl: CLEAN_RESORT_PHOTOS.room14Row,
    displayOrder: 2,
  },
];

export const FLOORPLAN_ZONE_CONFIGS: FloorplanZoneConfig[] = [
  {
    roomId: 'front-building-rooms',
    wingLabel: 'Front Building Wing',
    zoneCode: 'F1–F6',
    subtitle: 'Building rooms at the front of the resort',
    mapOffsetLat: 0.00018,
    mapOffsetLng: 0.00028,
    floorRect: { x: 692, y: 38, w: 204, h: 140 },
  },
  {
    roomId: 'room-1-4',
    wingLabel: 'Room 1-4 Wing',
    zoneCode: 'Room 1–4',
    subtitle: 'Four ground-level courtyard rooms bordering the pool area',
    mapOffsetLat: -0.00016,
    mapOffsetLng: 0.00002,
    floorRect: { x: 422, y: 266, w: 248, h: 144 },
  },
];

export const RESORT_LANDMARKS: ResortLandmark[] = [
  {
    id: 'landmark-relaxation',
    code: 'SPOT',
    name: 'Beachfront Relaxation & Photo Spot',
    detail: 'Dedicated coastal relaxation lounge, shaded seating, and sunset photo spot overlooking Morong Bay.',
    mapOffsetLat: 0.00002,
    mapOffsetLng: -0.00026,
  },
  {
    id: 'landmark-pool',
    code: 'POOL',
    name: 'Large Swimming Pool & Upper-Right Kiddy Pool',
    detail: 'Expansive main courtyard swimming pool featuring the shallow kiddy pool strictly on its upper-right half.',
    mapOffsetLat: 0.00008,
    mapOffsetLng: 0.00002,
  },
  {
    id: 'landmark-parking',
    code: 'ENTRANCE',
    name: 'Main Entrance & Secured Guest Parking',
    detail: 'Primary arrival gate off Sitio Crossing Coastal Road with 24/7 guarded guest parking.',
    mapOffsetLat: -0.00006,
    mapOffsetLng: 0.00032,
  },
];

export const RESORT_ADDONS: AddonOption[] = [
  {
    id: 'sunset-boodle-grill',
    label: 'Bataan Sunset Boodle & Grill Set',
    description: 'Pre-arranged grilled seafood and coastal Filipino dishes prepared for your group gathering.',
    price: 0,
    unitLabel: 'Upon Request',
  },
  {
    id: 'function-stage-setup',
    label: 'Function Room & Open Stage Reservation',
    description: 'Seating and audio arrangement for company outings, family reunions, and milestone events.',
    price: 0,
    unitLabel: 'Upon Request',
  },
  {
    id: 'pawikan-walk',
    label: 'Pawikan Sanctuary Guided Coastal Walk',
    description: 'Guided conservation walk along Nagbalayong shore supporting local sea turtle hatcheries.',
    price: 0,
    unitLabel: 'Upon Request',
  },
  {
    id: 'private-van-transfer',
    label: 'Private Van Transfer (Subic / Clark / Manila)',
    description: 'Direct air-conditioned transport via SCTEX and Subic Tipo exit to the Secured Parking Main Entrance.',
    price: 0,
    unitLabel: 'Upon Request',
  },
];

export const INITIAL_PHOTO_SLOTS: PhotoSlot[] = [
  {
    slotKey: 'hero_main',
    title: 'Pearl of Morong Bayfront Swimming Pool',
    section: 'hero',
    caption: 'Elevated Pearl of Morong swimming pool overlooking golden Morong Bay waters.',
    aspectRatio: '16:9',
    imageUrl: CLEAN_RESORT_PHOTOS.bayfrontPool,
    fallbackUrl: CLEAN_RESORT_PHOTOS.poolStepsShower,
    displayOrder: 1,
  },
  {
    slotKey: 'front_building_rooms',
    title: 'Front Building & Courtyard Wing',
    section: 'accommodations',
    caption: 'Main front building with ocean-facing corridor and ground-level courtyard rooms.',
    aspectRatio: '4:3',
    imageUrl: CLEAN_RESORT_PHOTOS.frontBuilding,
    fallbackUrl: CLEAN_RESORT_PHOTOS.frontBuilding,
    displayOrder: 2,
  },
  {
    slotKey: 'room_1_4',
    title: 'Room 1-4 Courtyard Wing',
    section: 'accommodations',
    caption: 'Ground-level Rooms 1 to 4 lined along the resort pavers next to the front building.',
    aspectRatio: '4:3',
    imageUrl: CLEAN_RESORT_PHOTOS.room14Main,
    fallbackUrl: CLEAN_RESORT_PHOTOS.room14Row,
    displayOrder: 3,
  },
  {
    slotKey: 'poolside_lower_rooms',
    title: 'Pool Steps, Waterfall & Pergola Shower',
    section: 'experiences',
    caption: 'Tiled pool steps, cascading waterfall feature wall, and sunlit white pergola outdoor shower.',
    aspectRatio: '4:3',
    imageUrl: CLEAN_RESORT_PHOTOS.poolStepsShower,
    fallbackUrl: CLEAN_RESORT_PHOTOS.bayfrontPool,
    displayOrder: 4,
  },
  {
    slotKey: 'parking_side_rooms',
    title: 'Shaded Courtyard & A-Frame Cottages',
    section: 'experiences',
    caption: 'Clean interlocking courtyard pavers lined with shaded A-frame guest cottages and trees.',
    aspectRatio: '4:3',
    imageUrl: CLEAN_RESORT_PHOTOS.courtyardCabanas,
    fallbackUrl: CLEAN_RESORT_PHOTOS.cabanaPoolView,
    displayOrder: 5,
  },
  {
    slotKey: 'large_kiddy_pool',
    title: 'Large Swimming Pool & Upper-Right Kiddy Pool',
    section: 'experiences',
    caption: 'Expansive outdoor swimming pool overlooking Morong Bay with integrated kiddy pool section.',
    aspectRatio: '4:3',
    imageUrl: CLEAN_RESORT_PHOTOS.bayfrontPool,
    fallbackUrl: CLEAN_RESORT_PHOTOS.poolStepsShower,
    displayOrder: 6,
  },
  {
    slotKey: 'relaxation_photo_spot',
    title: 'A-Frame Relaxation Cabanas & Sea Horizon',
    section: 'experiences',
    caption: 'Shaded wood-accent A-frame cabanas opening directly onto the pool steps and bay horizon.',
    aspectRatio: '4:3',
    imageUrl: CLEAN_RESORT_PHOTOS.cabanaPoolView,
    fallbackUrl: CLEAN_RESORT_PHOTOS.courtyardCabanas,
    displayOrder: 7,
  },
  {
    slotKey: 'grill_pavilion',
    title: 'Outdoor Grill & Courtyard Prep Pavilion',
    section: 'experiences',
    caption: 'Spotless brick grilling counter and outdoor wash pavilion shaded by coastal talisay trees.',
    aspectRatio: '4:3',
    imageUrl: CLEAN_RESORT_PHOTOS.grillPavilion,
    fallbackUrl: CLEAN_RESORT_PHOTOS.courtyardCabanas,
    displayOrder: 8,
  },
];
