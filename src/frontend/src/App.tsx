import React, { useState, useEffect } from 'react';
import type { VerifiedProduct, Supermarket, CollectorRun } from './types';
import { fetchVerifiedCatalog, fetchSupermarkets, fetchCollectorRuns } from './lib/supabase';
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
import { Loader2, AlertTriangle, RefreshCw } from 'lucide-react';

export const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<string>('home');
  const [previousPage, setPreviousPage] = useState<string>('search');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProduct, setSelectedProduct] = useState<VerifiedProduct | null>(null);

  const [products, setProducts] = useState<VerifiedProduct[]>([]);
  const [supermarkets, setSupermarkets] = useState<Supermarket[]>([]);
  const [collectorRuns, setCollectorRuns] = useState<CollectorRun[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const shoppingList = useShoppingList();

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [catalogData, superData, runsData] = await Promise.all([
        fetchVerifiedCatalog(),
        fetchSupermarkets(),
        fetchCollectorRuns(),
      ]);

      setProducts(catalogData);
      setSupermarkets(superData);
      setCollectorRuns(runsData);

      // Find the true newest observation timestamp across all offers
      let latestIso: string | null = null;
      let latestMs = 0;
      for (const p of catalogData) {
        for (const o of p.Offers) {
          const ms = new Date(o.LastObservedAt).getTime();
          if (!Number.isNaN(ms) && ms > latestMs) {
            latestMs = ms;
            latestIso = o.LastObservedAt;
          }
        }
      }
      setLastUpdated(latestIso);
    } catch (err: any) {
      console.error('Failed to load application data:', err);
      setLoadError(err?.message || 'Unable to load verified catalog data from Supabase.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        freshnessTimestamp={lastUpdated}
        shoppingListCount={shoppingList.totalCount}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 space-y-4">
            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
            <p className="text-sm font-medium text-slate-500">Loading verified supermarket price intelligence...</p>
          </div>
        ) : loadError ? (
          <div className="bg-white rounded-3xl border border-rose-200 p-8 max-w-lg mx-auto my-12 text-center space-y-4 shadow-sm">
            <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
            <h3 className="font-display font-bold text-lg text-slate-900">Could Not Load Catalog</h3>
            <p className="text-xs text-slate-600">{loadError}</p>
            <button
              onClick={loadData}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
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
                onRefresh={loadData}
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
