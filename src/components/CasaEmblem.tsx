import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export function CasaEmblem({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M32 6C24 14 20 22 20 28C20 31.5 25.4 34 32 34C38.6 34 44 31.5 44 28C44 22 40 14 32 6Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M32 13C27.5 19 25.5 24 25.5 28.5C25.5 31 28.4 33 32 33C35.6 33 38.5 31 38.5 28.5C38.5 24 36.5 19 32 13Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.7"
        strokeLinejoin="round"
      />
      <path
        d="M8 31C16 31 21 26 24 22"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M56 31C48 31 43 26 40 22"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M14 35C22 36 42 36 50 35"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeOpacity="0.75"
      />
    </svg>
  );
}

export function BrassDivider({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
      <span className="h-px w-12 bg-[#C9A86A]/60" />
      <svg
        viewBox="0 0 24 12"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-6 h-3 text-[#9E7E47]"
      >
        <path
          d="M12 1C9.5 4 8.5 6.8 12 11C15.5 6.8 14.5 4 12 1Z"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <path d="M1 6H7M17 6H23" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
      </svg>
      <span className="h-px w-12 bg-[#C9A86A]/60" />
    </div>
  );
}

export interface GalleryItem {
  src: string;
  title: string;
  caption: string;
}

export function CasaLightbox({
  items,
  index,
  onClose,
  onChangeIndex,
}: {
  items: GalleryItem[];
  index: number | null;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
}) {
  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onChangeIndex((index + 1) % items.length);
      if (e.key === 'ArrowLeft') onChangeIndex((index - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, onClose, onChangeIndex]);

  if (index === null) return null;
  const current = items[index];
  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D1B16]/94 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={current.title}
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close photo viewer"
        className="glass-btn absolute top-5 right-5 w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      <div
        className="relative max-w-4xl w-full flex flex-col items-center gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative w-full flex items-center justify-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={() => onChangeIndex((index - 1 + items.length) % items.length)}
            aria-label="Previous photo"
            className="glass-btn hidden sm:flex w-11 h-11 rounded-full items-center justify-center cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <img
            src={current.src}
            alt={current.title}
            className="max-h-[74vh] w-auto max-w-full rounded-md border border-[#D4BA8A]/35 shadow-2xl object-contain"
          />

          <button
            type="button"
            onClick={() => onChangeIndex((index + 1) % items.length)}
            aria-label="Next photo"
            className="glass-btn hidden sm:flex w-11 h-11 rounded-full items-center justify-center cursor-pointer shrink-0"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="text-center max-w-xl px-4">
          <p className="font-display text-2xl text-[#FAF8F4]">{current.title}</p>
          <p className="text-xs text-[#C7D1CC] mt-1">{current.caption}</p>
          <p className="text-[11px] text-[#D4BA8A] mt-2 tabular-nums">
            {index + 1} / {items.length}
          </p>
        </div>
      </div>
    </div>
  );
}
