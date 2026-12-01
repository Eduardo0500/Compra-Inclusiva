import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_PREFERENCES } from '../types/accessibility';
import type { DisabilityType, User } from '../types/user';
import { DEMO_PASSWORD_HASH, hashPassword, verifyPassword } from '../services/password';
import { userRepo } from '../services/repositories';
import { safeStorage, STORAGE_KEYS } from '../services/storage';

const USE_API = Boolean(import.meta.env.VITE_API_BASE_URL);

const DEMO_USERS: User[] = [
  {
    id: 'demo-1', name: 'María García', email: 'maria@ejemplo.com', role: 'user',
    disabilities: ['visual'], disabilityConsent: true,
    registeredAt: '2026-11-01T10:30:00.000Z',
    accessibilityPreferences: { ...DEFAULT_PREFERENCES, highContrast: true, textScale: 1.5, readContent: true, keyboardNavigation: true },
    passwordHash: DEMO_PASSWORD_HASH, cart: {}, orders: [],
  },
  {
    id: 'demo-2', name: 'Carlos López', email: 'carlos@ejemplo.com', role: 'user',
    disabilities: ['auditiva'], disabilityConsent: true,
    registeredAt: '2026-11-05T14:20:00.000Z',
    accessibilityPreferences: { ...DEFAULT_PREFERENCES, captions: true, signLanguage: true, visualAlerts: true },
    passwordHash: DEMO_PASSWORD_HASH, cart: {}, orders: [],
  },
  {
    id: 'demo-3', name: 'Ana Martínez', email: 'ana@ejemplo.com', role: 'user',
    disabilities: ['motriz'], disabilityConsent: true,
    registeredAt: '2026-11-10T09:15:00.000Z',
    accessibilityPreferences: { ...DEFAULT_PREFERENCES, largeButtons: true, extraSpacing: true, keyboardNavigation: true },
    passwordHash: DEMO_PASSWORD_HASH, cart: {}, orders: [],
  },
  {
    id: 'demo-4', name: 'Pedro Sánchez', email: 'pedro@ejemplo.com', role: 'user',
    disabilities: ['cognitiva'], disabilityConsent: true,
    registeredAt: '2026-11-12T16:45:00.000Z',
    accessibilityPreferences: { ...DEFAULT_PREFERENCES, simpleLanguage: true, extraSpacing: true, keyboardNavigation: true },
    passwordHash: DEMO_PASSWORD_HASH, cart: {}, orders: [],
  },
  {
    id: 'demo-5', name: 'Laura Fernández', email: 'laura@ejemplo.com', role: 'user',
    disabilities: ['no_indica'], disabilityConsent: false,
    registeredAt: '2026-11-15T11:00:00.000Z',
    accessibilityPreferences: DEFAULT_PREFERENCES,
    passwordHash: DEMO_PASSWORD_HASH, cart: {}, orders: [],
  },
  {
    id: 'demo-6', name: 'Elena Ruiz', email: 'elena@ejemplo.com', role: 'user',
    disabilities: ['visual', 'motriz'], disabilityConsent: true,
    registeredAt: '2026-11-18T08:00:00.000Z',
    accessibilityPreferences: {
      ...DEFAULT_PREFERENCES, highContrast: true, textScale: 1.5, readContent: true,
      keyboardNavigation: true, largeButtons: true, extraSpacing: true,
    },
    passwordHash: DEMO_PASSWORD_HASH, cart: {}, orders: [],
  },
  // Admin de demostración — credenciales: admin@comprafacil.com / Admin123
  {
    id: 'admin', name: 'Administrador', email: 'admin@comprafacil.com', role: 'admin',
    disabilities: ['no_indica'], disabilityConsent: false,
    registeredAt: '2026-11-01T00:00:00.000Z',
    accessibilityPreferences: DEFAULT_PREFERENCES,
    // Hash PBKDF2 de "Admin123" — generado con la misma función del frontend
    passwordHash: 'pbkdf2$a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6$120000$551f20d41369e232874b0ca9a10628d5edb5cead20d692f577602a3d69e06ebb',
    cart: {}, orders: [],
  },
];

function emailsEqual(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es');
}

function normalizeDisabilities(user: User): User {
  const declared = Array.isArray(user.disabilities) && user.disabilities.length
    ? user.disabilities
    : user.disability
      ? [user.disability]
      : (['no_indica'] as DisabilityType[]);
  return {
    ...user,
    disabilities: declared,
    accessibilityPreferences: { ...DEFAULT_PREFERENCES, ...user.accessibilityPreferences },
    cart: user.cart ?? {},
    orders: user.orders ?? [],
  };
}

