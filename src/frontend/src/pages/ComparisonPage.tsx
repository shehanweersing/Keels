import React, { useMemo, useState } from 'react';
import { STANDARD_CATEGORIES, type VerifiedProduct, type Supermarket } from '../types';
import { EmptyState } from '../components/EmptyState';
import {
  formatPrice,
  getDisplayBrand,
  getPrimaryImage,
} from '../lib/formatters';
import { Scale, ExternalLink, ArrowRight, ShoppingBag, Plus, Check, RefreshCw, AlertTriangle } from 'lucide-react';

interface ComparisonPageProps {
  products: VerifiedProduct[];
  supermarkets: Supermarket[];
  isLoading?: boolean;
  isRefreshing?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectProduct: (product: VerifiedProduct) => void;
  onAddToList: (productId: string) => void;
  isInList: (productId: string) => boolean;
}

const ComparisonRowSkeleton: React.FC = () => (
  <div className="space-y-4">
    {[1, 2, 3, 4].map(i => (
      <div key={i} className="bg-white rounded-2xl border border-slate-200/90 p-5 animate-pulse flex flex-col lg:flex-row gap-5">
        <div className="lg:w-72 flex items-center gap-3">
          <div className="w-16 h-16 rounded-xl bg-slate-100 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3 bg-slate-100 rounded w-1/2" />
            <div className="h-4 bg-slate-200 rounded w-5/6" />
          </div>
        </div>
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="h-20 bg-slate-100 rounded-xl" />
          <div className="h-20 bg-slate-100 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

export const ComparisonPage: React.FC<ComparisonPageProps> = ({
  products,
  supermarkets,
  isLoading = false,
  isRefreshing = false,
  error = null,
  onRetry,
  onSelectProduct,
  onAddToList,
  isInList,
}) => {
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState<'savings_desc' | 'price_asc' | 'name'>('savings_desc');

  // Strictly filter for products verified across at least 2 distinct supermarkets
  const crossStoreProducts = useMemo(() => {
    return products.filter(p => {
      const uniqueStores = new Set(p.Offers.map(o => o.SupermarketSlug));
      return uniqueStores.size >= 2;
    });
  }, [products]);

  const displayProducts = useMemo(() => {
    return crossStoreProducts
      .filter(p => {
        if (selectedCategory !== 'all' && p.Category !== selectedCategory) return false;
        if (!filterQuery.trim()) return true;
        const q = filterQuery.toLowerCase();
        return (
          p.CanonicalName.toLowerCase().includes(q) ||
          getDisplayBrand(p.Brand).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'savings_desc') return b.PriceDifference - a.PriceDifference;
        if (sortBy === 'price_asc') return a.MinPrice - b.MinPrice;
        return a.CanonicalName.localeCompare(b.CanonicalName);
      });
  }, [crossStoreProducts, filterQuery, selectedCategory, sortBy]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-2">
              <Scale className="w-3.5 h-3.5" />
              <span>Verified Identical Products &amp; Pack Sizes</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Compare Supermarket Prices
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Side-by-side comparison across Cargills, Arpico, Keells, Glomark, and SPAR. Cheapest verified offer is highlighted.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter matched products..."
              className="w-full sm:w-56 px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
            />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-800"
            >
              <option value="all">All Categories</option>
              {STANDARD_CATEGORIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-800"
            >
              <option value="savings_desc">Biggest Savings</option>
              <option value="price_asc">Lowest Price</option>
              <option value="name">Name (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Supermarket Legend Bar */}
          <div className="mt-6 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            {supermarkets.map(s => (
              <div key={s.Slug} className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${s.IntegrationStatus === 'active' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                <div className="min-w-0 flex-1">
                  <span className="font-bold text-slate-800 block truncate">{s.Name}</span>
                  <span className="text-[11px] text-slate-500 capitalize">{s.IntegrationStatus}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {isRefreshing && displayProducts.length > 0 && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Updating comparisons…</span>
          </div>
        )}

        {/* Comparison Rows */}
        {isLoading && displayProducts.length === 0 ? (
          <ComparisonRowSkeleton />
        ) : error && displayProducts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-3 shadow-sm">
            <AlertTriangle className="w-9 h-9 text-rose-500 mx-auto" />
            <h3 className="font-display font-bold text-lg text-slate-900">Could Not Load Comparisons</h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[44px] px-5 rounded-full bg-[#103B2B] hover:bg-[#185C3D] text-[#F6F3E8] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : displayProducts.length === 0 ? (
          <EmptyState
            title="No Cross-Supermarket Comparisons Found"
            description="PriceWise LK strictly compares only verified identical products with matching brands and pack sizes across at least two supermarkets."
            onRefresh={() => {
              setFilterQuery('');
              setSelectedCategory('all');
            }}
          />
        ) : (
          <div className="space-y-4">
            {displayProducts.map(product => {
              const cargillsOffer = product.Offers.find(o => o.SupermarketSlug === 'cargills');
              const arpicoOffer = product.Offers.find(o => o.SupermarketSlug === 'arpico');
              const keellsOffer = product.Offers.find(o => o.SupermarketSlug === 'keells');
              const glomarkOffer = product.Offers.find(o => o.SupermarketSlug === 'glomark');
              const sparOffer = product.Offers.find(o => o.SupermarketSlug === 'spar');
              const hasSavings = product.PriceDifference > 0;
              const imgUrl = getPrimaryImage(product);
              const inList = isInList(product.Id);

              const renderOfferCell = (
                storeLabel: string,
                offer?: typeof cargillsOffer
              ) => {
                const isCheapest = Boolean(offer && offer.CurrentPrice === product.MinPrice);
                return (
                  <div
                    className={`p-3.5 rounded-xl border ${isCheapest
                        ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300'
                        : 'bg-slate-50 border-slate-200'
                      }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-slate-700">{storeLabel}</span>
                      {isCheapest && (
                        <span className="bg-emerald-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                          Cheapest
                        </span>
                      )}
                    </div>
                    {offer ? (
                      <div>
                        <span className="text-base font-extrabold text-slate-900 tabular-nums">
                          {formatPrice(offer.CurrentPrice)}
                        </span>
                        {offer.OriginalPrice && offer.OriginalPrice > offer.CurrentPrice && (
                          <span className="text-[11px] text-slate-400 line-through block tabular-nums">
                            {formatPrice(offer.OriginalPrice)}
                          </span>
                        )}
                        {offer.ProductUrl && (
                          <div className="mt-1.5 flex items-center justify-end text-[10px] text-slate-400">
                            <a
                              href={offer.ProductUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-700 hover:underline font-semibold flex items-center gap-0.5 shrink-0"
                            >
                              <span>Store</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 italic block mt-2">Not listed</span>
                    )}
                  </div>
                );
              };

              return (
                <div
                  key={product.Id}
                  className="bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 p-5 shadow-sm transition flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5"
                >
                  {/* Product Summary */}
                  <div className="flex items-start gap-4 min-w-[260px] lg:max-w-sm">
                    <div
                      onClick={() => onSelectProduct(product)}
                      className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-100 p-2 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={product.CanonicalName}
                          className="max-h-full max-w-full object-contain mix-blend-multiply"
                          loading="lazy"
                        />
                      ) : (
                        <ShoppingBag className="w-6 h-6 text-slate-300" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                        {getDisplayBrand(product.Brand)} • {product.Quantity > 0 ? `${product.Quantity} ${product.Unit}` : product.Unit}
                      </span>
                      <h4
                        onClick={() => onSelectProduct(product)}
                        className="font-display font-bold text-slate-900 text-sm hover:text-emerald-700 cursor-pointer mt-1 line-clamp-2"
                      >
                        {product.CanonicalName}
                      </h4>

                      {hasSavings && (
                        <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md tabular-nums">
                          Save {formatPrice(product.PriceDifference)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Supermarket Offers Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 w-full lg:flex-1">
                      {renderOfferCell('Cargills', cargillsOffer)}
                      {renderOfferCell('Arpico', arpicoOffer)}
                      {renderOfferCell('Keells', keellsOffer)}
                      {renderOfferCell('Glomark', glomarkOffer)}
                      {renderOfferCell('SPAR', sparOffer)}
                    </div>

                    {/* Actions */}
                    <div className="flex sm:flex-row lg:flex-col gap-2 shrink-0 self-end lg:self-center">
                      <button
                        onClick={() => onAddToList(product.Id)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 transition ${inList
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 hover:bg-emerald-50 text-slate-700'
                          }`}
                      >
                        {inList ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{inList ? 'In List' : 'Add to List'}</span>
                      </button>
                      <button
                        onClick={() => onSelectProduct(product)}
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition flex items-center justify-center gap-1"
                      >
                        <span>History</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  );
          })}
                </div>
              )
            }
    </div>
        );
};
