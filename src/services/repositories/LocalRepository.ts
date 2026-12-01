/**
 * LocalRepository — implementación basada en localStorage + constante PRODUCTS.
 * Se usa cuando VITE_API_BASE_URL no está definida (modo demo, tests).
 */
import { PRODUCTS, CATEGORIES } from '../../features/catalog/products';
import type { Product } from '../../types/catalog';
import type { User } from '../../types/user';
import { safeStorage, STORAGE_KEYS } from '../storage';
import { hashPassword, verifyPassword, DEMO_PASSWORD_HASH } from '../password';
import { DEFAULT_PREFERENCES } from '../../types/accessibility';
import type { ProductRepository, UserRepository } from './types';

// ── Productos ─────────────────────────────────────────────────────────────────

export class LocalProductRepository implements ProductRepository {
  async getAll(): Promise<Product[]> {
    return PRODUCTS;
  }
  async getById(id: string): Promise<Product | null> {
    return PRODUCTS.find(p => p.id === id) ?? null;
  }
  async getCategories(): Promise<string[]> {
    return CATEGORIES;
  }
}

// ── Usuarios ──────────────────────────────────────────────────────────────────

function readUsers(): User[] {
  const stored = safeStorage.get<User[]>(STORAGE_KEYS.users, []);
  const demoUsers: User[] = [
    { id:'demo-1', name:'María García', email:'maria@ejemplo.com', role:'user', disabilities:['visual'], disabilityConsent:true, registeredAt:'2026-11-01T10:30:00.000Z', accessibilityPreferences:{ ...DEFAULT_PREFERENCES, highContrast:true, textScale:1.5, readContent:true, keyboardNavigation:true }, passwordHash: DEMO_PASSWORD_HASH, cart:{}, orders:[] },
    { id:'demo-2', name:'Carlos López', email:'carlos@ejemplo.com', role:'user', disabilities:['auditiva'], disabilityConsent:true, registeredAt:'2026-11-05T14:20:00.000Z', accessibilityPreferences:{ ...DEFAULT_PREFERENCES, captions:true, signLanguage:true, visualAlerts:true }, passwordHash: DEMO_PASSWORD_HASH, cart:{}, orders:[] },
    { id:'demo-3', name:'Ana Martínez', email:'ana@ejemplo.com', role:'user', disabilities:['motriz'], disabilityConsent:true, registeredAt:'2026-11-10T09:15:00.000Z', accessibilityPreferences:{ ...DEFAULT_PREFERENCES, largeButtons:true, extraSpacing:true, keyboardNavigation:true }, passwordHash: DEMO_PASSWORD_HASH, cart:{}, orders:[] },
    { id:'demo-4', name:'Pedro Sánchez', email:'pedro@ejemplo.com', role:'user', disabilities:['cognitiva'], disabilityConsent:true, registeredAt:'2026-11-12T16:45:00.000Z', accessibilityPreferences:{ ...DEFAULT_PREFERENCES, simpleLanguage:true, extraSpacing:true, keyboardNavigation:true }, passwordHash: DEMO_PASSWORD_HASH, cart:{}, orders:[] },
    { id:'demo-5', name:'Laura Fernández', email:'laura@ejemplo.com', role:'user', disabilities:['no_indica'], disabilityConsent:false, registeredAt:'2026-11-15T11:00:00.000Z', accessibilityPreferences:DEFAULT_PREFERENCES, passwordHash: DEMO_PASSWORD_HASH, cart:{}, orders:[] },
    { id:'demo-6', name:'Elena Ruiz', email:'elena@ejemplo.com', role:'user', disabilities:['visual','motriz'], disabilityConsent:true, registeredAt:'2026-11-18T08:00:00.000Z', accessibilityPreferences:{ ...DEFAULT_PREFERENCES, highContrast:true, textScale:1.5, readContent:true, keyboardNavigation:true, largeButtons:true, extraSpacing:true }, passwordHash: DEMO_PASSWORD_HASH, cart:{}, orders:[] },
  ];
  const byId = new Map<string, User>();
  demoUsers.forEach(d => byId.set(d.id, d));
  stored.forEach(u => byId.set(u.id, { ...DEFAULT_PREFERENCES, ...u, accessibilityPreferences: { ...DEFAULT_PREFERENCES, ...u.accessibilityPreferences }, cart: u.cart ?? {}, orders: u.orders ?? [] } as User));
  return [...byId.values()];
}

function saveUsers(users: User[]) {
  safeStorage.set(STORAGE_KEYS.users, users);
}

export class LocalUserRepository implements UserRepository {
  async authenticate(email: string, password: string): Promise<User | null> {
    const users = readUsers();
    const user = users.find(u => u.email.toLocaleLowerCase('es') === email.trim().toLocaleLowerCase('es'));
    if (!user) return null;
    const ok = await verifyPassword(password, user.passwordHash);
    return ok ? user : null;
  }

  async register(user: User, password: string): Promise<User> {
    const users = readUsers();
    if (users.some(u => u.email.toLocaleLowerCase('es') === user.email.trim().toLocaleLowerCase('es'))) {
      throw new Error('Este correo ya tiene una cuenta.');
    }
    const hash = await hashPassword(password);
    const registered: User = { ...user, passwordHash: hash, cart: {}, orders: [] };
    saveUsers([...users, registered]);
    return registered;
  }

  async getAll(): Promise<User[]> {
    return readUsers();
  }

  async getById(id: string): Promise<User | null> {
    return readUsers().find(u => u.id === id) ?? null;
  }

  async update(user: User): Promise<User> {
    const users = readUsers();
    const next = users.map(u => u.id === user.id ? { ...u, ...user } : u);
    saveUsers(next);
    return user;
  }

  async remove(id: string): Promise<void> {
    saveUsers(readUsers().filter(u => u.id !== id));
  }
}
