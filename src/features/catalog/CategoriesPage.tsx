import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SkipLink } from '../../shared/SkipLink';
import { useAuth } from '../../app/AuthContext';
import { useProducts } from '../../app/ProductsContext';
import { catalogKindForUser } from '../../services/identity';
import { useVoiceReader } from '../../shared/useVoiceReader';

export function CategoriesPage() {
  const { user } = useAuth();
  const { products } = useProducts();
  const { readOnMount, speak } = useVoiceReader();
  const kind = catalogKindForUser(user);

  const categories = [...new Set(products.map(p => p.category))];

  // Leer el listado de categorías al entrar
  useEffect(() => {
    const resumen = categories
      .map(cat => {
        const n = products.filter(p => p.category === cat).length;
        return `${cat}, ${n} producto${n === 1 ? '' : 's'}`;
      })
      .join('. ');
    readOnMount(`Tienes ${categories.length} categorías disponibles. ${resumen}.`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <SkipLink />
      <main id="main-content" className="page wide-page" tabIndex={-1}>
        <h1>Categorías</h1>
        <p className="muted">
          Elige una categoría para ver solo esos productos. Todos están disponibles en tu catálogo.
        </p>
        <div className="category-grid">
          {categories.map((category) => {
            const catProducts = products.filter(p => p.category === category);
            return (
              <article className="card category-card" key={category}>
                <h2>{category}</h2>
                <p>{catProducts.length} producto{catProducts.length === 1 ? '' : 's'}</p>
                <ul>
                  {catProducts.map(p => <li key={p.id}>{p.name}</li>)}
                </ul>
                <Link
                  className="btn btn-primary"
                  to={`/catalog/${kind}?category=${encodeURIComponent(category)}`}
                  onClick={() => speak(`Abriendo categoría ${category}. ${catProducts.length} productos.`)}
                >
                  Ver {category} <span className="sr-only">en mi catálogo</span>
                </Link>
              </article>
            );
          })}
        </div>
        <Link className="btn btn-ghost" to={`/catalog/${kind}`}>Volver a todos los productos</Link>
      </main>
    </>
  );
}
