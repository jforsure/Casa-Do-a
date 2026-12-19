import { useState } from 'react';
import { Lock, Menu, X } from 'lucide-react';
import { OFFICIAL_LOGO_URL } from '../data/resortData';

interface HeaderProps {
  onBookClick: () => void;
  showStaffLogin: boolean;
  onTurtleClick: () => void;
  onOpenStaffPortal: () => void;
}

export function Header({
  onBookClick,
  showStaffLogin,
  onTurtleClick,
  onOpenStaffPortal,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { label: 'Accommodations', href: '#accommodations' },
    { label: 'Grounds', href: '#experiences' },
    { label: 'Floorplan & Reserve', href: '#booking' },
    { label: 'Location', href: '#location' },
  ];

  const handleNavClick = () => {
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F5]/82 backdrop-blur-xl border-b border-[#C59B38]/30 shadow-[0_4px_20px_-12px_rgba(8,27,51,0.15)]">
      <div className="max-w-[1200px] mx-auto px-6 h-[72px] flex items-center justify-between gap-8">
        {/* Zone 1: Official Pearl of Morong Turtle Emblem + Single-Line Wordmark */}
        <div className="inline-flex items-center gap-3 whitespace-nowrap shrink-0 py-1">
          <button
            type="button"
            onClick={onTurtleClick}
            aria-label="Pearl of Morong turtle emblem"
            className="h-11 w-11 p-0 bg-transparent border-0 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B38] cursor-pointer"
          >
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Pearl of Morong Beach Resort official turtle emblem"
              className="h-11 w-11 object-contain mix-blend-multiply shrink-0"
            />
          </button>
          <a
            href="#top"
            className="text-base sm:text-lg font-semibold tracking-tight text-[#081B33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B38] rounded-md"
          >
            Pearl of Morong
          </a>
        </div>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-8 text-[13px] font-medium text-[#081B33]/80"
        >
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap shrink-0 py-1.5 hover:text-[#081B33] border-b-2 border-transparent hover:border-[#C59B38] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B38] rounded-xs"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Primary action + conditional Portal Login revealed by clicking top turtle logo */}
        <div className="flex items-center gap-2.5 shrink-0">
          {showStaffLogin && (
            <button
              type="button"
              onClick={onOpenStaffPortal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg btn-glass-gold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C59B38]"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Portal Login</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBookClick}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold rounded-lg btn-glass-dark whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C59B38]"
          >
            Reserve Your Stay
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg btn-glass-pearl cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#C59B38]/30 bg-[#FAF9F5]/95 backdrop-blur-xl px-6 py-4 space-y-2">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={handleNavClick}
              className="block py-2.5 text-sm font-medium text-[#081B33] hover:text-[#8E6D20]"
            >
              {item.label}
            </a>
          ))}
          {showStaffLogin && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenStaffPortal();
              }}
              className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg btn-glass-gold cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              Portal Login
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onBookClick();
            }}
            className="w-full mt-2 px-5 py-2.5 text-sm font-semibold rounded-lg btn-glass-dark cursor-pointer"
          >
            Reserve Your Stay
          </button>
        </div>
      )}
    </header>
  );
}
