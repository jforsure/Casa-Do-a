export const CASA_FACEBOOK_URL =
  import.meta.env.VITE_FACEBOOK_PAGE_URL ||
  'https://www.facebook.com/casadonaligas.privateresort';

export const CASA_FACEBOOK_SHARE_URL =
  'https://www.facebook.com/share/1CVL2td3XC/';

export const CASA_MEDIA = {
  poolWaterfall: '/assets/aistudio/FB_IMG_1797663327250_055f4b25.jpg', // 720x960 (3:4)
  courtyardPatio: '/assets/aistudio/FB_IMG_1797663277662_5fcad725.jpg', // 2048x1365 (3:2)
  diningVideokeHall: '/assets/aistudio/FB_IMG_1797663272631_90a2ffc3.jpg', // 2048x1536 (4:3)
  bedroomSuite: '/assets/aistudio/FB_IMG_1797663290766_d675d313.jpg', // 1440x1920 (3:4)
  eveningLounge: '/assets/aistudio/FB_IMG_1797663282298_13df783d.jpg', // 1536x2048 (3:4)
  eventCourtyard: '/assets/aistudio/FB_IMG_1797663264718_dcaaf30f.jpg', // 1080x1920 (9:16)
  officialPoster: '/assets/aistudio/FB_IMG_1797663308789_4a4fabfe.jpg', // 2048x2048 (1:1)
} as const;

export interface CasaSpace {
  id: string;
  name: string;
  category: string;
  summary: string;
  detailLine: string;
  rateNote: string;
  features: string[];
  imageUrl: string;
  aspect: '3/4' | '4/3' | '3/2';
}

export interface CasaAmenity {
  title: string;
  detail: string;
}

export const CASA_AMENITIES: CasaAmenity[] = [
  {
    title: 'Spacious Private Pool',
    detail: 'Private swimming pool with tiled waterfall feature, wood-plank deck, umbrellas, and shade sail.',
  },
  {
    title: 'Comfortable Rooms',
    detail: 'Air-conditioned bedroom suite with warm wood-slat ceiling, lounge nook, and arched mirror.',
  },
  {
    title: 'Spacious Event Area',
    detail: 'Open checkered stone-and-grass courtyard with event tent space for gatherings and celebrations.',
  },
  {
    title: 'Outdoor Kitchen & BBQ',
    detail: 'Covered outdoor prep sink and utility counter positioned beside three private wooden-door restrooms.',
  },
  {
    title: 'Videoke Area',
    detail: 'Dedicated singing setup inside the air-conditioned dining and gathering hall.',
  },
  {
    title: 'Smart TV & Entertainment',
    detail: 'Wall-mounted Smart TV overlooking the long solid-wood dining table and L-shaped sofa lounge.',
  },
  {
    title: 'Secured Parking Lot',
    detail: 'On-site gated parking area conveniently near the NLEX Exit in Malolos, Bulacan.',
  },
];

export interface CasaProfile {
  name: string;
  tagline: string;
  promoTitle: string;
  promoTagline: string;
  audienceLine: string;
  heroTitle: string;
  heroSubtitle: string;
  aboutHeading: string;
  aboutBody: string;
  location: string;
  directionsNote: string;
  phone: string;
  email: string;
  facebookUrl: string;
  checkInTime: string;
  checkOutTime: string;
  dayTourHours: string;
  overnightNote: string;
  policyNote: string;
  spaces: CasaSpace[];
}

