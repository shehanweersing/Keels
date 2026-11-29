import React, { useMemo, useState } from 'react';
import { STANDARD_CATEGORIES, type VerifiedProduct, type Supermarket } from '../types';
import { ProductCard } from '../components/ProductCard';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import {
  formatPrice,
  formatObservedDate,
  getBestConfirmedDiscount,
  getBestPriceDrop,
} from '../lib/formatters';
import {
  Search,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  Store,
  Scale,
  LayoutGrid,
  Tag,
  TrendingDown,
  Apple,
  Carrot,
  Drumstick,
  Fish,
  Milk,
  Croissant,
  Snowflake,
  Cookie,
  ShoppingBasket,
  Coffee,
  Home as HomeIcon,
  HeartPulse,
} from 'lucide-react';

interface HomePageProps {
  products: VerifiedProduct[];
  supermarkets: Supermarket[];
  lastUpdated?: string | null;
  onSearch: (query: string) => void;
  onSelectProduct: (product: VerifiedProduct) => void;
  onNavigate: (page: string, params?: any) => void;
  onAddToList: (productId: string) => void;
  isInList: (productId: string) => boolean;
}

const CATEGORY_META: Record<string, { icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  'Fruits': { icon: Apple, tone: 'bg-rose-50 text-rose-700 border-rose-200/70' },
  'Vegetables': { icon: Carrot, tone: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
  'Meat': { icon: Drumstick, tone: 'bg-red-50 text-red-700 border-red-200/70' },
  'Seafood': { icon: Fish, tone: 'bg-sky-50 text-sky-700 border-sky-200/70' },
  'Dairy & Eggs': { icon: Milk, tone: 'bg-blue-50 text-blue-700 border-blue-200/70' },
  'Bakery': { icon: Croissant, tone: 'bg-amber-50 text-amber-700 border-amber-200/70' },
  'Frozen Food': { icon: Snowflake, tone: 'bg-cyan-50 text-cyan-700 border-cyan-200/70' },
  'Snacks & Confectionery': { icon: Cookie, tone: 'bg-orange-50 text-orange-700 border-orange-200/70' },
  'Grocery': { icon: ShoppingBasket, tone: 'bg-lime-50 text-lime-700 border-lime-200/70' },
  'Beverages': { icon: Coffee, tone: 'bg-teal-50 text-teal-700 border-teal-200/70' },
  'Household': { icon: HomeIcon, tone: 'bg-indigo-50 text-indigo-700 border-indigo-200/70' },
  'Personal Care': { icon: HeartPulse, tone: 'bg-purple-50 text-purple-700 border-purple-200/70' },
};

export const HomePage: React.FC<HomePageProps> = ({
  products,
  supermarkets,
  lastUpdated,
  onSearch,
  onSelectProduct,
  onNavigate,
  onAddToList,
  isInList,
}) => {
  const [inputQuery, setInputQuery] = useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputQuery.trim()) {
      onSearch(inputQuery.trim());
    }
  };

  const multiOffers = useMemo(
    () =>
      products
        .filter(p => (p.SupermarketCount ?? new Set(p.Offers.map(o => o.SupermarketSlug)).size) >= 2)
        .sort((a, b) => b.PriceDifference - a.PriceDifference),
    [products]
  );

  const confirmedOffersCount = useMemo(
    () => products.filter(p => getBestConfirmedDiscount(p) !== null).length,
    [products]
  );

  const priceDropsCount = useMemo(
    () => products.filter(p => getBestPriceDrop(p) !== null).length,
    [products]
  );

  const recentProducts = useMemo(() => products.slice(0, 8), [products]);

  const categoryCounts = useMemo(
    () =>
      STANDARD_CATEGORIES.map(cat => ({
        name: cat,
        count: products.filter(p => p.Category === cat).length,
      })),
    [products]
  );

  const activeStoresCount = supermarkets.filter(s => s.IntegrationStatus === 'active').length;

  return (
    <div className="space-y-10 pb-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 text-white p-6 sm:p-12 shadow-xl">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.22),transparent_55%)]" />
        <div className="relative max-w-3xl mx-auto text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-semibold uppercase tracking-wider backdrop-blur">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Verified Sri Lankan Supermarket Prices</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Compare Real Grocery Prices Across{' '}
            <span className="text-emerald-400">Sri Lanka</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto">
            Side-by-side verified shelf prices from Cargills Food City, Arpico Supercentre, Keells Super, Glomark, and SPAR — with real observation timestamps and zero fabricated prices.
          </p>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="relative max-w-2xl mx-auto pt-1">
            <div className="relative flex items-center">
              <input
                type="text"
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                placeholder="Search verified products (e.g. Anchor, Basmati, Dilmah, Munchee, Soap)..."
                className="w-full pl-12 pr-28 py-4 rounded-2xl bg-white text-slate-900 placeholder-slate-400 font-medium text-sm sm:text-base shadow-2xl focus:outline-none focus:ring-4 focus:ring-emerald-400/40"
              />
              <Search className="w-5 h-5 text-slate-400 absolute left-4 pointer-events-none" />
              <button
                type="submit"
                className="absolute right-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition shadow-sm"
              >
                Search
              </button>
            </div>
          </form>

          {/* Quick Search Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="text-xs text-slate-400">Popular:</span>
            {['Milk', 'Rice', 'Tea', 'Biscuit', 'Chicken', 'Soap'].map(tag => (
              <button
                key={tag}
                onClick={() => onSearch(tag)}
                className="text-xs bg-white/10 hover:bg-white/20 text-slate-100 px-3 py-1 rounded-full border border-white/15 transition"
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Market Highlights Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 text-left">
            <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5 backdrop-blur-sm">
              <span className="text-[11px] text-emerald-200 block">Verified Products</span>
              <span className="font-display text-xl font-extrabold tabular-nums">{products.length.toLocaleString()}</span>
            </div>
            <button
              onClick={() => onNavigate('compare')}
              className="text-left rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 p-3.5 backdrop-blur-sm transition"
            >
              <span className="text-[11px] text-emerald-200 block">Cross-Store Matches</span>
              <span className="font-display text-xl font-extrabold tabular-nums">{multiOffers.length}</span>
            </button>
            <button
              onClick={() => onNavigate('offers')}
              className="text-left rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 p-3.5 backdrop-blur-sm transition"
            >
              <span className="text-[11px] text-amber-200 block">Confirmed Offers</span>
              <span className="font-display text-xl font-extrabold tabular-nums">{confirmedOffersCount}</span>
            </button>
            <button
              onClick={() => onNavigate('drops')}
              className="text-left rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 p-3.5 backdrop-blur-sm transition"
            >
              <span className="text-[11px] text-emerald-200 block">Active Feeds</span>
              <span className="font-display text-xl font-extrabold tabular-nums">
                {activeStoresCount} / {supermarkets.length || 3}
              </span>
            </button>
          </div>

          {lastUpdated && (
            <p className="text-[11px] text-slate-400">
              Latest verified shelf observation: <strong className="text-slate-200">{formatObservedDate(lastUpdated)}</strong>
            </p>
          )}
        </div>
      </section>

      {/* Quick Feature Highlights (Offers & Price Drops) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={() => onNavigate('offers')}
          className="text-left bg-white rounded-2xl border border-slate-200/90 hover:border-amber-300 hover:shadow-md p-5 transition flex items-center justify-between gap-4 group"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
              <Tag className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display font-bold text-slate-900 group-hover:text-amber-700 transition">
                Today&apos;s Verified Offers
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {confirmedOffersCount > 0
                  ? `${confirmedOffersCount} products with source-confirmed original & discounted prices`
                  : 'View confirmed store markdowns when reported by supermarkets'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-amber-600 shrink-0" />
        </button>

        <button
          onClick={() => onNavigate('drops')}
          className="text-left bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 hover:shadow-md p-5 transition flex items-center justify-between gap-4 group"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display font-bold text-slate-900 group-hover:text-emerald-700 transition">
                Historical Price Drops
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {priceDropsCount > 0
                  ? `${priceDropsCount} products reduced compared to their previous recorded observation`
                  : 'Tracks real price reductions across historical collector observations'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 shrink-0" />
        </button>
      </section>

      {/* Browse by Category */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <LayoutGrid className="w-5 h-5 text-emerald-600" />
              <h2 className="font-display text-xl font-bold text-slate-900">Browse by Category</h2>
            </div>
            <p className="text-xs text-slate-500">
              12 standardized Sri Lankan grocery categories with accurate product counts.
            </p>
          </div>
          <button
            onClick={() => onNavigate('search', { category: 'all', query: '' })}
            className="text-xs sm:text-sm font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
          >
            <span>Explore Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {categoryCounts.map(cat => {
            const meta = CATEGORY_META[cat.name] || { icon: ShoppingBasket, tone: 'bg-slate-50 text-slate-700 border-slate-200' };
            const Icon = meta.icon;
            return (
              <button
                key={cat.name}
                onClick={() => onNavigate('search', { category: cat.name, query: '' })}
                className="text-left p-3.5 rounded-2xl bg-white border border-slate-200/90 hover:border-emerald-400 hover:shadow-md transition group flex flex-col justify-between gap-2.5"
              >
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${meta.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-display font-bold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700 transition line-clamp-1">
                    {cat.name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {cat.count} {cat.count === 1 ? 'item' : 'items'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Cross-Store Multi-Offer Comparisons */}
      {multiOffers.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">Top Cross-Store Savings</h2>
              </div>
              <p className="text-xs text-slate-500">
                Identical products &amp; pack sizes verified across multiple supermarkets.
              </p>
            </div>
            <button
              onClick={() => onNavigate('compare')}
              className="text-xs sm:text-sm font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
            >
              <span>Compare All ({multiOffers.length})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {multiOffers.slice(0, 4).map(product => (
              <ProductCard
                key={product.Id}
                product={product}
                onSelect={onSelectProduct}
                onAddToList={onAddToList}
                inList={isInList(product.Id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Verified Shelf Prices */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-600" />
              <h2 className="font-display text-xl font-bold text-slate-900">Verified Shelf Prices</h2>
            </div>
            <p className="text-xs text-slate-500">
              Showing {products.length} genuinely verified items collected directly from supermarket platforms.
            </p>
          </div>
          <button
            onClick={() => onNavigate('search', { category: 'all', query: '' })}
            className="text-xs sm:text-sm font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
          >
            <span>Browse All</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {products.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recentProducts.map(product => (
              <ProductCard
                key={product.Id}
                product={product}
                onSelect={onSelectProduct}
                onAddToList={onAddToList}
                inList={isInList(product.Id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Supermarket Source Verification Strip */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-emerald-600" />
              <span>Supermarket Source Verification Status</span>
            </h3>
            <p className="text-xs text-slate-500">
              Only authorized and permitted access methods are used. Any blocked or degraded source is disclosed transparently.
            </p>
          </div>
          <button
            onClick={() => onNavigate('status')}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
          >
            <span>View Full Audit Logs</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {supermarkets.map(s => (
              <div key={s.Slug} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display font-bold text-slate-900 text-sm">{s.Name}</span>
                  <StatusBadge status={s.IntegrationStatus} />
                </div>
                <p className="mt-2 text-xs text-slate-600 line-clamp-2">
                  {s.StatusReason || 'Integration monitored.'}
                </p>
              </div>
            ))}
          </div>
      </section>
    </div>
  );
};
