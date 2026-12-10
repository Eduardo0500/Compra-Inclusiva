import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAccessibility } from '../../app/AccessibilityContext';
import { useAuth } from '../../app/AuthContext';
import { useShop } from '../../app/ShopContext';
import { useProducts } from '../../app/ProductsContext';
import { formatPrice, getCategories } from '../../services/catalog';
import { needsForUser, type CatalogKind } from '../../services/identity';
import type { Product, ProductCategory } from '../../types/catalog';

type Sort = 'default' | 'low' | 'high' | 'name';

const normalize = (v: string) =>
  v.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');

export function useCatalogController(kind: CatalogKind) {
  const { user } = useAuth();
  const { addToCart } = useShop();
  const { prefs, announce } = useAccessibility();
  const { products: allProducts } = useProducts();   // ← reactivo a cambios de la API
  const [params] = useSearchParams();
  const [search, setSearch]     = useState(params.get('q') ?? '');
  const [category, setCategory] = useState<ProductCategory | ''>(
    (params.get('category') as ProductCategory | null) ?? ''
  );
  const [sort, setSort]   = useState<Sort>('default');
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    const nextCat = params.get('category') as ProductCategory | null;
    setSearch(params.get('q') ?? '');
    setCategory(nextCat && getCategories().includes(nextCat) ? nextCat : '');
  }, [params]);

  // Filtra directamente desde el contexto (reactivo)
  const products = useMemo(() => {
    const term = normalize(search);
    const filtered = allProducts.filter(p => {
      const catMatch    = !category || p.category === category;
      const haystack    = normalize([p.name, p.description, p.simpleDescription, p.category, ...p.tags].join(' '));
      const searchMatch = !term || haystack.includes(term);
      const availMatch  = p.available && p.stock > 0;
      return catMatch && searchMatch && availMatch;
    });
    if (sort === 'low')  return [...filtered].sort((a, b) => a.price - b.price);
    if (sort === 'high') return [...filtered].sort((a, b) => b.price - a.price);
    if (sort === 'name') return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return filtered;
  }, [allProducts, search, category, sort]);

  const needs    = needsForUser(user);
  const features = useMemo(() => ({
    visual:   kind === 'visual'   || kind === 'combinado',
    auditiva: kind === 'auditivo' || kind === 'combinado',
    motriz:   kind === 'motriz'   || kind === 'combinado',
    cognitiva:kind === 'cognitivo'|| kind === 'combinado',
  }), [kind]);

  const speak = useCallback((text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = 'es-CO';
      utt.rate  = 0.95;
      window.speechSynthesis.speak(utt);
    }
    announce(text);
  }, [announce]);

  const add = useCallback((product: Product, quantity = 1) => {
    const ok = addToCart(product.id, quantity);
    const text = ok
      ? `${quantity} ${product.name} agregado al carrito. Precio ${formatPrice(product.price)} cada uno.`
      : `No se pudo agregar ${product.name}. Revisa la disponibilidad.`;
    setStatus({ text, ok });
    announce(text);
    if (ok && prefs.readContent) {
      speak(`${product.name}. ${formatPrice(product.price)}. ${product.simpleDescription}. Agregado al carrito.`);
    }
    return ok;
  }, [addToCart, announce, prefs.readContent, speak]);

  const readProduct = useCallback((product: Product) => {
    speak(`${product.name}. ${formatPrice(product.price)}. ${product.description} ${product.details.join(' ')}`);
  }, [speak]);

  const resetFilters = useCallback(() => {
    setSearch(''); setCategory(''); setSort('default');
    announce('Filtros eliminados. Se muestran todos los productos.');
  }, [announce]);

  return {
    kind, needs, prefs, features, products, search, setSearch, category, setCategory,
    sort, setSort, status, setStatus, add, readProduct, speak, resetFilters,
  };
}

export type CatalogController = ReturnType<typeof useCatalogController>;
