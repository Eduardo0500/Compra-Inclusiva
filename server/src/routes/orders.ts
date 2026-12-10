import { Router } from 'express';
import { db } from '../db';
import { requireAuth, requireRole, sanitizeString, type AuthRequest } from '../middleware';
import { logAudit } from '../audit';

export const ordersRouter = Router();

function rowToOrder(order: Record<string, unknown>, items: Record<string, unknown>[]) {
  return {
    id: order.id, userId: order.user_id, date: order.date, total: order.total,
    status: order.status, delivery: JSON.parse((order.delivery as string) || '{}'),
    items: items.map(i => ({ productId: i.product_id, name: i.name, quantity: i.quantity, price: i.price })),
  };
}

ordersRouter.get('/', requireAuth, async (req: AuthRequest, res) => {
  const { rows: orders } = await db.execute({ sql: `SELECT * FROM orders WHERE user_id=? ORDER BY date DESC`, args: [req.actor!.sub] });
  const result = await Promise.all((orders as Record<string, unknown>[]).map(async o => {
    const { rows: items } = await db.execute({ sql: `SELECT * FROM order_items WHERE order_id=?`, args: [o.id as string] });
    return rowToOrder(o, items as Record<string, unknown>[]);
  }));
  res.json(result);
});

ordersRouter.post('/', requireAuth, async (req: AuthRequest, res) => {
  const body = req.body as Record<string, unknown>;
  const items = Array.isArray(body.items) ? body.items as Array<{ productId: string; quantity: number }> : [];
  if (!items.length) { res.status(400).json({ error: 'El pedido debe tener al menos un producto.' }); return; }

  try {
    const orderItems: Array<{ productId: string; name: string; quantity: number; price: number }> = [];
    let total = 0;

    // Fase 1: validar todos los productos y sus cantidades antes de tocar el stock.
    for (const item of items) {
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error(`Cantidad inválida para el producto ${item.productId}.`);
      }
      const { rows } = await db.execute({ sql: `SELECT * FROM products WHERE id=? AND deleted_at IS NULL AND available=1`, args: [item.productId] });
      const product = rows[0] as Record<string, unknown> | undefined;
      if (!product) throw new Error(`Producto ${item.productId} no disponible.`);
      if ((product.stock as number) < quantity) {
        throw new Error(`Stock insuficiente de ${product.name}. Disponible: ${product.stock}.`);
      }
      const price = product.price as number;
      total += price * quantity;
      orderItems.push({ productId: item.productId, name: product.name as string, quantity, price });
    }

    // Fase 2: descontar stock solo si sigue disponible (evita sobreventa).
    for (const oi of orderItems) {
      const result = await db.execute({
        sql: `UPDATE products SET stock=stock-?,updated_at=datetime('now') WHERE id=? AND stock>=?`,
        args: [oi.quantity, oi.productId, oi.quantity],
      });
      if (result.rowsAffected === 0) {
        throw new Error(`Stock insuficiente de ${oi.name}. Intenta con menos unidades.`);
      }
    }

    const orderId = `CF-${Date.now().toString(36).toUpperCase().slice(-8)}`;
    await db.execute({ sql: `INSERT INTO orders (id,user_id,date,total,status,delivery) VALUES (?,?,datetime('now'),?,?,?)`, args: [orderId, req.actor!.sub, total, 'Confirmado', JSON.stringify(body.delivery ?? {})] });
    for (const oi of orderItems) {
      await db.execute({ sql: `INSERT INTO order_items (order_id,product_id,name,quantity,price) VALUES (?,?,?,?,?)`, args: [orderId, oi.productId, oi.name, oi.quantity, oi.price] });
    }
    await logAudit(req.actor!, 'create', 'order', orderId);
    const { rows: order } = await db.execute({ sql: `SELECT * FROM orders WHERE id=?`, args: [orderId] });
    const { rows: oItems } = await db.execute({ sql: `SELECT * FROM order_items WHERE order_id=?`, args: [orderId] });
    res.status(201).json(rowToOrder(order[0] as Record<string, unknown>, oItems as Record<string, unknown>[]));
  } catch (err) {
    res.status(409).json({ error: (err as Error).message });
  }
});

ordersRouter.get('/admin', requireAuth, requireRole('admin'), async (req, res) => {
  const { rows: orders } = await db.execute(`SELECT * FROM orders ORDER BY date DESC`);
  const result = await Promise.all((orders as Record<string, unknown>[]).map(async o => {
    const { rows: items } = await db.execute({ sql: `SELECT * FROM order_items WHERE order_id=?`, args: [o.id as string] });
    return rowToOrder(o, items as Record<string, unknown>[]);
  }));
  res.json(result);
});

ordersRouter.patch('/admin/:id/status', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const VALID = ['Confirmado', 'Preparando', 'Entregado', 'Cancelado'];
  const status = sanitizeString((req.body as Record<string, unknown>).status);
  if (!VALID.includes(status)) { res.status(400).json({ error: `Estado inválido.` }); return; }
  const { rows: orderRows } = await db.execute({ sql: `SELECT * FROM orders WHERE id=?`, args: [req.params.id] });
  if (!orderRows.length) { res.status(404).json({ error: 'Pedido no encontrado.' }); return; }
  const order = orderRows[0] as unknown as Record<string, unknown>;
  if (status === 'Cancelado' && order.status !== 'Cancelado') {
    const { rows: itemsToRestore } = await db.execute({ sql: `SELECT * FROM order_items WHERE order_id=?`, args: [req.params.id] });
    for (const item of (itemsToRestore as unknown as Record<string, unknown>[])) {
      await db.execute({ sql: `UPDATE products SET stock=stock+? WHERE id=?`, args: [Number(item.quantity), item.product_id as string] });
    }
  }
  await db.execute({ sql: `UPDATE orders SET status=?,updated_at=datetime('now') WHERE id=?`, args: [status, req.params.id] });
  await logAudit(req.actor!, 'update-status', 'order', req.params.id, `→ ${status}`);
  res.json({ ok: true, status });
});
