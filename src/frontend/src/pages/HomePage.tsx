import React, { useEffect, useMemo, useRef } from 'react';
import { STANDARD_CATEGORIES, type VerifiedProduct, type Supermarket } from '../types';
import { EmptyState } from '../components/EmptyState';
import {
  formatPrice,
  formatObservedDate,
  isStaleObservation,
  getBestConfirmedDiscount,
  getBestPriceDrop,
  getPrimaryImage,
  getDisplayBrand,
} from '../lib/formatters';
import type { HomepageHighlights } from '../lib/supabase';
import {
  ArrowRight,
  ShoppingBag,
  Plus,
  Check,
  Clock,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

interface HomePageProps {
  products: VerifiedProduct[];
  highlights?: HomepageHighlights | null;
  highlightsLoading?: boolean;
  highlightsError?: string | null;
  onRetryHighlights?: () => void;
  supermarkets: Supermarket[];
  supermarketsLoading?: boolean;
  supermarketsError?: string | null;
  onRetrySupermarkets?: () => void;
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
  'Fruits': '/images/categories/fruits.webp',
  'Vegetables': '/images/categories/vegetables.webp',
  'Meat': '/images/categories/meat.webp',
  'Seafood': '/images/categories/seafood.webp',
  'Dairy & Eggs': '/images/categories/dairy-eggs.webp',
  'Bakery': '/images/categories/bakery.webp',
  'Frozen Food': '/images/categories/frozen-food.webp',
  'Snacks & Confectionery': '/images/categories/snacks.webp',
  'Grocery': '/images/categories/grocery.webp',
  'Beverages': '/images/categories/beverages.webp',
};

// Asymmetrical editorial grid spans on lg+ (12-column editorial mosaic)
const CATEGORY_SPAN_CLASSES: Record<string, string> = {
  'Vegetables': 'col-span-2 lg:col-span-5 lg:row-span-2 min-h-[220px] lg:min-h-[360px]',
  'Grocery': 'col-span-2 lg:col-span-4 min-h-[170px]',
  'Fruits': 'col-span-1 lg:col-span-3 min-h-[170px]',
  'Dairy & Eggs': 'col-span-1 lg:col-span-4 min-h-[170px]',
  'Beverages': 'col-span-2 lg:col-span-3 min-h-[170px]',
  'Snacks & Confectionery': 'col-span-1 lg:col-span-3 min-h-[160px]',
  'Meat': 'col-span-1 lg:col-span-3 min-h-[160px]',
  'Seafood': 'col-span-1 lg:col-span-3 min-h-[160px]',
  'Bakery': 'col-span-1 lg:col-span-3 min-h-[160px]',
  'Frozen Food': 'col-span-1 lg:col-span-4 min-h-[160px]',
  'Household': 'col-span-1 lg:col-span-4 min-h-[160px]',
  'Personal Care': 'col-span-2 lg:col-span-4 min-h-[160px]',
};

const ComparisonSkeleton: React.FC = () => (
  <div className="space-y-4">
    {[1, 2, 3].map(i => (
      <div key={i} className="border-t border-[#103B2B]/15 pt-6 pb-4 animate-pulse">
        <div className="h-4 bg-[#103B2B]/10 rounded w-1/3 mb-3" />
        <div className="h-6 bg-[#103B2B]/15 rounded w-2/3 mb-4" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="h-16 bg-[#103B2B]/10 rounded-xl" />
          <div className="h-16 bg-[#103B2B]/10 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

export const HomePage: React.FC<HomePageProps> = ({
  products,
  highlights,
  highlightsLoading = false,
  highlightsError = null,
  onRetryHighlights,
  supermarkets,
  supermarketsLoading = false,
  supermarketsError = null,
  onRetrySupermarkets,
  lastUpdated,
  isLoading = false,
  onSelectProduct,
  onNavigate,
  onAddToList,
  isInList,
}) => {
  const basketParallaxRef = useRef<HTMLDivElement>(null);
  const dataLoading = highlights ? false : (highlightsLoading || isLoading);

  // Subtle desktop-only parallax on the hero basket (respects prefers-reduced-motion)
  useEffect(() => {
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqDesktop = window.matchMedia('(min-width: 1024px)');
    if (mqMotion.matches || !mqDesktop.matches) return;

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const el = basketParallaxRef.current;
        if (!el) return;
        const y = Math.min(window.scrollY, 500);
        el.style.transform = `translate3d(0, ${(y * 0.06).toFixed(1)}px, 0)`;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // Verified multi-store comparisons (2+ distinct supermarkets, same product/brand/size)
  const multiOffers = useMemo(() => {
    const source = highlights?.multiStoreProducts?.length ? highlights.multiStoreProducts : products;
    return source
      .filter(p => {
        const availableOffers = p.Offers.filter(o => o.CurrentPrice > 0);
        const stores = new Set(availableOffers.map(o => o.SupermarketSlug));
        return stores.size >= 2;
      })
      .sort((a, b) => b.PriceDifference - a.PriceDifference);
  }, [highlights, products]);

  // Real savings & discovery: confirmed discounts + verified price drops
  const confirmedOffers = useMemo(() => {
    const source = highlights?.discountedProducts?.length ? highlights.discountedProducts : products;
    return source
      .map(p => ({ product: p, discount: getBestConfirmedDiscount(p) }))
      .filter((x): x is { product: VerifiedProduct; discount: NonNullable<ReturnType<typeof getBestConfirmedDiscount>> } => x.discount !== null)
      .sort((a, b) => b.discount.discountPercent - a.discount.discountPercent);
  }, [highlights, products]);

  const priceDrops = useMemo(() => {
    return products
      .map(p => getBestPriceDrop(p))
      .filter((d): d is NonNullable<ReturnType<typeof getBestPriceDrop>> => d !== null)
      .sort((a, b) => b.dropPercent - a.dropPercent);
  }, [products]);

  const categoryTiles = useMemo(() => {
    return STANDARD_CATEGORIES.map(cat => {
      const catProducts = products.filter(p => p.Category === cat);
      const count = highlights?.categoryCounts?.[cat] ?? catProducts.length;
      const staticImg = CATEGORY_IMAGES[cat];
      let dynamicImg: string | null = null;
      if (!staticImg) {
        dynamicImg = highlights?.categorySamples?.[cat] ?? null;
        if (!dynamicImg && catProducts.length > 0) {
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
      }
      return {
        name: cat,
        count,
        imageUrl: staticImg ?? dynamicImg,
        isPackshot: !staticImg && Boolean(dynamicImg),
        spanClass: CATEGORY_SPAN_CLASSES[cat] || 'col-span-1 lg:col-span-3 min-h-[160px]',
      };
    });
  }, [highlights, products]);

  const activeSupermarkets = supermarkets.filter(s => s.IntegrationStatus === 'active');
  const hasEnoughSavings = confirmedOffers.length >= 2 || priceDrops.length >= 2;

  return (
    <div className="w-full">
      {/* 1. Editorial Hero — Forest #103B2B + Emerald Radial Light + Wooden Tabletop + Transparent Basket Cutout */}
      <section className="relative w-full min-h-[100svh] md:min-h-[580px] lg:h-[100svh] lg:min-h-[680px] lg:max-h-[960px] bg-[#103B2B] text-[#F6F3E8] overflow-hidden flex flex-col justify-between pt-20 md:pt-24">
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

        {/* Layer 2: Wooden Tabletop across bottom ~22% on Desktop (and bottom ~38% on Mobile) */}
        <div
          aria-hidden="true"
          className="hero-tabletop pointer-events-none absolute inset-x-0 bottom-0 h-[38%] md:h-[22%] z-0"
        />

        {/* Desktop & Tablet Composition (md+) */}
        <div className="relative z-10 flex-1 max-w-[1380px] w-full mx-auto px-6 lg:px-10 hidden md:flex flex-col justify-between pb-7 lg:pb-9">
          {/* Upper Half: Centered Eyebrow & Giant Selectable H1 */}
          <div className="text-center pt-1 lg:pt-3 hero-headline-enter select-text relative z-10">
            <p className="text-xs lg:text-[13px] font-semibold uppercase tracking-[0.26em] text-[#F6F3E8]/75 mb-2">
              Sri Lanka&apos;s Smarter Way To Shop
            </p>
            <h1 className="font-display font-black uppercase text-[#F6F3E8] tracking-[-0.015em] leading-[0.85] text-[clamp(5.2rem,11.8vw,10.25rem)] drop-shadow-[0_6px_24px_rgba(0,0,0,0.28)]">
              <span className="block">Shop Smart.</span>
              <span className="block">Save More.</span>
            </h1>
          </div>

          {/* Lower Half: Basket Centered + 2 Small Labels + Lower-Left Copy + Lower-Right CTAs */}
          <div className="relative flex-1 flex items-end justify-between gap-4 lg:gap-6 mt-[-3rem] lg:mt-[-8.5rem]">
            {/* Lower-Left Description */}
            <div className="relative z-30 max-w-[200px] lg:max-w-[320px] pb-1 shrink-0">
              <p className="text-xs lg:text-[15px] font-medium text-[#F6F3E8]/90 leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">
                Compare supermarket prices, discover better deals, and make every rupee count.
              </p>
            </div>

            {/* Center: Transparent Basket Cutout + Contact Shadow + 2 Optional Labels */}
            <div
              ref={basketParallaxRef}
              className="relative z-20 flex flex-col items-center justify-end mx-auto pointer-events-none hero-basket-enter shrink-0 will-change-transform"
            >
              {/* Left Floating Label */}
              <div className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0C2D21]/85 backdrop-blur-sm border border-[#F6F3E8]/20 text-xs font-semibold text-[#F6F3E8] shadow-lg whitespace-nowrap absolute -left-52 xl:-left-56 bottom-[46%] z-30">
                <span className="w-2 h-2 rounded-full bg-[#EBC34B] shrink-0" />
                <span>Compare Supermarket Prices</span>
              </div>

              {/* Right Floating Label */}
              <div className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0C2D21]/85 backdrop-blur-sm border border-[#F6F3E8]/20 text-xs font-semibold text-[#F6F3E8] shadow-lg whitespace-nowrap absolute -right-44 xl:-right-48 bottom-[32%] z-30">
                <span className="w-2 h-2 rounded-full bg-[#EBC34B] shrink-0" />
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
                  className="w-[290px] lg:w-[420px] xl:w-[465px] h-auto object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)]"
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

        {/* Mobile Recomposed Hero (< md) */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 pb-6 pt-1 md:hidden text-center">
          <div className="hero-headline-enter relative z-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F6F3E8]/75 mb-1.5">
              Sri Lanka&apos;s Smarter Way To Shop
            </p>
            <h1 className="font-display font-black uppercase text-[#F6F3E8] tracking-[-0.015em] leading-[0.87] text-[62px] sm:text-[72px]">
              <span className="block">Shop Smart.</span>
              <span className="block">Save More.</span>
            </h1>
          </div>

          <div className="relative z-20 -mt-5 mb-3 flex justify-center hero-basket-enter">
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
              className="relative z-10 w-[245px] sm:w-[275px] h-auto object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.45)]"
            />
          </div>

          <div className="w-full max-w-[340px] space-y-2.5 relative z-30">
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

      {/* 2. Section (Ivory #F6F3E8): Your Favourite Supermarkets. One Place. */}
      <section id="supermarkets" className="bg-[#F6F3E8] text-[#17201C] py-16 sm:py-24 border-b border-[#103B2B]/10">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#185C3D]">
                Independent Coverage
              </p>
              <h2 className="font-display font-black uppercase text-4xl sm:text-5xl lg:text-6xl leading-[0.92] tracking-tight text-[#103B2B]">
                Your Favourite Supermarkets. One Place.
              </h2>
              <p className="text-sm sm:text-base text-[#17201C]/75 leading-relaxed max-w-md">
                We collect publicly listed shelf prices across Sri Lanka&apos;s major grocery chains so you can check prices before heading to the store.
              </p>
              <p className="text-xs text-[#17201C]/60 leading-relaxed max-w-md">
                PriceWise LK is independent — supermarket names are shown for identification only, and no partnership or endorsement is implied.
              </p>
              {lastUpdated && (
                <div className="pt-2 inline-flex items-center gap-2 text-xs font-semibold text-[#103B2B]">
                  <Clock className="w-4 h-4 text-[#185C3D]" />
                  <span>Latest observation: {formatObservedDate(lastUpdated)}</span>
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              {supermarketsError && supermarkets.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white border border-[#103B2B]/15 space-y-3">
                  <p className="text-sm font-semibold text-[#17201C]">Could not load supermarket feeds.</p>
                  <p className="text-xs text-[#17201C]/65">{supermarketsError}</p>
                  {onRetrySupermarkets && (
                    <button
                      type="button"
                      onClick={onRetrySupermarkets}
                      className="min-h-[44px] px-4 rounded-full bg-[#103B2B] text-[#F6F3E8] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              ) : supermarketsLoading && supermarkets.length === 0 ? (
                <div className="divide-y divide-[#103B2B]/15 border-y border-[#103B2B]/15">
                  {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="py-5 flex items-center justify-between animate-pulse">
                      <div className="h-7 bg-[#103B2B]/10 rounded w-48" />
                      <div className="h-6 bg-[#103B2B]/10 rounded-full w-20" />
                    </div>
                  ))}
                </div>
              ) : supermarkets.length === 0 ? (
                <p className="text-sm text-[#17201C]/60 py-6 border-t border-[#103B2B]/15">
                  No supermarkets configured yet.
                </p>
              ) : (
                <div className="divide-y divide-[#103B2B]/15 border-y border-[#103B2B]/15">
                  {supermarkets.map((s, idx) => {
                    const isActive = s.IntegrationStatus === 'active';
                    return (
                      <div
                        key={s.Slug}
                        className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6"
                      >
                        <div className="flex items-baseline gap-4">
                          <span className="font-display font-extrabold text-xl text-[#103B2B]/35 tabular-nums">
                            0{idx + 1}
                          </span>
                          <span className="font-display font-black uppercase text-2xl sm:text-3xl tracking-tight text-[#17201C]">
                            {s.Name}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 pl-9 sm:pl-0">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                              isActive
                                ? 'bg-[#103B2B] text-[#F6F3E8]'
                                : 'bg-[#EBC34B]/30 text-[#17201C]'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isActive ? 'bg-[#EBC34B]' : 'bg-[#17201C]'
                              }`}
                            />
                            <span className="capitalize">{s.IntegrationStatus}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onNavigate('status')}
                            className="text-xs font-semibold text-[#185C3D] hover:text-[#103B2B] underline underline-offset-4 min-h-[44px] inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B] rounded px-1"
                          >
                            Feed audit
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {supermarkets.length > 0 && (
                <p className="mt-4 text-xs text-[#17201C]/65">
                  {activeSupermarkets.length} of {supermarkets.length} supermarket feeds currently active.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Section (Forest #103B2B): What Are You Shopping For Today? */}
      <section id="categories" className="bg-[#103B2B] text-[#F6F3E8] py-16 sm:py-24">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-10 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#EBC34B]">
                Browse by Aisle
              </p>
              <h2 className="font-display font-black uppercase text-4xl sm:text-5xl lg:text-6xl leading-[0.92] tracking-tight text-[#F6F3E8] mt-2">
                What Are You Shopping For Today?
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('search', { category: 'all', query: '' })}
              className="min-h-[44px] px-5 rounded-full border border-[#F6F3E8]/25 hover:bg-[#185C3D] text-[#F6F3E8] text-sm font-semibold inline-flex items-center gap-2 self-start md:self-auto transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]"
            >
              <span>View All Categories</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Asymmetrical Photographic Category Mosaic */}
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-3.5 sm:gap-4">
            {categoryTiles.map(cat => (
              <button
                key={cat.name}
                type="button"
                onClick={() => onNavigate('search', { category: cat.name, query: '' })}
                className={`${cat.spanClass} relative group overflow-hidden rounded-2xl bg-[#185C3D]/50 border border-[#F6F3E8]/10 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EBC34B]`}
              >
                {cat.imageUrl ? (
                  <img
                    src={cat.imageUrl}
                    alt={cat.name}
                    width={480}
                    height={360}
                    loading="lazy"
                    decoding="async"
                    className={`absolute inset-0 w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                      cat.isPackshot ? 'object-contain bg-[#F6F3E8] p-4' : 'object-cover'
                    }`}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#185C3D]/60">
                    <ShoppingBag className="w-8 h-8 text-[#F6F3E8]/30" />
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#081E16]/90 via-[#081E16]/30 to-transparent"
                />
                <div className="relative z-10 h-full p-4 sm:p-5 flex flex-col justify-end">
                  <span className="font-display font-black uppercase text-xl sm:text-2xl tracking-tight text-[#F6F3E8] group-hover:text-[#EBC34B] transition-colors">
                    {cat.name}
                  </span>
                  {cat.count > 0 && (
                    <span className="text-xs font-medium text-[#F6F3E8]/80 tabular-nums mt-0.5">
                      {cat.count.toLocaleString()} {cat.count === 1 ? 'item' : 'items'}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Section (Ivory #F6F3E8): Same Product. Better Price. */}
      <section className="bg-[#F6F3E8] text-[#17201C] py-16 sm:py-24 border-b border-[#103B2B]/10">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#185C3D]">
                Verified Matches Only
              </p>
              <h2 className="font-display font-black uppercase text-4xl sm:text-5xl lg:text-6xl leading-[0.92] tracking-tight text-[#103B2B]">
                Same Product. Better Price.
              </h2>
              <p className="text-sm sm:text-base text-[#17201C]/75 leading-relaxed">
                We compare only identical brands, variants, pack sizes, and units across supermarkets. Uncertain matches are excluded.
              </p>
              <p className="text-xs text-[#17201C]/60 leading-relaxed">
                Observations older than 48 hours are marked clearly so you always know how fresh each shelf price is.
              </p>
              {multiOffers.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('compare')}
                  className="min-h-[48px] px-6 rounded-full bg-[#103B2B] hover:bg-[#185C3D] text-[#F6F3E8] font-bold text-sm inline-flex items-center gap-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B]"
                >
                  <span>Compare All {multiOffers.length} Matches</span>
                  <ArrowRight className="w-4 h-4 text-[#EBC34B]" />
                </button>
              )}
            </div>

            <div className="lg:col-span-8">
              {highlightsError && multiOffers.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white border border-[#103B2B]/15 space-y-3">
                  <p className="text-sm font-semibold text-[#17201C]">Could not load price comparisons.</p>
                  <p className="text-xs text-[#17201C]/65">{highlightsError}</p>
                  {onRetryHighlights && (
                    <button
                      type="button"
                      onClick={onRetryHighlights}
                      className="min-h-[44px] px-4 rounded-full bg-[#103B2B] text-[#F6F3E8] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              ) : dataLoading ? (
                <ComparisonSkeleton />
              ) : multiOffers.length === 0 ? (
                <EmptyState
                  title="Cross-Store Matches Are Being Indexed"
                  description="PriceWise LK only compares products when the exact same brand, variant, and pack size is verified across two or more supermarkets."
                />
              ) : (
                <div className="divide-y divide-[#103B2B]/15 border-y border-[#103B2B]/15">
                  {multiOffers.slice(0, 4).map(product => {
                    const inStockPrices = product.Offers.filter(
                      o => o.CurrentPrice > 0 && o.AvailabilityStatus !== 'out_of_stock'
                    ).map(o => o.CurrentPrice);
                    const minAvailable = inStockPrices.length > 0 ? Math.min(...inStockPrices) : null;
                    const lowestCount =
                      minAvailable !== null
                        ? product.Offers.filter(
                            o => o.CurrentPrice === minAvailable && o.AvailabilityStatus !== 'out_of_stock'
                          ).length
                        : 0;
                    const isTie = lowestCount >= 2;
                    const inList = isInList(product.Id);

                    return (
                      <article key={product.Id} className="py-7 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#185C3D]">
                              <span>{getDisplayBrand(product.Brand)}</span>
                              <span aria-hidden="true">•</span>
                              <span>
                                {product.Quantity > 0 ? `${product.Quantity} ${product.Unit}` : 'Pack size unspecified'}
                              </span>
                              <span aria-hidden="true">•</span>
                              <span>{product.Category}</span>
                            </div>
                            <h3 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight text-[#17201C]">
                              <button
                                type="button"
                                onClick={() => onSelectProduct(product)}
                                className="text-left hover:text-[#185C3D] transition focus:outline-none focus-visible:underline"
                              >
                                {product.CanonicalName}
                              </button>
                            </h3>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {product.PriceDifference > 0 && (
                              <span className="px-3 py-1.5 rounded-full bg-[#EBC34B] text-[#17201C] text-xs font-extrabold tabular-nums">
                                Save up to {formatPrice(product.PriceDifference)}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddToList(product.Id)}
                              aria-label={inList ? `${product.CanonicalName} is in your shopping list` : `Add ${product.CanonicalName} to shopping list`}
                              className={`min-h-[44px] min-w-[44px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B] ${
                                inList
                                  ? 'bg-[#103B2B] text-[#F6F3E8] border-[#103B2B]'
                                  : 'bg-white text-[#17201C] border-[#103B2B]/20 hover:border-[#103B2B]'
                              }`}
                            >
                              {inList ? <Check className="w-3.5 h-3.5 text-[#EBC34B]" /> : <Plus className="w-3.5 h-3.5" />}
                              <span>{inList ? 'In List' : 'Add'}</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {product.Offers.map(offer => {
                            const unavailable = offer.AvailabilityStatus === 'out_of_stock' || offer.CurrentPrice <= 0;
                            const isLowest = !unavailable && minAvailable !== null && offer.CurrentPrice === minAvailable;
                            const stale = isStaleObservation(offer.LastObservedAt, 48);

                            return (
                              <div
                                key={offer.StoreProductId}
                                className={`p-4 rounded-xl border transition ${
                                  isLowest
                                    ? 'bg-[#103B2B] text-[#F6F3E8] border-[#103B2B]'
                                    : 'bg-white text-[#17201C] border-[#103B2B]/15'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <span className="text-xs font-bold uppercase tracking-wide">
                                    {offer.SupermarketName}
                                  </span>
                                  {isLowest && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#EBC34B] text-[#17201C] text-[10px] font-extrabold uppercase">
                                      {isTie ? 'Tied lowest' : 'Lowest'}
                                    </span>
                                  )}
                                  {unavailable && (
                                    <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                                      Unavailable
                                    </span>
                                  )}
                                </div>

                                <div className="font-display font-black text-2xl tabular-nums">
                                  {unavailable ? 'Out of stock' : formatPrice(offer.CurrentPrice)}
                                </div>

                                <div
                                  className={`mt-2 flex items-center gap-1.5 text-[11px] ${
                                    isLowest ? 'text-[#F6F3E8]/75' : 'text-[#17201C]/60'
                                  }`}
                                >
                                  {stale ? (
                                    <>
                                      <AlertTriangle className="w-3 h-3 text-[#EBC34B] shrink-0" />
                                      <span>Older data ({formatObservedDate(offer.LastObservedAt)})</span>
                                    </>
                                  ) : (
                                    <>
                                      <Clock className="w-3 h-3 shrink-0" />
                                      <span>{formatObservedDate(offer.LastObservedAt)}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Section (Forest #103B2B): How It Works — 01 / 02 / 03 Editorial Numerals */}
      <section id="about" className="bg-[#103B2B] text-[#F6F3E8] py-16 sm:py-24">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-10 space-y-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#EBC34B]">
              How It Works
            </p>
            <h2 className="font-display font-black uppercase text-4xl sm:text-5xl lg:text-6xl leading-[0.92] tracking-tight mt-2">
              Three Steps Before You Check Out.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12 border-t border-[#F6F3E8]/15 pt-10">
            {[
              {
                num: '01',
                title: 'Find your everyday essentials.',
                desc: 'Browse 12 grocery aisles or search by product, brand, or pack size across Sri Lanka’s major supermarkets.',
              },
              {
                num: '02',
                title: 'Compare prices across supermarkets.',
                desc: 'See verified identical products side by side in Rs., complete with observation timestamps and freshness labels.',
              },
              {
                num: '03',
                title: 'Choose the best available price and save.',
                desc: 'Build your shopping list and head to the store knowing where your basket costs less.',
              },
            ].map(step => (
              <div key={step.num} className="space-y-4">
                <span className="block font-display font-black text-6xl sm:text-7xl leading-none text-[#EBC34B] tabular-nums">
                  {step.num}
                </span>
                <h3 className="font-display font-extrabold uppercase text-2xl sm:text-3xl leading-tight text-[#F6F3E8]">
                  {step.title}
                </h3>
                <p className="text-sm text-[#F6F3E8]/75 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Section (Ivory #F6F3E8): Savings & Discovery (Hidden if insufficient verified data) */}
      {!dataLoading && hasEnoughSavings && (
        <section className="bg-[#F6F3E8] text-[#17201C] py-16 sm:py-24 border-b border-[#103B2B]/10">
          <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-10 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#185C3D]">
                  Verified Shelf Reductions
                </p>
                <h2 className="font-display font-black uppercase text-4xl sm:text-5xl lg:text-6xl leading-[0.92] tracking-tight text-[#103B2B] mt-2">
                  Savings &amp; Discovery
                </h2>
                <p className="text-sm text-[#17201C]/75 mt-2 max-w-xl">
                  Only confirmed store discounts and observed historical price drops are listed here.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('offers')}
                  className="min-h-[44px] px-5 rounded-full bg-[#103B2B] text-[#F6F3E8] text-xs font-bold hover:bg-[#185C3D] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B]"
                >
                  Today&apos;s Offers ({confirmedOffers.length})
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('drops')}
                  className="min-h-[44px] px-5 rounded-full border border-[#103B2B]/25 text-[#17201C] text-xs font-bold hover:border-[#103B2B] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B]"
                >
                  Price Drops ({priceDrops.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {(priceDrops.length >= 2 ? priceDrops.slice(0, 3).map(d => ({
                id: `${d.product.Id}-${d.offer.StoreProductId}`,
                product: d.product,
                storeName: d.offer.SupermarketName,
                badge: `-${d.dropPercent}% drop`,
                current: d.currentPrice,
                previous: d.previousPrice,
                observedAt: d.currentObservedAt,
              })) : confirmedOffers.slice(0, 3).map(c => ({
                id: `${c.product.Id}-${c.discount.offer.StoreProductId}`,
                product: c.product,
                storeName: c.discount.offer.SupermarketName,
                badge: `-${c.discount.discountPercent}% off`,
                current: c.discount.offer.CurrentPrice,
                previous: c.discount.offer.OriginalPrice ?? 0,
                observedAt: c.discount.offer.LastObservedAt,
              }))).map(item => {
                const stale = isStaleObservation(item.observedAt, 48);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectProduct(item.product)}
                    className="text-left p-6 rounded-2xl bg-white border border-[#103B2B]/15 hover:border-[#103B2B] transition flex flex-col justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-[#185C3D]">
                          {item.storeName}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#EBC34B] text-[#17201C] text-xs font-extrabold tabular-nums">
                          {item.badge}
                        </span>
                      </div>
                      <h3 className="font-display font-extrabold text-xl sm:text-2xl leading-snug text-[#17201C] line-clamp-2">
                        {item.product.CanonicalName}
                      </h3>
                    </div>

                    <div className="pt-3 border-t border-[#103B2B]/10 flex items-baseline justify-between gap-3">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-display font-black text-2xl text-[#103B2B] tabular-nums">
                          {formatPrice(item.current)}
                        </span>
                        {item.previous > item.current && (
                          <span className="text-xs text-[#17201C]/45 line-through tabular-nums">
                            {formatPrice(item.previous)}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#17201C]/60">
                        {stale ? 'Older data' : formatObservedDate(item.observedAt)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 7. Section (Forest #103B2B): Every Rupee Counts. */}
      <section className="bg-[#103B2B] text-[#F6F3E8] py-16 sm:py-24">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="space-y-3 max-w-3xl">
            <h2 className="font-display font-black uppercase text-5xl sm:text-6xl lg:text-7xl leading-[0.88] tracking-tight text-[#F6F3E8]">
              Every Rupee Counts.
            </h2>
            <p className="text-base sm:text-xl text-[#F6F3E8]/85 font-medium">
              Smarter shopping starts with knowing the price.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('compare')}
            className="min-h-[52px] px-8 rounded-full bg-[#EBC34B] hover:bg-[#dfb537] text-[#17201C] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 shrink-0 shadow-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6F3E8]"
          >
            <span>Compare Prices Now</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
};
