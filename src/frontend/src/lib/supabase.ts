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

const CATALOG_CACHE_KEY = 'pricewise_lk_catalog_cache_v2';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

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
    'Frozen Foods': 'Frozen Food',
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

export function getCachedCatalog(): VerifiedProduct[] | null {
  try {
    const raw = sessionStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number' || !Array.isArray(parsed.data)) return null;
    if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function setCachedCatalog(data: VerifiedProduct[]) {
  try {
    // Only cache compactly if within sessionStorage limits
    sessionStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Ignore quota errors
  }
}

function assembleProductsFromStoreRows(
  spRows: any[],
  priceMap: Map<string, { latest: any; history: any[] }>
): VerifiedProduct[] {
  const byProductId = new Map<string, { product: any; offers: StoreOffer[] }>();

  for (const sp of spRows) {
    const prod = sp.products;
    if (!prod || !prod.id) continue;

    const priceEntry = priceMap.get(sp.id);
    const latest = priceEntry?.latest ?? null;
    const history = priceEntry?.history ?? [];

    if (!latest || typeof latest.price !== 'number' || latest.price <= 0) {
      continue;
    }

    const offer: StoreOffer = {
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
        ObservedAt: o.observed_at,
      })),
    };

    const existing = byProductId.get(prod.id);
    if (existing) {
      existing.offers.push(offer);
    } else {
      byProductId.set(prod.id, { product: prod, offers: [offer] });
    }
  }

  const results: VerifiedProduct[] = [];
  for (const { product: p, offers } of byProductId.values()) {
    if (offers.length === 0) continue;

    const distinctStores = new Set(offers.map(o => o.SupermarketSlug));
    const supermarketCount = distinctStores.size;
    const prices = offers.map(o => o.CurrentPrice);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const cheapestOffer = supermarketCount >= 2 ? offers.find(o => o.CurrentPrice === minPrice) ?? null : null;
    const priceDifference = supermarketCount >= 2 ? maxPrice - minPrice : 0;

    const rawBrand = (p.brand || '').trim();
    const resolvedBrand = rawBrand === '' || rawBrand.toLowerCase() === 'generic' ? 'Brand unknown' : rawBrand;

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
      Offers: offers,
    });
  }

  return results;
}

async function fetchObservationsParallel(
  storeProductIds: string[]
): Promise<Map<string, { latest: any; history: any[] }>> {
  const priceMap = new Map<string, { latest: any; history: any[] }>();
  if (!supabase || storeProductIds.length === 0) return priceMap;

  const chunkSize = 400;
  const chunks: string[][] = [];
  for (let i = 0; i < storeProductIds.length; i += chunkSize) {
    chunks.push(storeProductIds.slice(i, i + chunkSize));
  }

  const responses = await Promise.all(
    chunks.map(chunk =>
      supabase!
        .from('price_observations')
        .select('store_product_id, price, original_price, currency, observed_at')
        .in('store_product_id', chunk)
        .order('observed_at', { ascending: false })
    )
  );

  for (const { data, error } of responses) {
    if (error) {
      console.error('Supabase price_observations query error:', error.message);
      continue;
    }
    if (!data) continue;
    for (const obs of data) {
      const spId: string = obs.store_product_id;
      const entry = priceMap.get(spId);
      if (!entry) {
        priceMap.set(spId, { latest: obs, history: [obs] });
      } else {
        entry.history.push(obs);
      }
    }
  }

  return priceMap;
}

const STORE_PRODUCT_SELECT = `
  id,
  supermarket_id,
  product_id,
  source_product_id,
  source_product_name,
  product_url,
  image_url,
  availability_status,
  last_observed_at,
  products!inner (
    id,
    canonical_name,
    brand,
    barcode,
    quantity,
    unit,
    category
  ),
  supermarkets!inner (
    id,
    name,
    slug
  )
`;

/**
 * Stage 1: Fast initial fetch of the 250 most recently observed active listings
 * so the homepage renders real products in ~1s instead of waiting for 5,000+ rows.
 */
export async function fetchVerifiedCatalogFast(): Promise<VerifiedProduct[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('store_products')
      .select(STORE_PRODUCT_SELECT)
      .order('last_observed_at', { ascending: false })
      .limit(250);

    if (error || !data || data.length === 0) return [];
    const spIds = data.map((r: any) => r.id);
    const priceMap = await fetchObservationsParallel(spIds);
    return assembleProductsFromStoreRows(data, priceMap);
  } catch (err) {
    console.error('Error in fast catalog fetch:', err);
    return [];
  }
}

/**
 * Stage 2: Full catalog fetch querying store_products!inner (skips 1,700+ orphan products)
 * with parallel price_observations chunks and 5-minute sessionStorage cache.
 */
export async function fetchVerifiedCatalog(): Promise<VerifiedProduct[]> {
  try {
    if (supabase) {
      const pageSize = 1000;
      const allSpRows: any[] = [];
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from('store_products')
          .select(STORE_PRODUCT_SELECT)
          .order('last_observed_at', { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) {
          console.error('Supabase store_products query error:', error.message);
          break;
        }
        if (!data || data.length === 0) break;

        allSpRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      if (allSpRows.length > 0) {
        const spIds = allSpRows.map((r: any) => r.id);
        const priceMap = await fetchObservationsParallel(spIds);
        const results = assembleProductsFromStoreRows(allSpRows, priceMap);
        if (results.length > 0) {
          setCachedCatalog(results);
          return results;
        }
      }
    }

    if (import.meta.env.PROD) {
      console.error('Supabase catalog unavailable in production; refusing static JSON fallback.');
      return [];
    }

    const resp = await fetch('/data/verified_catalog.json');
    if (!resp.ok) return [];
    return await resp.json();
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
          CreatedAt: s.created_at,
        }));
      }
    }

    if (import.meta.env.PROD) return [];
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
          ErrorMessage: r.error_message,
        }));
      }
    }

    if (import.meta.env.PROD) return [];
    const resp = await fetch('/data/collector_runs.json');
    if (!resp.ok) return [];
    return await resp.json();
  } catch (err) {
    console.error('Error loading collector runs:', err);
    return [];
  }
}
