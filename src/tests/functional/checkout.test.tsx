import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRouter } from '../../app/Router';
import { DEFAULT_PREFERENCES } from '../../types/accessibility';
import type { User } from '../../types/user';

function seedUser() {
  const user: User = {
    id: 'u-checkout',
    name: 'Persona Prueba',
    email: 'checkout@example.com',
    role: 'user',
    disabilities: ['no_indica'],
    disabilityConsent: false,
    accessibilityPreferences: DEFAULT_PREFERENCES,
    cart: { arroz: 2 },
    orders: [],
  };
  localStorage.setItem('compra-facil:user-registry', JSON.stringify([user]));
  sessionStorage.setItem('compra-facil:session-user-id', JSON.stringify(user.id));
}

describe('checkout: confirmar pedido (modo local)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.body.innerHTML = '<div id="live-region"></div>';
  });

  it('confirma el pedido, descuenta el stock y lo persiste', async () => {
    const user = userEvent.setup();
    seedUser();
    window.history.pushState({}, '', '/checkout');
    render(<AppRouter />);

    await user.click(await screen.findByRole('button', { name: /^continuar$/i }));
    await user.click(await screen.findByRole('button', { name: /confirmar cantidades/i }));
    await user.type(await screen.findByLabelText(/nombre completo/i), 'Persona Prueba');
    await user.type(screen.getByLabelText(/dirección de entrega/i), 'Calle 123 #45');
    await user.type(screen.getByLabelText(/ciudad/i), 'Quito');
    await user.type(screen.getByLabelText(/teléfono/i), '0987654321');
    await user.click(screen.getByRole('button', { name: /continuar al pago/i }));
    await user.click(await screen.findByRole('button', { name: /revisar resumen/i }));
    await user.click(await screen.findByRole('button', { name: /^continuar$/i }));
    await user.click(await screen.findByLabelText(/quiero realizar este pedido/i));
    await user.click(await screen.findByRole('button', { name: /confirmar pedido/i }));

    expect(await screen.findByRole('heading', { name: /pedido confirmado/i })).toBeInTheDocument();

    await waitFor(() => {
      const raw = localStorage.getItem('compra-facil:products-stock');
      expect(raw).toBeTruthy();
      const stock = JSON.parse(raw as string) as Record<string, number>;
      expect(stock.arroz).toBe(22);
    });
  });
});
