import { useState, useEffect, useCallback } from 'react';

export interface ShoppingListItem {
  productId: string;
  quantity: number;
  addedAt: string;
}

const STORAGE_KEY = 'pricewise_lk_shopping_list_v1';

export function useShoppingList() {
  const [items, setItems] = useState<ShoppingListItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const addItem = useCallback((productId: string) => {
    setItems(prev => {
      const existing = prev.find(i => i.productId === productId);
      if (existing) {
        return prev.map(i =>
          i.productId === productId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { productId, quantity: 1, addedAt: new Date().toISOString() }];
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems(prev => prev.filter(i => i.productId !== productId));
      return;
    }
    setItems(prev =>
      prev.map(i => (i.productId === productId ? { ...i, quantity } : i))
    );
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems(prev => prev.filter(i => i.productId !== productId));
  }, []);

  const clearList = useCallback(() => {
    setItems([]);
  }, []);

  const isInList = useCallback(
    (productId: string) => items.some(i => i.productId === productId),
    [items]
  );

  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return {
    items,
    totalCount,
    addItem,
    updateQuantity,
    removeItem,
    clearList,
    isInList,
  };
}
