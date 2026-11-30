import React, { useState, useMemo, useEffect } from 'react';
import { STANDARD_CATEGORIES, type VerifiedProduct, type Supermarket } from '../types';
import { ProductCard } from '../components/ProductCard';
import { EmptyState } from '../components/EmptyState';
import { Search, Filter, ArrowUpDown, X, ChevronLeft, ChevronRight } from 'lucide-react';

interface SearchPageProps {
  products: VerifiedProduct[];
  supermarkets: Supermarket[];
  initialQuery?: string;
  initialCategory?: string;
  onSelectProduct: (product: VerifiedProduct) => void;
  onAddToList: (productId: string) => void;
  isInList: (productId: string) => boolean;
}

const ITEMS_PER_PAGE = 24;

export const SearchPage: React.FC<SearchPageProps> = ({
  products,
  supermarkets,
  initialQuery = '',
  initialCategory = 'all',
  onSelectProduct,
  onAddToList,
  isInList,
}) => {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [selectedSupermarket, setSelectedSupermarket] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [onlyMultiStore, setOnlyMultiStore] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'price_asc' | 'price_desc' | 'name' | 'difference'>('price_asc');
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 180);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    setSearchQuery(initialQuery);
    setDebouncedQuery(initialQuery);
    setPage(1);
  }, [initialQuery]);

  useEffect(() => {
    setSelectedCategory(initialCategory || 'all');
    setPage(1);
  }, [initialCategory]);

  const categories = useMemo(() => {
    const set = new Set<string>(STANDARD_CATEGORIES);
    for (const p of products) {
      if (p.Category) set.add(p.Category);
    }
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products
      .filter(p => {
        if (debouncedQuery.trim()) {
          const q = debouncedQuery.toLowerCase();
          const matchesName = p.CanonicalName.toLowerCase().includes(q);
          const matchesBrand = p.Brand.toLowerCase().includes(q);
          const matchesCategory = p.Category.toLowerCase().includes(q);
          if (!matchesName && !matchesBrand && !matchesCategory) return false;
        }

        if (selectedSupermarket !== 'all') {
          if (!p.Offers.some(o => o.SupermarketSlug === selectedSupermarket)) return false;
        }

        if (selectedCategory !== 'all' && p.Category !== selectedCategory) {
          return false;
        }

        if (onlyMultiStore) {
          const storeCount = p.SupermarketCount ?? new Set(p.Offers.map(o => o.SupermarketSlug)).size;
          if (storeCount < 2) return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'price_asc':
            return a.MinPrice - b.MinPrice;
          case 'price_desc':
            return b.MinPrice - a.MinPrice;
          case 'difference':
            return b.PriceDifference - a.PriceDifference;
          case 'name':
          default:
            return a.CanonicalName.localeCompare(b.CanonicalName);
        }
      });
  }, [products, debouncedQuery, selectedSupermarket, selectedCategory, onlyMultiStore, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const handleCategoryChange = (cat: string) => {
    setSelectedCategory(cat);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
              {selectedCategory === 'all' ? 'All Verified Categories' : selectedCategory}
            </h1>
            <p className="text-xs text-slate-500">
              Filter by supermarket, category, multi-store matches, and verified LKR pricing.
            </p>
          </div>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full self-start sm:self-center tabular-nums">
            {filteredProducts.length} verified products
          </span>
        </div>

        {/* Search input */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by product name, brand, or category (e.g. Milk, Rice, Dilmah)..."
            className="w-full pl-11 pr-10 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:bg-white transition"
          />
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setPage(1);
              }}
              className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Category Quick Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={() => handleCategoryChange('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition border tabular-nums ${
              selectedCategory === 'all'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-300'
            }`}
          >
            All ({products.length})
          </button>
          {categories.map(cat => {
            const count = products.filter(p => p.Category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => handleCategoryChange(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition border tabular-nums ${
                  selectedCategory === cat
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-300'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {/* Filter & Sort Bar */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span>Store:</span>
              <select
                value={selectedSupermarket}
                onChange={(e) => {
                  setSelectedSupermarket(e.target.value);
                  setPage(1);
                }}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="all">All Supermarkets</option>
                {supermarkets.map(s => (
                  <option key={s.Slug} value={s.Slug} disabled={s.IntegrationStatus === 'blocked'}>
                    {s.Name} {s.IntegrationStatus === 'blocked' ? '(Blocked)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <input
                type="checkbox"
                checked={onlyMultiStore}
                onChange={(e) => {
                  setOnlyMultiStore(e.target.checked);
                  setPage(1);
                }}
                className="rounded text-emerald-600 focus:ring-emerald-500"
              />
              <span>Multi-store comparisons only</span>
            </label>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <span>Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as any);
                setPage(1);
              }}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="difference">Biggest Price Difference</option>
              <option value="name">Product Name (A-Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Range Header */}
      {filteredProducts.length > 0 && (
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span className="tabular-nums">
            Showing <strong className="text-slate-800">{(safePage - 1) * ITEMS_PER_PAGE + 1}</strong>–
            <strong className="text-slate-800">{Math.min(safePage * ITEMS_PER_PAGE, filteredProducts.length)}</strong> of{' '}
            <strong className="text-slate-800">{filteredProducts.length}</strong> products
          </span>
          <span>All prices in Sri Lankan Rupees (LKR)</span>
        </div>
      )}

      {/* Grid or Empty State */}
      {paginatedProducts.length === 0 ? (
        <EmptyState
          isSearching={true}
          title="No Products Match Your Filters"
          description="No verified supermarket items matched your current search or category filters. Try clearing your filters or searching another keyword."
          onRefresh={() => {
            setSearchQuery('');
            setSelectedSupermarket('all');
            setSelectedCategory('all');
            setOnlyMultiStore(false);
            setPage(1);
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {paginatedProducts.map(product => (
              <ProductCard
                key={product.Id}
                product={product}
                onSelect={onSelectProduct}
                onAddToList={onAddToList}
                inList={isInList(product.Id)}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                onClick={() => {
                  setPage(p => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                disabled={safePage === 1}
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:border-emerald-400 flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <span className="px-4 py-2 text-xs font-semibold text-slate-600 tabular-nums">
                Page {safePage} of {totalPages}
              </span>

              <button
                onClick={() => {
                  setPage(p => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                disabled={safePage === totalPages}
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:border-emerald-400 flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
