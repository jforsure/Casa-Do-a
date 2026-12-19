import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  Car,
  Check,
  Expand,
  ExternalLink,
  Flame,
  Mail,
  MapPin,
  Mic,
  Pause,
  Phone,
  Play,
  Tv,
  Users,
  Waves,
} from 'lucide-react';
import {
  CASA_AMENITIES,
  CASA_MEDIA,
  loadCasaProfile,
  saveCasaProfile,
  type CasaProfile,
} from './data/casaData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CasaHeader } from './components/CasaHeader';
import { CasaHeroMosaic } from './components/CasaHeroMosaic';
import { CasaInquirySection } from './components/CasaInquirySection';
import { CasaDetailsDrawer } from './components/CasaDetailsDrawer';
import { CasaAdminPanel } from './components/CasaAdminPanel';
import { BrassDivider, CasaEmblem, CasaLightbox, type GalleryItem } from './components/CasaEmblem';
import { ImageReveal, Reveal } from './components/MotionPrimitives';

const AMENITY_ICONS = [Waves, BedDouble, Users, Flame, Mic, Tv, Car];

function CasaPhoto({
  src,
  alt,
  className = '',
  imgClassName = 'w-full h-full object-cover object-center',
  priority = false,
  onExpand,
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
  onExpand?: () => void;
}) {
  const [failed, setFailed] = useState(false);

  const imageContent = !failed ? (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
      className={imgClassName}
    />
  ) : (
    <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center p-6 text-center bg-[#F1F3EE]">
      <CasaEmblem className="w-8 h-6 text-[#9E7E47] mb-2" />
      <p className="font-display text-lg text-[#12261F]">{alt}</p>
      <p className="text-xs text-[#3F5149] mt-1">Casa Doña Private Resort</p>
    </div>
  );

  if (onExpand && !failed) {
    return (
      <button
        type="button"
        onClick={onExpand}
        aria-label={`View full photo: ${alt}`}
        className={`relative block overflow-hidden bg-[#E9ECE7] group cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7E47] ${className}`}
      >
        {imageContent}
        <span
          aria-hidden="true"
          className="glass-btn absolute bottom-3 right-3 w-9 h-9 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        >
          <Expand className="w-3.5 h-3.5" />
        </span>
      </button>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#E9ECE7] ${className}`}>
      {imageContent}
    </div>
  );
}

function CasaApp() {
  const [profile, setProfile] = useState<CasaProfile>(() => loadCasaProfile());
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>(
    () => loadCasaProfile().spaces[0]?.id || 'bedroom-suite'
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [heroPaused, setHeroPaused] = useState(false);
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPopState = () => setCurrentPath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (nextPath: '/' | '/admin' | '/portal') => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setCurrentPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    saveCasaProfile(profile);
    document.title = `${profile.name} Private Resort — ${profile.location || 'Malolos, Bulacan'}`;
  }, [profile]);

  const scrollToReserve = (spaceId?: string) => {
    if (spaceId) setSelectedSpaceId(spaceId);
    const el = document.getElementById('reserve');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToSpaces = () => {
    const el = document.getElementById('spaces');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const normalizedPath = currentPath.replace(/\/+$/, '') || '/';
  if (normalizedPath === '/admin' || normalizedPath === '/portal') {
    return (
      <CasaAdminPanel
        profile={profile}
        onSaveProfile={setProfile}
        onBackToSite={() => navigateTo('/')}
      />
    );
  }

  const galleryItems: GalleryItem[] = [
    {
      src: CASA_MEDIA.poolWaterfall,
      title: 'Private Pool & Waterfall',
      caption: 'Wood-plank deck, blue-tiled waterfall feature, and shaded umbrellas.',
    },
    {
      src: CASA_MEDIA.courtyardPatio,
      title: 'Courtyard & Covered Patio',
      caption: 'Checkered pavers, covered lounge, three private restrooms, and outdoor prep sink.',
    },
    {
      src: CASA_MEDIA.bedroomSuite,
      title: 'Air-Conditioned Suite',
      caption: 'Warm fluted-wood ceiling, cozy lounge nook, and arched vanity mirror.',
    },
    {
      src: CASA_MEDIA.eventCourtyard,
      title: 'Spacious Event Lawn',
      caption: 'Open stone-and-grass courtyard leading directly to the elevated pool deck.',
    },
    {
      src: CASA_MEDIA.eveningLounge,
      title: 'Covered Evening Lounge',
      caption: 'Woven rattan seating illuminated by pendant lighting along the wood-slat wall.',
    },
    {
      src: CASA_MEDIA.diningVideokeHall,
      title: 'Dining, Videoke & Smart TV Hall',
      caption: 'Long solid-wood dining table, L-shaped sofa, Smart TV, and karaoke setup.',
    },
    {
      src: CASA_MEDIA.officialPoster,
      title: 'Unlimited Pax Promo',
      caption: 'Official Casa Doña Private Resort poster — Malolos, Bulacan near NLEX Exit.',
    },
  ];

  const portraitSpaces = profile.spaces.filter((s) => s.aspect === '3/4');
  const featureHall =
    profile.spaces.find((s) => s.aspect === '4/3') ||
    profile.spaces[profile.spaces.length - 1];

  return (
    <div id="top" className="min-h-screen bg-[#FAF8F4] text-[#12261F]">
      <CasaHeader
        name={profile.name}
        onInquireClick={() => scrollToReserve()}
      />

      <main>
        {/* 1. Full-Viewport Aesthetic Hero — Moving Multi-Image Background + Glass Buttons */}
        <section className="relative min-h-[100svh] flex flex-col justify-between pt-28 pb-10 sm:pt-32 sm:pb-12 px-6 overflow-hidden">
          <CasaHeroMosaic paused={heroPaused} />

          {/* Centered Editorial Copy floating above moving resort photos */}
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center max-w-4xl mx-auto py-10 sm:py-14">
            <CasaEmblem className="w-12 h-8 text-[#E5CFA0] mb-5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]" />

            <div className="flex items-center justify-center gap-3.5 mb-5">
              <span className="h-px w-8 bg-[#E5CFA0]/70" />
              <p className="text-[11px] sm:text-xs font-medium tracking-[0.26em] uppercase text-[#F0DFB8]">
                {profile.tagline}
              </p>
              <span className="h-px w-8 bg-[#E5CFA0]/70" />
            </div>

            <h1 className="font-display text-4xl sm:text-6xl lg:text-[72px] font-normal text-[#FFFDF8] tracking-[0.01em] leading-[1.08] text-balance drop-shadow-[0_4px_26px_rgba(0,0,0,0.55)]">
              {profile.heroTitle}
            </h1>

            <p className="text-sm sm:text-base lg:text-[17px] text-[#EDF1EE]/92 mt-6 leading-[1.75] max-w-[56ch] drop-shadow-[0_2px_12px_rgba(0,0,0,0.55)]">
              {profile.heroSubtitle}
            </p>

            {/* Glass CTA Button Group */}
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
              <button
                type="button"
                onClick={() => scrollToReserve()}
                className="glass-btn-accent inline-flex items-center gap-2.5 px-7 py-3.5 text-[11px] sm:text-xs font-medium tracking-[0.12em] uppercase rounded-full cursor-pointer whitespace-nowrap"
              >
                Inquire for Dates
                <ArrowRight className="w-3.5 h-3.5 text-[#F5E6C4]" />
              </button>

              <button
                type="button"
                onClick={scrollToSpaces}
                className="glass-btn inline-flex items-center gap-2 px-7 py-3.5 text-[11px] sm:text-xs font-medium tracking-[0.12em] uppercase rounded-full cursor-pointer whitespace-nowrap"
              >
                Explore Spaces
              </button>

              <a
                href={profile.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-btn inline-flex items-center gap-2 px-6 py-3.5 text-[11px] sm:text-xs font-medium tracking-[0.1em] uppercase rounded-full whitespace-nowrap"
              >
                Facebook Page
                <ExternalLink className="w-3.5 h-3.5 text-[#E5CFA0]" />
              </a>
            </div>
          </div>

          {/* Bottom Frosted Glass Highlight Bar + Motion Toggle */}
          <div className="relative z-10 max-w-[1200px] w-full mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="glass-panel-dark w-full md:w-auto flex-1 max-w-2xl rounded-2xl px-6 py-4 grid grid-cols-3 divide-x divide-white/15 text-center">
              <div className="px-2 sm:px-4">
                <p className="font-display text-lg sm:text-2xl text-[#FFFDF8]">
                  Unlimited Pax
                </p>
                <p className="text-[10px] sm:text-[11px] tracking-[0.06em] uppercase text-[#DCE4DF] mt-0.5">
                  Signature promo
                </p>
              </div>
              <div className="px-2 sm:px-4">
                <p className="font-display text-lg sm:text-2xl text-[#FFFDF8]">
                  Near NLEX
                </p>
                <p className="text-[10px] sm:text-[11px] tracking-[0.06em] uppercase text-[#DCE4DF] mt-0.5">
                  Malolos, Bulacan
                </p>
              </div>
              <div className="px-2 sm:px-4">
                <p className="font-display text-lg sm:text-2xl text-[#FFFDF8]">
                  All Yours
                </p>
                <p className="text-[10px] sm:text-[11px] tracking-[0.06em] uppercase text-[#DCE4DF] mt-0.5">
                  Private buyout
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setLightboxIndex(0)}
                className="glass-btn inline-flex items-center gap-2 px-4 py-2.5 text-[11px] tracking-[0.1em] uppercase rounded-full cursor-pointer whitespace-nowrap"
              >
                <Expand className="w-3.5 h-3.5 text-[#E5CFA0]" />
                Gallery
              </button>
              <button
                type="button"
                onClick={() => setHeroPaused((prev) => !prev)}
                aria-label={heroPaused ? 'Play background photos' : 'Pause background photos'}
                className="glass-btn w-10 h-10 rounded-full inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                {heroPaused ? (
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Quiet Ornamental Band */}
        <div className="bg-[#12261F] text-[#D4BA8A] py-4 px-6 border-y border-[#C9A86A]/35">
          <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs tracking-[0.08em] uppercase text-center sm:text-left">
            <span>{profile.promoTitle}</span>
            <span className="text-[#E9ECE7]/85 tracking-[0.04em] normal-case">
              {profile.audienceLine}
            </span>
          </div>
        </div>

        {/* 2. The Resort — Editorial Courtyard Showcase */}
        <section
          id="the-casa"
          className="py-22 sm:py-28 px-6 bg-[#F1F3EE] border-b border-[#D8DED6] scroll-mt-16"
        >
          <div className="max-w-[1200px] mx-auto space-y-12">
            <Reveal>
              <div className="text-center max-w-2xl mx-auto space-y-4">
                <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#8A6D3B]">
                  The Resort
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#12261F] tracking-[0.01em] leading-[1.15] text-balance">
                  {profile.aboutHeading}
                </h2>
                <BrassDivider className="py-1" />
                <p className="text-sm sm:text-[15px] text-[#3F5149] leading-[1.75]">
                  {profile.aboutBody}
                </p>
              </div>
            </Reveal>

            <ImageReveal>
              <div className="p-2.5 sm:p-3 bg-white border border-[#C9A86A]/45 rounded-sm shadow-[0_24px_48px_-28px_rgba(18,38,31,0.3)]">
                <CasaPhoto
                  src={CASA_MEDIA.courtyardPatio}
                  alt="Casa Doña Private Resort courtyard pavers, covered lounge patio, three restrooms, and outdoor prep sink"
                  onExpand={() => setLightboxIndex(1)}
                  className="w-full aspect-[3/2] rounded-[2px]"
                  imgClassName="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.02]"
                />
                <div className="pt-3.5 pb-1 px-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4C5F57]">
                  <span>
                    Checkered Courtyard · Covered Seating Patio · Three Private Restrooms · Outdoor Prep Sink
                  </span>
                  <span className="text-[#8A6D3B] tracking-[0.04em]">
                    Malolos, Bulacan
                  </span>
                </div>
              </div>
            </ImageReveal>
          </div>
        </section>

        {/* 3. Spaces — True-Orientation Gallery with Matted Frames & Lightbox */}
        <section
          id="spaces"
          className="py-24 sm:py-30 px-6 bg-[#FAF8F4] scroll-mt-16"
        >
          <div className="max-w-[1200px] mx-auto space-y-16">
            <Reveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-[#C9A86A]/30">
                <div className="max-w-xl">
                  <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#8A6D3B] mb-3">
                    Spaces
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#12261F] leading-[1.12] text-balance">
                    Explore every corner of Casa Doña
                  </h2>
                </div>
                <p className="text-xs text-[#4C5F57] max-w-xs leading-relaxed">
                  Click any photo to view full size, or select Inquire to pre-fill your booking request.
                </p>
              </div>
            </Reveal>

            {/* 3 Portrait Cards at native 3:4 aspect */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-9">
              {portraitSpaces.map((space, idx) => (
                <Reveal key={space.id} delay={idx * 0.06}>
                  <article className="flex flex-col h-full">
                    <div className="p-2 bg-white border border-[#D8DED6] hover:border-[#C9A86A]/70 transition-colors rounded-sm shadow-[0_14px_32px_-22px_rgba(18,38,31,0.3)]">
                      <CasaPhoto
                        src={space.imageUrl}
                        alt={space.name}
                        onExpand={() => setLightboxIndex(2 + idx)}
                        className="w-full aspect-[3/4] rounded-[2px]"
                        imgClassName="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.04]"
                      />
                    </div>

                    <div className="pt-5 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-[11px] tracking-[0.06em] uppercase text-[#8A6D3B]">
                          <span>{space.category}</span>
                          <span aria-hidden="true" className="mx-2 opacity-60">·</span>
                          <span className="text-[#4C5F57] normal-case tracking-normal">
                            {space.detailLine}
                          </span>
                        </p>
                        <h3 className="font-display text-2xl font-normal text-[#12261F] mt-2">
                          {space.name}
                        </h3>
                        <p className="text-sm text-[#3F5149] mt-2 leading-relaxed">
                          {space.summary}
                        </p>
                      </div>

                      <div className="mt-5 pt-3.5 border-t border-[#D8DED6] flex items-center justify-between gap-4 text-xs">
                        <span className="text-[#4C5F57]">{space.rateNote}</span>
                        <button
                          type="button"
                          onClick={() => scrollToReserve(space.id)}
                          className="glass-btn-light inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-medium tracking-[0.08em] uppercase rounded-full cursor-pointer whitespace-nowrap"
                        >
                          Inquire
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>

            {/* Featured Landscape Hall Card (2048x1536 native 4:3) */}
            {featureHall && (
              <Reveal>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center pt-14 border-t border-[#C9A86A]/30">
                  <div className="lg:col-span-7">
                    <div className="p-2.5 bg-white border border-[#C9A86A]/45 rounded-sm shadow-[0_20px_42px_-26px_rgba(18,38,31,0.32)]">
                      <CasaPhoto
                        src={featureHall.imageUrl}
                        alt={featureHall.name}
                        onExpand={() => setLightboxIndex(5)}
                        className="w-full aspect-[4/3] rounded-[2px]"
                        imgClassName="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-5 space-y-5">
                    <p className="text-xs font-medium tracking-[0.12em] uppercase text-[#8A6D3B]">
                      {featureHall.category} · {featureHall.detailLine}
                    </p>
                    <h3 className="font-display text-3xl sm:text-4xl font-normal text-[#12261F] leading-[1.18]">
                      {featureHall.name}
                    </h3>
                    <p className="text-sm text-[#3F5149] leading-[1.7]">
                      {featureHall.summary}
                    </p>
                    <ul className="space-y-3 pt-2 text-sm text-[#12261F]">
                      {featureHall.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-3">
                          <Check className="w-4 h-4 text-[#9E7E47] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-3">
                      <button
                        type="button"
                        onClick={() => scrollToReserve(featureHall.id)}
                        className="glass-btn-pine inline-flex items-center gap-2.5 px-6 py-3 text-[11px] font-medium tracking-[0.1em] uppercase rounded-full cursor-pointer whitespace-nowrap"
                      >
                        Inquire About Full Resort
                        <ArrowRight className="w-3.5 h-3.5 text-[#D4BA8A]" />
                      </button>
                    </div>
                  </div>
                </div>
              </Reveal>
            )}
          </div>
        </section>

        {/* 4. Unlimited Pax Promo Poster + Verified Amenities (Deep Pine & Brass) */}
        <section
          id="amenities"
          className="relative overflow-hidden py-24 sm:py-28 px-6 bg-[#12261F] text-[#FAF8F4] scroll-mt-16"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 -left-32 w-[480px] h-[480px] rounded-full bg-[radial-gradient(circle,rgba(201,168,106,0.12),transparent_70%)]"
          />
          <div className="max-w-[1200px] mx-auto relative grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <ImageReveal className="lg:col-span-5">
              <div className="p-2.5 bg-[#0C1A15] border border-[#C9A86A]/45 rounded-sm shadow-[0_24px_48px_-20px_rgba(0,0,0,0.55)]">
                <CasaPhoto
                  src={CASA_MEDIA.officialPoster}
                  alt="Casa Doña Private Resort Unlimited Pax Promo official poster"
                  onExpand={() => setLightboxIndex(6)}
                  className="w-full aspect-square rounded-[2px]"
                  imgClassName="w-full h-full object-contain bg-[#0C1A15] transition-transform duration-700 group-hover:scale-[1.02]"
                />
              </div>
            </ImageReveal>

            <Reveal delay={0.08} className="lg:col-span-7 space-y-8">
              <div>
                <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#D4BA8A] mb-3">
                  {profile.promoTitle}
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#FAF8F4] leading-[1.12] text-balance">
                  Everything included for one private stay
                </h2>
                <p className="text-sm text-[#D1DBD6] mt-4 leading-[1.7] max-w-[56ch]">
                  {profile.promoTagline} Ideal for {profile.audienceLine.toLowerCase()}.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 pt-6 border-t border-[#C9A86A]/30">
                {CASA_AMENITIES.map((item, index) => {
                  const Icon = AMENITY_ICONS[index] || Check;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3.5 pb-4 border-b border-[#FAF8F4]/10"
                    >
                      <div className="w-9 h-9 rounded-full border border-[#C9A86A]/40 bg-[#FAF8F4]/8 backdrop-blur-md flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4 text-[#D4BA8A]" strokeWidth={1.6} />
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-[#FAF8F4] tracking-[0.02em]">
                          {item.title}
                        </h3>
                        <p className="text-xs text-[#BCC8C2] mt-1 leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Reveal>
          </div>
        </section>

        {/* 5. Simple Direct Inquiry Section */}
        <CasaInquirySection
          profile={profile}
          selectedSpaceId={selectedSpaceId}
          onSelectSpaceId={setSelectedSpaceId}
        />

        {/* 6. Location & Direct Facebook Contact */}
        <section id="contact" className="py-24 px-6 bg-[#FAF8F4] scroll-mt-16">
          <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <Reveal className="lg:col-span-6 space-y-5">
              <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#8A6D3B]">
                Location &amp; Contact
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#12261F] leading-[1.12] text-balance">
                Easy drive from Manila &amp; Pampanga
              </h2>
              <p className="text-sm text-[#3F5149] leading-[1.75] max-w-[50ch]">
                Casa Doña Private Resort is located in Malolos, Bulacan, conveniently near the NLEX Exit with a secured parking lot inside the property.
              </p>
              <div className="pt-3 flex flex-wrap items-center gap-3.5">
                <a
                  href={profile.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-btn-pine inline-flex items-center gap-2.5 px-6 py-3 text-[11px] font-medium tracking-[0.1em] uppercase rounded-full whitespace-nowrap"
                >
                  Message on Facebook
                  <ExternalLink className="w-3.5 h-3.5 text-[#D4BA8A]" />
                </a>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin')}
                  className="glass-btn-light inline-flex items-center gap-2 px-5 py-3 text-[11px] font-medium tracking-[0.08em] uppercase rounded-full cursor-pointer whitespace-nowrap"
                >
                  Open Admin Panel
                </button>
              </div>
            </Reveal>

            <Reveal delay={0.08} className="lg:col-span-6">
              <div className="p-2 bg-white border border-[#C9A86A]/45 rounded-sm shadow-[0_20px_42px_-26px_rgba(18,38,31,0.28)]">
                <div className="p-6 sm:p-8 bg-[#F1F3EE] space-y-5 text-sm rounded-[2px]">
                  <div className="flex items-start gap-3.5 pb-4 border-b border-[#D8DED6]">
                    <MapPin className="w-4 h-4 text-[#9E7E47] shrink-0 mt-1" />
                    <div>
                      <p className="font-medium text-[#12261F]">Location</p>
                      <p className="text-[#3F5149] mt-0.5 leading-relaxed">
                        {profile.location} — {profile.directionsNote}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 pb-4 border-b border-[#D8DED6]">
                    <Phone className="w-4 h-4 text-[#9E7E47] shrink-0 mt-1" />
                    <div>
                      <p className="font-medium text-[#12261F]">Phone &amp; Bookings</p>
                      <p className="text-[#3F5149] mt-0.5 tabular-nums">
                        {profile.phone || 'Message us directly on Facebook for fast confirmation'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <Mail className="w-4 h-4 text-[#9E7E47] shrink-0 mt-1" />
                    <div>
                      <p className="font-medium text-[#12261F]">Email</p>
                      <p className="text-[#3F5149] mt-0.5">
                        {profile.email || 'Add your resort email anytime via Admin Panel'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* Heritage Footer with Centered Botanical Emblem */}
      <footer className="bg-[#0D1B16] text-[#E9ECE7] py-16 px-6 border-t border-[#C9A86A]/35">
        <div className="max-w-[1200px] mx-auto flex flex-col items-center text-center gap-6">
          <div className="flex flex-col items-center gap-2">
            <CasaEmblem className="w-10 h-7 text-[#D4BA8A]" />
            <p className="font-display text-2xl tracking-[0.06em] uppercase text-[#FAF8F4]">
              {profile.name}
            </p>
            <p className="text-xs tracking-[0.08em] uppercase text-[#B7C3BD]">
              Private Resort · {profile.location}
            </p>
          </div>

          <BrassDivider className="opacity-70" />

          <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-xs tracking-[0.06em] uppercase text-[#DCE2DE]">
            <a href="#the-casa" className="hover:text-[#D4BA8A] transition-colors">
              The Resort
            </a>
            <a href="#spaces" className="hover:text-[#D4BA8A] transition-colors">
              Spaces
            </a>
            <a href="#amenities" className="hover:text-[#D4BA8A] transition-colors">
              Amenities
            </a>
            <a href="#reserve" className="hover:text-[#D4BA8A] transition-colors">
              Reserve
            </a>
            <a
              href={profile.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#D4BA8A] transition-colors"
            >
              Facebook
            </a>
            <button
              type="button"
              onClick={() => navigateTo('/admin')}
              className="glass-btn px-4 py-1.5 text-[11px] rounded-full cursor-pointer uppercase tracking-[0.08em]"
            >
              Admin Panel
            </button>
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="glass-btn px-4 py-1.5 text-[11px] rounded-full cursor-pointer uppercase tracking-[0.08em]"
            >
              Edit Info
            </button>
          </div>

          <p className="text-[11px] text-[#8E9C95] tabular-nums pt-2">
            © {new Date().getFullYear()} {profile.name} Private Resort · {profile.location}
          </p>
        </div>
      </footer>

      <CasaLightbox
        items={galleryItems}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />

      <CasaDetailsDrawer
        open={editorOpen}
        profile={profile}
        onClose={() => setEditorOpen(false)}
        onSave={setProfile}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CasaApp />
    </ErrorBoundary>
  );
}
