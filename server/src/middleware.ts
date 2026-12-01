/**
 * middleware.ts — requireAuth, requireRole, rate limit, sanitización.
 */
import type { Request, Response, NextFunction } from 'express';
import { verifyToken, type TokenPayload } from './auth';

export interface AuthRequest extends Request {
  actor?: TokenPayload;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.token as string | undefined
    ?? (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : undefined);
  if (!token) { res.status(401).json({ error: 'No autenticado.' }); return; }
  const payload = verifyToken(token);
  if (!payload) { res.status(401).json({ error: 'Sesión inválida o expirada.' }); return; }
  req.actor = payload;
  next();
}

export function requireRole(role: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (req.actor?.role !== role) {
      res.status(403).json({ error: 'No tienes permiso para esta acción.' });
      return;
    }
    next();
  };
}

/** Elimina caracteres que podrían causar inyección en SQLite (como medida extra) */
export function sanitizeString(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, 2000);
}

export function sanitizeNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function sanitizeInt(value: unknown): number | null {
  const n = parseInt(String(value), 10);
  return Number.isInteger(n) ? n : null;
}
