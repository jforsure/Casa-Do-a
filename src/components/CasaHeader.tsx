import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { CasaEmblem } from './CasaEmblem';

interface CasaHeaderProps {
  name: string;
  onInquireClick: () => void;
}

export function CasaHeader({ name, onInquireClick }: CasaHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 56);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks = [
    { label: 'The Resort', href: '#the-casa' },
    { label: 'Spaces', href: '#spaces' },
    { label: 'Amenities', href: '#amenities' },
    { label: 'Reserve', href: '#reserve' },
    { label: 'Contact', href: '#contact' },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 backdrop-blur-xl ${
        scrolled
          ? 'bg-[#FAF8F4]/78 border-b border-[#C9A86A]/35 shadow-[0_8px_28px_-18px_rgba(18,38,31,0.28)]'
          : 'bg-[#0D1B16]/34 border-b border-white/15'
      }`}
    >
      <div className="max-w-[1200px] mx-auto px-6 h-[74px] flex items-center justify-between gap-8">
        {/* Zone 1: Delicate botanical mark + Optima wordmark */}
        <a
          href="#top"
          className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4BA8A] rounded-xs ${
            scrolled ? 'text-[#12261F]' : 'text-[#FAF8F4]'
          }`}
        >
          <CasaEmblem
            className={`w-8 h-6 shrink-0 transition-colors ${
              scrolled ? 'text-[#12261F]' : 'text-[#E5CFA0]'
            }`}
          />
          <span className="font-display text-2xl font-medium tracking-[0.06em] uppercase">
            {name}
          </span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className={`hidden md:flex items-center gap-7 text-[12px] font-medium tracking-[0.08em] uppercase transition-colors ${
            scrolled ? 'text-[#3F5149]' : 'text-[#E9ECE7]/90'
          }`}
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`whitespace-nowrap shrink-0 py-1.5 border-b border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4BA8A] rounded-xs ${
                scrolled
                  ? 'hover:text-[#12261F] hover:border-[#9E7E47]'
                  : 'hover:text-[#FFFFFF] hover:border-[#E5CFA0]'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Glass primary button + mobile menu trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onInquireClick}
            className={`hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-[11px] font-medium tracking-[0.12em] uppercase rounded-full whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4BA8A] ${
              scrolled ? 'glass-btn-pine' : 'glass-btn-accent'
            }`}
          >
            Inquire
          </button>

          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full cursor-pointer ${
              scrolled ? 'glass-btn-light' : 'glass-btn'
            }`}
          >
            {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className={`md:hidden px-6 py-5 space-y-2 backdrop-blur-2xl border-t ${
            scrolled
              ? 'bg-[#FAF8F4]/92 border-[#C9A86A]/25 text-[#12261F]'
              : 'bg-[#0D1B16]/86 border-white/15 text-[#FAF8F4]'
          }`}
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="block py-2.5 text-xs uppercase tracking-[0.1em] font-medium hover:text-[#D4BA8A] transition-colors"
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
            className={`w-full mt-3 px-5 py-3 text-[11px] font-medium tracking-[0.12em] uppercase rounded-full cursor-pointer ${
              scrolled ? 'glass-btn-pine' : 'glass-btn-accent'
            }`}
          >
            Inquire
          </button>
        </nav>
      )}
    </header>
  );
}
