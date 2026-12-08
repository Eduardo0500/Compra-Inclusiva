import { Link } from 'react-router-dom';
import { SkipLink } from '../../shared/SkipLink';

export function HelpPage() {
  return (
    <>
      <SkipLink />
      <main id="main-content" className="page wide-page" tabIndex={-1}>
        <h1>Guía de ayuda</h1>
        <p className="lead">
          Aquí encontrarás pasos cortos para usar CompraFácil Inclusiva.
        </p>

        <section className="card stack" aria-labelledby="help-comprar">
          <h2 id="help-comprar">Cómo comprar</h2>
          <ol>
            <li>Entra al catálogo y busca un producto.</li>
            <li>Abre el producto y revisa su información.</li>
            <li>Pulsa el botón para agregarlo al carrito.</li>
            <li>Ve a <strong>Mi carrito</strong> y revisa tus productos.</li>
            <li>Pulsa <strong>Continuar con la compra</strong> y sigue los pasos en pantalla.</li>
            <li>Revisa tus datos y confirma el pedido.</li>
          </ol>
          <p className="muted">Esta es una demostración. No se realiza ningún cobro real.</p>
        </section>

        <section className="card stack" aria-labelledby="help-menu">
          <h2 id="help-menu">Cómo usar el menú de accesibilidad</h2>
          <ol>
            <li>Busca el botón redondo de accesibilidad en la pantalla.</li>
            <li>Púlsalo para abrir el menú. También puedes usar <kbd>Alt</kbd> + <kbd>A</kbd>.</li>
            <li>Busca una opción o abre una categoría.</li>
            <li>Activa o desactiva la opción con un solo toque o con el teclado.</li>
            <li>Los cambios se guardan y se mantienen cuando vuelvas a entrar.</li>
          </ol>
          <p className="muted">Puedes mover el botón con el mouse o con las flechas del teclado usando “Mover panel”.</p>
        </section>

        <section className="card stack" aria-labelledby="help-ajustes">
          <h2 id="help-ajustes">Cómo cambiar los ajustes</h2>
          <ol>
            <li>Abre <strong>Mi perfil</strong>.</li>
            <li>Entra a <strong>Preferencias</strong> o a <strong>Ajustes</strong>.</li>
            <li>Cambia el tamaño del texto, los colores, los botones u otras opciones.</li>
            <li>Vuelve a la página que estabas usando. El cambio ya queda guardado.</li>
          </ol>
          <div className="actions">
            <Link className="btn btn-secondary" to="/profile/accessibility">Ir a preferencias</Link>
          </div>
        </section>

        <section className="card stack" aria-labelledby="help-soporte">
          <h2 id="help-soporte">Cómo contactar soporte</h2>
          <p>Si necesitas ayuda, usa una de estas opciones:</p>
          <ul>
            <li>Correo: <a href="mailto:soporte@comprafacil.demo">soporte@comprafacil.demo</a> (demostración)</li>
            <li>Teléfono: <a href="tel:+593000000000">+593 000 000 000</a> (demostración)</li>
            <li>Horario de atención: lunes a viernes, de 9:00 a 17:00.</li>
          </ul>
          <p className="muted">Si usas lector de pantalla, los mensajes importantes de la app se anuncian en pantalla.</p>
        </section>

        <div className="actions">
          <Link className="btn btn-primary" to="/catalog">Ir al catálogo</Link>
          <Link className="btn btn-ghost" to="/chat">Ir al chat de ayuda</Link>
        </div>
      </main>
    </>
  );
}
