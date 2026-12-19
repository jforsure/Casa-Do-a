import { useEffect, useState } from 'react';
import { ArrowRight, Check, ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import {
  CASA_AMENITIES,
  CASA_MEDIA,
  loadCasaProfile,
  saveCasaProfile,
  type CasaProfile,
} from './data/casaData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CasaHeader } from './components/CasaHeader';
import { CasaInquirySection } from './components/CasaInquirySection';
import { CasaDetailsDrawer } from './components/CasaDetailsDrawer';
import { ImageReveal, Reveal } from './components/MotionPrimitives';

function CasaPhoto({
  src,
  alt,
  className = '',
  imgClassName = 'w-full h-full object-cover object-center',
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={`relative overflow-hidden bg-[#E9ECE8] ${className}`}>
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          onError={() => setFailed(true)}
          className={imgClassName}
        />
      ) : (
        <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center p-6 text-center bg-[#F2F4F1]">
          <p className="font-display text-xl text-[#1B2B26]">{alt}</p>
          <p className="text-xs text-[#43544E] mt-1">Casa Doña Private Resort</p>
        </div>
      )}
    </div>
  );
}

function CasaApp() {
  const [profile, setProfile] = useState<CasaProfile>(() => loadCasaProfile());
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>(
    () => loadCasaProfile().spaces[0]?.id || 'bedroom-suite'
  );
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    saveCasaProfile(profile);
    document.title = `${profile.name} Private Resort — ${profile.location || 'Malolos, Bulacan'}`;
  }, [profile]);

  const scrollToReserve = (spaceId?: string) => {
    if (spaceId) setSelectedSpaceId(spaceId);
    const el = document.getElementById('reserve');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const portraitSpaces = profile.spaces.filter((s) => s.aspect === '3/4');
  const featureHall = profile.spaces.find((s) => s.aspect === '4/3') || profile.spaces[profile.spaces.length - 1];

  return (
    <div id="top" className="min-h-screen bg-[#FAFAF8] text-[#1B2B26]">
      <CasaHeader
        name={profile.name}
        onInquireClick={() => scrollToReserve()}
      />

      <main>
        {/* 1. Split Editorial Hero — Keeps portrait pool photo sharp & uncropped */}
        <section className="py-12 sm:py-16 lg:py-20 px-6">
          <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-medium tracking-wide text-[#9E7E47]">
                {profile.tagline}
              </p>
              <h1 className="font-display text-5xl sm:text-6xl lg:text-[68px] font-medium text-[#1B2B26] tracking-tight leading-[1.03] text-balance">
                {profile.heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-[#43544E] leading-relaxed max-w-[52ch]">
                {profile.heroSubtitle}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-6">
                <button
                  type="button"
                  onClick={() => scrollToReserve()}
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs font-medium tracking-wide text-[#FAFAF8] bg-[#1B2B26] hover:bg-[#14211D] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  Inquire for Dates
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <a
                  href={profile.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B2B26] border-b border-[#1B2B26]/30 hover:border-[#9E7E47] hover:text-[#9E7E47] pb-1 transition-colors whitespace-nowrap"
                >
                  Message on Facebook
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="pt-8 mt-4 border-t border-[#DDE2DD] grid grid-cols-2 sm:grid-cols-3 gap-6">
                <div>
                  <p className="font-display text-2xl sm:text-3xl text-[#1B2B26]">Unlimited Pax</p>
                  <p className="text-xs text-[#43544E] mt-1">Current resort promo</p>
                </div>
                <div>
                  <p className="font-display text-2xl sm:text-3xl text-[#1B2B26]">Near NLEX</p>
                  <p className="text-xs text-[#43544E] mt-1">Malolos, Bulacan</p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="font-display text-2xl sm:text-3xl text-[#1B2B26]">Private</p>
                  <p className="text-xs text-[#43544E] mt-1">Pool, rooms &amp; events</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative rounded-lg overflow-hidden border border-[#DDE2DD]">
                <CasaPhoto
                  src={CASA_MEDIA.poolWaterfall}
                  alt="Casa Doña Private Resort swimming pool with tiled waterfall and wood deck"
                  priority
                  className="w-full aspect-[3/4] max-h-[600px]"
                />
              </div>
              <p className="text-xs text-[#43544E] mt-3">
                Private swimming pool · Cascading waterfall · Shaded wood-plank deck
              </p>
            </div>
          </div>
        </section>

        {/* 2. The Resort — Full-Width Landscape Courtyard Showcase (2048x1365) */}
        <section id="the-casa" className="py-20 sm:py-28 px-6 border-t border-[#DDE2DD] bg-[#F2F4F1] scroll-mt-16">
          <div className="max-w-[1200px] mx-auto space-y-12">
            <Reveal>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
                <div className="lg:col-span-6">
                  <p className="text-xs font-medium tracking-wide text-[#9E7E47] mb-3">
                    The Resort
                  </p>
                  <h2 className="font-display text-4xl sm:text-5xl font-medium text-[#1B2B26] tracking-tight leading-[1.08] text-balance">
                    {profile.aboutHeading}
                  </h2>
                </div>
                <div className="lg:col-span-6">
                  <p className="text-sm sm:text-[15px] text-[#43544E] leading-relaxed">
                    {profile.aboutBody}
                  </p>
                  <p className="text-xs text-[#9E7E47] mt-4">
                    {profile.audienceLine}
                  </p>
                </div>
              </div>
            </Reveal>

            <ImageReveal>
              <div className="rounded-lg overflow-hidden border border-[#DDE2DD]">
                <CasaPhoto
                  src={CASA_MEDIA.courtyardPatio}
                  alt="Casa Doña Private Resort courtyard pavers, covered lounge patio, three restrooms, and outdoor prep sink"
                  className="w-full aspect-[3/2]"
                />
              </div>
              <p className="text-xs text-[#43544E] mt-3">
                Checkered courtyard · Covered seating patio · Three private restrooms · Outdoor prep sink
              </p>
            </ImageReveal>
          </div>
        </section>

        {/* 3. Spaces — True-Orientation Gallery (3 Portrait + 1 Landscape Feature) */}
        <section
          id="spaces"
          className="py-24 sm:py-28 px-6 bg-[#FAFAF8] scroll-mt-16"
        >
          <div className="max-w-[1200px] mx-auto space-y-16">
            <Reveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                <div className="max-w-xl">
                  <p className="text-xs font-medium tracking-wide text-[#9E7E47] mb-3">
                    Spaces
                  </p>
                  <h2 className="font-display text-4xl sm:text-5xl font-medium text-[#1B2B26] tracking-tight leading-[1.08] text-balance">
                    Explore every corner of Casa Doña
                  </h2>
                </div>
                <p className="text-xs text-[#43544E] max-w-xs leading-relaxed">
                  Tap any area to pre-fill your reservation inquiry. All photos are actual views of the resort.
                </p>
              </div>
            </Reveal>

            {/* 3 Portrait Cards at native 3:4 aspect */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {portraitSpaces.map((space, idx) => (
                <Reveal key={space.id} delay={idx * 0.06}>
                  <article className="flex flex-col h-full group">
                    <button
                      type="button"
                      onClick={() => scrollToReserve(space.id)}
                      className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7E47] rounded-lg"
                    >
                      <CasaPhoto
                        src={space.imageUrl}
                        alt={space.name}
                        className="w-full aspect-[3/4] rounded-lg border border-[#DDE2DD]"
                        imgClassName="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </button>

                    <div className="pt-5 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-xs text-[#43544E]">
                          <span>{space.category}</span>
                          <span aria-hidden="true" className="mx-2 text-[#9E7E47]">·</span>
                          <span>{space.detailLine}</span>
                        </p>
                        <h3 className="font-display text-2xl sm:text-3xl font-medium text-[#1B2B26] mt-1.5">
                          {space.name}
                        </h3>
                        <p className="text-sm text-[#43544E] mt-2 leading-relaxed">
                          {space.summary}
                        </p>
                      </div>

                      <div className="mt-5 pt-3.5 border-t border-[#DDE2DD] flex items-center justify-between gap-4 text-xs">
                        <span className="text-[#43544E]">{space.rateNote}</span>
                        <button
                          type="button"
                          onClick={() => scrollToReserve(space.id)}
                          className="inline-flex items-center gap-1 font-medium text-[#1B2B26] hover:text-[#9E7E47] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Inquire
                          <ArrowRight className="w-3.5 h-3.5" />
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
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pt-12 border-t border-[#DDE2DD]">
                  <div className="lg:col-span-7">
                    <button
                      type="button"
                      onClick={() => scrollToReserve(featureHall.id)}
                      className="block w-full cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7E47] rounded-lg"
                    >
                      <CasaPhoto
                        src={featureHall.imageUrl}
                        alt={featureHall.name}
                        className="w-full aspect-[4/3] rounded-lg border border-[#DDE2DD]"
                        imgClassName="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.02]"
                      />
                    </button>
                  </div>

                  <div className="lg:col-span-5 space-y-5">
                    <p className="text-xs text-[#43544E]">
                      <span>{featureHall.category}</span>
                      <span aria-hidden="true" className="mx-2 text-[#9E7E47]">·</span>
                      <span>{featureHall.detailLine}</span>
                    </p>
                    <h3 className="font-display text-3xl sm:text-4xl font-medium text-[#1B2B26] leading-tight">
                      {featureHall.name}
                    </h3>
                    <p className="text-sm text-[#43544E] leading-relaxed">
                      {featureHall.summary}
                    </p>
                    <ul className="space-y-2.5 pt-2 text-sm text-[#1B2B26]">
                      {featureHall.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#9E7E47] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-3">
                      <button
                        type="button"
                        onClick={() => scrollToReserve(featureHall.id)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium tracking-wide text-[#FAFAF8] bg-[#1B2B26] hover:bg-[#14211D] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Inquire About Full Resort
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </Reveal>
            )}
          </div>
        </section>

        {/* 4. Unlimited Pax Promo Poster + Verified Amenities */}
        <section
          id="amenities"
          className="py-24 sm:py-28 px-6 bg-[#14211D] text-[#FAFAF8] scroll-mt-16"
        >
          <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <ImageReveal className="lg:col-span-5">
              <div className="rounded-lg overflow-hidden border border-[#D4BA8A]/25">
                <CasaPhoto
                  src={CASA_MEDIA.officialPoster}
                  alt="Casa Doña Private Resort Unlimited Pax Promo official poster"
                  className="w-full aspect-square"
                  imgClassName="w-full h-full object-contain bg-[#14211D]"
                />
              </div>
            </ImageReveal>

            <Reveal delay={0.08} className="lg:col-span-7 space-y-8">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#D4BA8A] mb-3">
                  {profile.promoTitle}
                </p>
                <h2 className="font-display text-4xl sm:text-5xl font-medium text-[#FAFAF8] tracking-tight leading-[1.08] text-balance">
                  Everything included for one private stay
                </h2>
                <p className="text-sm text-[#CFD8D3] mt-4 leading-relaxed max-w-[56ch]">
                  {profile.promoTagline} Perfect for {profile.audienceLine.toLowerCase()}.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 pt-4 border-t border-[#FAFAF8]/15">
                {CASA_AMENITIES.map((item, index) => (
                  <div key={item.title} className="pb-4 border-b border-[#FAFAF8]/10">
                    <p className="text-xs text-[#D4BA8A] tabular-nums mb-1">
                      0{index + 1}
                    </p>
                    <h3 className="text-sm font-medium text-[#FAFAF8]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#B7C3BD] mt-1 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                ))}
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
        <section id="contact" className="py-24 px-6 bg-[#FAFAF8] scroll-mt-16">
          <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <Reveal className="lg:col-span-6 space-y-5">
              <p className="text-xs font-medium tracking-wide text-[#9E7E47]">
                Location &amp; Contact
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-medium text-[#1B2B26] tracking-tight leading-[1.08] text-balance">
                Easy drive from Manila &amp; Pampanga
              </h2>
              <p className="text-sm text-[#43544E] leading-relaxed max-w-[50ch]">
                Casa Doña Private Resort is located in Malolos, Bulacan, conveniently near the NLEX Exit with a secured parking lot inside the property.
              </p>
              <div className="pt-3 flex flex-wrap items-center gap-5">
                <a
                  href={profile.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs font-medium tracking-wide text-[#FAFAF8] bg-[#1B2B26] hover:bg-[#14211D] rounded-md transition-colors whitespace-nowrap"
                >
                  Message on Facebook
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="text-xs font-medium text-[#43544E] hover:text-[#1B2B26] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  Edit Resort Info
                </button>
              </div>
            </Reveal>

            <Reveal delay={0.08} className="lg:col-span-6">
              <div className="border border-[#DDE2DD] rounded-lg p-6 sm:p-8 bg-[#F2F4F1] space-y-5 text-sm">
                <div className="flex items-start gap-3 pb-4 border-b border-[#DDE2DD]">
                  <MapPin className="w-4 h-4 text-[#9E7E47] shrink-0 mt-1" />
                  <div>
                    <p className="font-medium text-[#1B2B26]">Location</p>
                    <p className="text-[#43544E] mt-0.5 leading-relaxed">
                      {profile.location} — {profile.directionsNote}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 pb-4 border-b border-[#DDE2DD]">
                  <Phone className="w-4 h-4 text-[#9E7E47] shrink-0 mt-1" />
                  <div>
                    <p className="font-medium text-[#1B2B26]">Phone &amp; Bookings</p>
                    <p className="text-[#43544E] mt-0.5 tabular-nums">
                      {profile.phone || 'Message us directly on Facebook for fast confirmation'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#9E7E47] shrink-0 mt-1" />
                  <div>
                    <p className="font-medium text-[#1B2B26]">Email</p>
                    <p className="text-[#43544E] mt-0.5">
                      {profile.email || 'Add your resort email anytime via Edit Resort Info'}
                    </p>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="bg-[#14211D] text-[#E9ECE8] py-14 px-6 border-t border-[#FAFAF8]/10">
        <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div>
            <p className="font-display text-2xl text-[#FAFAF8]">{profile.name} Private Resort</p>
            <p className="text-xs text-[#B7C3BD] mt-1">
              {profile.location} · Near NLEX Exit
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-7 gap-y-2 text-xs text-[#DCE2DE]">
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
              onClick={() => setEditorOpen(true)}
              className="hover:text-[#D4BA8A] transition-colors cursor-pointer"
            >
              Edit Info
            </button>
          </div>

          <p className="text-xs text-[#9BA8A1] tabular-nums">
            © {new Date().getFullYear()} {profile.name} Private Resort
          </p>
        </div>
      </footer>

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
