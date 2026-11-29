import { createClient } from '@supabase/supabase-js';
import type { VerifiedProduct, StoreOffer, Supermarket, CollectorRun } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isSecretKeyMistake = Boolean(
  supabaseAnonKey &&
  (supabaseAnonKey.startsWith('sb_secret_') || supabaseAnonKey.startsWith('ssb_secret_'))
);

if (isSecretKeyMistake) {
  console.error(
    '[PriceWise LK] VITE_SUPABASE_ANON_KEY appears to be a secret key instead of the public anon/publishable key. Browser client disabled for security.'
  );
}

export const supabase = (supabaseUrl && supabaseAnonKey && !isSecretKeyMistake && !supabaseUrl.includes('your-project'))
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export function normalizeFrontendCategory(raw?: string | null): string {
  const val = (raw || '').trim();
  const map: Record<string, string> = {
    'Fruits': 'Fruits',
    'Vegetables': 'Vegetables',
    'Meat': 'Meat',
    'Meats': 'Meat',
    'Seafood': 'Seafood',
    'Sea Food': 'Seafood',
    'Dairy & Eggs': 'Dairy & Eggs',
    'Dairy': 'Dairy & Eggs',
    'Chilled': 'Dairy & Eggs',
    'Bakery': 'Bakery',
    'Prepared Food': 'Bakery',
    'Frozen Food': 'Frozen Food',
    'Snacks & Confectionery': 'Snacks & Confectionery',
    'Grocery': 'Grocery',
    'General Grocery': 'Grocery',
    'Food Cupboard': 'Grocery',
    'Cooking Essentials': 'Grocery',
    'Rice': 'Grocery',
    'Seeds & Spices': 'Grocery',
    'Desserts & Ingredients': 'Grocery',
    'Beverages': 'Beverages',
    'Tea & Coffee': 'Beverages',
    'Household': 'Household',
    'Pet Products': 'Household',
    'Personal Care': 'Personal Care',
    'Health & Beauty': 'Personal Care',
    'Baby Products': 'Personal Care',
  };
  return map[val] ?? 'Grocery';
}

export function getDataSourceMode(): 'supabase_live' | 'local_snapshot' {
  return supabase ? 'supabase_live' : 'local_snapshot';
}

