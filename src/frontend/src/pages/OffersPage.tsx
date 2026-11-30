import React, { useMemo, useState } from 'react';
import type { VerifiedProduct } from '../types';
import { EmptyState } from '../components/EmptyState';
import {
  formatPrice,
  getBestConfirmedDiscount,
  getDisplayBrand,
  getPrimaryImage,
} from '../lib/formatters';
import { Tag, ExternalLink, Plus, Check, ArrowRight, ShoppingBag, RefreshCw, AlertTriangle } from 'lucide-react';

interface OffersPageProps {
  products: VerifiedProduct[];
  isLoading?: boolean;
  isRefreshing?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectProduct: (product: VerifiedProduct) => void;
  onAddToList: (productId: string) => void;
  isInList: (productId: string) => boolean;
}

const OffersSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
    {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
      <div key={i} className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden animate-pulse">
        <div className="h-44 bg-slate-100" />
        <div className="p-4 space-y-3">
          <div className="h-4 bg-slate-200 rounded w-5/6" />
          <div className="h-6 bg-slate-100 rounded w-1/2" />
          <div className="h-8 bg-slate-100 rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

export const OffersPage: React.FC<OffersPageProps> = ({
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

  const discountedProducts = useMemo(() => {
    return products
      .map(p => ({ product: p, discount: getBestConfirmedDiscount(p) }))
      .filter((x): x is { product: VerifiedProduct; discount: NonNullable<ReturnType<typeof getBestConfirmedDiscount>> } =>
        x.discount !== null
      )
      .filter(x => selectedStore === 'all' || x.discount.offer.SupermarketSlug === selectedStore)
      .sort((a, b) => b.discount.discountPercent - a.discount.discountPercent);
  }, [products, selectedStore]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold mb-2">
              <Tag className="w-3.5 h-3.5" />
              <span>Confirmed Store Markdowns Only</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Today&apos;s Verified Offers
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Only products with a genuine, source-confirmed original shelf price higher than the current observed price are shown here. No fabricated % badges.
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

      {isRefreshing && discountedProducts.length > 0 && (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>Refreshing offers…</span>
        </div>
      )}

      {/* Loading / Error / Empty / Results */}
      {isLoading && discountedProducts.length === 0 ? (
        <OffersSkeleton />
      ) : error && discountedProducts.length === 0 ? (
        <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-3 shadow-sm">
          <AlertTriangle className="w-9 h-9 text-rose-500 mx-auto" />
          <h3 className="font-display font-bold text-lg text-slate-900">Could Not Load Store Offers</h3>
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
      ) : discountedProducts.length === 0 ? (
        <EmptyState
          title="No Confirmed Discounts Recorded in Latest Run"
          description="PriceWise LK strictly displays discounts only when a supermarket explicitly reports both an original price and a lower promotional price. No active confirmed markdowns were found for the current filter."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {discountedProducts.map(({ product, discount }) => {
            const imgUrl = getPrimaryImage(product);
            const inList = isInList(product.Id);

            return (
              <div
                key={product.Id}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-amber-300 hover:shadow-lg transition-all flex flex-col overflow-hidden"
              >
                <div
                  onClick={() => onSelectProduct(product)}
                  className="relative h-40 bg-slate-50 flex items-center justify-center p-4 border-b border-slate-100 cursor-pointer"
                >
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={product.CanonicalName}
                      className="max-h-full max-w-full object-contain mix-blend-multiply"
                      loading="lazy"
                    />
                  ) : (
                    <ShoppingBag className="w-8 h-8 text-slate-300" />
                  )}
                  <span className="absolute top-2.5 left-2.5 bg-white/95 text-slate-700 text-[11px] font-semibold px-2 py-0.5 rounded-md border border-slate-200">
                    {getDisplayBrand(product.Brand)}
                  </span>
                  <span className="absolute top-2.5 right-2.5 bg-amber-500 text-white text-xs font-extrabold px-2 py-0.5 rounded-md shadow-xs tabular-nums">
                    -{discount.discountPercent}%
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                    <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                      {discount.offer.SupermarketName}
                    </span>
                    <span className="tabular-nums">
                      {product.Quantity > 0 ? `${product.Quantity} ${product.Unit}` : ''}
                    </span>
                  </div>

                  <h4
                    onClick={() => onSelectProduct(product)}
                    className="font-display font-bold text-slate-900 text-sm line-clamp-2 hover:text-emerald-700 cursor-pointer mb-3"
                  >
                    {product.CanonicalName}
                  </h4>

                  <div className="mt-auto pt-3 border-t border-slate-100">
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                        {formatPrice(discount.offer.CurrentPrice)}
                      </span>
                      <span className="text-xs text-slate-400 line-through tabular-nums">
                        {formatPrice(discount.offer.OriginalPrice)}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-amber-700 mt-0.5 tabular-nums">
                      Save {formatPrice(discount.discountAmount)}
                    </p>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => onAddToList(product.Id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                          inList
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 hover:bg-emerald-50 text-slate-700'
                        }`}
                      >
                        {inList ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{inList ? 'In List' : 'Add'}</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <a
                          href={discount.offer.ProductUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-slate-500 hover:text-emerald-700 flex items-center gap-0.5"
                          title="Open store page"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          onClick={() => onSelectProduct(product)}
                          className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-0.5"
                        >
                          <span>Details</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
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
