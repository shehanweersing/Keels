import React, { useEffect, useRef, useState } from 'react';
import {
  ShoppingBag,
  Search,
  Menu,
  X,
  ClipboardList,
  LayoutGrid,
} from 'lucide-react';

interface NavbarProps {
  currentPage: string;
  onNavigate: (page: string, params?: any) => void;
  onSearch: (query: string) => void;
  shoppingListCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  onSearch,
  shoppingListCount,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);

  const isHome = currentPage === 'home';

  const navItems = [
    { id: 'home', label: 'Home', action: () => onNavigate('home') },
    { id: 'compare', label: 'Compare Prices', action: () => onNavigate('compare') },
    { id: 'search', label: 'Categories', action: () => onNavigate('search', { category: 'all', query: '' }) },
    { id: 'supermarkets', label: 'Supermarkets', action: () => onNavigate('home', { section: 'supermarkets' }) },
    { id: 'about', label: 'About', action: () => onNavigate('home', { section: 'about' }) },
  ];

  // Escape key handling & focus management for mobile menu and search modal
  useEffect(() => {
    if (!mobileOpen && !searchOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
          searchToggleRef.current?.focus();
        } else if (mobileOpen) {
          setMobileOpen(false);
          menuToggleRef.current?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, searchOpen]);

  useEffect(() => {
    if (mobileOpen) {
      mobileCloseRef.current?.focus();
    }
  }, [mobileOpen]);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const handleNavClick = (item: typeof navItems[number]) => {
    setMobileOpen(false);
    item.action();
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchOpen(false);
    setMobileOpen(false);
    onSearch(trimmed);
  };

  return (
    <>
      <header
        className={
          isHome
            ? 'absolute top-0 inset-x-0 z-40'
            : 'sticky top-0 z-40 bg-[#103B2B] border-b border-white/10 shadow-sm'
        }
      >
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 h-20 flex items-center justify-between gap-4">
          {/* Left: Brand Logo */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-left group min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B] rounded-full pr-2"
            aria-label="PriceWise LK Home"
          >
            <span className="w-10 h-10 rounded-full bg-[#F6F3E8] text-[#103B2B] flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
              <ShoppingBag className="w-5 h-5" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-display font-black text-xl sm:text-2xl tracking-wide text-[#F6F3E8] uppercase">
                PriceWise <span className="text-[#EBC34B]">LK</span>
              </span>
              <span className="text-[10px] font-medium tracking-[0.14em] uppercase text-[#F6F3E8]/70 hidden sm:block">
                Price Comparison
              </span>
            </span>
          </button>

          {/* Center: Floating Pill Navigation (Desktop) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-1 p-1.5 rounded-full bg-[#0C2D21]/80 backdrop-blur-md border border-[#F6F3E8]/15 shadow-[0_12px_32px_rgba(0,0,0,0.28)]"
          >
            <button
              type="button"
              onClick={() => onNavigate('search', { category: 'all', query: '' })}
              className="w-9 h-9 rounded-full bg-[#F6F3E8] text-[#103B2B] flex items-center justify-center hover:bg-[#EBC34B] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
              aria-label="Browse all categories"
              title="Browse all categories"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>

            {navItems.map(item => {
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  className={`px-4 py-2 rounded-full text-[13px] font-semibold transition whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B] ${
                    active
                      ? 'bg-[#185C3D] text-[#F6F3E8]'
                      : 'text-[#F6F3E8]/85 hover:text-[#F6F3E8] hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <button
              ref={searchToggleRef}
              type="button"
              onClick={() => setSearchOpen(true)}
              className="w-9 h-9 rounded-full bg-[#185C3D]/70 hover:bg-[#EBC34B] text-[#F6F3E8] hover:text-[#17201C] flex items-center justify-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
              aria-label="Search products"
              title="Search products"
            >
              <Search className="w-4 h-4" />
            </button>
          </nav>

          {/* Right: Real Shopping List shortcut + Mobile Controls (No fake login) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('list')}
              className="inline-flex items-center gap-2 min-h-[44px] px-3.5 sm:px-4 rounded-full bg-[#0C2D21]/80 hover:bg-[#185C3D] text-[#F6F3E8] border border-[#F6F3E8]/15 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
              aria-label={`Shopping List${shoppingListCount > 0 ? ` (${shoppingListCount} items)` : ''}`}
            >
              <ClipboardList className="w-4 h-4 text-[#EBC34B]" />
              <span className="hidden sm:inline">My List</span>
              {shoppingListCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#EBC34B] text-[#17201C] text-[10px] font-bold tabular-nums leading-none">
                  {shoppingListCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="lg:hidden w-11 h-11 rounded-full bg-[#0C2D21]/80 text-[#F6F3E8] border border-[#F6F3E8]/15 flex items-center justify-center hover:bg-[#185C3D] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
              aria-label="Search products"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              ref={menuToggleRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden w-11 h-11 rounded-full bg-[#0C2D21]/80 text-[#F6F3E8] border border-[#F6F3E8]/15 flex items-center justify-center hover:bg-[#185C3D] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Keyboard-Accessible Mobile Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          className="fixed inset-0 z-50 lg:hidden flex justify-end bg-black/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobileOpen(false);
              menuToggleRef.current?.focus();
            }
          }}
        >
          <div className="w-full max-w-xs bg-[#103B2B] text-[#F6F3E8] h-full p-6 flex flex-col justify-between border-l border-white/10 shadow-2xl">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <span className="font-display font-black text-xl uppercase tracking-wide">
                  PriceWise <span className="text-[#EBC34B]">LK</span>
                </span>
                <button
                  ref={mobileCloseRef}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    menuToggleRef.current?.focus();
                  }}
                  className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F6F3E8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav aria-label="Mobile Navigation Links" className="space-y-1.5">
                {navItems.map(item => {
                  const active = currentPage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item)}
                      className={`w-full min-h-[44px] px-4 rounded-xl text-left text-sm font-semibold transition flex items-center justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B] ${
                        active
                          ? 'bg-[#EBC34B] text-[#17201C]'
                          : 'text-[#F6F3E8]/90 hover:bg-white/10'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate('offers');
                  }}
                  className="w-full min-h-[44px] px-4 rounded-xl text-left text-sm font-semibold text-[#F6F3E8]/90 hover:bg-white/10 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
                >
                  Today&apos;s Offers
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate('drops');
                  }}
                  className="w-full min-h-[44px] px-4 rounded-xl text-left text-sm font-semibold text-[#F6F3E8]/90 hover:bg-white/10 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
                >
                  Price Drops
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate('status');
                  }}
                  className="w-full min-h-[44px] px-4 rounded-xl text-left text-sm font-semibold text-[#F6F3E8]/90 hover:bg-white/10 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
                >
                  Collector Audits
                </button>
              </nav>
            </div>

            <p className="text-xs text-[#F6F3E8]/60 leading-relaxed">
              Sri Lanka&apos;s independent supermarket price comparison platform.
            </p>
          </div>
        </div>
      )}

      {/* Search Popover / Modal */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search Supermarket Prices"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-start justify-center pt-24 px-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSearchOpen(false);
              searchToggleRef.current?.focus();
            }
          }}
        >
          <div className="w-full max-w-xl bg-[#F6F3E8] text-[#17201C] rounded-2xl p-5 shadow-2xl border border-[#103B2B]/15">
            <div className="flex items-center justify-between mb-3">
              <span className="font-display font-extrabold text-lg uppercase tracking-wide text-[#103B2B]">
                Search Verified Products
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  searchToggleRef.current?.focus();
                }}
                className="w-10 h-10 rounded-full hover:bg-[#103B2B]/10 flex items-center justify-center text-[#17201C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B]"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search rice, dhal, coconut, Anchor, Munchee..."
                aria-label="Search products"
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-white border border-[#103B2B]/20 text-sm font-medium text-[#17201C] placeholder-[#17201C]/45 focus:outline-none focus:ring-2 focus:ring-[#103B2B]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#EBC34B] hover:bg-[#dfb537] text-[#17201C] font-bold text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B]"
              >
                Search
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
