import { Router } from 'express';
import { db } from '../db';
import { hashPbkdf2 } from '../auth';
import { requireAuth, requireRole, sanitizeString, type AuthRequest } from '../middleware';
import { logAudit } from '../audit';

export const usersRouter = Router();

function rowToUser(row: Record<string, unknown>) {
  return {
    id: row.id, name: row.name, email: row.email, role: row.role,
    disabilities: JSON.parse((row.disabilities as string) || '[]'),
    disabilityConsent: Boolean(row.disability_consent),
    accessibilityPreferences: JSON.parse((row.accessibility_prefs as string) || '{}'),
    disabilityLevels: JSON.parse((row.disability_levels as string) || '{}'),
    registeredAt: row.registered_at, active: Boolean(row.active),
  };
}

usersRouter.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  const { rows } = await db.execute(`SELECT * FROM users ORDER BY registered_at DESC`);
  res.json((rows as Record<string, unknown>[]).map(rowToUser));
});

usersRouter.get('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const { rows } = await db.execute({ sql: `SELECT * FROM users WHERE id=?`, args: [req.params.id] });
  if (!rows.length) { res.status(404).json({ error: 'Usuario no encontrado.' }); return; }
  const { rows: orders } = await db.execute({ sql: `SELECT * FROM orders WHERE user_id=? ORDER BY date DESC`, args: [req.params.id] });
  res.json({ ...rowToUser(rows[0] as Record<string, unknown>), orders });
});

usersRouter.patch('/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const { id } = req.params;
  const body = req.body as Record<string, unknown>;
  if (id === req.actor!.sub && body.role && body.role !== 'admin') {
    res.status(403).json({ error: 'No puedes quitarte el rol de administrador.' }); return;
  }
  if (id === req.actor!.sub && body.active === false) {
    res.status(403).json({ error: 'No puedes desactivar tu propia cuenta.' }); return;
  }
  const fields: string[] = [];
  const args: unknown[] = [];
  if (body.name)   { fields.push('name=?');   args.push(sanitizeString(body.name)); }
  if (body.role)   { fields.push('role=?');   args.push(sanitizeString(body.role)); }
  if (typeof body.active === 'boolean') { fields.push('active=?'); args.push(body.active ? 1 : 0); }
  if (!fields.length) { res.status(400).json({ error: 'Nada que actualizar.' }); return; }
  args.push(id);
  await db.execute({ sql: `UPDATE users SET ${fields.join(',')} WHERE id=?`, args: args as import('@libsql/client').InArgs });
  await logAudit(req.actor!, 'update', 'user', id);
  const { rows } = await db.execute({ sql: `SELECT * FROM users WHERE id=?`, args: [id] });
  res.json(rowToUser(rows[0] as Record<string, unknown>));
});

usersRouter.post('/:id/reset-password', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const newPassword = sanitizeString((req.body as Record<string, unknown>).newPassword);
  if (newPassword.length < 8) { res.status(400).json({ error: 'Mínimo 8 caracteres.' }); return; }
  const hash = await hashPbkdf2(newPassword);
  await db.execute({ sql: `UPDATE users SET password_hash=? WHERE id=?`, args: [hash, req.params.id] });
  await logAudit(req.actor!, 'reset-password', 'user', req.params.id);
  res.json({ ok: true });
});

usersRouter.delete('/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  if (req.params.id === req.actor!.sub) {
    res.status(403).json({ error: 'No puedes eliminar tu propia cuenta de administrador.' }); return;
  }
  await db.execute({ sql: `UPDATE users SET active=0 WHERE id=?`, args: [req.params.id] });
  await logAudit(req.actor!, 'delete', 'user', req.params.id);
  res.json({ ok: true });
});

export const registerRouter = Router();
registerRouter.post('/', async (req, res) => {
  const body = req.body as Record<string, unknown>;
  const name = sanitizeString(body.name);
  const email = sanitizeString(body.email);
  const password = sanitizeString(body.password);
  if (!name || !email || password.length < 8) {
    res.status(400).json({ error: 'Nombre, correo y contraseña (mínimo 8 caracteres) son obligatorios.' }); return;
  }
  const { rows: ex } = await db.execute({ sql: `SELECT id FROM users WHERE email=? COLLATE NOCASE`, args: [email] });
  if (ex.length) { res.status(409).json({ error: 'Este correo ya tiene una cuenta.' }); return; }
  const hash = await hashPbkdf2(password);
  const id = (body.id as string) || `user-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const disabilities = Array.isArray(body.disabilities) ? body.disabilities : [];
  const prefs = body.accessibilityPreferences ?? {};
  const levels = body.disabilityLevels ?? {};
  const registeredAt = (body.registeredAt as string) ?? new Date().toISOString();
  const consent = body.disabilityConsent ? 1 : 0;
  await db.execute({
    sql: `INSERT INTO users (id,name,email,role,password_hash,disabilities,disability_consent,accessibility_prefs,disability_levels,registered_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    args: [id, name, email, 'user', hash,
           JSON.stringify(disabilities),
           consent,
           JSON.stringify(prefs),
           JSON.stringify(levels),
           registeredAt],
  });
  res.status(201).json({
    id, name, email, role: 'user',
    disabilities, disabilityConsent: Boolean(consent),
    accessibilityPreferences: prefs, disabilityLevels: levels,
    registeredAt,
  });
});
