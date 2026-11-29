import React, { useState } from 'react';
import {
  ShoppingBag,
  Scale,
  LayoutGrid,
  Tag,
  TrendingDown,
  ClipboardList,
  Activity,
  Home,
  Menu,
  X,
  Clock,
} from 'lucide-react';
import { formatObservedDate } from '../lib/formatters';

interface NavbarProps {
  currentPage: string;
  onNavigate: (page: string, params?: any) => void;
  freshnessTimestamp?: string | null;
  shoppingListCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  freshnessTimestamp,
  shoppingListCount,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'compare', label: 'Compare Prices', icon: Scale },
    { id: 'search', label: 'Categories', icon: LayoutGrid },
    { id: 'offers', label: "Today's Offers", icon: Tag },
    { id: 'drops', label: 'Price Drops', icon: TrendingDown },
    { id: 'list', label: 'Shopping List', icon: ClipboardList, badge: shoppingListCount },
    { id: 'status', label: 'Audits', icon: Activity },
  ];

  const handleNav = (id: string) => {
    setMobileOpen(false);
    onNavigate(id);
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Logo & Brand */}
          <div
            onClick={() => handleNav('home')}
            className="flex items-center gap-2.5 cursor-pointer group shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-white flex items-center justify-center shadow-sm shadow-emerald-600/20 group-hover:scale-105 transition-transform">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-slate-900">
                  PriceWise <span className="text-emerald-600">LK</span>
                </span>
                <span className="hidden sm:inline-block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 tracking-wider">
                  Verified
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden xl:block leading-none">
                Sri Lankan Supermarket Price Intelligence
              </p>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map(item => {
              const Icon = item.icon;
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNav(item.id)}
                  className={`relative px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap ${
                    active
                      ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-bold tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Observation Timestamp & Mobile Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600"
              title="Latest verified supermarket price observation timestamp"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span className="tabular-nums">
                {freshnessTimestamp ? `Observed: ${formatObservedDate(freshnessTimestamp)}` : 'Awaiting observations'}
              </span>
            </div>

            {/* Mobile Shopping List quick button */}
            <button
              onClick={() => handleNav('list')}
              className="lg:hidden relative p-2 rounded-xl text-slate-700 hover:bg-slate-100 transition"
              aria-label="Shopping List"
            >
              <ClipboardList className="w-5 h-5" />
              {shoppingListCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {shoppingListCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100 transition"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 shadow-lg">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-between transition ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-bold tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          {freshnessTimestamp && (
            <div className="pt-2 mt-2 border-t border-slate-100 px-2 text-xs text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>Latest observation: {formatObservedDate(freshnessTimestamp)}</span>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
