import { useEffect, useState } from 'react';
import type { LivePlacePhotoAttribution } from '../data/resortData';

interface ResilientPhotoProps {
  imageUrl?: string;
  fallbackUrl?: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
  attribution?: LivePlacePhotoAttribution | null;
}

export function ResilientPhoto({
  imageUrl = '',
  fallbackUrl = '',
  alt,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  priority = false,
  attribution = null,
}: ResilientPhotoProps) {
  const [activeSrc, setActiveSrc] = useState(imageUrl || fallbackUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setActiveSrc(imageUrl || fallbackUrl);
    setFailed(false);
  }, [imageUrl, fallbackUrl]);

  const handleError = () => {
    if (fallbackUrl && activeSrc !== fallbackUrl) {
      setActiveSrc(fallbackUrl);
    } else {
      setFailed(true);
    }
  };

  return (
    <div className={`relative overflow-hidden bg-[#EFF2F6] ${className}`}>
      {activeSrc && !failed ? (
        <>
          <img
            src={activeSrc}
            alt={alt}
            referrerPolicy="no-referrer"
            loading={priority ? 'eager' : 'lazy'}
            onError={handleError}
            className={imgClassName}
          />
          {attribution?.displayName && activeSrc === imageUrl && (
            <div className="absolute bottom-2 right-2 px-2 py-0.5 bg-[#071529]/80 text-[#F1F4F9] text-[10px] rounded backdrop-blur-xs border border-[#C59B38]/30">
              {attribution.uri ? (
                <a
                  href={attribution.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#E8C975] hover:underline"
                >
                  Photo: {attribution.displayName}
                </a>
              ) : (
                <span>Photo: {attribution.displayName}</span>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F7F8FA] via-[#EFF2F6] to-[#E2E8F0]">
          <p className="text-sm font-medium text-[#0F172A]">{alt}</p>
          <p className="text-xs text-[#64748B] mt-1">Pearl of Morong · Bataan</p>
        </div>
      )}
    </div>
  );
}
