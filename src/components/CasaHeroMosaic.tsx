import { CASA_MEDIA } from '../data/casaData';

interface MosaicTile {
  src: string;
  alt: string;
  aspect: string;
}

const COLUMN_ONE: MosaicTile[] = [
  {
    src: CASA_MEDIA.poolWaterfall,
    alt: 'Private pool with tiled waterfall',
    aspect: 'aspect-[3/4]',
  },
  {
    src: CASA_MEDIA.eveningLounge,
    alt: 'Covered evening rattan lounge',
    aspect: 'aspect-[3/4]',
  },
  {
    src: CASA_MEDIA.courtyardPatio,
    alt: 'Checkered courtyard and covered patio',
    aspect: 'aspect-[3/2]',
  },
];

const COLUMN_TWO: MosaicTile[] = [
  {
    src: CASA_MEDIA.diningVideokeHall,
    alt: 'Indoor dining and videoke hall',
    aspect: 'aspect-[4/3]',
  },
  {
    src: CASA_MEDIA.bedroomSuite,
    alt: 'Air-conditioned bedroom suite',
    aspect: 'aspect-[3/4]',
  },
  {
    src: CASA_MEDIA.eventCourtyard,
    alt: 'Spacious event courtyard lawn',
    aspect: 'aspect-[3/4]',
  },
];

const COLUMN_THREE: MosaicTile[] = [
  {
    src: CASA_MEDIA.eventCourtyard,
    alt: 'Event lawn leading to pool deck',
    aspect: 'aspect-[3/4]',
  },
  {
    src: CASA_MEDIA.courtyardPatio,
    alt: 'Courtyard seating and restrooms',
    aspect: 'aspect-[3/2]',
  },
  {
    src: CASA_MEDIA.poolWaterfall,
    alt: 'Wood deck and shaded pool umbrellas',
    aspect: 'aspect-[3/4]',
  },
];

function MosaicTrack({
  tiles,
  animationClass,
  paused,
  className = '',
}: {
  tiles: MosaicTile[];
  animationClass: string;
  paused: boolean;
  className?: string;
}) {
  const doubled = [...tiles, ...tiles];
  return (
    <div className={`relative h-full overflow-hidden ${className}`}>
      <div
        className={`flex flex-col gap-3 sm:gap-4 ${animationClass} ${
          paused ? 'casa-marquee-paused' : ''
        }`}
      >
        {doubled.map((tile, idx) => (
          <div
            key={`${tile.src}-${idx}`}
            className={`relative w-full ${tile.aspect} rounded-md overflow-hidden border border-white/15 shadow-[0_14px_30px_rgba(0,0,0,0.35)] shrink-0`}
          >
            <img
              src={tile.src}
              alt={idx < tiles.length ? tile.alt : ''}
              aria-hidden={idx >= tiles.length}
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover object-center brightness-[0.88] contrast-[1.04] saturate-[1.06]"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CasaHeroMosaic({ paused }: { paused: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0A1611]"
    >
      {/* Moving 3-column real photography wall */}
      <div className="absolute -inset-x-4 -inset-y-12 sm:-inset-x-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-4 opacity-90">
        <MosaicTrack
          tiles={COLUMN_ONE}
          animationClass="casa-marquee-up"
          paused={paused}
        />
        <MosaicTrack
          tiles={COLUMN_TWO}
          animationClass="casa-marquee-down"
          paused={paused}
        />
        <MosaicTrack
          tiles={COLUMN_THREE}
          animationClass="casa-marquee-up-fast"
          paused={paused}
          className="hidden sm:block"
        />
      </div>

      {/* Rich botanical-pine scrim for luxurious mood & razor-sharp text contrast */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#091410]/74 via-[#0D1B16]/56 to-[#0D1B16]/90" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(10,22,17,0.68)_0%,rgba(10,22,17,0.34)_52%,rgba(9,20,16,0.72)_100%)]" />

      {/* Soft ambient antique-brass shimmer glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[360px] rounded-full bg-[radial-gradient(circle,rgba(212,186,138,0.16)_0%,transparent_70%)]" />
    </div>
  );
}
