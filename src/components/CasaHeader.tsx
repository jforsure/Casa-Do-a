import { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface CasaHeaderProps {
  name: string;
  onInquireClick: () => void;
}

export function CasaHeader({ name, onInquireClick }: CasaHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinks = [
    { label: 'The Resort', href: '#the-casa' },
    { label: 'Spaces', href: '#spaces' },
    { label: 'Amenities', href: '#amenities' },
    { label: 'Reserve', href: '#reserve' },
    { label: 'Contact', href: '#contact' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#FAFAF8]/90 backdrop-blur-md border-b border-[#DDE2DD]">
      <div className="max-w-[1200px] mx-auto px-6 h-[72px] flex items-center justify-between gap-8">
        {/* Zone 1: Single-line editorial serif wordmark */}
        <a
          href="#top"
          className="font-display text-2xl font-medium tracking-tight text-[#1B2B26] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7E47] rounded-xs"
        >
          {name}
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-8 text-[13px] font-medium text-[#43544E]"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap shrink-0 py-1.5 border-b border-transparent hover:text-[#1B2B26] hover:border-[#9E7E47] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E7E47] rounded-xs"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onInquireClick}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-xs font-medium tracking-wide text-[#FAFAF8] bg-[#1B2B26] hover:bg-[#14211D] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#9E7E47]"
          >
            Inquire
          </button>

          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-md border border-[#DDE2DD] text-[#1B2B26] hover:bg-[#F2F4F1] transition-colors cursor-pointer"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#DDE2DD] bg-[#FAFAF8] px-6 py-4 space-y-1"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="block py-2.5 text-sm font-medium text-[#1B2B26] hover:text-[#9E7E47] transition-colors"
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onInquireClick();
            }}
            className="w-full mt-2 px-5 py-3 text-xs font-medium tracking-wide text-[#FAFAF8] bg-[#1B2B26] hover:bg-[#14211D] rounded-md transition-colors cursor-pointer"
          >
            Inquire
          </button>
        </nav>
      )}
    </header>
  );
}
