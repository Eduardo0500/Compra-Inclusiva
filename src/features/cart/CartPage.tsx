import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SkipLink } from '../../shared/SkipLink';
import { useAccessibility } from '../../app/AccessibilityContext';
import { useShop } from '../../app/ShopContext';
import { useProducts } from '../../app/ProductsContext';
import { cartLines, formatPrice } from '../../services/catalog';
import { catalogKindForUser } from '../../services/identity';
import { useAuth } from '../../app/AuthContext';
import { useVoiceReader } from '../../shared/useVoiceReader';

export function CartPage() {
  const { cart, setQuantity, removeFromCart, clearCart, subtotal, cartCount } = useShop();
  const { announce } = useAccessibility();
  const { user } = useAuth();
  const { products: _p } = useProducts();  // asegura que el carrito se re-renderice cuando la API actualiza productos
  const { speak, readOnMount, enabled: voiceEnabled } = useVoiceReader();
  const kind = catalogKindForUser(user);

  // Calcula líneas usando los productos actualizados
  const lines = cartLines(cart);

  // Leer el resumen del carrito al entrar (solo usuarios con voz activa)
  useEffect(() => {
    if (lines.length === 0) {
      readOnMount('Tu carrito está vacío.');
    } else {
      readOnMount(
        `Tu carrito tiene ${cartCount} producto${cartCount === 1 ? '' : 's'}. ` +
        lines.map(l => `${l.product.name}, ${l.quantity} unidad${l.quantity > 1 ? 'es' : ''}, ${formatPrice(l.subtotal)}`).join('. ') +
        `. Total: ${formatPrice(subtotal)}.`
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeQuantity = (id: string, name: string, next: number) => {
    setQuantity(id, next);
    const msg = `Cantidad de ${name}: ${Math.max(0, next)}.`;
    announce(msg);
    if (voiceEnabled) speak(msg);
  };

  const remove = (id: string, name: string) => {
    removeFromCart(id);
    const msg = `${name} eliminado del carrito.`;
    announce(msg);
    if (voiceEnabled) speak(msg);
  };

  return (
    <>
      <SkipLink />
      <main id="main-content" className="page wide-page" tabIndex={-1}>
        <h1>Mi carrito</h1>
        {lines.length === 0 ? (
          <div className="card stack" role="status">
            <h2>Tu carrito está vacío</h2>
            <p>Busca productos y agrégalos para continuar.</p>
            <Link className="btn btn-primary" to={`/catalog/${kind}`}>Ver productos</Link>
          </div>
        ) : (
          <>
            <p className="muted" role="status">{cartCount} producto{cartCount === 1 ? '' : 's'} en tu carrito.</p>
            <div className="cart-list">
              {lines.map(({ product, quantity, subtotal: lineSubtotal }) => (
                <article className="cart-row" key={product.id} aria-labelledby={`cart-${product.id}`}>
                  <img src={product.image} alt={product.imageAlt} className="cart-thumb" />
                  <div>
                    <h2 id={`cart-${product.id}`}>{product.name}</h2>
                    <p className="muted">{product.category} · {formatPrice(product.price)} cada uno</p>
                  </div>
                  <div className="cart-controls">
                    <span id={`qty-label-${product.id}`}>Cantidad</span>
                    <div className="quantity-controls" role="group" aria-labelledby={`qty-label-${product.id}`}>
                      <button className="btn btn-secondary" type="button"
                        aria-label={`Reducir cantidad de ${product.name}`}
                        onClick={() => changeQuantity(product.id, product.name, quantity - 1)}>−</button>
                      <output aria-live="polite">{quantity}</output>
                      <button className="btn btn-secondary" type="button"
                        aria-label={`Aumentar cantidad de ${product.name}`}
                        disabled={quantity >= product.stock}
                        onClick={() => changeQuantity(product.id, product.name, quantity + 1)}>+</button>
                    </div>
                    <button className="btn btn-ghost" type="button"
                      aria-label={`Eliminar ${product.name} del carrito`}
                      onClick={() => remove(product.id, product.name)}>Eliminar</button>
                  </div>
                  <strong className="cart-subtotal">{formatPrice(lineSubtotal)}</strong>
                </article>
              ))}
            </div>
            <div className="purchase-summary card">
              <h2>Resumen de compra</h2>
              <dl className="summary-list">
                <div><dt>Subtotal</dt><dd>{formatPrice(subtotal)}</dd></div>
                <div><dt>Envío</dt><dd>Se coordina con la entrega</dd></div>
                <div><dt>Total</dt><dd><strong>{formatPrice(subtotal)}</strong></dd></div>
              </dl>
              <div className="actions">
                <Link className="btn btn-primary" to="/checkout">Continuar con la compra</Link>
                <Link className="btn btn-secondary" to={`/catalog/${kind}`}>Seguir comprando</Link>
                <button className="btn btn-ghost" type="button"
                  onClick={() => { clearCart(); announce('Carrito vaciado.'); if (voiceEnabled) speak('Carrito vaciado.'); }}>
                  Vaciar carrito
                </button>
              </div>
              <p className="muted">Esta tienda no procesa pagos reales.</p>
            </div>
          </>
        )}
      </main>
    </>
  );
}