function readRegistry(): User[] {
  const stored = safeStorage.get<User[]>(STORAGE_KEYS.users, []);
  const byId = new Map<string, User>();
  DEMO_USERS.forEach((demo) => byId.set(demo.id, demo));
  stored.forEach((user) => byId.set(user.id, user));
  const migrated = [...byId.values()].map((user) => {
    const normalized = normalizeDisabilities(user);
    const demo = DEMO_USERS.find((item) => item.id === user.id || emailsEqual(item.email, user.email));
    // Las cuentas demo/admin deben conservar su hash conocido; si el almacenamiento
    // local se corrompió o llegó un usuario de API sin hash, no pueden entrar.
    if (demo) return { ...normalized, id: demo.id, passwordHash: demo.passwordHash };
    return normalized;
  });
  safeStorage.set(STORAGE_KEYS.users, migrated);
  return migrated;
}

interface UserRegistryContextValue {
  users: User[];
  addUser: (user: User) => void;
  removeUser: (id: string) => void;
  updateUser: (user: User) => void;
  registerUser: (user: User, password: string) => Promise<User>;
  authenticate: (email: string, password: string) => Promise<User | null>;
}

const UserRegistryContext = createContext<UserRegistryContextValue | null>(null);

export function UserRegistryProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>(readRegistry);

  const persist = useCallback((next: User[]) => {
    safeStorage.set(STORAGE_KEYS.users, next);
    setUsers(next);
  }, []);

  const addUser = useCallback((user: User) => {
    setUsers((prev) => {
      if (prev.some((item) => item.id === user.id)) return prev;
      const next = [...prev, normalizeDisabilities(user)];
      safeStorage.set(STORAGE_KEYS.users, next);
      return next;
    });
  }, []);

  const updateUser = useCallback((user: User) => {
    setUsers((prev) => {
      const next = prev.map((item) => item.id === user.id ? normalizeDisabilities(user) : item);
      safeStorage.set(STORAGE_KEYS.users, next);
      return next;
    });
  }, []);

  const registerUser = useCallback(async (user: User, password: string) => {
    if (users.some((item) => emailsEqual(item.email, user.email))) {
      throw new Error('Este correo ya tiene una cuenta.');
    }
    let remote: Partial<User> = {};
    if (USE_API) {
      try {
        remote = await userRepo.register({ ...user, email: user.email.trim() }, password);
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (/ya tiene una cuenta|HTTP 409/i.test(message)) throw error;
      }
    }
    const registered = normalizeDisabilities({
      ...user,
      ...remote,
      id: remote.id || user.id || `user-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      email: user.email.trim(),
      passwordHash: await hashPassword(password),
      cart: {},
      orders: [],
      registeredAt: user.registeredAt ?? new Date().toISOString(),
    });
    persist([...users, registered]);
    return registered;
  }, [users, persist]);

  const authenticate = useCallback(async (email: string, password: string) => {
    const local = users.find((item) => emailsEqual(item.email, email));
    if (USE_API) {
      const remote = await userRepo.authenticate(email.trim(), password);
      if (remote) {
        return normalizeDisabilities({
          id: remote.id,
          name: remote.name,
          email: remote.email,
          role: remote.role,
          disabilities: remote.disabilities ?? local?.disabilities ?? [],
          disability: remote.disability ?? local?.disability,
          disabilityConsent: remote.disabilityConsent ?? local?.disabilityConsent ?? false,
          accessibilityPreferences: remote.accessibilityPreferences ?? local?.accessibilityPreferences ?? DEFAULT_PREFERENCES,
          registeredAt: remote.registeredAt ?? local?.registeredAt,
          passwordHash: local?.passwordHash,
          cart: local?.cart ?? {},
          orders: local?.orders ?? [],
          disabilityLevels: remote.disabilityLevels ?? local?.disabilityLevels,
          deliveryAddress: local?.deliveryAddress,
        });
      }
    }
    if (!local || !(await verifyPassword(password, local.passwordHash))) return null;
    return normalizeDisabilities(local);
  }, [users]);

  const removeUser = useCallback((id: string) => {
    setUsers((prev) => {
      const next = prev.filter((user) => user.id !== id);
      safeStorage.set(STORAGE_KEYS.users, next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ users, addUser, removeUser, updateUser, registerUser, authenticate }),
    [users, addUser, removeUser, updateUser, registerUser, authenticate]
  );

  return <UserRegistryContext.Provider value={value}>{children}</UserRegistryContext.Provider>;
}

export function useUserRegistry(): UserRegistryContextValue {
  const ctx = useContext(UserRegistryContext);
  if (!ctx) throw new Error('useUserRegistry must be used inside UserRegistryProvider');
  return ctx;
}
