import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { VerifiedProduct, Supermarket, CollectorRun } from './types';
import {
  getCachedCatalog,
  getCachedHomepageHighlights,
  getCachedSupermarkets,
  fetchHomepageHighlights,
  fetchComparisonProducts,
  fetchConfirmedOffersFast,
  fetchVerifiedPriceDropsFast,
  fetchSearchPageServer,
  fetchVerifiedCatalog,
  fetchSupermarkets,
  fetchCollectorRuns,
  readSwrCache,
  COMPARE_CACHE_KEY,
  OFFERS_CACHE_KEY,
  DROPS_CACHE_KEY,
  type HomepageHighlights,
} from './lib/supabase';
import { prefetchSwr } from './lib/queryCache';
import { useShoppingList } from './hooks/useShoppingList';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { ArrowLeft } from 'lucide-react';

// Code-split secondary routes so homepage initial JS bundle stays lean
const SearchPage = lazy(() => import('./pages/SearchPage').then(m => ({ default: m.SearchPage })));
const ComparisonPage = lazy(() => import('./pages/ComparisonPage').then(m => ({ default: m.ComparisonPage })));
const DetailsPage = lazy(() => import('./pages/DetailsPage').then(m => ({ default: m.DetailsPage })));
const OffersPage = lazy(() => import('./pages/OffersPage').then(m => ({ default: m.OffersPage })));
const PriceDropsPage = lazy(() => import('./pages/PriceDropsPage').then(m => ({ default: m.PriceDropsPage })));
const ShoppingListPage = lazy(() => import('./pages/ShoppingListPage').then(m => ({ default: m.ShoppingListPage })));
const StatusPage = lazy(() => import('./pages/StatusPage').then(m => ({ default: m.StatusPage })));

function extractLatestTimestamp(catalog: VerifiedProduct[]): string | null {
  let latestIso: string | null = null;
  let latestMs = 0;
  for (const p of catalog) {
    for (const o of p.Offers) {
      const ms = new Date(o.LastObservedAt).getTime();
      if (!Number.isNaN(ms) && ms > latestMs) {
        latestMs = ms;
        latestIso = o.LastObservedAt;
      }
    }
  }
  return latestIso;
}

const PageLoader: React.FC = () => (
  <div className="py-16 flex flex-col items-center justify-center text-sm text-[#17201C]/70 space-y-3">
    <div className="w-8 h-8 rounded-full border-2 border-[#103B2B] border-t-transparent animate-spin" />
    <span>Loading view…</span>
  </div>
);

