/**
 * auth.ts — hashing PBKDF2 (Node crypto) y JWT para sesiones.
 */
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const ITERATIONS = 120_000;
const JWT_SECRET = process.env.JWT_SECRET ?? 'dev-secret-change-in-production';
const JWT_EXPIRES = '8h';

// ── Hashing ──────────────────────────────────────────────────────────────────

function toHex(buf: Buffer): string {
  return buf.toString('hex');
}

export async function hashPbkdf2(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.pbkdf2(password, salt, ITERATIONS, 32, 'sha256', (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `pbkdf2$${toHex(salt)}$${ITERATIONS}$${toHex(derived)}`;
}

export async function verifyPbkdf2(password: string, stored: string): Promise<boolean> {
  if (!stored?.startsWith('pbkdf2$')) return false;
  const parts = stored.split('$');
  if (parts.length < 4) return false;
  const saltHex = parts[1];
  const iters = parseInt(parts[2], 10);
  const expected = parts[3];
  if (!saltHex || !iters || !expected) return false;
  const salt = Buffer.from(saltHex, 'hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.pbkdf2(password, salt, iters, 32, 'sha256', (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  // Comparación en tiempo constante
  try {
    return crypto.timingSafeEqual(Buffer.from(toHex(derived), 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

// ── JWT ───────────────────────────────────────────────────────────────────────

export interface TokenPayload {
  sub: string;    // user id
  email: string;
  role: string;
  name: string;
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}
