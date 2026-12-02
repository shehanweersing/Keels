import { createClient } from '@supabase/supabase-js';
import type { VerifiedProduct, StoreOffer, Supermarket, CollectorRun } from '../types';
import { dedupedFetch, readSwrCache, writeSwrCache, DEFAULT_MAX_AGE_MS } from './queryCache';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isSecretKeyMistake = Boolean(
  supabaseAnonKey &&
  (supabaseAnonKey.startsWith('sb_secret_') || supabaseAnonKey.startsWith('ssb_secret_'))
);

if (isSecretKeyMistake) {
  console.error(
    '[LowMart LK] VITE_SUPABASE_ANON_KEY appears to be a secret key instead of the public anon/publishable key. Browser client disabled for security.'
  );
}

export const supabase = (supabaseUrl && supabaseAnonKey && !isSecretKeyMistake && !supabaseUrl.includes('your-project'))
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

const CATALOG_CACHE_KEY = 'lowmart_lk_catalog_cache_v2';
const HOME_CACHE_KEY = 'lowmart_lk_home_highlights_v2';
const OFFERS_CACHE_KEY = 'lowmart_lk_offers_v1';
const COMPARE_CACHE_KEY = 'lowmart_lk_compare_v1';
const DROPS_CACHE_KEY = 'lowmart_lk_drops_v1';
const SUPERMARKETS_CACHE_KEY = 'lowmart_lk_supermarkets_v1';
const CACHE_TTL_MS = DEFAULT_MAX_AGE_MS; // 15 minutes aligned to collector schedule

export interface HomepageHighlights {
  categoryCounts: Record<string, number>;
  categorySamples: Record<string, string | null>;
  multiStoreProducts: VerifiedProduct[];
  discountedProducts: VerifiedProduct[];
  latestObservedAt: string | null;
  fetchedAt: number;
}

export function getCachedHomepageHighlights(): HomepageHighlights | null {
  try {
    const raw = sessionStorage.getItem(HOME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.fetchedAt !== 'number') return null;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return null;
    return parsed as HomepageHighlights;
  } catch {
    return null;
  }
}

