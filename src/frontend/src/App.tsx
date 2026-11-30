import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { VerifiedProduct, Supermarket, CollectorRun } from './types';
import {
  getCachedCatalog,
  getCachedHomepageHighlights,
  fetchHomepageHighlights,
  fetchVerifiedCatalogFast,
  fetchVerifiedCatalog,
  fetchSupermarkets,
  fetchCollectorRuns,
  type HomepageHighlights,
} from './lib/supabase';
import { useShoppingList } from './hooks/useShoppingList';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';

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

  const [products, setProducts] = useState<VerifiedProduct[]>(initialCached ?? []);
  const [highlights, setHighlights] = useState<HomepageHighlights | null>(initialHighlights);
  const [highlightsLoading, setHighlightsLoading] = useState<boolean>(!initialHighlights && !initialCached);
  const [highlightsError, setHighlightsError] = useState<string | null>(null);

  const [supermarkets, setSupermarkets] = useState<Supermarket[]>([]);
  const [supermarketsLoading, setSupermarketsLoading] = useState<boolean>(true);
  const [supermarketsError, setSupermarketsError] = useState<string | null>(null);

  const [collectorRuns, setCollectorRuns] = useState<CollectorRun[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [isHydratingFull, setIsHydratingFull] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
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

  const loadSupermarkets = useCallback(async () => {
    setSupermarketsLoading(true);
    setSupermarketsError(null);
    try {
      const list = await fetchSupermarkets();
      setSupermarkets(list);
    } catch (err: any) {
      setSupermarketsError(err?.message || 'Unable to load supermarket status.');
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

  const loadFullCatalog = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh && fullCatalogLoadedRef.current) return;

    const seq = ++catalogReqSeq.current;
    setLoadError(null);

    const cached = !forceRefresh ? getCachedCatalog() : null;
    if (cached && cached.length > 0) {
      setProducts(cached);
      setLastUpdated(extractLatestTimestamp(cached));
      setCatalogLoading(false);
      fullCatalogLoadedRef.current = true;
      return;
    }

    setCatalogLoading(true);
    try {
      const fastCatalog = await fetchVerifiedCatalogFast();
      if (seq !== catalogReqSeq.current) return;
      if (fastCatalog.length > 0) {
        setProducts(fastCatalog);
        setLastUpdated(extractLatestTimestamp(fastCatalog));
        setCatalogLoading(false);
      }

      setIsHydratingFull(true);
      const fullCatalog = await fetchVerifiedCatalog();
      if (seq !== catalogReqSeq.current) return;
      if (fullCatalog.length > 0) {
        setProducts(fullCatalog);
        setLastUpdated(extractLatestTimestamp(fullCatalog));
        fullCatalogLoadedRef.current = true;
      }
    } catch (err: any) {
      if (seq !== catalogReqSeq.current) return;
      setLoadError(err?.message || 'Unable to load verified catalog data from Supabase.');
    } finally {
      if (seq === catalogReqSeq.current) {
        setCatalogLoading(false);
        setIsHydratingFull(false);
      }
    }
  }, []);

  // Initial mount: only fetch lightweight supermarkets + homepage highlights (not full 3,368-row catalog)
  useEffect(() => {
    loadSupermarkets();
    loadHighlights(false);
    return () => {
      highlightsAbortRef.current?.abort();
    };
  }, [loadSupermarkets, loadHighlights]);

  // Lazy-load full catalog or collector runs when entering secondary routes
  useEffect(() => {
    if (currentPage === 'status' && collectorRuns.length === 0) {
      fetchCollectorRuns().then(setCollectorRuns).catch(() => {});
    }
    if (currentPage !== 'home' && currentPage !== 'status') {
      loadFullCatalog(false);
    }
  }, [currentPage, collectorRuns.length, loadFullCatalog]);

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
        {currentPage !== 'home' && loadError && products.length === 0 ? (
          <div className="bg-white rounded-3xl border border-rose-200 p-8 max-w-lg mx-auto my-12 text-center space-y-4 shadow-sm">
            <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
            <h3 className="font-display font-bold text-lg text-slate-900">Could Not Load Catalog</h3>
            <p className="text-xs text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={() => loadFullCatalog(true)}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#103B2B] hover:bg-[#185C3D] text-[#F6F3E8] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <>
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
                onRetrySupermarkets={loadSupermarkets}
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
                  onSelectProduct={handleSelectProduct}
                  onAddToList={shoppingList.addItem}
                  isInList={shoppingList.isInList}
                />
              )}

              {currentPage === 'compare' && (
                <ComparisonPage
                  products={products}
                  supermarkets={supermarkets}
                  onSelectProduct={handleSelectProduct}
                  onAddToList={shoppingList.addItem}
                  isInList={shoppingList.isInList}
                />
              )}

              {currentPage === 'offers' && (
                <OffersPage
                  products={products}
                  onSelectProduct={handleSelectProduct}
                  onAddToList={shoppingList.addItem}
                  isInList={shoppingList.isInList}
                />
              )}

              {currentPage === 'drops' && (
                <PriceDropsPage
                  products={products}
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
                    loadSupermarkets();
                    fetchCollectorRuns().then(setCollectorRuns).catch(() => {});
                  }}
                />
              )}
            </Suspense>
          </>
        )}
      </main>

      <Footer supermarkets={supermarkets} onNavigate={handleNavigate} />
    </div>
  );
};

export default App;
