import React, { useState } from 'react';
import type { VerifiedProduct } from '../types';
import {
  formatPrice,
  getDisplayBrand,
  getPrimaryImage,
  getBestConfirmedDiscount,
  formatObservedDate,
} from '../lib/formatters';
import { ShoppingBag, ChevronRight, Scale, Plus, Check, Clock } from 'lucide-react';

interface ProductCardProps {
  product: VerifiedProduct;
  onSelect: (product: VerifiedProduct) => void;
  onAddToList?: (productId: string) => void;
  inList?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelect,
  onAddToList,
  inList = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const primaryOffer = product.Offers[0];
  const storeCount = product.SupermarketCount ?? new Set(product.Offers.map(o => o.SupermarketSlug)).size;
  const hasMultipleStores = storeCount >= 2;
  const imageUrl = getPrimaryImage(product);
  const displayBrand = getDisplayBrand(product.Brand);
  const confirmedDiscount = getBestConfirmedDiscount(product);

  const cheapestOffer = product.Offers.reduce((best, cur) =>
    cur.CurrentPrice > 0 && (!best || cur.CurrentPrice < best.CurrentPrice) ? cur : best
  , primaryOffer);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 hover:shadow-lg transition-all duration-200 flex flex-col overflow-hidden group">
      {/* Top Image & Badges */}
      <div
        onClick={() => onSelect(product)}
        className="relative h-44 bg-slate-50/80 flex items-center justify-center p-4 overflow-hidden border-b border-slate-100 cursor-pointer"
      >
        {imageUrl && !imgFailed ? (
          <img
            src={imageUrl}
            alt={product.CanonicalName}
            className="max-h-full max-w-full object-contain mix-blend-multiply group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="w-14 h-14 rounded-2xl bg-slate-200/70 text-slate-400 flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" />
          </div>
        )}

        {/* Brand Tag */}
        <span className="absolute top-2.5 left-2.5 bg-white/95 backdrop-blur text-slate-700 text-[11px] font-semibold px-2 py-0.5 rounded-md border border-slate-200/80 shadow-2xs max-w-[55%] truncate">
          {displayBrand}
        </span>

        {/* Savings or Discount Badge */}
        {hasMultipleStores && product.PriceDifference > 0 ? (
          <span className="absolute top-2.5 right-2.5 bg-emerald-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-md shadow-xs flex items-center gap-1 tabular-nums">
            <Scale className="w-3 h-3" />
            <span>Save {formatPrice(product.PriceDifference)}</span>
          </span>
        ) : confirmedDiscount ? (
          <span className="absolute top-2.5 right-2.5 bg-amber-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-md shadow-xs tabular-nums">
            -{confirmedDiscount.discountPercent}% OFF
          </span>
        ) : null}
      </div>

      {/* Content */}
      <div className="p-4 flex-1 flex flex-col">
        {/* Category & Quantity */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1.5">
          <span className="uppercase tracking-wider font-semibold text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded truncate">
            {product.Category}
          </span>
          <span className="font-semibold text-slate-600 shrink-0 tabular-nums">
            {product.Quantity > 0 ? `${product.Quantity} ${product.Unit}` : 'Unit unspecified'}
          </span>
        </div>

        {/* Title */}
        <h4
          onClick={() => onSelect(product)}
          className="font-display font-bold text-slate-900 text-sm leading-snug line-clamp-2 hover:text-emerald-700 cursor-pointer transition mb-3"
        >
          {product.CanonicalName}
        </h4>

        {/* Price Section */}
        <div className="mt-auto pt-3 border-t border-slate-100">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-[11px] text-slate-500 block">
                {hasMultipleStores ? 'Best Verified Price' : 'Verified Shelf Price'}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatPrice(product.MinPrice)}
                </span>
                {cheapestOffer?.OriginalPrice && cheapestOffer.OriginalPrice > product.MinPrice && (
                  <span className="text-xs text-slate-400 line-through tabular-nums">
                    {formatPrice(cheapestOffer.OriginalPrice)}
                  </span>
                )}
              </div>
            </div>

            {cheapestOffer && (
              <div className="text-right shrink-0">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                  {hasMultipleStores ? 'Cheapest at' : 'Store'}
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/70 inline-block max-w-[115px] truncate">
                  {cheapestOffer.SupermarketName}
                </span>
              </div>
            )}
          </div>

          {/* Observation timestamp & store count */}
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className={`inline-block w-2 h-2 rounded-full ${storeCount > 0 ? 'bg-emerald-500' : 'bg-slate-300'}`} />
              <span>
                {storeCount === 0
                  ? 'Price unavailable'
                  : storeCount === 1
                    ? 'Verified at 1 store'
                    : `Comparing ${storeCount} stores`}
              </span>
            </span>
            {cheapestOffer?.LastObservedAt && (
              <span className="flex items-center gap-1 text-slate-400 truncate max-w-[125px]" title={cheapestOffer.LastObservedAt}>
                <Clock className="w-3 h-3 shrink-0" />
                <span className="truncate">{formatObservedDate(cheapestOffer.LastObservedAt)}</span>
              </span>
            )}
          </div>

          {/* Actions */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
            {onAddToList && (
              <button
                onClick={() => onAddToList(product.Id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                  inList
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700'
                }`}
              >
                {inList ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{inList ? 'In List' : 'Add to List'}</span>
              </button>
            )}

            <button
              onClick={() => onSelect(product)}
              className="ml-auto text-emerald-700 hover:text-emerald-800 font-semibold text-xs flex items-center gap-0.5 hover:underline"
            >
              <span>Details</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
