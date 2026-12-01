import { Router } from 'express';
import { db } from '../db';
import { requireAuth, requireRole, sanitizeString, type AuthRequest } from '../middleware';
import { logAudit } from '../audit';

export const categoriesRouter = Router();

categoriesRouter.get('/', async (req, res) => {
  const { rows } = await db.execute(`SELECT * FROM categories ORDER BY name`);
  res.json(rows);
});

categoriesRouter.post('/admin', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const name = sanitizeString((req.body as Record<string, unknown>).name);
  if (!name) { res.status(400).json({ error: 'El nombre es obligatorio.' }); return; }
  const id = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
  try {
    await db.execute({ sql: `INSERT INTO categories (id,name) VALUES (?,?)`, args: [id, name] });
    await logAudit(req.actor!, 'create', 'category', id, `Creada: ${name}`);
    res.status(201).json({ id, name });
  } catch { res.status(409).json({ error: 'Ya existe una categoría con ese nombre.' }); }
});

categoriesRouter.put('/admin/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const name = sanitizeString((req.body as Record<string, unknown>).name);
  if (!name) { res.status(400).json({ error: 'El nombre es obligatorio.' }); return; }
  await db.execute({ sql: `UPDATE categories SET name=?,updated_at=datetime('now') WHERE id=?`, args: [name, req.params.id] });
  await logAudit(req.actor!, 'update', 'category', req.params.id, `→ ${name}`);
  res.json({ id: req.params.id, name });
});

categoriesRouter.delete('/admin/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const { rows } = await db.execute({ sql: `SELECT COUNT(*) as n FROM products WHERE category_id=? AND deleted_at IS NULL`, args: [req.params.id] });
  const n = ((rows[0] as unknown) as { n: number }).n;
  if (n > 0) { res.status(409).json({ error: `No se puede eliminar: hay ${n} producto(s) activo(s) en esta categoría.` }); return; }
  await db.execute({ sql: `DELETE FROM categories WHERE id=?`, args: [req.params.id] });
  await logAudit(req.actor!, 'delete', 'category', req.params.id);
  res.json({ ok: true });
});
