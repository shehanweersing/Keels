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
      {/* 1. Editorial Hero — Forest #103B2B + Emerald Radial Light + Wooden Tabletop + Transparent Basket Cutout */}
      <section className="relative w-full min-h-[100svh] md:h-[100svh] md:min-h-[680px] md:max-h-[960px] bg-[#103B2B] text-[#F6F3E8] overflow-hidden flex flex-col justify-between pt-20 md:pt-24">
        {/* Layer 1: Soft Emerald Radial Light & Subtle Grain */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(24, 92, 61, 0.92) 0%, rgba(16, 59, 43, 0.45) 45%, rgba(16, 59, 43, 0) 75%)',
          }}
        />
        <div aria-hidden="true" className="hero-grain pointer-events-none absolute inset-0 opacity-60" />

        {/* Layer 2: Wooden Tabletop across bottom ~22% on Desktop (and bottom band on Mobile) */}
        <div
          aria-hidden="true"
          className="hero-tabletop pointer-events-none absolute inset-x-0 bottom-0 h-[34%] md:h-[22%] z-0"
        />

        {/* Desktop & Tablet Composition (md+) */}
        <div className="relative z-10 flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-10 hidden md:flex flex-col justify-between pb-7 lg:pb-9">
          {/* Upper Half: Centered Eyebrow & Giant Selectable H1 */}
          <div className="text-center pt-2 lg:pt-4 hero-headline-enter select-text relative z-10">
            <p className="text-xs lg:text-[13px] font-semibold uppercase tracking-[0.26em] text-[#F6F3E8]/75 mb-2">
              Sri Lanka&apos;s Smarter Way To Shop
            </p>
            <h1 className="font-display font-black uppercase text-[#F6F3E8] tracking-[-0.015em] leading-[0.86] text-[clamp(4.75rem,11.2vw,9.75rem)] drop-shadow-[0_6px_24px_rgba(0,0,0,0.28)]">
              <span className="block">Shop Smart.</span>
              <span className="block">Save More.</span>
            </h1>
          </div>

          {/* Lower Half: Basket Centered + 2 Small Labels + Lower-Left Copy + Lower-Right CTAs */}
          <div className="relative flex-1 flex items-end justify-between gap-6 mt-[-5.5rem] lg:mt-[-7.5rem]">
            {/* Lower-Left Description */}
            <div className="relative z-30 max-w-[290px] lg:max-w-[330px] pb-1">
              <p className="text-sm lg:text-[15px] font-medium text-[#F6F3E8]/90 leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">
                Compare supermarket prices, discover better deals, and make every rupee count.
              </p>
            </div>

            {/* Center: Transparent Basket Cutout + Contact Shadow + 2 Optional Labels */}
            <div className="relative z-20 flex flex-col items-center justify-end mx-auto pointer-events-none hero-basket-enter">
              {/* Left Floating Label */}
              <div className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0C2D21]/80 backdrop-blur-sm border border-[#F6F3E8]/20 text-xs font-semibold text-[#F6F3E8] shadow-lg absolute -left-36 bottom-[46%]">
                <span className="w-2 h-2 rounded-full bg-[#EBC34B]" />
                <span>Compare Supermarket Prices</span>
              </div>

              {/* Right Floating Label */}
              <div className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0C2D21]/80 backdrop-blur-sm border border-[#F6F3E8]/20 text-xs font-semibold text-[#F6F3E8] shadow-lg absolute -right-32 bottom-[30%]">
                <span className="w-2 h-2 rounded-full bg-[#EBC34B]" />
                <span>Make Every Rupee Count</span>
              </div>

              {/* Natural Contact Shadow on Tabletop */}
              <div
                aria-hidden="true"
                className="absolute -bottom-2 w-[78%] h-8 rounded-[100%] bg-black/70 blur-lg"
              />

              <picture className="relative z-10 block">
                <source media="(min-width: 768px)" srcSet="/images/hero-basket-desktop.webp" type="image/webp" />
                <img
                  src="/images/hero-basket-mobile.webp"
                  alt="Woven Sri Lankan grocery basket filled with rice, coconut, red onions, green chillies, tomatoes, carrots, leafy greens, and red dhal"
                  width={796}
                  height={830}
                  fetchPriority="high"
                  decoding="async"
                  className="w-[330px] lg:w-[410px] xl:w-[450px] h-auto object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)]"
                />
              </picture>
            </div>

            {/* Lower-Right Primary & Secondary CTAs */}
            <div className="relative z-30 flex flex-col items-end gap-2.5 shrink-0 pb-1">
              <button
                type="button"
                onClick={() => onNavigate('compare')}
                className="min-h-[48px] px-6 lg:px-7 rounded-full bg-[#EBC34B] hover:bg-[#dfb537] text-[#17201C] font-bold text-sm lg:text-[15px] shadow-[0_10px_24px_rgba(0,0,0,0.35)] transition inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6F3E8]"
              >
                <span>Start Comparing Prices</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('search', { category: 'all', query: '' })}
                className="min-h-[44px] px-5 rounded-full bg-[#0C2D21]/75 hover:bg-[#185C3D] text-[#F6F3E8] border border-[#F6F3E8]/25 font-semibold text-xs lg:text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
              >
                Explore Today&apos;s Prices
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Recomposed Hero (< md) — Primary CTA visible above fold on 390x844 */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-between px-4 pb-6 pt-1 md:hidden text-center">
          <div className="hero-headline-enter">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F6F3E8]/75 mb-1.5">
              Sri Lanka&apos;s Smarter Way To Shop
            </p>
            <h1 className="font-display font-black uppercase text-[#F6F3E8] tracking-[-0.015em] leading-[0.88] text-[56px] sm:text-[68px]">
              <span className="block">Shop Smart.</span>
              <span className="block">Save More.</span>
            </h1>
          </div>

          {/* Basket slightly overlapping bottom of SAVE MORE. */}
          <div className="relative -mt-6 mb-2 flex justify-center hero-basket-enter">
            <div
              aria-hidden="true"
              className="absolute -bottom-1.5 w-[75%] h-6 rounded-[100%] bg-black/65 blur-md"
            />
            <img
              src="/images/hero-basket-mobile.webp"
              alt="Woven Sri Lankan grocery basket filled with rice, coconut, red onions, green chillies, tomatoes, carrots, leafy greens, and red dhal"
              width={560}
              height={584}
              fetchPriority="high"
              decoding="async"
              className="relative z-10 w-[240px] sm:w-[270px] h-auto object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.45)]"
            />
          </div>

          <div className="w-full max-w-sm space-y-3 relative z-20">
            <p className="text-[13px] font-medium text-[#F6F3E8]/90 leading-snug">
              Compare supermarket prices, discover better deals, and make every rupee count.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('compare')}
              className="w-full min-h-[48px] px-6 rounded-full bg-[#EBC34B] hover:bg-[#dfb537] text-[#17201C] font-bold text-sm shadow-lg transition inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6F3E8]"
            >
              <span>Start Comparing Prices</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('search', { category: 'all', query: '' })}
              className="w-full min-h-[44px] px-5 rounded-full bg-[#0C2D21]/80 hover:bg-[#185C3D] text-[#F6F3E8] border border-[#F6F3E8]/25 font-semibold text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
            >
              Explore Today&apos;s Prices
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">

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
      <section id="about" className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-10 shadow-sm">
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
      <section id="supermarkets" className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm">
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
    </div>
  );
};