export async function fetchVerifiedCatalog(): Promise<VerifiedProduct[]> {
  try {
    // 1. If Supabase is configured, fetch products using a two-pass approach.
    //    Pass 1: products + store_products + supermarket metadata (no deep nested price join).
    //    Pass 2: price_observations per store_product in batches.
    //    This avoids PostgREST nested-join truncation that causes empty price_observations.
    if (supabase) {
      const pageSize = 1000;
      const allProductRows: any[] = [];
      let from = 0;

      // --- Pass 1: products → store_products → supermarkets ---
      while (true) {
        const { data, error } = await supabase
          .from('products')
          .select(`
            id,
            canonical_name,
            brand,
            barcode,
            quantity,
            unit,
            category,
            store_products (
              id,
              supermarket_id,
              source_product_id,
              source_product_name,
              product_url,
              image_url,
              availability_status,
              last_observed_at,
              supermarkets (
                id,
                name,
                slug
              )
            )
          `)
          .order('created_at', { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) {
          console.error('Supabase products query error:', error.message);
          break;
        }
        if (!data || data.length === 0) break;

        allProductRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      if (allProductRows.length === 0) {
        // No products at all – fall through to static fallback
        console.warn('Supabase returned 0 products.');
      } else {
        // --- Pass 2: fetch latest price_observation per store_product ---
        // Collect all store_product IDs in one flat list
        const storeProductIds: string[] = [];
        for (const p of allProductRows) {
          for (const sp of (p.store_products || [])) {
            storeProductIds.push(sp.id);
          }
        }

        // Build a map: store_product_id → { price, original_price, currency, observed_at, all_history[] }
        const priceMap: Map<string, { latest: any; history: any[] }> = new Map();

        if (storeProductIds.length > 0) {
          // Fetch in chunks of 500 to stay inside URL/query limits
          const chunkSize = 500;
          for (let i = 0; i < storeProductIds.length; i += chunkSize) {
            const chunk = storeProductIds.slice(i, i + chunkSize);
            const { data: obsData, error: obsError } = await supabase
              .from('price_observations')
              .select('store_product_id, price, original_price, currency, observed_at')
              .in('store_product_id', chunk)
              .order('observed_at', { ascending: false });

            if (obsError) {
              console.error('Supabase price_observations query error:', obsError.message);
            } else if (obsData) {
              for (const obs of obsData) {
                const spId: string = obs.store_product_id;
                if (!priceMap.has(spId)) {
                  // First row for this spId is the latest (we ordered DESC)
                  priceMap.set(spId, { latest: obs, history: [obs] });
                } else {
                  priceMap.get(spId)!.history.push(obs);
                }
              }
            }
          }
        }

        // --- Build VerifiedProduct objects ---
        const results: VerifiedProduct[] = [];

        for (const p of allProductRows) {
          const offers: StoreOffer[] = (p.store_products || []).flatMap((sp: any) => {
            const priceEntry = priceMap.get(sp.id);
            const latest = priceEntry?.latest ?? null;
            const history = priceEntry?.history ?? [];

            // Skip this store listing entirely if no valid price observation exists
            if (!latest || typeof latest.price !== 'number' || latest.price <= 0) {
              return [];
            }

            return [{
              StoreProductId: sp.id,
              SupermarketId: sp.supermarket_id,
              SupermarketName: sp.supermarkets?.name || 'Unknown',
              SupermarketSlug: sp.supermarkets?.slug || 'unknown',
              SourceProductId: sp.source_product_id,
              SourceProductName: sp.source_product_name,
              ProductUrl: sp.product_url || '',
              ImageUrl: sp.image_url || null,
              AvailabilityStatus: sp.availability_status || 'unknown',
              LastObservedAt: latest.observed_at,
              CurrentPrice: latest.price,
              OriginalPrice: latest.original_price ?? null,
              Currency: latest.currency || 'LKR',
              PriceHistory: history.map((o: any) => ({
                Price: o.price,
                OriginalPrice: o.original_price ?? null,
                ObservedAt: o.observed_at
              }))
            } as StoreOffer];
          });

          // Skip products with no priced store listings entirely
          if (offers.length === 0) continue;

          const distinctStores = new Set(offers.map(o => o.SupermarketSlug));
          const supermarketCount = distinctStores.size;
          const prices = offers.map(o => o.CurrentPrice);
          const minPrice = Math.min(...prices);
          const maxPrice = Math.max(...prices);
          // CheapestSupermarket only shown if 2+ stores have this product
          const cheapestOffer = supermarketCount >= 2 ? offers.find(o => o.CurrentPrice === minPrice) ?? null : null;
          const priceDifference = supermarketCount >= 2 ? maxPrice - minPrice : 0;

          // Resolve brand: treat 'Generic' or blank as unknown
          const rawBrand = (p.brand || '').trim();
          const resolvedBrand = (rawBrand === '' || rawBrand.toLowerCase() === 'generic') ? 'Brand unknown' : rawBrand;

          results.push({
            Id: p.id,
            CanonicalName: p.canonical_name,
            Brand: resolvedBrand,
            Barcode: p.barcode ?? null,
            Quantity: p.quantity,
            Unit: p.unit,
            Category: normalizeFrontendCategory(p.category),
            OffersCount: offers.length,
            SupermarketCount: supermarketCount,
            MinPrice: minPrice,
            MaxPrice: maxPrice,
            PriceDifference: priceDifference,
            CheapestSupermarket: cheapestOffer?.SupermarketName ?? null,
            Offers: offers
          });
        }

        if (results.length > 0) {
          return results;
        }
      }
    }

    // 2. Never silently fall back to static JSON in production builds
    if (import.meta.env.PROD) {
      console.error('Supabase catalog unavailable in production; refusing static JSON fallback.');
      return [];
    }

    // 3. Local dev fallback only when Supabase is intentionally unconfigured
    const resp = await fetch('/data/verified_catalog.json');
    if (!resp.ok) {
      console.warn('verified_catalog.json not yet available. Database may be empty.');
      return [];
    }
    const catalog: VerifiedProduct[] = await resp.json();
    return catalog;
  } catch (err) {
    console.error('Error loading verified catalog:', err);
    return [];
  }
}

export async function fetchSupermarkets(): Promise<Supermarket[]> {
  try {
    if (supabase) {
      const { data, error } = await supabase.from('supermarkets').select('*');
      if (!error && data && data.length > 0) {
        return data.map((s: any) => ({
          Id: s.id,
          Name: s.name,
          Slug: s.slug,
          WebsiteUrl: s.website_url,
          IntegrationStatus: s.integration_status,
          StatusReason: s.status_reason,
          CreatedAt: s.created_at
        }));
      }
    }

    if (import.meta.env.PROD) {
      return [];
    }

    const resp = await fetch('/data/supermarkets.json');
    if (!resp.ok) return [];
    return await resp.json();
  } catch (err) {
    console.error('Error loading supermarkets:', err);
    return [];
  }
}

export async function fetchCollectorRuns(): Promise<CollectorRun[]> {
  try {
    if (supabase) {
      const { data, error } = await supabase
        .from('collector_runs')
        .select('*')
        .order('started_at', { ascending: false })
        .limit(20);

      if (!error && data && data.length > 0) {
        return data.map((r: any) => ({
          Id: r.id,
          SupermarketId: r.supermarket_id,
          StartedAt: r.started_at,
          FinishedAt: r.finished_at,
          Status: r.status,
          ProductsChecked: r.products_checked,
          ProductsUpdated: r.products_updated,
          ErrorMessage: r.error_message
        }));
      }
    }

    if (import.meta.env.PROD) {
      return [];
    }

    const resp = await fetch('/data/collector_runs.json');
    if (!resp.ok) return [];
    return await resp.json();
  } catch (err) {
    console.error('Error loading collector runs:', err);
    return [];
  }
}
