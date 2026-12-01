/**
 * Fábrica de repositorios.
 * Si VITE_API_BASE_URL está definida → ApiRepository.
 * Si no → LocalRepository (para tests y modo demo sin servidor).
 */
import { ApiProductRepository, ApiUserRepository } from './ApiRepository';
import { LocalProductRepository, LocalUserRepository } from './LocalRepository';
import type { ProductRepository, UserRepository } from './types';

const USE_API = Boolean(import.meta.env.VITE_API_BASE_URL);

export const productRepo: ProductRepository = USE_API
  ? new ApiProductRepository()
  : new LocalProductRepository();

export const userRepo: UserRepository = USE_API
  ? new ApiUserRepository()
  : new LocalUserRepository();

export type { ProductRepository, UserRepository };
