/**
 * AdminPage — panel exclusivo de administración.
 * Pestañas: Dashboard | Productos (CRUD) | Usuarios
 * Lee y guarda datos en la API cuando VITE_API_BASE_URL está definida,
 * o en localStorage como fallback (modo demo sin servidor).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import { useUserRegistry } from '../../app/UserRegistryContext';
import { useAccessibility } from '../../app/AccessibilityContext';
import { useProducts } from '../../app/ProductsContext';
import { LEVEL_LABELS } from '../../services/identity';
import { formatPrice } from '../../services/catalog';
import { CATEGORIES } from '../../features/catalog/products';
import type { Order, Product, ProductCategory } from '../../types/catalog';
import type { AccessibilityPreferences } from '../../types/accessibility';
import type { DisabilityLevelData, User } from '../../types/user';
import styles from './AdminPage.module.css';

/* ── API base ────────────────────────────────────────────────────────────── */
const API = import.meta.env.VITE_API_BASE_URL ?? '';
const USE_API = Boolean(API);

async function apiFetch<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error ?? `Error ${res.status}`);
  }
  return res.json() as Promise<T>;
}

/* ── Helpers ─────────────────────────────────────────────────────────────── */
const DISABILITY_LABELS: Record<string, string> = {
  visual:'Visual', auditiva:'Auditiva', motriz:'Motriz',
  cognitiva:'Cognitiva', ninguna:'Ninguna', no_indica:'No indicada',
};

function prefsResumen(p: AccessibilityPreferences): string {
  const a: string[] = [];
  if (p.highContrast)    a.push('Alto contraste');
  if (p.largeButtons)    a.push('Botones grandes');
  if (p.captions)        a.push('Subtítulos');
  if (p.signLanguage)    a.push('Lengua de señas');
  if (p.visualAlerts)    a.push('Alertas visuales');
  if (p.simpleLanguage)  a.push('Lenguaje simple');
  if (p.textScale !== 1) a.push(`Texto ${p.textScale * 100}%`);
  return a.length ? a.join(', ') : 'Ninguna';
}

function levelsResumen(levels?: Partial<Record<string, DisabilityLevelData>>): string {
  if (!levels || !Object.keys(levels).length) return '—';
  return Object.entries(levels).map(([k, v]) => `${k}: ${LEVEL_LABELS[v!.level]}`).join(', ');
}

function formatFecha(iso?: string): string {
  if (!iso) return '—';
  try { return new Intl.DateTimeFormat('es-ES', { dateStyle:'short', timeStyle:'short' }).format(new Date(iso)); }
  catch { return iso; }
}

