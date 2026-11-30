import React, { useState, useEffect } from 'react';
import type { VerifiedProduct, Supermarket, CollectorRun } from './types';
import {
  getCachedCatalog,
  fetchVerifiedCatalogFast,
  fetchVerifiedCatalog,
  fetchSupermarkets,
  fetchCollectorRuns,
} from './lib/supabase';
import { useShoppingList } from './hooks/useShoppingList';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { ComparisonPage } from './pages/ComparisonPage';
import { DetailsPage } from './pages/DetailsPage';
import { OffersPage } from './pages/OffersPage';
import { PriceDropsPage } from './pages/PriceDropsPage';
import { ShoppingListPage } from './pages/ShoppingListPage';
import { StatusPage } from './pages/StatusPage';
import { AlertTriangle, RefreshCw } from 'lucide-react';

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

export const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<string>('home');
  const [previousPage, setPreviousPage] = useState<string>('search');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProduct, setSelectedProduct] = useState<VerifiedProduct | null>(null);

  const initialCached = getCachedCatalog();
  const [products, setProducts] = useState<VerifiedProduct[]>(initialCached ?? []);
  const [supermarkets, setSupermarkets] = useState<Supermarket[]>([]);
  const [collectorRuns, setCollectorRuns] = useState<CollectorRun[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(!initialCached);
  const [isHydratingFull, setIsHydratingFull] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(
    initialCached ? extractLatestTimestamp(initialCached) : null
  );

  const shoppingList = useShoppingList();

  const loadData = async (forceRefresh = false) => {
    setLoadError(null);
    const cached = !forceRefresh ? getCachedCatalog() : null;
    if (cached && cached.length > 0) {
      setProducts(cached);
      setLastUpdated(extractLatestTimestamp(cached));
      setCatalogLoading(false);
    } else {
      setCatalogLoading(true);
    }

    // Load supermarket statuses & collector runs independently without blocking UI
    fetchSupermarkets().then(setSupermarkets).catch(() => {});
    fetchCollectorRuns().then(setCollectorRuns).catch(() => {});

    try {
      // Stage 1: Fast 250-item initial hydration if no cache
      if (!cached || cached.length === 0) {
        const fastCatalog = await fetchVerifiedCatalogFast();
        if (fastCatalog.length > 0) {
          setProducts(fastCatalog);
          setLastUpdated(extractLatestTimestamp(fastCatalog));
          setCatalogLoading(false);
        }
      }

      // Stage 2: Full catalog hydration in background
      setIsHydratingFull(true);
      const fullCatalog = await fetchVerifiedCatalog();
      if (fullCatalog.length > 0) {
        setProducts(fullCatalog);
        setLastUpdated(extractLatestTimestamp(fullCatalog));
      }
    } catch (err: any) {
      console.error('Failed to load application data:', err);
      if (products.length === 0) {
        setLoadError(err?.message || 'Unable to load verified catalog data from Supabase.');
      }
    } finally {
      setCatalogLoading(false);
      setIsHydratingFull(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  const handleNavigate = (page: string, params?: any) => {
    if (params?.query !== undefined) {
      setSearchQuery(params.query);
    }
    if (params?.category !== undefined) {
      setSelectedCategory(params.category);
    } else if (page === 'search' && !params?.preserveCategory) {
      setSelectedCategory('all');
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
    setSelectedProduct(product);
    setCurrentPage('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchFromHome = (query: string) => {
    setSearchQuery(query);
    setSelectedCategory('all');
    setCurrentPage('search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F3E8] text-[#17201C] overflow-x-hidden">
      <Navbar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        onSearch={handleSearchFromHome}
        shoppingListCount={shoppingList.totalCount}
      />

      <main className={currentPage === 'home' ? 'flex-1 w-full' : 'flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8'}>
        {loadError && products.length === 0 ? (
          <div className="bg-white rounded-3xl border border-rose-200 p-8 max-w-lg mx-auto my-12 text-center space-y-4 shadow-sm">
            <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
            <h3 className="font-display font-bold text-lg text-slate-900">Could Not Load Catalog</h3>
            <p className="text-xs text-slate-600">{loadError}</p>
            <button
              onClick={() => loadData(true)}
              className="px-4 py-2 rounded-xl bg-[#163F30] hover:bg-[#12372A] text-white text-xs font-semibold inline-flex items-center gap-1.5"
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
                supermarkets={supermarkets}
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
                onBack={() => handleNavigate(previousPage, { preserveCategory: true })}
                onAddToList={shoppingList.addItem}
                inList={shoppingList.isInList(selectedProduct.Id)}
              />
            )}

            {currentPage === 'status' && (
              <StatusPage
                supermarkets={supermarkets}
                collectorRuns={collectorRuns}
                onRefresh={() => loadData(true)}
              />
            )}
          </>
        )}
      </main>

      <Footer supermarkets={supermarkets} onNavigate={handleNavigate} />
    </div>
  );
};

export default App;
