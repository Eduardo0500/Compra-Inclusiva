/**
 * catalog.ts — funciones síncronas de acceso al catálogo.
 * Lee de getGlobalProducts() que apunta a la API si está configurada,
 * o a la constante PRODUCTS en modo demo/tests.
 * Las firmas son idénticas a las anteriores — ningún componente cambia.
 */
import { getGlobalProducts } from '../app/ProductsContext';
import { CATEGORIES as STATIC_CATEGORIES } from '../features/catalog/products';
import type { Product, ProductCategory } from '../types/catalog';

export interface CatalogQuery {
  search?:       string;
  category?:     ProductCategory | '';
  sort?:         'default' | 'low' | 'high' | 'name';
  availableOnly?: boolean;
}

export const formatPrice = (value: number): string =>
  `$${value.toLocaleString('es-CO')}`;

const normalize = (value: string): string =>
  value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');

export const priceInWords = (value: number): string => {
  if (value < 10)  return String(value);
  if (value < 100) return String(value);
  return value.toLocaleString('es-CO');
};

export function getAllProducts(): Product[] {
  return getGlobalProducts();
}

export function getProduct(id: string): Product | null {
  return getGlobalProducts().find(p => p.id === id) ?? null;
}

export function getCategories(): ProductCategory[] {
  // Categorías derivadas de los productos cargados
  const cats = [...new Set(getGlobalProducts().map(p => p.category))];
  return cats.length ? cats : STATIC_CATEGORIES;
}

export function queryProducts(query: CatalogQuery = {}): Product[] {
  const term     = normalize(query.search ?? '');
  const products = getGlobalProducts();
  const filtered = products.filter(p => {
    const catMatch  = !query.category || p.category === query.category;
    const haystack  = normalize([p.name, p.description, p.simpleDescription, p.category, ...p.tags].join(' '));
    const searchMatch = !term || haystack.includes(term);
    const availMatch  = query.availableOnly !== true || (p.available && p.stock > 0);
    return catMatch && searchMatch && availMatch;
  });
  if (query.sort === 'low')  return [...filtered].sort((a, b) => a.price - b.price);
  if (query.sort === 'high') return [...filtered].sort((a, b) => b.price - a.price);
  if (query.sort === 'name') return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return filtered;
}

export function relatedProducts(product: Product, limit = 3): Product[] {
  return getGlobalProducts()
    .filter(p => p.category === product.category && p.id !== product.id)
    .slice(0, limit);
}

export function cartLines(cart: Record<string, number>) {
  return getGlobalProducts().flatMap(p => {
    const qty = cart[p.id] ?? 0;
    return qty > 0
      ? [{ product: p, quantity: Math.min(qty, p.stock), subtotal: p.price * Math.min(qty, p.stock) }]
      : [];
  });
}

export function cartTotals(cart: Record<string, number>) {
  return cartLines(cart).reduce(
    (acc, l) => ({ count: acc.count + l.quantity, subtotal: acc.subtotal + l.subtotal }),
    { count: 0, subtotal: 0 }
  );
}
