import React, { useMemo, useState } from 'react';
import { STANDARD_CATEGORIES, type VerifiedProduct, type Supermarket } from '../types';
import { ProductCard } from '../components/ProductCard';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import {
  formatPrice,
  formatObservedDate,
  getBestPriceDrop,
  getPrimaryImage,
} from '../lib/formatters';
import {
  Search,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  Store,
  Scale,
  LayoutGrid,
  TrendingDown,
  ClipboardList,
  CheckCircle2,
  Clock,
  ShoppingBag,
} from 'lucide-react';

interface HomePageProps {
  products: VerifiedProduct[];
  supermarkets: Supermarket[];
  lastUpdated?: string | null;
  isLoading?: boolean;
  isHydratingFull?: boolean;
  onSearch: (query: string) => void;
  onSelectProduct: (product: VerifiedProduct) => void;
  onNavigate: (page: string, params?: any) => void;
  onAddToList: (productId: string) => void;
  isInList: (productId: string) => boolean;
}

const CATEGORY_IMAGES: Record<string, string> = {
  'Fruits': '/images/categories/fruits.jpg',
  'Vegetables': '/images/categories/vegetables.jpg',
  'Meat': '/images/categories/meat.jpg',
  'Seafood': '/images/categories/seafood.jpg',
  'Dairy & Eggs': '/images/categories/dairy-eggs.jpg',
  'Bakery': '/images/categories/bakery.jpg',
  'Frozen Food': '/images/categories/frozen-food.jpg',
  'Snacks & Confectionery': '/images/categories/snacks.jpg',
  'Grocery': '/images/categories/grocery.jpg',
  'Beverages': '/images/categories/beverages.jpg',
};

const SkeletonCard: React.FC = () => (
  <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden animate-pulse">
    <div className="h-44 bg-slate-100" />
    <div className="p-4 space-y-3">
      <div className="h-3 bg-slate-100 rounded w-1/3" />
      <div className="h-4 bg-slate-200 rounded w-5/6" />
      <div className="h-4 bg-slate-100 rounded w-2/3" />
      <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
        <div className="h-6 bg-slate-200 rounded w-24" />
        <div className="h-5 bg-slate-100 rounded w-16" />
      </div>
    </div>
  </div>
);