export const DEFAULT_CASA_PROFILE: CasaProfile = {
  name: 'Casa Doña',
  tagline: 'Private Resort · Malolos, Bulacan',
  promoTitle: 'Unlimited Pax Promo',
  promoTagline: 'More Guests. More Memories. One Private Resort.',
  audienceLine: 'Families · Barkadas · Celebrations · Team Gatherings',
  heroTitle: 'More guests, more memories, one private resort',
  heroSubtitle:
    'A calm private sanctuary in Malolos, Bulacan—near NLEX Exit and easily accessible from Manila and Pampanga. Exclusively yours for gatherings, barkada trips, and family celebrations.',
  aboutHeading: 'Warm spaces designed for gathering together',
  aboutBody:
    'From the sunlit checkered courtyard and three private restrooms beside the covered prep sink, to the wood-decked swimming pool with its cascading waterfall, Casa Doña Private Resort brings everything your group needs into one private, easy-to-reach compound.',
  location: 'Malolos, Bulacan',
  directionsNote:
    'Near NLEX Exit · Accessible from Manila & Pampanga. Exact pin location is sent upon booking confirmation via Facebook.',
  phone: '',
  email: '',
  facebookUrl: CASA_FACEBOOK_URL,
  checkInTime: 'Confirm schedule on Facebook',
  checkOutTime: 'Confirm schedule on Facebook',
  dayTourHours: 'Message on Facebook for slots',
  overnightNote: 'Unlimited Pax Promo rates on inquiry',
  policyNote:
    'Final rates, time slots, and house guidelines are confirmed directly through the official Casa Doña Private Resort Facebook page before deposit.',
  spaces: [
    {
      id: 'bedroom-suite',
      name: 'Air-Conditioned Suite',
      category: 'Accommodations',
      summary:
        'Restful air-conditioned room featuring a warm fluted-wood ceiling, upholstered headboard, cozy lounge nook, and arched full-length mirror.',
      detailLine: 'Air-conditioned · Private retreat',
      rateNote: 'Included in private stay',
      features: [
        'Split-type air conditioning and soft lighting',
        'Earth-toned bedding and seated lounge corner',
        'Arched vanity mirror and generous floor space',
      ],
      imageUrl: CASA_MEDIA.bedroomSuite,
      aspect: '3/4',
    },
    {
      id: 'event-courtyard',
      name: 'Courtyard & Event Area',
      category: 'Gathering Space',
      summary:
        'Expansive white-paver and grass lawn leading directly to the elevated pool deck, complete with tent canopy for reunions and group dining.',
      detailLine: 'Unlimited Pax · Open lawn',
      rateNote: 'Ideal for celebrations',
      features: [
        'Wide open layout for tables, tents, and activities',
        'Direct line of sight from covered patio to pool',
        'Bright daytime ambiance and illuminated evenings',
      ],
      imageUrl: CASA_MEDIA.eventCourtyard,
      aspect: '3/4',
    },
    {
      id: 'evening-lounge',
      name: 'Covered Evening Lounge',
      category: 'Outdoor Seating',
      summary:
        'Unwind beneath woven rattan pendant lighting along the fluted warm wall—comfortable woven seating arranged around a marble-top table.',
      detailLine: 'Shaded terrace · Evening glow',
      rateNote: 'Open all stay',
      features: [
        'Cushioned rattan sofa and armchairs',
        'Steps from the courtyard and restroom wing',
        'Warm lighting for late-night conversations',
      ],
      imageUrl: CASA_MEDIA.eveningLounge,
      aspect: '3/4',
    },
    {
      id: 'dining-videoke-hall',
      name: 'Dining, Videoke & Smart TV Hall',
      category: 'Indoor Pavilion',
      summary:
        'Spacious air-conditioned gathering hall with a long solid-wood dining table, L-shaped sofa lounge, Smart TV, karaoke microphones, and indoor sink counter.',
      detailLine: 'Smart TV · Videoke · Dining',
      rateNote: 'Included with private booking',
      features: [
        '8-seater solid wood table plus corner sofa seating',
        'Wall-mounted Smart TV and videoke setup',
        'Large sliding glass doors opening to the courtyard',
      ],
      imageUrl: CASA_MEDIA.diningVideokeHall,
      aspect: '4/3',
    },
  ],
};

export interface SavedInquiry {
  bookingRef: string;
  stayType: 'Overnight Stay' | 'Day Tour' | 'Private Event';
  spaceName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  notes: string;
  status?: 'pending' | 'confirmed' | 'cancelled';
  staffNotes?: string;
  createdAt: string;
}

