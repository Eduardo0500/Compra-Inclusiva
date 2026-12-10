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
import type { Product } from '../types/catalog';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';
const USE_API  = Boolean(API_BASE);

interface ProductsContextValue {
  products:  Product[];
  loading:   boolean;
  reload:    () => Promise<void>;
}

const ProductsContext = createContext<ProductsContextValue>({
  products: STATIC_PRODUCTS,
  loading:  false,
  reload:   async () => { /* noop */ },
});

export function ProductsProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(STATIC_PRODUCTS);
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

  // Solo carga desde la red cuando hay API configurada
  useEffect(() => {
    if (USE_API) void reload();
  }, [reload]);

  const value = useMemo(() => ({ products, loading, reload }), [products, loading, reload]);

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
