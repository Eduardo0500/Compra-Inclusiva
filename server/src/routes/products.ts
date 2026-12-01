import { Router } from 'express';
import { db } from '../db';
import { requireAuth, requireRole, sanitizeString, sanitizeNumber, sanitizeInt, type AuthRequest } from '../middleware';
import { logAudit } from '../audit';

export const productsRouter = Router();

function rowToProduct(row: Record<string, unknown>) {
  return {
    id: row.id, name: row.name, description: row.description,
    simpleDescription: row.simple_description,
    details: JSON.parse((row.details as string) || '[]'),
    transcript: row.transcript, price: row.price,
    category: row.category_name ?? row.category_id,
    available: Boolean(row.available), stock: row.stock,
    image: row.image, imageAlt: row.image_alt, icon: row.icon,
    tags: JSON.parse((row.tags as string) || '[]'),
    createdAt: row.created_at, updatedAt: row.updated_at, deletedAt: row.deleted_at ?? null,
  };
}

const SELECT = `SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.deleted_at IS NULL`;

productsRouter.get('/', async (req, res) => {
  const { rows } = await db.execute(`${SELECT} ORDER BY p.name`);
  res.json((rows as Record<string, unknown>[]).map(rowToProduct));
});

productsRouter.get('/categories/all', async (req, res) => {
  const { rows } = await db.execute(`SELECT * FROM categories ORDER BY name`);
  res.json(rows);
});

productsRouter.get('/:id', async (req, res) => {
  const { rows } = await db.execute({ sql: `${SELECT} AND p.id = ?`, args: [req.params.id] });
  if (!rows.length) { res.status(404).json({ error: 'Producto no encontrado.' }); return; }
  res.json(rowToProduct(rows[0] as Record<string, unknown>));
});

productsRouter.get('/admin/list', requireAuth, requireRole('admin'), async (req, res) => {
  const { rows } = await db.execute(`SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id ORDER BY p.name`);
  res.json((rows as Record<string, unknown>[]).map(rowToProduct));
});

function validateProduct(body: Record<string, unknown>): string | null {
  if (!sanitizeString(body.name))              return 'El nombre es obligatorio.';
  if ((sanitizeNumber(body.price) ?? -1) < 0)  return 'El precio debe ser ≥ 0.';
  if ((sanitizeInt(body.stock) ?? -1) < 0)     return 'El stock debe ser un entero ≥ 0.';
  if (!sanitizeString(body.simpleDescription)) return 'La descripción simple es obligatoria.';
  if (!sanitizeString(body.imageAlt))          return 'El texto alternativo de imagen es obligatorio.';
  if (!sanitizeString(body.transcript))        return 'El transcript es obligatorio.';
  if (!sanitizeString(body.category))          return 'La categoría es obligatoria.';
  return null;
}

productsRouter.post('/admin', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const body = req.body as Record<string, unknown>;
  const err = validateProduct(body);
  if (err) { res.status(400).json({ error: err }); return; }

  const { rows: catRows } = await db.execute({ sql: `SELECT id FROM categories WHERE name = ?`, args: [sanitizeString(body.category)] });
  if (!catRows.length) { res.status(400).json({ error: `Categoría «${sanitizeString(body.category)}» no existe.` }); return; }

  const id = sanitizeString(body.id) || `prod-${Date.now()}`;
  await db.execute({
    sql: `INSERT INTO products (id,name,description,simple_description,details,transcript,price,category_id,available,stock,image,image_alt,icon,tags) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    args: [id, sanitizeString(body.name), sanitizeString(body.description), sanitizeString(body.simpleDescription),
           JSON.stringify(Array.isArray(body.details) ? body.details : []), sanitizeString(body.transcript),
           sanitizeNumber(body.price), (catRows[0] as unknown as { id: string }).id, body.available === false ? 0 : 1,
           sanitizeInt(body.stock) ?? 0, sanitizeString(body.image), sanitizeString(body.imageAlt),
           sanitizeString(body.icon), JSON.stringify(Array.isArray(body.tags) ? body.tags : [])],
  });
  await logAudit(req.actor!, 'create', 'product', id, `Creado: ${sanitizeString(body.name)}`);
  const { rows } = await db.execute({ sql: `${SELECT} AND p.id = ?`, args: [id] });
  res.status(201).json(rowToProduct(rows[0] as Record<string, unknown>));
});

productsRouter.put('/admin/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const { id } = req.params;
  const { rows: ex } = await db.execute({ sql: `SELECT id FROM products WHERE id = ? AND deleted_at IS NULL`, args: [id] });
  if (!ex.length) { res.status(404).json({ error: 'Producto no encontrado.' }); return; }

  const body = req.body as Record<string, unknown>;
  const err = validateProduct(body);
  if (err) { res.status(400).json({ error: err }); return; }

  const { rows: catRows } = await db.execute({ sql: `SELECT id FROM categories WHERE name = ?`, args: [sanitizeString(body.category)] });
  if (!catRows.length) { res.status(400).json({ error: `Categoría «${sanitizeString(body.category)}» no existe.` }); return; }

  await db.execute({
    sql: `UPDATE products SET name=?,description=?,simple_description=?,details=?,transcript=?,price=?,category_id=?,available=?,stock=?,image=?,image_alt=?,icon=?,tags=?,updated_at=datetime('now') WHERE id=?`,
    args: [sanitizeString(body.name), sanitizeString(body.description), sanitizeString(body.simpleDescription),
           JSON.stringify(Array.isArray(body.details) ? body.details : []), sanitizeString(body.transcript),
           sanitizeNumber(body.price), (catRows[0] as unknown as { id: string }).id, body.available === false ? 0 : 1,
           sanitizeInt(body.stock) ?? 0, sanitizeString(body.image), sanitizeString(body.imageAlt),
           sanitizeString(body.icon), JSON.stringify(Array.isArray(body.tags) ? body.tags : []), id],
  });
  await logAudit(req.actor!, 'update', 'product', id);
  const { rows } = await db.execute({ sql: `${SELECT} AND p.id = ?`, args: [id] });
  res.json(rowToProduct(rows[0] as Record<string, unknown>));
});

productsRouter.patch('/admin/:id/stock', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const stock = sanitizeInt((req.body as Record<string, unknown>).stock);
  if (stock === null || stock < 0) { res.status(400).json({ error: 'Stock inválido.' }); return; }
  await db.execute({ sql: `UPDATE products SET stock=?,updated_at=datetime('now') WHERE id=? AND deleted_at IS NULL`, args: [stock, req.params.id] });
  await logAudit(req.actor!, 'update-stock', 'product', req.params.id, `Stock → ${stock}`);
  res.json({ ok: true, stock });
});

productsRouter.patch('/admin/:id/availability', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const available = Boolean((req.body as Record<string, unknown>).available);
  await db.execute({ sql: `UPDATE products SET available=?,updated_at=datetime('now') WHERE id=? AND deleted_at IS NULL`, args: [available ? 1 : 0, req.params.id] });
  await logAudit(req.actor!, available ? 'enable' : 'disable', 'product', req.params.id);
  res.json({ ok: true, available });
});

productsRouter.delete('/admin/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  await db.execute({ sql: `UPDATE products SET deleted_at=datetime('now'),available=0 WHERE id=? AND deleted_at IS NULL`, args: [req.params.id] });
  await logAudit(req.actor!, 'delete', 'product', req.params.id, 'borrado lógico');
  res.json({ ok: true });
});
