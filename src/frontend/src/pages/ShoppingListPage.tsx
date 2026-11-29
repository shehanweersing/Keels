import React, { useMemo, useState } from 'react';
import type { VerifiedProduct, Supermarket } from '../types';
import type { ShoppingListItem } from '../hooks/useShoppingList';
import { formatPrice, getDisplayBrand, getPrimaryImage } from '../lib/formatters';
import {
  ClipboardList,
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface ShoppingListPageProps {
  products: VerifiedProduct[];
  supermarkets: Supermarket[];
  listItems: ShoppingListItem[];
  onAddItem: (productId: string) => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearList: () => void;
  onSelectProduct: (product: VerifiedProduct) => void;
}

export const ShoppingListPage: React.FC<ShoppingListPageProps> = ({
  products,
  supermarkets,
  listItems,
  onAddItem,
  onUpdateQuantity,
  onRemoveItem,
  onClearList,
  onSelectProduct,
}) => {
  const [quickQuery, setQuickQuery] = useState('');

  const productMap = useMemo(() => {
    const map = new Map<string, VerifiedProduct>();
    for (const p of products) map.set(p.Id, p);
    return map;
  }, [products]);

  const resolvedItems = useMemo(() => {
    return listItems
      .map(item => ({ item, product: productMap.get(item.productId) }))
      .filter((x): x is { item: ShoppingListItem; product: VerifiedProduct } => Boolean(x.product));
  }, [listItems, productMap]);

  const quickSearchResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        p =>
          p.CanonicalName.toLowerCase().includes(q) ||
          getDisplayBrand(p.Brand).toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [products, quickQuery]);

  // Compute store-by-store basket totals using ONLY verified positive prices
  const storeTotals = useMemo(() => {
    const slugs = ['cargills', 'arpico', 'keells'];
    return slugs.map(slug => {
      const storeMeta = supermarkets.find(s => s.Slug === slug);
      let total = 0;
      let availableCount = 0;

      for (const { item, product } of resolvedItems) {
        const offer = product.Offers.find(o => o.SupermarketSlug === slug && o.CurrentPrice > 0);
        if (offer) {
          total += offer.CurrentPrice * item.quantity;
          availableCount++;
        }
      }

      return {
        slug,
        name: storeMeta?.Name || slug,
        total,
        availableCount,
        totalItems: resolvedItems.length,
        isComplete: resolvedItems.length > 0 && availableCount === resolvedItems.length,
      };
    });
  }, [resolvedItems, supermarkets]);

  // Smart split-basket optimal total (cheapest verified offer per item)
  const splitOptimalTotal = useMemo(() => {
    return resolvedItems.reduce((sum, { item, product }) => {
      if (product.MinPrice > 0) {
        return sum + product.MinPrice * item.quantity;
      }
      return sum;
    }, 0);
  }, [resolvedItems]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-2">
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Saved Locally in Your Browser</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Smart Shopping List
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Build your grocery basket from verified supermarket products and compare total costs across Cargills, Arpico, and Keells.
            </p>
          </div>

          {resolvedItems.length > 0 && (
            <button
              onClick={onClearList}
              className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs border border-rose-200 transition self-start md:self-center flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear List</span>
            </button>
          )}
        </div>

        {/* Quick Add Search */}
        <div className="mt-6 relative">
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Quick-add verified products (e.g. Milk, Rice, Biscuits, Tea)..."
            className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
          />
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />

          {quickSearchResults.length > 0 && (
            <div className="mt-2 bg-white rounded-2xl border border-slate-200 shadow-lg divide-y divide-slate-100 overflow-hidden">
              {quickSearchResults.map(p => (
                <div
                  key={p.Id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-sm text-slate-900 block truncate">
                      {p.CanonicalName}
                    </span>
                    <span className="text-xs text-slate-500">
                      {getDisplayBrand(p.Brand)} • {p.Category} • From {formatPrice(p.MinPrice)}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      onAddItem(p.Id);
                      setQuickQuery('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {resolvedItems.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-10 text-center shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-4">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h3 className="font-display text-lg font-bold text-slate-900">Your Shopping List is Empty</h3>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Use the search bar above or click &ldquo;Add to List&rdquo; on any product card to compare basket totals across supermarkets.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: List Items */}
          <div className="lg:col-span-2 space-y-3">
            {resolvedItems.map(({ item, product }) => {
              const imgUrl = getPrimaryImage(product);
              return (
                <div
                  key={product.Id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div
                      onClick={() => onSelectProduct(product)}
                      className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-100 p-1.5 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={product.CanonicalName}
                          className="max-h-full max-w-full object-contain mix-blend-multiply"
                        />
                      ) : (
                        <ShoppingBag className="w-6 h-6 text-slate-300" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {getDisplayBrand(product.Brand)} • {product.Quantity > 0 ? `${product.Quantity} ${product.Unit}` : product.Unit}
                      </span>
                      <h4
                        onClick={() => onSelectProduct(product)}
                        className="font-display font-bold text-sm text-slate-900 hover:text-emerald-700 cursor-pointer truncate"
                      >
                        {product.CanonicalName}
                      </h4>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                        {product.Offers.map(o => (
                          <span
                            key={o.StoreProductId}
                            className={`px-2 py-0.5 rounded border tabular-nums ${
                              o.CurrentPrice === product.MinPrice
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                          >
                            {o.SupermarketName.split(' ')[0]}: {formatPrice(o.CurrentPrice)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Quantity & Subtotal */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1">
                      <button
                        onClick={() => onUpdateQuantity(product.Id, item.quantity - 1)}
                        className="w-7 h-7 rounded-lg bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center shadow-2xs"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-bold tabular-nums">{item.quantity}</span>
                      <button
                        onClick={() => onUpdateQuantity(product.Id, item.quantity + 1)}
                        className="w-7 h-7 rounded-lg bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center shadow-2xs"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-right min-w-[95px]">
                      <span className="text-[10px] text-slate-400 block">Best Est.</span>
                      <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                        {formatPrice(product.MinPrice * item.quantity)}
                      </span>
                    </div>

                    <button
                      onClick={() => onRemoveItem(product.Id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Store Comparison Summary */}
          <div className="space-y-4">
            <div className="bg-gradient-to-br from-emerald-900 to-slate-900 text-white rounded-3xl p-6 shadow-md">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold uppercase tracking-wider">
                <Sparkles className="w-4 h-4" />
                <span>Smart Split-Basket Total</span>
              </div>
              <div className="mt-2 font-display text-3xl font-extrabold tabular-nums">
                {formatPrice(splitOptimalTotal)}
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Lowest verified cost when buying each of your {resolvedItems.length} item(s) at its cheapest supermarket.
              </p>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-sm space-y-3">
              <h3 className="font-display font-bold text-sm text-slate-900">Single-Store Totals</h3>
              {storeTotals.map(st => (
                <div
                  key={st.slug}
                  className={`p-3.5 rounded-2xl border ${
                    st.isComplete
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-slate-50 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900">{st.name}</span>
                    <span className="text-base font-extrabold text-slate-900 tabular-nums">
                      {st.availableCount > 0 ? formatPrice(st.total) : 'Price unavailable'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs">
                    {st.isComplete ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                    )}
                    <span className="text-slate-600 tabular-nums">
                      {st.availableCount} of {st.totalItems} items available at this store
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
