/**
 * ProductsContext — fuente única de productos.
 * Si VITE_API_BASE_URL está definida, carga desde la API al arrancar.
 * Si no, usa la constante PRODUCTS (modo demo / tests).
 * Expone lectura síncrona para que catalog.ts, el carrito y los catálogos
 * sigan funcionando igual.
 */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode,
} from 'react';
import { PRODUCTS as STATIC_PRODUCTS } from '../features/catalog/products';
import { safeStorage } from '../services/storage';
import type { Product } from '../types/catalog';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';
const USE_API  = Boolean(API_BASE);
const LOCAL_STOCK_KEY = 'products-stock';

/** En modo demo, recupera el stock guardado para que las compras sobrevivan a recargas. */
function loadInitialProducts(): Product[] {
  if (USE_API) return STATIC_PRODUCTS;
  const savedStock = safeStorage.get<Record<string, number>>(LOCAL_STOCK_KEY, {});
  return STATIC_PRODUCTS.map(p =>
    savedStock[p.id] !== undefined ? { ...p, stock: savedStock[p.id] } : p
  );
}

interface ProductsContextValue {
  products:  Product[];
  loading:   boolean;
  reload:    () => Promise<void>;
  /** Aplica un delta de stock a los productos (modo demo/local). */
  adjustStock: (deltas: Record<string, number>) => void;
}

const ProductsContext = createContext<ProductsContextValue>({
  products: STATIC_PRODUCTS,
  loading:  false,
  reload:   async () => { /* noop */ },
  adjustStock: () => { /* noop */ },
});

export function ProductsProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(loadInitialProducts);
  const [loading, setLoading]   = useState(false);  // sin API, carga es instantánea

  const reload = useCallback(async () => {
    if (!USE_API) return;   // modo demo: productos ya están en estado inicial
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/products`, { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as Product[];
      setProducts(data);
    } catch {
      setProducts(STATIC_PRODUCTS);
    } finally {
      setLoading(false);
    }
  }, []);

  const adjustStock = useCallback((deltas: Record<string, number>) => {
    setProducts(prev => prev.map(p => {
      const delta = deltas[p.id];
      if (delta === undefined) return p;
      return { ...p, stock: Math.max(0, p.stock + delta) };
    }));
  }, []);

  // Solo carga desde la red cuando hay API configurada
  useEffect(() => {
    if (USE_API) void reload();
  }, [reload]);

  // En modo demo, persiste el stock para que no se reinicie al recargar.
  useEffect(() => {
    if (USE_API) return;
    safeStorage.set(LOCAL_STOCK_KEY, Object.fromEntries(products.map(p => [p.id, p.stock])));
  }, [products]);

  const value = useMemo(
    () => ({ products, loading, reload, adjustStock }),
    [products, loading, reload, adjustStock]
  );

  return (
    <ProductsContext.Provider value={value}>
      {children}
    </ProductsContext.Provider>
  );
}

export function useProducts(): ProductsContextValue {
  return useContext(ProductsContext);
}

/** Acceso directo a la lista actual (para código no-React como catalog.ts) */
let _currentProducts: Product[] = STATIC_PRODUCTS;

export function setGlobalProducts(p: Product[]) {
  _currentProducts = p;
}

export function getGlobalProducts(): Product[] {
  return _currentProducts;
}