export const HomePage: React.FC<HomePageProps> = ({
  products,
  supermarkets,
  lastUpdated,
  isLoading = false,
  isHydratingFull = false,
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

  const priceDrops = useMemo(
    () =>
      products
        .map(p => getBestPriceDrop(p))
        .filter((d): d is NonNullable<ReturnType<typeof getBestPriceDrop>> => d !== null)
        .sort((a, b) => b.dropPercent - a.dropPercent),
    [products]
  );

  const recentProducts = useMemo(() => products.slice(0, 8), [products]);

  const categoryCounts = useMemo(
    () =>
      STANDARD_CATEGORIES.map(cat => {
        const catProducts = products.filter(p => p.Category === cat);
        const staticImg = CATEGORY_IMAGES[cat];
        let dynamicImg: string | null = null;
        if (!staticImg) {
          const preferredPattern =
            cat === 'Household'
              ? /detergent|washing powder|dishwash|harpic|sunlight|vim|cleaner/i
              : cat === 'Personal Care'
                ? /shampoo|body wash|dove|sunsilk|lotion|face wash|lifebuoy/i
                : null;
          const preferredProduct = preferredPattern
            ? catProducts.find(p => preferredPattern.test(p.CanonicalName) && Boolean(getPrimaryImage(p)))
            : undefined;
          dynamicImg = preferredProduct
            ? getPrimaryImage(preferredProduct)
            : (catProducts.map(p => getPrimaryImage(p)).find(Boolean) ?? null);
        }
        return {
          name: cat,
          count: catProducts.length,
          imageUrl: staticImg ?? dynamicImg,
          isPackshot: !staticImg && Boolean(dynamicImg),
        };
      }),
    [products]
  );

  const activeStoresCount = supermarkets.filter(s => s.IntegrationStatus === 'active').length;

  return (
    <div className="space-y-14 pb-12">
      {/* 1. Premium Editorial Split Hero — Renders Immediately (0ms blocking) */}
      <section className="relative overflow-hidden rounded-[28px] bg-[#12372A] text-white shadow-xl border border-[#1E4D3B]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 p-6 sm:p-10 lg:p-12">
          {/* Left Column: Sinhala & English Copy + Functional Search */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-[#FACC15] text-xs font-semibold tracking-wide">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Sri Lanka Supermarket Price Comparison</span>
            </div>

            <div className="space-y-3">
              <h1 className="font-sinhala text-3xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight leading-[1.2] text-white">
                එකම බඩු.{' '}
                <span className="text-[#FACC15]">හොඳම මිල හොයාගන්න.</span>
              </h1>
              <p className="text-base sm:text-lg text-emerald-100/90 max-w-xl leading-relaxed">
                Compare grocery prices across Sri Lanka&apos;s supermarkets before you shop.
              </p>
            </div>

            {/* Functional Search + Compare Prices CTA */}
            <div className="space-y-3 max-w-2xl">
              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    placeholder="Search products (e.g. Anchor, Basmati, Dilmah, Munchee)..."
                    aria-label="Search supermarket products"
                    className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-white text-slate-900 placeholder-slate-400 font-medium text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute left-4 top-4 pointer-events-none" />
                </div>
                <button
                  type="submit"
                  className="px-6 py-3.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#12372A] font-bold text-sm transition shadow-sm shrink-0"
                >
                  Search Prices
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('compare')}
                  className="px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold text-sm transition shrink-0 flex items-center justify-center gap-1.5"
                >
                  <Scale className="w-4 h-4 text-[#FACC15]" />
                  <span>Compare Prices</span>
                </button>
              </form>

              {/* Quick Search Chips */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-emerald-200/80">Popular:</span>
                {['Milk', 'Rice', 'Tea', 'Biscuit', 'Chicken', 'Soap'].map(tag => (
                  <button
                    key={tag}
                    onClick={() => onSearch(tag)}
                    className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-emerald-50 border border-white/10 transition"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Honest Observation Timestamp & Real Coverage Strip */}
            <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-emerald-100/80 border-t border-white/10">
              <span className="flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>
                  {supermarkets.length > 0
                    ? `${activeStoresCount} of ${supermarkets.length} supermarket feeds active`
                    : 'Cargills • Arpico • Keells • Glomark • SPAR'}
                </span>
              </span>
              {lastUpdated && (
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
                  <span>Last observed: {formatObservedDate(lastUpdated)}</span>
                </span>
              )}
              {isHydratingFull && (
                <span className="text-[#FACC15]/90">Syncing full catalog…</span>
              )}
            </div>
          </div>

          {/* Right Column: Authentic Sri Lankan Grocery Visual (Explicit Dimensions -> 0 CLS) */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-[#1B4938] shadow-2xl aspect-[4/3]">
              <img
                src="/images/hero-groceries.jpg"
                alt="Fresh Sri Lankan groceries including tropical fruits, leafy greens, milk, and rice"
                width={800}
                height={600}
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#12372A]/95 via-[#12372A]/60 to-transparent p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Verified Shelf Observations</span>
                  <span className="px-2.5 py-1 rounded-full bg-[#FACC15] text-[#12372A] font-bold tabular-nums">
                    {isLoading ? 'Loading…' : `${products.length.toLocaleString()} Products`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Product Category Navigation */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#163F30]">
              Organized Catalog
            </span>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
              <LayoutGrid className="w-5 h-5 text-[#163F30]" />
              <span>Browse by Category</span>
            </h2>
          </div>
          <button
            onClick={() => onNavigate('search', { category: 'all', query: '' })}
            className="text-sm font-semibold text-[#163F30] hover:underline flex items-center gap-1 shrink-0"
          >
            <span>All Categories</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
          {categoryCounts.map(cat => (
            <button
              key={cat.name}
              onClick={() => onNavigate('search', { category: cat.name, query: '' })}
              className="text-left rounded-2xl bg-white border border-slate-200/90 hover:border-[#163F30] hover:shadow-md transition group overflow-hidden flex flex-col"
            >
              <div className={`w-full aspect-[4/3] overflow-hidden border-b border-slate-100 flex items-center justify-center ${cat.isPackshot ? 'bg-white p-3' : 'bg-[#FAF9F6]'}`}>
                {cat.imageUrl ? (
                  <img
                    src={cat.imageUrl}
                    alt={cat.name}
                    width={320}
                    height={240}
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full group-hover:scale-105 transition-transform duration-300 ${
                      cat.isPackshot ? 'object-contain mix-blend-multiply' : 'object-cover'
                    }`}
                  />
                ) : (
                  <ShoppingBag className="w-7 h-7 text-slate-300" />
                )}
              </div>
              <div className="p-3.5">
                <div className="font-display font-bold text-xs sm:text-sm text-slate-900 group-hover:text-[#163F30] transition line-clamp-1">
                  {cat.name}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {isLoading ? '—' : `${cat.count} ${cat.count === 1 ? 'item' : 'items'}`}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Real Supermarket Comparison Highlights */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#163F30]">
              Side-by-Side Savings
            </span>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#163F30]" />
              <span>Supermarket Comparison Highlights</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified identical products and pack sizes compared across stores.
            </p>
          </div>
          <button
            onClick={() => onNavigate('compare')}
            className="text-sm font-semibold text-[#163F30] hover:underline flex items-center gap-1 shrink-0"
          >
            <span>Compare All ({multiOffers.length})</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map(i => <SkeletonCard key={i} />)}
          </div>
        ) : multiOffers.length === 0 ? (
          <EmptyState
            title="Cross-Store Matches Are Being Indexed"
            description="PriceWise LK only displays comparisons when the exact same brand, variant, and pack size is verified across two or more supermarkets."
          />
        ) : (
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
        )}
      </section>

      {/* 4. Featured Genuine Products & Recently Observed Prices */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#163F30]">
              Audited Catalog
            </span>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#163F30]" />
              <span>Recently Observed Shelf Prices</span>
            </h2>
          </div>
          <button
            onClick={() => onNavigate('search', { category: 'all', query: '' })}
            className="text-sm font-semibold text-[#163F30] hover:underline flex items-center gap-1 shrink-0"
          >
            <span>Browse Full Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <SkeletonCard key={i} />)}
          </div>
        ) : recentProducts.length === 0 ? (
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

      {/* 5. How PriceWise LK Works */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-10 shadow-sm">
        <div className="max-w-2xl mb-8">
          <span className="text-xs font-bold uppercase tracking-wider text-[#163F30]">
            Simple &amp; Transparent
          </span>
          <h2 className="font-display text-2xl font-extrabold text-slate-900 mt-1">
            How PriceWise LK Works
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Built for Sri Lankan shoppers who want clear facts before heading to the checkout counter.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              icon: Store,
              title: 'Collect Real Shelf Prices',
              desc: 'Our automated collectors record public prices, pack sizes, and timestamps directly from Cargills, Arpico, Keells, Glomark, and SPAR.',
            },
            {
              step: '02',
              icon: CheckCircle2,
              title: 'Verify Identical Matches',
              desc: 'We separate different brands and pack weights so a 400g pack is never falsely compared against a 1kg pack.',
            },
            {
              step: '03',
              icon: ClipboardList,
              title: 'Compare & Build Your List',
              desc: 'Check side-by-side store prices, track genuine historical price drops, and plan your weekly shopping list in LKR.',
            },
          ].map(item => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="p-5 rounded-2xl bg-[#FAF9F6] border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#12372A] text-[#FACC15] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-display text-2xl font-extrabold text-slate-200 tabular-nums">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-display font-bold text-base text-slate-900">{item.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Genuine Price Drops (Only from real historical observations) */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#163F30]">
              Historical Observations
            </span>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
              <TrendingDown className="w-5 h-5 text-[#163F30]" />
              <span>Verified Price Drops</span>
            </h2>
          </div>
          <button
            onClick={() => onNavigate('drops')}
            className="text-sm font-semibold text-[#163F30] hover:underline flex items-center gap-1 shrink-0"
          >
            <span>View Price Drops</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {!isLoading && priceDrops.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-sm text-slate-900">
                No Price Reductions Observed Yet
              </h3>
              <p className="text-xs text-slate-600 max-w-2xl">
                Price drops are calculated strictly from recorded historical observations in Supabase. As shelf prices change across scheduled runs, genuine reductions will appear here.
              </p>
            </div>
            <button
              onClick={() => onNavigate('offers')}
              className="px-4 py-2 rounded-xl bg-[#FAF9F6] hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800 shrink-0"
            >
              Check Today&apos;s Offers
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {priceDrops.slice(0, 3).map(drop => (
              <div
                key={`${drop.product.Id}-${drop.offer.StoreProductId}`}
                onClick={() => onSelectProduct(drop.product)}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-[#163F30] p-4 cursor-pointer transition shadow-2xs"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#163F30]">{drop.offer.SupermarketName}</span>
                  <span className="px-2 py-0.5 rounded bg-[#12372A] text-[#FACC15] font-bold tabular-nums">
                    -{drop.dropPercent}%
                  </span>
                </div>
                <h4 className="font-display font-bold text-sm text-slate-900 line-clamp-1">
                  {drop.product.CanonicalName}
                </h4>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-base font-extrabold text-slate-900 tabular-nums">
                    {formatPrice(drop.currentPrice)}
                  </span>
                  <span className="text-xs text-slate-400 line-through tabular-nums">
                    {formatPrice(drop.previousPrice)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 7. Brand / Story Section for Sri Lankan Shoppers */}
      <section className="rounded-3xl bg-[#12372A] text-white p-6 sm:p-10 border border-[#1E4D3B]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#FACC15]">
              Why PriceWise LK
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Built for Everyday Sri Lankan Households
            </h2>
            <p className="text-sm text-emerald-100/90 leading-relaxed max-w-2xl">
              Grocery prices vary significantly between supermarkets from week to week. PriceWise LK brings public shelf prices from Sri Lanka&apos;s major chains into one clear, independent comparison tool — with no delivery markups, no sponsored rankings, and no guessed numbers.
            </p>
          </div>
          <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
            <button
              onClick={() => onNavigate('list')}
              className="px-5 py-3 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#12372A] font-bold text-sm transition text-center"
            >
              Build a Shopping List
            </button>
            <button
              onClick={() => onNavigate('status')}
              className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold text-sm transition text-center"
            >
              View Data Audit Logs
            </button>
          </div>
        </div>
      </section>

      {/* 8. Supermarket Source Verification Status */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-[#163F30]" />
              <span>Supermarket Source Verification Status</span>
            </h3>
            <p className="text-xs text-slate-500">
              Only authorized and permitted public access methods are used.
            </p>
          </div>
          <button
            onClick={() => onNavigate('status')}
            className="text-xs font-semibold text-[#163F30] hover:underline flex items-center gap-1"
          >
            <span>View Full Audit Logs</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {supermarkets.map(s => (
            <div key={s.Slug} className="p-4 rounded-2xl bg-[#FAF9F6] border border-slate-200/80 flex flex-col justify-between">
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