export const CASA_PROFILE_STORAGE_KEY = 'casa_dona_profile_v2';
export const CASA_INQUIRIES_STORAGE_KEY = 'casa_dona_inquiries_v2';

export function loadCasaProfile(): CasaProfile {
  if (typeof window === 'undefined') return DEFAULT_CASA_PROFILE;
  try {
    const raw = window.localStorage.getItem(CASA_PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_CASA_PROFILE;
    const parsed = JSON.parse(raw) as Partial<CasaProfile>;
    return {
      ...DEFAULT_CASA_PROFILE,
      ...parsed,
      spaces:
        Array.isArray(parsed.spaces) && parsed.spaces.length > 0
          ? parsed.spaces
          : DEFAULT_CASA_PROFILE.spaces,
    };
  } catch {
    return DEFAULT_CASA_PROFILE;
  }
}

export function saveCasaProfile(profile: CasaProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CASA_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedInquiries(): SavedInquiry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CASA_INQUIRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedInquiry[]) : [];
  } catch {
    return [];
  }
}

export function saveInquiries(items: SavedInquiry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CASA_INQUIRIES_STORAGE_KEY,
      JSON.stringify(items.slice(0, 20))
    );
  } catch {
    // Ignore storage quota issues
  }
}

export const CASA_SAMPLES_FLAG_KEY = 'casa_dona_samples_seeded_v1';

function offsetYmd(daysFromNow: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysFromNow);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSampleInquiries(): SavedInquiry[] {
  const nowIso = new Date().toISOString();
  return [
    {
      bookingRef: 'CDL-SAMPLE-01',
      stayType: 'Overnight Stay',
      spaceName: 'Air-Conditioned Suite',
      checkIn: offsetYmd(7),
      checkOut: offsetYmd(8),
      nights: 1,
      guests: 12,
      guestName: 'Maria Santos',
      guestEmail: 'maria.santos@example.com',
      guestPhone: '0917 555 0142',
      notes: 'Family weekend getaway. Bringing 3 kids and requesting early check-in if available.',
      status: 'confirmed',
      staffNotes: 'Sample Overnight Stay — ready for client preview.',
      createdAt: nowIso,
    },
    {
      bookingRef: 'CDL-SAMPLE-02',
      stayType: 'Day Tour',
      spaceName: 'Dining, Videoke & Smart TV Hall',
      checkIn: offsetYmd(12),
      checkOut: offsetYmd(12),
      nights: 0,
      guests: 18,
      guestName: 'Mark Villanueva',
      guestEmail: 'mark.v@example.com',
      guestPhone: '0918 555 0198',
      notes: 'Barkada swimming and videoke hangout. Planning to use the outdoor kitchen & BBQ area.',
      status: 'pending',
      staffNotes: 'Sample Day Tour — awaiting deposit reply on Messenger.',
      createdAt: nowIso,
    },
    {
      bookingRef: 'CDL-SAMPLE-03',
      stayType: 'Private Event',
      spaceName: 'Courtyard & Event Area',
      checkIn: offsetYmd(20),
      checkOut: offsetYmd(21),
      nights: 1,
      guests: 35,
      guestName: 'Elena Reyes',
      guestEmail: 'elena.reyes@example.com',
      guestPhone: '0920 555 0175',
      notes: '60th birthday dinner under the courtyard tent. Inquiring under Unlimited Pax Promo.',
      status: 'confirmed',
      staffNotes: 'Sample Private Event — Unlimited Pax Promo setup.',
      createdAt: nowIso,
    },
  ];
}

export function loadAdminInquiries(): SavedInquiry[] {
  const existing = loadSavedInquiries();
  if (typeof window === 'undefined') return existing;
  try {
    const seeded = window.localStorage.getItem(CASA_SAMPLES_FLAG_KEY);
    if (!seeded && existing.length === 0) {
      const samples = getSampleInquiries();
      saveInquiries(samples);
      window.localStorage.setItem(CASA_SAMPLES_FLAG_KEY, '1');
      return samples;
    }
  } catch {
    // Ignore storage issues
  }
  return existing;
}
