import React, { useMemo, useState } from 'react';
import type { VerifiedProduct } from '../types';
import { EmptyState } from '../components/EmptyState';
import {
  formatPrice,
  getBestPriceDrop,
  getDisplayBrand,
  getPrimaryImage,
  type VerifiedPriceDrop,
} from '../lib/formatters';
import { TrendingDown, Plus, Check, ArrowRight, ShoppingBag, RefreshCw, AlertTriangle } from 'lucide-react';

interface PriceDropsPageProps {
  products: VerifiedProduct[];
  isLoading?: boolean;
  isRefreshing?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectProduct: (product: VerifiedProduct) => void;
  onAddToList: (productId: string) => void;
  isInList: (productId: string) => boolean;
}

const DropsSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
    {[1, 2, 3, 4, 5, 6].map(i => (
      <div key={i} className="bg-white rounded-2xl border border-slate-200/90 p-5 animate-pulse space-y-4">
        <div className="flex items-start gap-4">
          <div className="w-20 h-20 rounded-xl bg-slate-100 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-4 bg-slate-100 rounded w-1/3" />
            <div className="h-5 bg-slate-200 rounded w-5/6" />
          </div>
        </div>
        <div className="h-12 bg-slate-100 rounded-xl" />
        <div className="h-8 bg-slate-100 rounded-lg" />
      </div>
    ))}
  </div>
);

export const PriceDropsPage: React.FC<PriceDropsPageProps> = ({
  products,
  isLoading = false,
  isRefreshing = false,
  error = null,
  onRetry,
  onSelectProduct,
  onAddToList,
  isInList,
}) => {
  const [selectedStore, setSelectedStore] = useState<string>('all');

  const drops = useMemo(() => {
    return products
      .map(p => getBestPriceDrop(p))
      .filter((d): d is VerifiedPriceDrop => d !== null)
      .filter(d => selectedStore === 'all' || d.offer.SupermarketSlug === selectedStore)
      .sort((a, b) => b.dropPercent - a.dropPercent);
  }, [products, selectedStore]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-2">
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Calculated from Historical Price Observations</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Verified Price Drops
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Products whose latest verified shelf price is lower than their previous recorded observation in Supabase.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Store:</span>
            <select
              value={selectedStore}
              onChange={(e) => setSelectedStore(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="all">All Supermarkets</option>
              <option value="cargills">Cargills Food City</option>
              <option value="arpico">Arpico Supercentre</option>
              <option value="keells">Keells Super</option>
              <option value="glomark">Glomark</option>
              <option value="spar">SPAR Supermarket</option>
            </select>
          </div>
        </div>
      </div>

      {/* Background refresh indicator */}
      {isRefreshing && drops.length > 0 && (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>Updating price drops…</span>
        </div>
      )}

      {/* Loading / Error / Empty / Results */}
      {isLoading && drops.length === 0 ? (
        <DropsSkeleton />
      ) : error && drops.length === 0 ? (
        <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-3 shadow-sm">
          <AlertTriangle className="w-9 h-9 text-rose-500 mx-auto" />
          <h3 className="font-display font-bold text-lg text-slate-900">Could Not Load Price Drops</h3>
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
      ) : drops.length === 0 ? (
        <EmptyState
          title="No Historical Price Reductions Observed Yet"
          description="Price drops are calculated strictly by comparing each product's latest price observation against its earlier recorded shelf price. As collectors record price changes over time, genuine reductions will appear here automatically."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {drops.map(drop => {
            const imgUrl = getPrimaryImage(drop.product);
            const inList = isInList(drop.product.Id);

            return (
              <div
                key={`${drop.product.Id}-${drop.offer.StoreProductId}`}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 hover:shadow-md transition p-5 flex flex-col justify-between"
              >
                <div className="flex items-start gap-4">
                  <div
                    onClick={() => onSelectProduct(drop.product)}
                    className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-100 p-2 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={drop.product.CanonicalName}
                        className="max-h-full max-w-full object-contain mix-blend-multiply"
                        loading="lazy"
                      />
                    ) : (
                      <ShoppingBag className="w-6 h-6 text-slate-300" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded truncate">
                        {getDisplayBrand(drop.product.Brand)}
                      </span>
                      <span className="bg-emerald-600 text-white text-xs font-extrabold px-2 py-0.5 rounded-md tabular-nums shrink-0">
                        -{drop.dropPercent}%
                      </span>
                    </div>
                    <h4
                      onClick={() => onSelectProduct(drop.product)}
                      className="font-display font-bold text-slate-900 text-sm mt-1.5 line-clamp-2 hover:text-emerald-700 cursor-pointer"
                    >
                      {drop.product.CanonicalName}
                    </h4>
                    <span className="inline-block mt-1 text-[11px] font-semibold text-emerald-700">
                      {drop.offer.SupermarketName}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-[11px] text-slate-500 block">New Verified Price</span>
                      <span className="text-xl font-extrabold text-slate-900 tabular-nums">
                        {formatPrice(drop.currentPrice)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-slate-400 block">Previously</span>
                      <span className="text-sm text-slate-500 line-through tabular-nums">
                        {formatPrice(drop.previousPrice)}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-lg px-2.5 py-1.5 flex items-center justify-between tabular-nums">
                    <span>Price Reduction</span>
                    <span>-{formatPrice(drop.dropAmount)}</span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    <button
                      onClick={() => onAddToList(drop.product.Id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                        inList
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 hover:bg-emerald-50 text-slate-700'
                      }`}
                    >
                      {inList ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{inList ? 'In List' : 'Add to List'}</span>
                    </button>

                    <button
                      onClick={() => onSelectProduct(drop.product)}
                      className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-0.5"
                    >
                      <span>View History</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
