/**
 * Interfaces de repositorio — separan la lógica de acceso a datos
 * del resto del frontend.
 */
import type { Product } from '../../types/catalog';
import type { User } from '../../types/user';

export interface ProductRepository {
  getAll(): Promise<Product[]>;
  getById(id: string): Promise<Product | null>;
  getCategories(): Promise<string[]>;
}

export interface UserRepository {
  authenticate(email: string, password: string): Promise<User | null>;
  register(user: User, password: string): Promise<User>;
  getAll(): Promise<User[]>;
  getById(id: string): Promise<User | null>;
  update(user: User): Promise<User>;
  remove(id: string): Promise<void>;
}
