import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { db } from '../db';
import { verifyPbkdf2, hashPbkdf2, signToken } from '../auth';
import { requireAuth, sanitizeString, type AuthRequest } from '../middleware';
import { logAudit } from '../audit';

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 50,
  message: { error: 'Demasiados intentos. Espera 15 minutos.' },
  standardHeaders: true, legacyHeaders: false,
});

authRouter.post('/login', loginLimiter, async (req, res) => {
  const email    = sanitizeString(req.body?.email);
  const password = sanitizeString(req.body?.password);
  if (!email || !password) { res.status(400).json({ error: 'Correo y contraseña son obligatorios.' }); return; }

  const { rows } = await db.execute({
    sql: `SELECT * FROM users WHERE email = ? COLLATE NOCASE AND active = 1`,
    args: [email],
  });
  const user = rows[0] as Record<string, unknown> | undefined;
  if (!user) { res.status(401).json({ error: 'Correo o contraseña incorrectos.' }); return; }

  const ok = await verifyPbkdf2(password, user.password_hash as string);
  if (!ok) { res.status(401).json({ error: 'Correo o contraseña incorrectos.' }); return; }

  const token = signToken({ sub: user.id as string, email: user.email as string, role: user.role as string, name: user.name as string });
  res.cookie('token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 });
  await logAudit({ sub: user.id as string, email: user.email as string, role: user.role as string, name: user.name as string }, 'login', 'user', user.id as string);

  res.json({
    id: user.id, name: user.name, email: user.email, role: user.role,
    disabilities: JSON.parse((user.disabilities as string) || '[]'),
    disabilityConsent: Boolean(user.disability_consent),
    accessibilityPreferences: JSON.parse((user.accessibility_prefs as string) || '{}'),
    disabilityLevels: JSON.parse((user.disability_levels as string) || '{}'),
    registeredAt: user.registered_at,
  });
});

authRouter.post('/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  const { rows } = await db.execute({ sql: `SELECT * FROM users WHERE id = ? AND active = 1`, args: [req.actor!.sub] });
  const user = rows[0] as Record<string, unknown> | undefined;
  if (!user) { res.status(404).json({ error: 'Usuario no encontrado.' }); return; }
  res.json({
    id: user.id, name: user.name, email: user.email, role: user.role,
    disabilities: JSON.parse((user.disabilities as string) || '[]'),
    disabilityConsent: Boolean(user.disability_consent),
    accessibilityPreferences: JSON.parse((user.accessibility_prefs as string) || '{}'),
    disabilityLevels: JSON.parse((user.disability_levels as string) || '{}'),
    registeredAt: user.registered_at,
  });
});

authRouter.post('/change-password', requireAuth, async (req: AuthRequest, res) => {
  const current = sanitizeString(req.body?.currentPassword);
  const next    = sanitizeString(req.body?.newPassword);
  if (!current || next.length < 8) { res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres.' }); return; }
  const { rows } = await db.execute({ sql: `SELECT * FROM users WHERE id = ?`, args: [req.actor!.sub] });
  const user = rows[0] as Record<string, unknown> | undefined;
  if (!user) { res.status(404).json({ error: 'Usuario no encontrado.' }); return; }
  if (!(await verifyPbkdf2(current, user.password_hash as string))) { res.status(401).json({ error: 'La contraseña actual no es correcta.' }); return; }
  const hash = await hashPbkdf2(next);
  await db.execute({ sql: `UPDATE users SET password_hash = ? WHERE id = ?`, args: [hash, req.actor!.sub] });
  await logAudit(req.actor!, 'change-password', 'user', req.actor!.sub);
  res.json({ ok: true });
});