/* ── Diálogo de confirmación ─────────────────────────────────────────────── */
function ConfirmDialog({ title='Confirmar', message, onConfirm, onCancel }: {
  title?: string; message: string; onConfirm: () => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="dlg-title"
      onKeyDown={e => e.key === 'Escape' && onCancel()}>
      <div className={styles.dialog}>
        <h2 id="dlg-title">{title}</h2>
        <p>{message}</p>
        <div className={styles.dialogActions}>
          <button ref={ref} className="btn btn-primary" onClick={onConfirm}>Confirmar</button>
          <button className="btn btn-ghost" onClick={onCancel}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   Sugerencias de imagen por categoría
   ═══════════════════════════════════════════════════════════════════ */
const IMAGE_SUGGESTIONS: Partial<Record<ProductCategory, string[]>> = {
  'Alimentos': [
    'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400',
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400',
    'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400',
  ],
  'Bebidas': [
    'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=400',
    'https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=400',
  ],
  'Limpieza': [
    'https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400',
    'https://images.unsplash.com/photo-1585421514738-01798e348b17?w=400',
  ],
  'Higiene personal': [
    'https://images.unsplash.com/photo-1584305574647-0cc949a2bb9f?w=400',
    'https://images.unsplash.com/photo-1584464491033-06628f3a6b7b?w=400',
  ],
  'Productos para el hogar': [
    'https://images.unsplash.com/photo-1565814329452-e1efa11c5b89?w=400',
    'https://images.unsplash.com/photo-1558618047-3c8c76ca7d13?w=400',
  ],
  'Cuidado personal': [
    'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400',
    'https://images.unsplash.com/photo-1607613009820-a29f7bb81c04?w=400',
  ],
};

/* ═══════════════════════════════════════════════════════════════════
   PESTAÑA: Dashboard
   ═══════════════════════════════════════════════════════════════════ */
function DashboardTab({ users, products }: { users: User[]; products: Product[] }) {
  const totalUsers  = users.filter(u => u.role === 'user').length;
  const withDisab   = users.filter(u => u.disabilities.some(d => d !== 'ninguna' && d !== 'no_indica')).length;
  const withConsent = users.filter(u => u.disabilityConsent).length;
  const activeProds = products.filter(p => p.available).length;
  const lowStock    = products.filter(p => p.available && p.stock <= 5).length;

  const byDisability: Record<string, number> = {};
  users.forEach(u => {
    if (u.disabilityConsent) u.disabilities.forEach(d => {
      if (d !== 'ninguna' && d !== 'no_indica') byDisability[d] = (byDisability[d] ?? 0) + 1;
    });
  });

  return (
    <section aria-labelledby="tab-title">
      <h2 id="tab-title" className={styles.tabTitle}>Resumen general</h2>
      <div className={styles.statGrid}>
        <StatCard label="Usuarios registrados" value={totalUsers} />
        <StatCard label="Con discapacidad" value={withDisab} />
        <StatCard label="Con consentimiento" value={withConsent} />
        <StatCard label="Productos activos" value={activeProds} />
        <StatCard label="Poco stock (≤5)" value={lowStock} color={lowStock > 0 ? 'warn' : 'ok'} />
      </div>
      {Object.keys(byDisability).length > 0 && (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Usuarios por discapacidad</h3>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <caption className="sr-only">Distribución por tipo de discapacidad</caption>
              <thead><tr><th scope="col">Tipo</th><th scope="col">Usuarios</th></tr></thead>
              <tbody>
                {Object.entries(byDisability).map(([d, n]) => (
                  <tr key={d}><td>{DISABILITY_LABELS[d] ?? d}</td><td>{n}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color?: 'warn' | 'ok' }) {
  return (
    <div className={styles.statCard} role="region" aria-label={label}>
      <p className={`${styles.statValue} ${color === 'warn' ? styles.warn : color === 'ok' ? styles.ok : ''}`}>{value}</p>
      <p className={styles.statLabel}>{label}</p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   Formulario de producto
   ═══════════════════════════════════════════════════════════════════ */
type ProductDraft = Omit<Product, 'id'> & { id: string };

const EMPTY: ProductDraft = {
  id:'', name:'', description:'', simpleDescription:'', details:[], transcript:'',
  price:0, category:'Alimentos' as ProductCategory, available:true, stock:0,
  image:'', imageAlt:'', icon:'', tags:[],
};

function ProductForm({ initial, categories, onSave, onCancel, saving }: {
  initial: ProductDraft | null;
  categories: string[];
  onSave: (d: ProductDraft, isNew: boolean) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const isNew = !initial?.id;
  const [draft, setDraft] = useState<ProductDraft>(initial ?? { ...EMPTY });
  const [errors, setErrors] = useState<Partial<Record<keyof ProductDraft, string>>>({});
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titleRef.current?.focus(); }, []);

  const set = <K extends keyof ProductDraft>(k: K, v: ProductDraft[K]) => {
    setDraft(p => ({ ...p, [k]: v }));
    setErrors(e => ({ ...e, [k]: undefined }));
  };

  const validate = (): boolean => {
    const e: Partial<Record<keyof ProductDraft, string>> = {};
    if (!draft.name.trim())              e.name = 'El nombre es obligatorio.';
    if (draft.price < 0)                 e.price = 'El precio debe ser ≥ 0.';
    if (!Number.isInteger(draft.stock) || draft.stock < 0) e.stock = 'El stock debe ser un entero ≥ 0.';
    if (!draft.simpleDescription.trim()) e.simpleDescription = 'La descripción simple es obligatoria.';
    if (!draft.imageAlt.trim())          e.imageAlt = 'El texto alternativo es obligatorio.';
    if (!draft.transcript.trim())        e.transcript = 'El transcript es obligatorio.';
    if (!draft.category)                 e.category = 'Selecciona una categoría.';
    if (isNew && !draft.id.trim())       e.id = 'El identificador es obligatorio.';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = (e: React.FormEvent) => { e.preventDefault(); if (validate()) onSave(draft, isNew); };

  const ErrMsg = ({ field }: { field: keyof ProductDraft }) =>
    errors[field] ? <span className="error-msg" role="alert" id={`pf-${field}-err`}><span aria-hidden="true">⚠</span> {errors[field]}</span> : null;

  return (
    <div className={styles.formCard}>
      <h2 ref={titleRef} tabIndex={-1} style={{ outline:'none', marginBottom:'1rem' }}>
        {isNew ? '➕ Nuevo producto' : `✏️ Editar: ${initial?.name}`}
      </h2>
      <form noValidate onSubmit={submit} className={styles.productForm}>
        {isNew && (
          <div className="field">
            <label htmlFor="pf-id">ID único <span aria-hidden="true" style={{ color:'var(--color-error)' }}>*</span></label>
            <span className="hint">Solo letras, números y guiones. No se puede cambiar después.</span>
            <input id="pf-id" value={draft.id} aria-invalid={errors.id ? 'true' : undefined}
              aria-describedby={errors.id ? 'pf-id-err' : undefined}
              onChange={e => set('id', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,''))} />
            <ErrMsg field="id" />
          </div>
        )}

        {/* Nombre */}
        <div className="field">
          <label htmlFor="pf-name">Nombre <span aria-hidden="true" style={{ color:'var(--color-error)' }}>*</span></label>
          <input id="pf-name" value={draft.name} aria-invalid={errors.name ? 'true' : undefined}
            onChange={e => set('name', e.target.value)} />
          <ErrMsg field="name" />
        </div>

        {/* Precio y stock en fila */}
        <div style={{ display:'flex', gap:'1rem', flexWrap:'wrap' }}>
          <div className="field" style={{ flex:'1 1 140px' }}>
            <label htmlFor="pf-price">Precio <span aria-hidden="true" style={{ color:'var(--color-error)' }}>*</span></label>
            <input id="pf-price" type="number" min={0} step={100} value={draft.price}
              aria-invalid={errors.price ? 'true' : undefined}
              onChange={e => set('price', Number(e.target.value))} />
            <ErrMsg field="price" />
          </div>
          <div className="field" style={{ flex:'1 1 140px' }}>
            <label htmlFor="pf-stock">Stock <span aria-hidden="true" style={{ color:'var(--color-error)' }}>*</span></label>
            <input id="pf-stock" type="number" min={0} step={1} value={draft.stock}
              aria-invalid={errors.stock ? 'true' : undefined}
              onChange={e => set('stock', parseInt(e.target.value,10) || 0)} />
            <ErrMsg field="stock" />
          </div>
        </div>

        {/* Categoría y disponible */}
        <div style={{ display:'flex', gap:'1rem', flexWrap:'wrap', alignItems:'flex-end' }}>
          <div className="field" style={{ flex:'1 1 180px', marginBottom:0 }}>
            <label htmlFor="pf-cat">Categoría <span aria-hidden="true" style={{ color:'var(--color-error)' }}>*</span></label>
            <select id="pf-cat" value={draft.category}
              onChange={e => set('category', e.target.value as ProductCategory)}>
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <ErrMsg field="category" />
          </div>
          <div className={styles.checkRow} style={{ marginBottom:'1.2rem' }}>
            <input id="pf-available" type="checkbox" checked={draft.available}
              onChange={e => set('available', e.target.checked)} />
            <label htmlFor="pf-available">Disponible en catálogo</label>
          </div>
        </div>

        {/* Descripción simple — obligatoria */}
        <div className="field">
          <label htmlFor="pf-simple">Descripción simple <span aria-hidden="true" style={{ color:'var(--color-error)' }}>*</span></label>
          <span className="hint">Obligatoria — la usan el catálogo cognitivo y el asistente.</span>
          <input id="pf-simple" value={draft.simpleDescription}
            aria-invalid={errors.simpleDescription ? 'true' : undefined}
            onChange={e => set('simpleDescription', e.target.value)} />
          <ErrMsg field="simpleDescription" />
        </div>

        {/* Descripción completa */}
        <div className="field">
          <label htmlFor="pf-desc">Descripción completa</label>
          <textarea id="pf-desc" value={draft.description} rows={3}
            onChange={e => set('description', e.target.value)} />
        </div>

        {/* Transcript — obligatorio */}
        <div className="field">
          <label htmlFor="pf-transcript">Transcript <span aria-hidden="true" style={{ color:'var(--color-error)' }}>*</span></label>
          <span className="hint">Obligatorio — se lee en voz alta en el catálogo auditivo.</span>
          <textarea id="pf-transcript" value={draft.transcript} rows={2}
            aria-invalid={errors.transcript ? 'true' : undefined}
            onChange={e => set('transcript', e.target.value)} />
          <ErrMsg field="transcript" />
        </div>

        {/* Imagen */}
        <div className="field">
          <label htmlFor="pf-image">URL de imagen</label>
          <span className="hint">Pega una URL real (jpg, png, webp).</span>
          <input id="pf-image" type="url" placeholder="https://ejemplo.com/imagen.jpg"
            value={draft.image.startsWith('data:') ? '' : draft.image}
            onChange={e => set('image', e.target.value)} />
          {draft.image && !draft.image.startsWith('data:') && (
            <img src={draft.image} alt={draft.imageAlt || 'Vista previa'}
              style={{ marginTop:'.4rem', maxWidth:200, maxHeight:150, borderRadius:6, border:'1px solid var(--color-border)', display:'block' }}
              onError={e => { (e.target as HTMLImageElement).style.display='none'; }}
              onLoad={e => { (e.target as HTMLImageElement).style.display='block'; }} />
          )}
          {IMAGE_SUGGESTIONS[draft.category] && (
            <details style={{ marginTop:'.4rem', fontSize:'.82rem' }}>
              <summary style={{ cursor:'pointer', color:'var(--color-primary)', fontWeight:600 }}>
                💡 Sugerencias para {draft.category}
              </summary>
              <div style={{ display:'flex', flexDirection:'column', gap:'.25rem', marginTop:'.3rem' }}>
                {IMAGE_SUGGESTIONS[draft.category]!.map((url, i) => (
                  <button key={i} type="button"
                    style={{ textAlign:'left', background:'none', border:'1px solid var(--color-border)', borderRadius:6, padding:'.25rem .5rem', cursor:'pointer', fontSize:'.75rem', color:'var(--color-primary)' }}
                    onClick={() => set('image', url)}>
                    {url.length > 55 ? url.slice(0,55)+'…' : url}
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>

        {/* imageAlt — obligatorio */}
        <div className="field">
          <label htmlFor="pf-alt">Texto alternativo <span aria-hidden="true" style={{ color:'var(--color-error)' }}>*</span></label>
          <span className="hint">Describe la imagen para lectores de pantalla.</span>
          <input id="pf-alt" value={draft.imageAlt}
            aria-invalid={errors.imageAlt ? 'true' : undefined}
            onChange={e => set('imageAlt', e.target.value)} />
          <ErrMsg field="imageAlt" />
        </div>

        {/* Detalles */}
        <div className="field">
          <label htmlFor="pf-details">Detalles (uno por línea)</label>
          <textarea id="pf-details" value={draft.details.join('\n')} rows={3}
            onChange={e => set('details', e.target.value.split('\n').filter(Boolean))} />
        </div>

        {/* Tags */}
        <div className="field">
          <label htmlFor="pf-tags">Etiquetas (separadas por comas)</label>
          <input id="pf-tags" type="text" value={draft.tags.join(', ')}
            onChange={e => set('tags', e.target.value.split(',').map(t=>t.trim()).filter(Boolean))} />
        </div>

        <div className={styles.formActions}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : (isNew ? 'Crear producto' : 'Guardar cambios')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancelar</button>
        </div>
      </form>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   PESTAÑA: Productos — conectada a la API
   ═══════════════════════════════════════════════════════════════════ */
function ProductsTab({ announce, onProductsChanged }: {
  announce: (m: string) => void;
  onProductsChanged: () => Promise<void>;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading]   = useState(true);
  const [apiError, setApiError] = useState('');
  const [search, setSearch]     = useState('');
  const [catFilter, setCatFilter] = useState<ProductCategory | ''>('');
  const [editing, setEditing]   = useState<ProductDraft | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving]     = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [toast, setToast]       = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    announce(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Cargar productos al montar (API o local)
  const load = useCallback(async () => {
    setLoading(true);
    setApiError('');
    try {
      if (USE_API) {
        const data = await apiFetch<Product[]>('/api/products/admin/list');
        setProducts(data);
      } else {
        const { PRODUCTS } = await import('../../features/catalog/products');
        setProducts(PRODUCTS);
      }
    } catch (e) {
      setApiError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleSave = async (draft: ProductDraft, isNew: boolean) => {
    setSaving(true);
    try {
      if (USE_API) {
        if (isNew) {
          await apiFetch<Product>('/api/products/admin', {
            method: 'POST',
            body: JSON.stringify({ ...draft, price: Number(draft.price), stock: Number(draft.stock) }),
          });
        } else {
          await apiFetch<Product>(`/api/products/admin/${draft.id}`, {
            method: 'PUT',
            body: JSON.stringify({ ...draft, price: Number(draft.price), stock: Number(draft.stock) }),
          });
        }
        await load();
        await onProductsChanged();  // actualiza el catálogo de usuarios
      } else {
        // Modo local: actualizar estado en memoria
        const prod: Product = { ...draft, price: Number(draft.price), stock: Number(draft.stock) };
        if (isNew) setProducts(prev => [prod, ...prev]);
        else setProducts(prev => prev.map(p => p.id === prod.id ? prod : p));
      }
      setEditing(null);
      setCreating(false);
      showToast(isNew ? `Producto "${draft.name}" creado.` : `Producto "${draft.name}" actualizado.`);
    } catch (e) {
      showToast(`Error: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (USE_API) {
        await apiFetch(`/api/products/admin/${confirmDelete.id}`, { method: 'DELETE' });
        await load();
        await onProductsChanged();
      } else {
        setProducts(prev => prev.filter(p => p.id !== confirmDelete.id));
      }
      showToast(`"${confirmDelete.name}" eliminado.`);
    } catch (e) {
      showToast(`Error: ${(e as Error).message}`);
    }
    setConfirmDelete(null);
  };

  const toggleAvail = async (p: Product) => {
    try {
      if (USE_API) {
        await apiFetch(`/api/products/admin/${p.id}/availability`, {
          method: 'PATCH',
          body: JSON.stringify({ available: !p.available }),
        });
        await load();
        await onProductsChanged();
      } else {
        setProducts(prev => prev.map(x => x.id === p.id ? { ...x, available: !x.available } : x));
      }
      showToast(`${p.name} ${!p.available ? 'habilitado' : 'deshabilitado'}.`);
    } catch (e) { showToast(`Error: ${(e as Error).message}`); }
  };

  const updateStock = async (p: Product, delta: number) => {
    const next = Math.max(0, p.stock + delta);
    try {
      if (USE_API) {
        await apiFetch(`/api/products/admin/${p.id}/stock`, {
          method: 'PATCH',
          body: JSON.stringify({ stock: next }),
        });
        setProducts(prev => prev.map(x => x.id === p.id ? { ...x, stock: next } : x));
      } else {
        setProducts(prev => prev.map(x => x.id === p.id ? { ...x, stock: next } : x));
      }
    } catch (e) { showToast(`Error: ${(e as Error).message}`); }
  };

  const filtered = products.filter(p => {
    const q = search.toLowerCase();
    return (!q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      && (!catFilter || p.category === catFilter);
  });

  if (creating) return <ProductForm initial={null} categories={CATEGORIES} onSave={handleSave} onCancel={() => setCreating(false)} saving={saving} />;
  if (editing)  return <ProductForm initial={editing} categories={CATEGORIES} onSave={handleSave} onCancel={() => setEditing(null)} saving={saving} />;

  return (
    <section aria-labelledby="tab-title">
      {confirmDelete && (
        <ConfirmDialog title="Eliminar producto"
          message={`¿Eliminar "${confirmDelete.name}"? Esta acción no se puede deshacer.`}
          onConfirm={handleDelete} onCancel={() => setConfirmDelete(null)} />
      )}

      <div className={styles.tabHeader}>
        <h2 id="tab-title" className={styles.tabTitle}>
          Productos {!loading && `(${products.length})`}
          {USE_API && <span style={{ fontSize:'.72rem', color:'var(--color-success)', marginLeft:'.5rem', fontWeight:400 }}>● API</span>}
        </h2>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>➕ Nuevo producto</button>
      </div>

      {toast && <p className="feedback feedback-ok" role="status"><span aria-hidden="true">✓</span> {toast}</p>}
      {apiError && <p className="feedback" style={{ background:'var(--color-error)', color:'#fff' }} role="alert">⚠ {apiError}</p>}

      <div className={styles.filterRow}>
        <div className="field" style={{ flex:'1 1 220px', marginBottom:0 }}>
          <label htmlFor="prod-search">Buscar producto</label>
          <input id="prod-search" type="search" value={search} placeholder="Nombre o categoría…"
            onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="field" style={{ flex:'1 1 180px', marginBottom:0 }}>
          <label htmlFor="prod-cat">Categoría</label>
          <select id="prod-cat" value={catFilter}
            onChange={e => setCatFilter(e.target.value as ProductCategory | '')}>
            <option value="">Todas</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <p role="status" style={{ padding:'2rem', textAlign:'center', color:'var(--color-text-muted)' }}>Cargando productos…</p>
      ) : filtered.length === 0 ? (
        <p role="status" className={styles.emptyMsg}>Sin resultados.</p>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table} aria-label="Lista de productos">
            <caption className="sr-only">Productos del catálogo</caption>
            <thead>
              <tr>
                <th scope="col">Imagen</th>
                <th scope="col">Nombre</th>
                <th scope="col">Categoría</th>
                <th scope="col">Precio</th>
                <th scope="col">Stock</th>
                <th scope="col">Estado</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p, i) => (
                <tr key={p.id} className={i % 2 === 1 ? styles.zebra : ''}>
                  <td>
                    <img src={p.image} alt={p.imageAlt} className={styles.tableThumb}
                      onError={e => { (e.target as HTMLImageElement).style.opacity='0.3'; }} />
                  </td>
                  <td className={styles.bold}>{p.name}</td>
                  <td>{p.category}</td>
                  <td>{formatPrice(p.price)}</td>
                  <td>
                    <div className={styles.stockControls}>
                      <button className={styles.stockBtn} aria-label={`Reducir stock de ${p.name}`} onClick={() => updateStock(p,-1)}>−</button>
                      <span className={p.stock <= 5 ? styles.stockLow : styles.stockOk}>{p.stock}</span>
                      <button className={styles.stockBtn} aria-label={`Aumentar stock de ${p.name}`} onClick={() => updateStock(p,1)}>+</button>
                    </div>
                  </td>
                  <td>
                    <button
                      className={p.available ? styles.availBtn : styles.unavailBtn}
                      aria-pressed={p.available}
                      aria-label={`${p.name}: ${p.available ? 'disponible' : 'inactivo'}`}
                      onClick={() => toggleAvail(p)}>
                      {p.available ? '✔ Activo' : '✘ Inactivo'}
                    </button>
                  </td>
                  <td>
                    <div className={styles.actionGroup}>
                      <button className={styles.editBtn} aria-label={`Editar ${p.name}`} onClick={() => setEditing({ ...p })}>✏️ Editar</button>
                      <button className={styles.deleteBtn} aria-label={`Eliminar ${p.name}`} onClick={() => setConfirmDelete(p)}>🗑 Eliminar</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   PESTAÑA: Usuarios — conectada a la API
   ═══════════════════════════════════════════════════════════════════ */
function UsersTab({ localUsers, localRemove, announce }: {
  localUsers: User[];
  localRemove: (id: string) => void;
  announce: (m: string) => void;
}) {
  const [users, setUsers]       = useState<User[]>([]);
  const [loading, setLoading]   = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroDisc, setFiltroDisc] = useState('');
  const [confirmUser, setConfirmUser] = useState<User | null>(null);
  const [toast, setToast]       = useState('');

  const showToast = (msg: string) => { setToast(msg); announce(msg); setTimeout(()=>setToast(''), 3000); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (USE_API) {
        const data = await apiFetch<User[]>('/api/admin/users');
        setUsers(data.filter(u => u.role !== 'admin'));
      } else {
        setUsers(localUsers.filter(u => u.role !== 'admin'));
      }
    } catch { setUsers(localUsers.filter(u => u.role !== 'admin')); }
    setLoading(false);
  }, [localUsers]);

  useEffect(() => { void load(); }, [load]);

  const handleRemove = async (u: User) => {
    try {
      if (USE_API) {
        await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
        await load();
      } else {
        localRemove(u.id);
        setUsers(prev => prev.filter(x => x.id !== u.id));
      }
      showToast(`Usuario "${u.name}" eliminado.`);
    } catch (e) { showToast(`Error: ${(e as Error).message}`); }
    setConfirmUser(null);
  };

  const filtrados = users.filter(u => {
    const q = busqueda.toLowerCase();
    return (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
      && (!filtroDisc || u.disabilities.includes(filtroDisc as never));
  });

  return (
    <section aria-labelledby="tab-title">
      {confirmUser && (
        <ConfirmDialog title="Eliminar usuario"
          message={`¿Eliminar a "${confirmUser.name}"? Esta acción no se puede deshacer.`}
          onConfirm={() => handleRemove(confirmUser)} onCancel={() => setConfirmUser(null)} />
      )}

      <h2 id="tab-title" className={styles.tabTitle}>
        Usuarios registrados
        {USE_API && <span style={{ fontSize:'.72rem', color:'var(--color-success)', marginLeft:'.5rem', fontWeight:400 }}>● API</span>}
      </h2>

      {toast && <p className="feedback feedback-ok" role="status"><span aria-hidden="true">✓</span> {toast}</p>}

      <div className={styles.filterRow}>
        <div className="field" style={{ flex:'1 1 200px', marginBottom:0 }}>
          <label htmlFor="admin-buscar">Buscar</label>
          <input id="admin-buscar" type="search" value={busqueda} placeholder="Nombre o correo…"
            onChange={e => setBusqueda(e.target.value)} />
        </div>
        <div className="field" style={{ flex:'1 1 180px', marginBottom:0 }}>
          <label htmlFor="admin-disc">Discapacidad</label>
          <select id="admin-disc" value={filtroDisc} onChange={e => setFiltroDisc(e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(DISABILITY_LABELS).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      <p role="status" className={styles.countNote}>{filtrados.length} de {users.length} usuarios</p>

      {loading ? (
        <p role="status" style={{ padding:'2rem', textAlign:'center', color:'var(--color-text-muted)' }}>Cargando usuarios…</p>
      ) : filtrados.length === 0 ? (
        <p role="status" className={styles.emptyMsg}>Sin resultados.</p>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table} aria-label="Lista de usuarios">
            <caption className="sr-only">Usuarios registrados con sus datos de accesibilidad</caption>
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Correo</th>
                <th scope="col">Discapacidad</th>
                <th scope="col">Consentimiento</th>
                <th scope="col">Niveles</th>
                <th scope="col">Preferencias</th>
                <th scope="col">Registro</th>
                <th scope="col">Acción</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((u, i) => {
                const disc = u.disabilities.map(d => DISABILITY_LABELS[d] ?? d).join(', ') || '—';
                return (
                  <tr key={u.id} className={i % 2 === 1 ? styles.zebra : ''}>
                    <td className={styles.bold}>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      {u.disabilities.some(d => d !== 'ninguna' && d !== 'no_indica')
                        ? <span className={styles.badge}>{disc}</span>
                        : <span className={styles.muted}>{disc}</span>}
                    </td>
                    <td>{u.disabilityConsent ? <span className={styles.ok}>✔ Sí</span> : <span className={styles.muted}>✘ No</span>}</td>
                    <td className={styles.small}>{levelsResumen(u.disabilityLevels)}</td>
                    <td className={styles.small}>{prefsResumen(u.accessibilityPreferences)}</td>
                    <td className={styles.small}>{formatFecha(u.registeredAt)}</td>
                    <td>
                      <button className={styles.deleteBtn} aria-label={`Eliminar ${u.name}`}
                        onClick={() => setConfirmUser(u)}>Eliminar</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   PESTAÑA: Pedidos — historial de compras
   ═══════════════════════════════════════════════════════════════════ */
const LOCAL_ORDERS_KEY = 'compra-facil:orders-by-user';
const ORDER_STATUSES: Order['status'][] = ['Confirmado', 'Preparando', 'Entregado', 'Cancelado'];

function readLocalOrders(): Order[] {
  try {
    const grouped = JSON.parse(localStorage.getItem(LOCAL_ORDERS_KEY) ?? '{}') as Record<string, Order[]>;
    return Object.values(grouped).flat().sort((a, b) => b.date.localeCompare(a.date));
  } catch {
    return [];
  }
}

function writeLocalOrderStatus(orderId: string, status: Order['status']) {
  try {
    const grouped = JSON.parse(localStorage.getItem(LOCAL_ORDERS_KEY) ?? '{}') as Record<string, Order[]>;
    for (const key of Object.keys(grouped)) {
      grouped[key] = grouped[key].map(o => o.id === orderId ? { ...o, status } : o);
    }
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(grouped));
  } catch { /* almacenamiento no disponible */ }
}

function OrdersTab({ users, announce, onProductsChanged }: {
  users: User[];
  announce: (m: string) => void;
  onProductsChanged: () => Promise<void>;
}) {
  const [orders, setOrders]       = useState<Order[]>([]);
  const [loading, setLoading]     = useState(true);
  const [apiError, setApiError]   = useState('');
  const [busqueda, setBusqueda]   = useState('');
  const [estado, setEstado]       = useState('');
  const [toast, setToast]         = useState('');

  const showToast = (msg: string) => { setToast(msg); announce(msg); setTimeout(() => setToast(''), 3500); };

  const load = useCallback(async () => {
    setLoading(true);
    setApiError('');
    try {
      if (USE_API) {
        const data = await apiFetch<Order[]>('/api/orders/admin');
        setOrders(data);
      } else {
        setOrders(readLocalOrders());
      }
    } catch (e) {
      setApiError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const userById = useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  const changeStatus = async (order: Order, status: Order['status']) => {
    try {
      if (USE_API) {
        await apiFetch(`/api/orders/admin/${order.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        await load();
        if (status === 'Cancelado') await onProductsChanged();
      } else {
        writeLocalOrderStatus(order.id, status);
        setOrders(prev => prev.map(o => o.id === order.id ? { ...o, status } : o));
      }
      showToast(`Pedido ${order.id}: estado "${status}".`);
    } catch (e) {
      showToast(`Error: ${(e as Error).message}`);
    }
  };

  const filtrados = orders.filter(o => {
    const cliente = userById.get(o.userId);
    const q = busqueda.toLocaleLowerCase('es');
    const texto = `${o.id} ${cliente?.name ?? ''} ${cliente?.email ?? ''} ${o.userId}`.toLocaleLowerCase('es');
    return (!q || texto.includes(q)) && (!estado || o.status === estado);
  });

  return (
    <section aria-labelledby="tab-title">
      <h2 id="tab-title" className={styles.tabTitle}>
        Historial de compras {!loading && `(${orders.length})`}
        {USE_API && <span style={{ fontSize:'.72rem', color:'var(--color-success)', marginLeft:'.5rem', fontWeight:400 }}>● API</span>}
      </h2>

      {toast && <p className="feedback feedback-ok" role="status"><span aria-hidden="true">✓</span> {toast}</p>}
      {apiError && <p className="feedback" style={{ background:'var(--color-error)', color:'#fff' }} role="alert">⚠ {apiError}</p>}

      <div className={styles.filterRow}>
        <div className="field" style={{ flex:'1 1 220px', marginBottom:0 }}>
          <label htmlFor="order-search">Buscar pedido</label>
          <input id="order-search" type="search" value={busqueda} placeholder="Número, cliente o correo…"
            onChange={e => setBusqueda(e.target.value)} />
        </div>
        <div className="field" style={{ flex:'1 1 180px', marginBottom:0 }}>
          <label htmlFor="order-status">Estado</label>
          <select id="order-status" value={estado} onChange={e => setEstado(e.target.value)}>
            <option value="">Todos</option>
            {ORDER_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <p role="status" className={styles.countNote}>{filtrados.length} de {orders.length} pedidos</p>

      {loading ? (
        <p role="status" style={{ padding:'2rem', textAlign:'center', color:'var(--color-text-muted)' }}>Cargando pedidos…</p>
      ) : filtrados.length === 0 ? (
        <p role="status" className={styles.emptyMsg}>Todavía no hay compras registradas.</p>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table} aria-label="Historial de compras">
            <caption className="sr-only">Pedidos realizados por los clientes</caption>
            <thead>
              <tr>
                <th scope="col">Pedido</th>
                <th scope="col">Cliente</th>
                <th scope="col">Fecha</th>
                <th scope="col">Productos</th>
                <th scope="col">Total</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((o, i) => {
                const cliente = userById.get(o.userId);
                return (
                  <tr key={o.id} className={i % 2 === 1 ? styles.zebra : ''}>
                    <td className={styles.bold}>{o.id}</td>
                    <td>
                      {cliente
                        ? <><span className={styles.bold}>{cliente.name}</span><br /><span className={styles.small}>{cliente.email}</span></>
                        : <span className={styles.muted}>{o.userId}</span>}
                    </td>
                    <td className={styles.small}>{formatFecha(o.date)}</td>
                    <td className={styles.small}>
                      {o.items.map(it => `${it.quantity}× ${it.name}`).join(', ')}
                    </td>
                    <td className={styles.bold}>{formatPrice(o.total)}</td>
                    <td>
                      <select
                        value={o.status}
                        aria-label={`Estado del pedido ${o.id}`}
                        onChange={e => void changeStatus(o, e.target.value as Order['status'])}>
                        {ORDER_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   Componente principal
   ═══════════════════════════════════════════════════════════════════ */
type TabId = 'dashboard' | 'productos' | 'pedidos' | 'usuarios';
const TABS: { id: TabId; label: string }[] = [
  { id:'dashboard', label:'📊 Dashboard' },
  { id:'productos', label:'📦 Productos' },
  { id:'pedidos',   label:'🧾 Pedidos'   },
  { id:'usuarios',  label:'👥 Usuarios'  },
];

export function AdminPage() {
  const { user, logout } = useAuth();
  const { users, removeUser } = useUserRegistry();
  const { announce } = useAccessibility();
  const { reload: reloadProducts } = useProducts();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [apiProducts, setApiProducts] = useState<Product[]>([]);
  const [apiUsers, setApiUsers]       = useState<User[]>([]);

  const tab = (searchParams.get('tab') as TabId | null) ?? 'dashboard';

  // Protección
  const sessionUser = (() => {
    try { return JSON.parse(sessionStorage.getItem('compra-facil:session-user-id') ?? 'null'); }
    catch { return null; }
  })();
  const userEfectivo = user ?? (sessionUser ? users.find(u => u.id === sessionUser) : null);
  if (!userEfectivo || userEfectivo.role !== 'admin') return <Navigate to="/login" replace />;

  // Cargar datos para el dashboard
  useEffect(() => {
    const loadDashboard = async () => {
      try {
        if (USE_API) {
          const [prods, usrs] = await Promise.all([
            apiFetch<Product[]>('/api/products'),
            apiFetch<User[]>('/api/admin/users'),
          ]);
          setApiProducts(prods);
          setApiUsers(usrs.filter(u => u.role !== 'admin'));
        } else {
          const { PRODUCTS } = await import('../../features/catalog/products');
          setApiProducts(PRODUCTS);
          setApiUsers(users.filter(u => u.role !== 'admin'));
        }
      } catch { /* silencioso — el dashboard mostrará 0 */ }
    };
    void loadDashboard();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setTab = (t: TabId) => {
    setSearchParams({ tab: t });
    announce(`Sección ${TABS.find(x => x.id === t)?.label ?? t} activa.`);
  };

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.headerTitle}>🛡 Panel de Administración</h1>
          <p className={styles.headerSub}>CompraFácil Inclusiva {USE_API ? '· Conectado a la base de datos' : '· Modo demo (localStorage)'}</p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.sessionLabel}>Sesión: <strong>{userEfectivo.name}</strong></span>
          <button className={styles.logoutBtn} onClick={() => { logout(); navigate('/login'); }}>Cerrar sesión</button>
        </div>
      </header>

      <nav className={styles.tabNav} aria-label="Secciones del panel">
        {TABS.map(t => (
          <button key={t.id}
            className={`${styles.tabBtn} ${tab === t.id ? styles.tabActive : ''}`}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main id="main-content" className={styles.main} tabIndex={-1}>
        {tab === 'dashboard' && <DashboardTab users={apiUsers} products={apiProducts} />}
        {tab === 'productos' && <ProductsTab announce={announce} onProductsChanged={reloadProducts} />}
        {tab === 'pedidos'   && <OrdersTab users={apiUsers} announce={announce} onProductsChanged={reloadProducts} />}
        {tab === 'usuarios'  && <UsersTab localUsers={users} localRemove={removeUser} announce={announce} />}
      </main>
    </div>
  );
}
