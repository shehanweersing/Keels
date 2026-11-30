import type { VerifiedProduct, StoreOffer } from '../types';

export function formatPrice(val?: number | null): string {
  if (val === undefined || val === null || val <= 0) return 'Price unavailable';
  return `Rs. ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getDisplayBrand(brand?: string | null): string {
  const b = (brand || '').trim();
  if (b === '' || b.toLowerCase() === 'generic' || b.toLowerCase() === 'unknown' || b.toLowerCase() === 'brand unknown') {
    return 'Brand unknown';
  }
  return b;
}

export function isStaleObservation(iso?: string | null, thresholdHours = 48): boolean {
  if (!iso) return true;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return true;
  return Date.now() - ms > thresholdHours * 60 * 60 * 1000;
}

export function formatObservedDate(iso?: string | null): string {
  if (!iso) return 'Observation time unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Observation time unavailable';
  return d.toLocaleString('en-LK', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getPrimaryImage(product: VerifiedProduct): string | null {
  for (const o of product.Offers) {
    if (o.ImageUrl && o.ImageUrl.trim().length > 0) {
      return o.ImageUrl.trim();
    }
  }
  return null;
}

export interface ConfirmedDiscount {
  offer: StoreOffer;
  discountAmount: number;
  discountPercent: number;
}

export function getBestConfirmedDiscount(product: VerifiedProduct): ConfirmedDiscount | null {
  let best: ConfirmedDiscount | null = null;
  for (const offer of product.Offers) {
    if (offer.OriginalPrice && offer.OriginalPrice > offer.CurrentPrice && offer.CurrentPrice > 0) {
      const amount = offer.OriginalPrice - offer.CurrentPrice;
      const pct = Math.round((amount / offer.OriginalPrice) * 100);
      if (pct > 0 && (!best || amount > best.discountAmount)) {
        best = { offer, discountAmount: amount, discountPercent: pct };
      }
    }
  }
  return best;
}

export interface VerifiedPriceDrop {
  product: VerifiedProduct;
  offer: StoreOffer;
  previousPrice: number;
  previousObservedAt: string;
  currentPrice: number;
  currentObservedAt: string;
  dropAmount: number;
  dropPercent: number;
}

export function getBestPriceDrop(product: VerifiedProduct): VerifiedPriceDrop | null {
  let best: VerifiedPriceDrop | null = null;
  for (const offer of product.Offers) {
    if (offer.PriceHistory && offer.PriceHistory.length >= 2) {
      const latest = offer.PriceHistory[0];
      const prev = offer.PriceHistory[1];
      if (latest.Price > 0 && prev.Price > latest.Price) {
        const dropAmount = prev.Price - latest.Price;
        const dropPercent = Math.round((dropAmount / prev.Price) * 100);
        if (dropAmount > 0 && (!best || dropAmount > best.dropAmount)) {
          best = {
            product,
            offer,
            previousPrice: prev.Price,
            previousObservedAt: prev.ObservedAt,
            currentPrice: latest.Price,
            currentObservedAt: latest.ObservedAt,
            dropAmount,
            dropPercent,
          };
        }
      }
    }
  }
  return best;
}