export const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<string>('home');
  const [previousPage, setPreviousPage] = useState<string>('search');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProduct, setSelectedProduct] = useState<VerifiedProduct | null>(null);

  const initialCached = getCachedCatalog();
  const initialHighlights = getCachedHomepageHighlights();
  const initialSupermarkets = getCachedSupermarkets();

  // Shared full catalog (for SearchPage & ShoppingListPage)
  const [products, setProducts] = useState<VerifiedProduct[]>(initialCached ?? []);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [isHydratingFull, setIsHydratingFull] = useState<boolean>(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Page-specific fast slices (SWR cached)
  const [compareProducts, setCompareProducts] = useState<VerifiedProduct[]>(
    () => readSwrCache<VerifiedProduct[]>(COMPARE_CACHE_KEY)?.data ?? initialHighlights?.multiStoreProducts ?? []
  );
  const [compareLoading, setCompareLoading] = useState<boolean>(false);
  const [compareRefreshing, setCompareRefreshing] = useState<boolean>(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  const [offersProducts, setOffersProducts] = useState<VerifiedProduct[]>(
    () => readSwrCache<VerifiedProduct[]>(OFFERS_CACHE_KEY)?.data ?? initialHighlights?.discountedProducts ?? []
  );
  const [offersLoading, setOffersLoading] = useState<boolean>(false);
  const [offersRefreshing, setOffersRefreshing] = useState<boolean>(false);
  const [offersError, setOffersError] = useState<string | null>(null);

  const [dropsProducts, setDropsProducts] = useState<VerifiedProduct[]>(
    () => readSwrCache<VerifiedProduct[]>(DROPS_CACHE_KEY)?.data ?? []
  );
  const [dropsLoading, setDropsLoading] = useState<boolean>(false);
  const [dropsRefreshing, setDropsRefreshing] = useState<boolean>(false);
  const [dropsError, setDropsError] = useState<string | null>(null);

  // Homepage highlights
  const [highlights, setHighlights] = useState<HomepageHighlights | null>(initialHighlights);
  const [highlightsLoading, setHighlightsLoading] = useState<boolean>(!initialHighlights && !initialCached);
  const [highlightsError, setHighlightsError] = useState<string | null>(null);

  // Supermarkets & Audit runs
  const [supermarkets, setSupermarkets] = useState<Supermarket[]>(initialSupermarkets ?? []);
  const [supermarketsLoading, setSupermarketsLoading] = useState<boolean>(!initialSupermarkets);
  const [supermarketsError, setSupermarketsError] = useState<string | null>(null);
  const [collectorRuns, setCollectorRuns] = useState<CollectorRun[]>([]);

  const [lastUpdated, setLastUpdated] = useState<string | null>(
    initialHighlights?.latestObservedAt ?? (initialCached ? extractLatestTimestamp(initialCached) : null)
  );

  const catalogReqSeq = useRef(0);
  const highlightsAbortRef = useRef<AbortController | null>(null);
  const fullCatalogLoadedRef = useRef<boolean>(Boolean(initialCached && initialCached.length > 0));
  const historyDepthRef = useRef<number>(0);

  const shoppingList = useShoppingList();

  // Sync browser Back/Forward buttons with app view state
  useEffect(() => {
    const initialState = { page: 'home', query: '', category: 'all' };
    window.history.replaceState(initialState, '', window.location.pathname + window.location.search);

    const onPopState = (e: PopStateEvent) => {
      const st = e.state;
      if (st && typeof st.page === 'string') {
        setSearchQuery(st.query ?? '');
        setSelectedCategory(st.category ?? 'all');
        if (st.page === 'details' && st.product) {
          setSelectedProduct(st.product);
        }
        setCurrentPage(st.page);
        if (st.page === 'home' && st.section) {
          requestAnimationFrame(() => {
            setTimeout(() => {
              document.getElementById(st.section)?.scrollIntoView({ behavior: 'smooth' });
            }, 60);
          });
        }
      } else {
        setCurrentPage('home');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadSupermarkets = useCallback(async (force = false) => {
    const cached = !force ? getCachedSupermarkets() : null;
    if (cached) setSupermarkets(cached);
    setSupermarketsLoading(!cached);
    setSupermarketsError(null);
    try {
      const list = await fetchSupermarkets(force);
      setSupermarkets(list);
    } catch (err: any) {
      if (!cached) setSupermarketsError(err?.message || 'Unable to load supermarket status.');
    } finally {
      setSupermarketsLoading(false);
    }
  }, []);

  const loadHighlights = useCallback(async (force = false) => {
    highlightsAbortRef.current?.abort();
    const controller = new AbortController();
    highlightsAbortRef.current = controller;

    if (!force) {
      const cached = getCachedHomepageHighlights();
      if (cached) {
        setHighlights(cached);
        setLastUpdated(cached.latestObservedAt);
        setHighlightsLoading(false);
        return;
      }
    }

    setHighlightsLoading(true);
    setHighlightsError(null);
    try {
      const res = await fetchHomepageHighlights(controller.signal);
      if (controller.signal.aborted) return;
      setHighlights(res);
      if (res.multiStoreProducts.length > 0) {
        setCompareProducts(prev => (prev.length > 0 ? prev : res.multiStoreProducts));
      }
      if (res.discountedProducts.length > 0) {
        setOffersProducts(prev => (prev.length > 0 ? prev : res.discountedProducts));
      }
      if (res.latestObservedAt) {
        setLastUpdated(res.latestObservedAt);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setHighlightsError(err?.message || 'Unable to load verified comparisons from Supabase.');
    } finally {
      if (!controller.signal.aborted) {
        setHighlightsLoading(false);
      }
    }
  }, []);

  const loadComparison = useCallback(async (force = false) => {
    const swr = !force ? readSwrCache<VerifiedProduct[]>(COMPARE_CACHE_KEY) : null;
    if (swr) {
      setCompareProducts(swr.data);
      if (!swr.isStale) return;
      setCompareRefreshing(true);
    } else {
      setCompareLoading(compareProducts.length === 0);
    }
    setCompareError(null);
    try {
      const data = await fetchComparisonProducts(force);
      setCompareProducts(data);
    } catch (err: any) {
      setCompareError(err?.message || 'Unable to load comparisons.');
    } finally {
      setCompareLoading(false);
      setCompareRefreshing(false);
    }
  }, [compareProducts.length]);

  const loadOffers = useCallback(async (force = false) => {
    const swr = !force ? readSwrCache<VerifiedProduct[]>(OFFERS_CACHE_KEY) : null;
    if (swr) {
      setOffersProducts(swr.data);
      if (!swr.isStale) return;
      setOffersRefreshing(true);
    } else {
      setOffersLoading(offersProducts.length === 0);
    }
    setOffersError(null);
    try {
      const data = await fetchConfirmedOffersFast(force);
      setOffersProducts(data);
    } catch (err: any) {
      setOffersError(err?.message || 'Unable to load store offers.');
    } finally {
      setOffersLoading(false);
      setOffersRefreshing(false);
    }
  }, [offersProducts.length]);

  const loadPriceDrops = useCallback(async (force = false) => {
    const swr = !force ? readSwrCache<VerifiedProduct[]>(DROPS_CACHE_KEY) : null;
    if (swr) {
      setDropsProducts(swr.data);
      if (!swr.isStale) return;
      setDropsRefreshing(true);
    } else if (fullCatalogLoadedRef.current && products.length > 0) {
      setDropsProducts(products);
      return;
    } else {
      setDropsLoading(true);
    }
    setDropsError(null);
    try {
      const data = await fetchVerifiedPriceDropsFast(force);
      setDropsProducts(data);
    } catch (err: any) {
      setDropsError(err?.message || 'Unable to load price drops.');
    } finally {
      setDropsLoading(false);
      setDropsRefreshing(false);
    }
  }, [products]);

  const loadFullCatalog = useCallback(async (forceRefresh = false, quickFilter?: { query: string; category: string }) => {
    if (!forceRefresh && fullCatalogLoadedRef.current) return;

    const seq = ++catalogReqSeq.current;
    setCatalogError(null);

    const cached = !forceRefresh ? getCachedCatalog() : null;
    if (cached && cached.length > 0) {
      setProducts(cached);
      setLastUpdated(extractLatestTimestamp(cached));
      setCatalogLoading(false);
      fullCatalogLoadedRef.current = true;
      return;
    }

    setCatalogLoading(products.length === 0);
    try {
      // Fast server-filtered slice (24 items, ~350 ms) so SearchPage renders immediately
      if (products.length === 0) {
        const fastSlice = await fetchSearchPageServer({
          query: quickFilter?.query ?? '',
          category: quickFilter?.category ?? 'all',
          supermarket: 'all',
          page: 1,
          pageSize: 48,
        });
        if (seq !== catalogReqSeq.current) return;
        if (fastSlice.items.length > 0) {
          setProducts(fastSlice.items);
          setCatalogLoading(false);
        }
      }

      // Full catalog hydration in background (deduplicated & SWR cached for 15 min)
      setIsHydratingFull(true);
      const fullCatalog = await fetchVerifiedCatalog(forceRefresh);
      if (seq !== catalogReqSeq.current) return;
      if (fullCatalog.length > 0) {
        setProducts(fullCatalog);
        setLastUpdated(extractLatestTimestamp(fullCatalog));
        fullCatalogLoadedRef.current = true;
      }
    } catch (err: any) {
      if (seq !== catalogReqSeq.current) return;
      setCatalogError(err?.message || 'Unable to load verified catalog data from Supabase.');
    } finally {
      if (seq === catalogReqSeq.current) {
        setCatalogLoading(false);
        setIsHydratingFull(false);
      }
    }
  }, [products.length]);

  // Initial mount: lightweight supermarkets + homepage highlights, then idle-prefetch Compare & Offers
  useEffect(() => {
    loadSupermarkets(false);
    loadHighlights(false);
    const timer = setTimeout(() => {
      prefetchSwr(OFFERS_CACHE_KEY, () => fetchConfirmedOffersFast(false));
    }, 1200);
    return () => {
      clearTimeout(timer);
      highlightsAbortRef.current?.abort();
    };
  }, [loadSupermarkets, loadHighlights]);

  // Route-specific targeted loading (never loads full catalog for Compare, Offers, or Drops)
  useEffect(() => {
    if (currentPage === 'compare') {
      loadComparison(false);
    } else if (currentPage === 'offers') {
      loadOffers(false);
    } else if (currentPage === 'drops') {
      loadPriceDrops(false);
    } else if (currentPage === 'status') {
      if (collectorRuns.length === 0) {
        fetchCollectorRuns().then(setCollectorRuns).catch(() => {});
      }
    } else if (currentPage === 'search' || currentPage === 'list') {
      loadFullCatalog(false, { query: searchQuery, category: selectedCategory });
    }
  }, [currentPage, collectorRuns.length, loadComparison, loadOffers, loadPriceDrops, loadFullCatalog, searchQuery, selectedCategory]);

  const handleNavigate = (page: string, params?: any) => {
    const nextQuery = params?.query !== undefined ? params.query : searchQuery;
    const nextCategory =
      params?.category !== undefined
        ? params.category
        : (page === 'search' && !params?.preserveCategory ? 'all' : selectedCategory);

    if (params?.query !== undefined) {
      setSearchQuery(params.query);
    }
    if (params?.category !== undefined) {
      setSelectedCategory(params.category);
    } else if (page === 'search' && !params?.preserveCategory) {
      setSelectedCategory('all');
    }

    if (page !== currentPage || params?.query !== undefined || params?.category !== undefined) {
      historyDepthRef.current += 1;
      const hash = page === 'home' ? (params?.section ? `#${params.section}` : '') : `#${page}`;
      window.history.pushState(
        { page, query: nextQuery, category: nextCategory, section: params?.section ?? null },
        '',
        `${window.location.pathname}${window.location.search}${hash}`
      );
    }

    setCurrentPage(page);
    if (params?.section) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          document.getElementById(params.section)?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectProduct = (product: VerifiedProduct) => {
    if (currentPage !== 'details') {
      setPreviousPage(currentPage);
    }
    historyDepthRef.current += 1;
    window.history.pushState(
      { page: 'details', query: searchQuery, category: selectedCategory, product },
      '',
      `${window.location.pathname}${window.location.search}#details`
    );
    setSelectedProduct(product);
    setCurrentPage('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchFromHome = (query: string) => {
    historyDepthRef.current += 1;
    window.history.pushState(
      { page: 'search', query, category: 'all' },
      '',
      `${window.location.pathname}${window.location.search}#search`
    );
    setSearchQuery(query);
    setSelectedCategory('all');
    setCurrentPage('search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    if (historyDepthRef.current > 0) {
      historyDepthRef.current -= 1;
      window.history.back();
    } else {
      handleNavigate(currentPage === 'details' ? previousPage : 'home', { preserveCategory: true });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F3E8] text-[#17201C] overflow-x-hidden">
      <Navbar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        onSearch={handleSearchFromHome}
        shoppingListCount={shoppingList.totalCount}
      />

      <main className={currentPage === 'home' ? 'flex-1 w-full' : 'flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-12'}>
        {currentPage === 'home' && (
          <HomePage
            products={products}
            highlights={highlights}
            highlightsLoading={highlightsLoading}
            highlightsError={highlightsError}
            onRetryHighlights={() => loadHighlights(true)}
            supermarkets={supermarkets}
            supermarketsLoading={supermarketsLoading}
            supermarketsError={supermarketsError}
            onRetrySupermarkets={() => loadSupermarkets(true)}
            lastUpdated={lastUpdated}
            isLoading={catalogLoading}
            isHydratingFull={isHydratingFull}
            onSearch={handleSearchFromHome}
            onSelectProduct={handleSelectProduct}
            onNavigate={handleNavigate}
            onAddToList={shoppingList.addItem}
            isInList={shoppingList.isInList}
          />
        )}

        {currentPage !== 'home' && currentPage !== 'details' && (
          <div className="mb-4">
            <button
              type="button"
              onClick={handleBack}
              className="min-h-[44px] px-4 rounded-full bg-white border border-[#103B2B]/15 hover:border-[#103B2B] text-xs font-bold text-[#103B2B] inline-flex items-center gap-1.5 transition shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#103B2B]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          </div>
        )}

        <Suspense fallback={<PageLoader />}>
          {currentPage === 'search' && (
            <SearchPage
              products={products}
              supermarkets={supermarkets}
              initialQuery={searchQuery}
              initialCategory={selectedCategory}
              isLoading={catalogLoading}
              isRefreshing={isHydratingFull}
              error={catalogError}
              onRetry={() => loadFullCatalog(true, { query: searchQuery, category: selectedCategory })}
              onSelectProduct={handleSelectProduct}
              onAddToList={shoppingList.addItem}
              isInList={shoppingList.isInList}
            />
          )}

          {currentPage === 'compare' && (
            <ComparisonPage
              products={compareProducts}
              supermarkets={supermarkets}
              isLoading={compareLoading}
              isRefreshing={compareRefreshing}
              error={compareError}
              onRetry={() => loadComparison(true)}
              onSelectProduct={handleSelectProduct}
              onAddToList={shoppingList.addItem}
              isInList={shoppingList.isInList}
            />
          )}

          {currentPage === 'offers' && (
            <OffersPage
              products={offersProducts}
              isLoading={offersLoading}
              isRefreshing={offersRefreshing}
              error={offersError}
              onRetry={() => loadOffers(true)}
              onSelectProduct={handleSelectProduct}
              onAddToList={shoppingList.addItem}
              isInList={shoppingList.isInList}
            />
          )}

          {currentPage === 'drops' && (
            <PriceDropsPage
              products={dropsProducts}
              isLoading={dropsLoading}
              isRefreshing={dropsRefreshing}
              error={dropsError}
              onRetry={() => loadPriceDrops(true)}
              onSelectProduct={handleSelectProduct}
              onAddToList={shoppingList.addItem}
              isInList={shoppingList.isInList}
            />
          )}

          {currentPage === 'list' && (
            <ShoppingListPage
              products={products}
              supermarkets={supermarkets}
              listItems={shoppingList.items}
              onAddItem={shoppingList.addItem}
              onUpdateQuantity={shoppingList.updateQuantity}
              onRemoveItem={shoppingList.removeItem}
              onClearList={shoppingList.clearList}
              onSelectProduct={handleSelectProduct}
            />
          )}

          {currentPage === 'details' && selectedProduct && (
            <DetailsPage
              product={selectedProduct}
              onBack={handleBack}
              onAddToList={shoppingList.addItem}
              inList={shoppingList.isInList(selectedProduct.Id)}
            />
          )}

          {currentPage === 'status' && (
            <StatusPage
              supermarkets={supermarkets}
              collectorRuns={collectorRuns}
              onRefresh={() => {
                loadSupermarkets(true);
                fetchCollectorRuns().then(setCollectorRuns).catch(() => {});
              }}
            />
          )}
        </Suspense>
      </main>

      <Footer supermarkets={supermarkets} onNavigate={handleNavigate} />
    </div>
  );
};

export default App;