function setCachedHomepageHighlights(data: HomepageHighlights) {
  try {
    sessionStorage.setItem(HOME_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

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

  const chunkSize = 200;
  const chunks: string[][] = [];
  for (let i = 0; i < storeProductIds.length; i += chunkSize) {
    chunks.push(storeProductIds.slice(i, i + chunkSize));
  }

  const responses = await Promise.all(
    chunks.map(chunk =>
      supabase!
        .from('price_observations')
        .select('store_product_id, price, original_price, observed_at')
        .in('store_product_id', chunk)
        .order('observed_at', { ascending: false })
        .limit(1000)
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

export async function fetchComparisonProducts(force = false): Promise<VerifiedProduct[]> {
  if (!supabase) return [];
  return dedupedFetch(
    COMPARE_CACHE_KEY,
    async () => {
      // Reuse multiStoreProducts from homepage cache if available
      const homeCached = readSwrCache<HomepageHighlights>(HOME_CACHE_KEY);
      if (homeCached && homeCached.data.multiStoreProducts.length > 0 && !force) {
        return homeCached.data.multiStoreProducts;
      }
      const highlights = await fetchHomepageHighlights();
      return highlights.multiStoreProducts;
    },
    { force }
  );
}

export async function fetchConfirmedOffersFast(force = false): Promise<VerifiedProduct[]> {
  if (!supabase) return [];
  return dedupedFetch(
    OFFERS_CACHE_KEY,
    async () => {
      const { data: obsRows, error: obsErr } = await supabase!
        .from('price_observations')
        .select('store_product_id, price, original_price, observed_at')
        .not('original_price', 'is', null)
        .order('observed_at', { ascending: false })
        .limit(200);

      if (obsErr) throw new Error(obsErr.message);
      const validObs = (obsRows || []).filter(
        (o: any) => typeof o.original_price === 'number' && o.original_price > o.price && o.price > 0
      );
      if (validObs.length === 0) return [];

      const spIds = Array.from(new Set(validObs.map((o: any) => o.store_product_id))).slice(0, 120);
      const { data: spRows, error: spErr } = await supabase!
        .from('store_products')
        .select(STORE_PRODUCT_SELECT)
        .in('id', spIds);

      if (spErr) throw new Error(spErr.message);
      if (!spRows || spRows.length === 0) return [];

      const obsMap = new Map<string, { latest: any; history: any[] }>();
      for (const o of validObs) {
        if (!obsMap.has(o.store_product_id)) {
          obsMap.set(o.store_product_id, { latest: o, history: [o] });
        }
      }
      return assembleProductsFromStoreRows(spRows, obsMap);
    },
    { force }
  );
}

export async function fetchVerifiedPriceDropsFast(force = false): Promise<VerifiedProduct[]> {
  if (!supabase) return [];
  return dedupedFetch(
    DROPS_CACHE_KEY,
    async () => {
      // Try fast server-side RPC if migration 004 is applied
      const { data: rpcRows, error: rpcErr } = await supabase!.rpc('get_verified_price_drops', { p_limit: 80 });
      if (!rpcErr && Array.isArray(rpcRows)) {
        const byProduct = new Map<string, VerifiedProduct>();
        for (const r of rpcRows) {
          const offer: StoreOffer = {
            StoreProductId: r.store_product_id,
            SupermarketId: r.supermarket_id,
            SupermarketName: r.supermarket_name,
            SupermarketSlug: r.supermarket_slug,
            SourceProductId: r.source_product_id,
            SourceProductName: r.source_product_name,
            ProductUrl: r.product_url || '',
            ImageUrl: r.image_url || null,
            AvailabilityStatus: r.availability_status || 'unknown',
            LastObservedAt: r.current_observed_at,
            CurrentPrice: Number(r.current_price),
            OriginalPrice: r.original_price ? Number(r.original_price) : null,
            Currency: 'LKR',
            PriceHistory: [
              { Price: Number(r.current_price), OriginalPrice: r.original_price ? Number(r.original_price) : null, ObservedAt: r.current_observed_at },
              { Price: Number(r.previous_price), OriginalPrice: null, ObservedAt: r.previous_observed_at },
            ],
          };
          const existing = byProduct.get(r.product_id);
          if (existing) {
            existing.Offers.push(offer);
            existing.OffersCount = existing.Offers.length;
          } else {
            byProduct.set(r.product_id, {
              Id: r.product_id,
              CanonicalName: r.canonical_name,
              Brand: r.brand || 'Brand unknown',
              Barcode: r.barcode ?? null,
              Quantity: Number(r.quantity) || 0,
              Unit: r.unit || 'pcs',
              Category: normalizeFrontendCategory(r.category),
              OffersCount: 1,
              SupermarketCount: 1,
              MinPrice: Number(r.current_price),
              MaxPrice: Number(r.current_price),
              PriceDifference: 0,
              CheapestSupermarket: null,
              Offers: [offer],
            });
          }
        }
        return Array.from(byProduct.values());
      }

      // Fallback: share deduplicated full catalog if RPC is not yet deployed
      const catalog = await fetchVerifiedCatalog();
      return catalog;
    },
    { force }
  );
}

export async function fetchSearchPageServer(params: {
  query: string;
  category: string;
  supermarket: string;
  page: number;
  pageSize: number;
  signal?: AbortSignal;
}): Promise<{ items: VerifiedProduct[]; totalCount: number }> {
  if (!supabase) return { items: [], totalCount: 0 };
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let q = supabase
    .from('store_products')
    .select(STORE_PRODUCT_SELECT, { count: 'exact' })
    .order('last_observed_at', { ascending: false })
    .range(from, to);

  if (params.category && params.category !== 'all') {
    q = q.eq('products.category', params.category);
  }
  if (params.supermarket && params.supermarket !== 'all') {
    q = q.eq('supermarkets.slug', params.supermarket);
  }
  if (params.query.trim()) {
    const term = params.query.trim().replace(/[%_,]/g, '');
    if (term) {
      q = q.ilike('source_product_name', `%${term}%`);
    }
  }
  if (params.signal) {
    q = q.abortSignal(params.signal);
  }

  const { data, count, error } = await q;
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return { items: [], totalCount: count ?? 0 };

  const spIds = data.map((r: any) => r.id);
  const priceMap = await fetchObservationsParallel(spIds);
  const items = assembleProductsFromStoreRows(data, priceMap);
  return { items, totalCount: count ?? items.length };
}

export async function fetchProductsByIds(productIds: string[]): Promise<VerifiedProduct[]> {
  if (!supabase || productIds.length === 0) return [];
  const { data, error } = await supabase
    .from('store_products')
    .select(STORE_PRODUCT_SELECT)
    .in('product_id', productIds);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return [];
  const spIds = data.map((r: any) => r.id);
  const priceMap = await fetchObservationsParallel(spIds);
  return assembleProductsFromStoreRows(data, priceMap);
}

export function getCachedSupermarkets(): Supermarket[] | null {
  return readSwrCache<Supermarket[]>(SUPERMARKETS_CACHE_KEY)?.data ?? null;
}

export { readSwrCache, writeSwrCache, COMPARE_CACHE_KEY, OFFERS_CACHE_KEY, DROPS_CACHE_KEY, SUPERMARKETS_CACHE_KEY };

/**
 * Lightweight homepage query: fetches only category index, ~25 multi-store matched products,
 * 2 dynamic category sample images (Household, Personal Care), and top confirmed discounts.
 * Avoids downloading the full 3,368-row catalog + 27k observations on initial homepage load.
 */
export async function fetchHomepageHighlights(signal?: AbortSignal): Promise<HomepageHighlights> {
  if (!supabase) {
    return {
      categoryCounts: {},
      categorySamples: {},
      multiStoreProducts: [],
      discountedProducts: [],
      latestObservedAt: null,
      fetchedAt: Date.now(),
    };
  }

  // 1. Minimal index query: just product_id, supermarket_id, last_observed_at, and product category
  const pageSize = 1000;
  const indexRows: any[] = [];
  let from = 0;
  while (true) {
    let q = supabase
      .from('store_products')
      .select('id, product_id, supermarket_id, image_url, last_observed_at, products!inner(category)')
      .order('last_observed_at', { ascending: false })
      .range(from, from + pageSize - 1);
    if (signal) q = q.abortSignal(signal);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    indexRows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  const categoryProductSets = new Map<string, Set<string>>();
  const productStores = new Map<string, Set<string>>();
  const categorySamples: Record<string, string | null> = {};
  let latestObservedAt: string | null = null;

  for (const row of indexRows) {
    if (!latestObservedAt || (row.last_observed_at && row.last_observed_at > latestObservedAt)) {
      latestObservedAt = row.last_observed_at;
    }
    const cat = normalizeFrontendCategory(row.products?.category);
    let catSet = categoryProductSets.get(cat);
    if (!catSet) {
      catSet = new Set();
      categoryProductSets.set(cat, catSet);
    }
    catSet.add(row.product_id);

    let stores = productStores.get(row.product_id);
    if (!stores) {
      stores = new Set();
      productStores.set(row.product_id, stores);
    }
    stores.add(row.supermarket_id);

    if ((cat === 'Household' || cat === 'Personal Care') && !categorySamples[cat] && row.image_url) {
      categorySamples[cat] = row.image_url;
    }
  }

  const categoryCounts: Record<string, number> = {};
  for (const [cat, set] of categoryProductSets.entries()) {
    categoryCounts[cat] = set.size;
  }

  const multiProductIds = Array.from(productStores.entries())
    .filter(([, stores]) => stores.size >= 2)
    .map(([pid]) => pid)
    .slice(0, 40);

  // 2. Fetch full details + observations ONLY for multi-store matched products & recent discounts
  const [multiSpRes, discObsRes] = await Promise.all([
    multiProductIds.length > 0
      ? supabase.from('store_products').select(STORE_PRODUCT_SELECT).in('product_id', multiProductIds)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from('price_observations')
      .select('store_product_id, price, original_price, observed_at')
      .not('original_price', 'is', null)
      .order('observed_at', { ascending: false })
      .limit(180),
  ]);

  let multiStoreProducts: VerifiedProduct[] = [];
  if (multiSpRes.data && multiSpRes.data.length > 0) {
    const spIds = multiSpRes.data.map((r: any) => r.id);
    const priceMap = await fetchObservationsParallel(spIds);
    multiStoreProducts = assembleProductsFromStoreRows(multiSpRes.data, priceMap)
      .filter(p => (p.SupermarketCount ?? 0) >= 2)
      .sort((a, b) => b.PriceDifference - a.PriceDifference);
  }

  let discountedProducts: VerifiedProduct[] = [];
  const validDiscObs = (discObsRes.data || []).filter(
    (o: any) => typeof o.original_price === 'number' && o.original_price > o.price && o.price > 0
  );
  if (validDiscObs.length > 0) {
    const discSpIds = Array.from(new Set(validDiscObs.map((o: any) => o.store_product_id))).slice(0, 120);
    const { data: discSpRows } = await supabase
      .from('store_products')
      .select(STORE_PRODUCT_SELECT)
      .in('id', discSpIds)
      .not('image_url', 'is', null)
      .neq('image_url', '')
      .limit(30);
    if (discSpRows && discSpRows.length > 0) {
      const obsMap = new Map<string, { latest: any; history: any[] }>();
      for (const o of validDiscObs) {
        if (!obsMap.has(o.store_product_id)) {
          obsMap.set(o.store_product_id, { latest: o, history: [o] });
        }
      }
      discountedProducts = assembleProductsFromStoreRows(discSpRows, obsMap);
    }
  }

  const result: HomepageHighlights = {
    categoryCounts,
    categorySamples,
    multiStoreProducts,
    discountedProducts,
    latestObservedAt,
    fetchedAt: Date.now(),
  };
  setCachedHomepageHighlights(result);
  return result;
}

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
export async function fetchVerifiedCatalog(force = false): Promise<VerifiedProduct[]> {
  return dedupedFetch(
    CATALOG_CACHE_KEY,
    async () => {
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
            throw new Error(error.message);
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
        return [];
      }

      const resp = await fetch('/data/verified_catalog.json');
      if (!resp.ok) return [];
      return await resp.json();
    },
    { force }
  );
}

export async function fetchSupermarkets(force = false): Promise<Supermarket[]> {
  return dedupedFetch(
    SUPERMARKETS_CACHE_KEY,
    async () => {
      if (supabase) {
        const { data, error } = await supabase.from('supermarkets').select('*');
        if (error) throw new Error(error.message);
        if (data && data.length > 0) {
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
    },
    { force }
  );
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
