/**
 * ApiRepository — implementación que usa la API REST del servidor.
 * Se activa cuando VITE_API_BASE_URL está definida.
 */
import type { Product } from '../../types/catalog';
import type { User } from '../../types/user';
import type { ProductRepository, UserRepository } from './types';

const BASE = import.meta.env.VITE_API_BASE_URL ?? '';

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error ?? `Error HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ── Productos ─────────────────────────────────────────────────────────────────

interface ApiProduct {
  id: string; name: string; description: string; simpleDescription: string;
  details: string[]; transcript: string; price: number; category: string;
  available: boolean; stock: number; image: string; imageAlt: string; icon: string; tags: string[];
}

function mapProduct(p: ApiProduct): Product {
  return {
    id: p.id, name: p.name, description: p.description,
    simpleDescription: p.simpleDescription, details: p.details,
    transcript: p.transcript, price: p.price,
    category: p.category as Product['category'],
    available: p.available, stock: p.stock,
    image: p.image, imageAlt: p.imageAlt, icon: p.icon, tags: p.tags,
  };
}

export class ApiProductRepository implements ProductRepository {
  async getAll(): Promise<Product[]> {
    const data = await apiFetch<ApiProduct[]>('/api/products');
    return data.map(mapProduct);
  }
  async getById(id: string): Promise<Product | null> {
    try {
      const p = await apiFetch<ApiProduct>(`/api/products/${id}`);
      return mapProduct(p);
    } catch {
      return null;
    }
  }
  async getCategories(): Promise<string[]> {
    const cats = await apiFetch<Array<{ name: string }>>('/api/categories');
    return cats.map(c => c.name);
  }
}

// ── Usuarios ──────────────────────────────────────────────────────────────────

export class ApiUserRepository implements UserRepository {
  async authenticate(email: string, password: string): Promise<User | null> {
    try {
      return await apiFetch<User>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    } catch {
      return null;
    }
  }

  async register(user: User, password: string): Promise<User> {
    return apiFetch<User>('/api/users', {
      method: 'POST',
      body: JSON.stringify({ ...user, password }),
    });
  }

  async getAll(): Promise<User[]> {
    return apiFetch<User[]>('/api/admin/users');
  }

  async getById(id: string): Promise<User | null> {
    try {
      return await apiFetch<User>(`/api/admin/users/${id}`);
    } catch {
      return null;
    }
  }

  async update(user: User): Promise<User> {
    return apiFetch<User>(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      body: JSON.stringify(user),
    });
  }

  async remove(id: string): Promise<void> {
    await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
  }
}
