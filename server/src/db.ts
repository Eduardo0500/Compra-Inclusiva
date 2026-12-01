/**
 * db.ts — base de datos SQLite usando @libsql/client (puro JS, sin compilación nativa).
 * Compatible con Node 24 sin herramientas de build.
 */
import { createClient, type Client } from '@libsql/client';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_URL = process.env.DB_PATH
  ? `file:${process.env.DB_PATH}`
  : `file:${path.join(DATA_DIR, 'compra.sqlite')}`;

export const db: Client = createClient({ url: DB_URL });

// ── Esquema ─────────────────────────────────────────────────────────────────

export async function initDb() {
  await db.executeMultiple(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS categories (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id                 TEXT    PRIMARY KEY,
      name               TEXT    NOT NULL,
      description        TEXT    NOT NULL DEFAULT '',
      simple_description TEXT    NOT NULL DEFAULT '',
      details            TEXT    NOT NULL DEFAULT '[]',
      transcript         TEXT    NOT NULL DEFAULT '',
      price              REAL    NOT NULL CHECK(price >= 0),
      category_id        TEXT    NOT NULL REFERENCES categories(id),
      available          INTEGER NOT NULL DEFAULT 1,
      stock              INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      image              TEXT    NOT NULL DEFAULT '',
      image_alt          TEXT    NOT NULL DEFAULT '',
      icon               TEXT    NOT NULL DEFAULT '',
      tags               TEXT    NOT NULL DEFAULT '[]',
      created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at         TEXT    NOT NULL DEFAULT (datetime('now')),
      deleted_at         TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id                  TEXT    PRIMARY KEY,
      name                TEXT    NOT NULL,
      email               TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      role                TEXT    NOT NULL DEFAULT 'user',
      password_hash       TEXT    NOT NULL,
      disabilities        TEXT    NOT NULL DEFAULT '[]',
      disability_consent  INTEGER NOT NULL DEFAULT 0,
      accessibility_prefs TEXT    NOT NULL DEFAULT '{}',
      disability_levels   TEXT    NOT NULL DEFAULT '{}',
      registered_at       TEXT    NOT NULL DEFAULT (datetime('now')),
      active              INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS orders (
      id         TEXT    PRIMARY KEY,
      user_id    TEXT    NOT NULL REFERENCES users(id),
      date       TEXT    NOT NULL DEFAULT (datetime('now')),
      total      REAL    NOT NULL,
      status     TEXT    NOT NULL DEFAULT 'Confirmado',
      delivery   TEXT    NOT NULL DEFAULT '{}',
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id   TEXT    NOT NULL REFERENCES orders(id),
      product_id TEXT    NOT NULL,
      name       TEXT    NOT NULL,
      quantity   INTEGER NOT NULL CHECK(quantity > 0),
      price      REAL    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id   TEXT    NOT NULL,
      actor_name TEXT    NOT NULL,
      action     TEXT    NOT NULL,
      entity     TEXT    NOT NULL,
      entity_id  TEXT    NOT NULL,
      detail     TEXT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

// ── Seed idempotente ────────────────────────────────────────────────────────

export async function runSeed() {
  await seedCategories();
  const { rows } = await db.execute(`SELECT COUNT(*) as n FROM products`);
  const count = rows[0]?.n as number ?? 0;
  if (count === 0) await seedProducts();
  await seedUsers();
  await seedAdmin();
}

async function seedCategories() {
  const cats = [
    ['alimentos', 'Alimentos'],
    ['bebidas', 'Bebidas'],
    ['limpieza', 'Limpieza'],
    ['higiene', 'Higiene personal'],
    ['hogar', 'Productos para el hogar'],
    ['cuidado', 'Cuidado personal'],
  ];
  for (const [id, name] of cats) {
    await db.execute({ sql: `INSERT OR IGNORE INTO categories (id, name) VALUES (?, ?)`, args: [id, name] });
  }
}

const CAT_ID: Record<string, string> = {
  'Alimentos': 'alimentos', 'Bebidas': 'bebidas', 'Limpieza': 'limpieza',
  'Higiene personal': 'higiene', 'Productos para el hogar': 'hogar', 'Cuidado personal': 'cuidado',
};

async function seedProducts() {
  const products = [
    { id:'arroz', name:'Arroz integral', desc:'Bolsa de arroz integral de un kilogramo.', simple:'Arroz de grano entero. Bolsa de 1 kilo.', details:['Contenido: 1 kilogramo.','Grano entero sin refinar.'], transcript:'Arroz integral. Bolsa de un kilogramo. Precio: ocho mil quinientos pesos.', price:8500, cat:'Alimentos', stock:24, img:'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400', alt:'Bolsa de arroz integral', tags:['granos','alimento básico'] },
    { id:'pan', name:'Pan integral', desc:'Pan fresco, corteza suave y alto contenido de fibra.', simple:'Pan fresco de fibra. Paquete de 500 gramos.', details:['Contenido: 500 gramos.'], transcript:'Pan integral. Paquete de quinientos gramos. Precio: seis mil doscientos pesos.', price:6200, cat:'Alimentos', stock:18, img:'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400', alt:'Hogaza de pan integral', tags:['pan','fresco'] },
    { id:'leche', name:'Leche entera', desc:'Leche entera en caja de un litro.', simple:'Leche en caja de 1 litro.', details:['Contenido: 1 litro.'], transcript:'Leche entera. Caja de un litro. Precio: cuatro mil novecientos pesos.', price:4900, cat:'Alimentos', stock:32, img:'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400', alt:'Caja de leche entera', tags:['leche','lácteo'] },
    { id:'agua', name:'Agua mineral', desc:'Botella de agua mineral de un litro y medio.', simple:'Botella de agua de 1,5 litros.', details:['Contenido: 1,5 litros.'], transcript:'Agua mineral. Botella de un litro y medio. Precio: tres mil doscientos pesos.', price:3200, cat:'Bebidas', stock:40, img:'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=400', alt:'Botella de agua mineral', tags:['agua','potable'] },
    { id:'jugo', name:'Jugo natural', desc:'Jugo de frutas sin azúcar añadida, botella de un litro.', simple:'Jugo de frutas sin azúcar.', details:['Contenido: 1 litro.'], transcript:'Jugo natural. Botella de un litro. Precio: siete mil ochocientos pesos.', price:7800, cat:'Bebidas', stock:20, img:'https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=400', alt:'Vaso de jugo de naranja', tags:['jugo','frutas'] },
    { id:'detergente', name:'Detergente líquido', desc:'Detergente concentrado para ropa, botella de dos litros.', simple:'Detergente para ropa. Botella de 2 litros.', details:['Contenido: 2 litros.'], transcript:'Detergente líquido. Botella de dos litros. Precio: dieciocho mil quinientos pesos.', price:18500, cat:'Limpieza', stock:15, img:'https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400', alt:'Botella de detergente líquido', tags:['ropa','lavado'] },
    { id:'jabon', name:'Jabón de manos', desc:'Jabón líquido suave con dispensador de 500 mililitros.', simple:'Jabón líquido para manos.', details:['Contenido: 500 mililitros.'], transcript:'Jabón de manos. Frasco de quinientos mililitros. Precio: nueve mil quinientos pesos.', price:9500, cat:'Higiene personal', stock:30, img:'https://images.unsplash.com/photo-1584305574647-0cc949a2bb9f?w=400', alt:'Dispensador de jabón', tags:['manos','higiene'] },
    { id:'papel', name:'Papel higiénico', desc:'Paquete de 4 rollos de doble hoja.', simple:'Paquete de 4 rollos de papel higiénico.', details:['Contenido: 4 rollos.'], transcript:'Papel higiénico. Paquete de cuatro rollos. Precio: siete mil doscientos pesos.', price:7200, cat:'Higiene personal', stock:28, img:'https://images.unsplash.com/photo-1584464491033-06628f3a6b7b?w=400', alt:'Rollos de papel higiénico', tags:['papel','baño'] },
    { id:'bombillo', name:'Bombillo LED', desc:'Bombillo LED de bajo consumo y luz cálida. 9 watts.', simple:'Bombillo LED de 9 watts. Luz cálida.', details:['Potencia: 9 watts.'], transcript:'Bombillo LED de nueve watts. Precio: doce mil cuatrocientos pesos.', price:12400, cat:'Productos para el hogar', stock:12, img:'https://images.unsplash.com/photo-1565814329452-e1efa11c5b89?w=400', alt:'Bombillo LED encendido', tags:['luz','ahorro'] },
    { id:'escoba', name:'Escoba con recogedor', desc:'Set de escoba y recogedor con mango extensible.', simple:'Escoba y recogedor. Mango extensible.', details:['Incluye escoba y recogedor.'], transcript:'Set de escoba y recogedor. Precio: quince mil pesos.', price:15000, cat:'Productos para el hogar', stock:14, img:'https://images.unsplash.com/photo-1558618047-3c8c76ca7d13?w=400', alt:'Escoba y recogedor', tags:['limpieza','escoba'] },
    { id:'crema', name:'Crema hidratante', desc:'Crema hidratante suave para uso diario, 250 mililitros.', simple:'Crema para la piel. Frasco de 250 mililitros.', details:['Contenido: 250 mililitros.'], transcript:'Crema hidratante. Frasco de doscientos cincuenta mililitros. Precio: dieciséis mil ochocientos pesos.', price:16800, cat:'Cuidado personal', stock:16, img:'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400', alt:'Frasco de crema hidratante', tags:['piel','hidratación'] },
    { id:'pasta', name:'Pasta de dientes', desc:'Pasta de dientes con flúor, tubo de 150 mililitros.', simple:'Pasta de dientes con flúor.', details:['Contenido: 150 mililitros.'], transcript:'Pasta de dientes. Tubo de ciento cincuenta mililitros. Precio: seis mil pesos.', price:6000, cat:'Cuidado personal', stock:35, img:'https://images.unsplash.com/photo-1607613009820-a29f7bb81c04?w=400', alt:'Tubo de pasta de dientes', tags:['dientes','flúor'] },
  ];

  for (const p of products) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO products
        (id,name,description,simple_description,details,transcript,price,category_id,available,stock,image,image_alt,icon,tags)
        VALUES (?,?,?,?,?,?,?,?,1,?,?,?,?,?)`,
      args: [p.id, p.name, p.desc, p.simple, JSON.stringify(p.details), p.transcript, p.price,
             CAT_ID[p.cat] ?? 'alimentos', p.stock, p.img, p.alt, '', JSON.stringify(p.tags)],
    });
  }
}

async function seedUsers() {
  const DEMO_HASH = 'pbkdf2$dceb49ca66288abbf3a71e9a4cf2bb8a$120000$f8ebbdd64d1194cc31a9276a019926dafb2eb5682a9b55c7cd64c4d7f56f21ce';
  const DEFAULT_PREFS = JSON.stringify({ highContrast:false, textScale:1, largeButtons:false, captions:false, signLanguage:false, visualAlerts:false, simpleLanguage:false, extraSpacing:false, readContent:false, keyboardNavigation:false, colorMode:'normal' });

  const demos = [
    { id:'demo-1', name:'María García', email:'maria@ejemplo.com', dis:['visual'], consent:1, prefs:JSON.stringify({ highContrast:true, textScale:1.5, largeButtons:false, captions:false, signLanguage:false, visualAlerts:false, simpleLanguage:false, extraSpacing:false, readContent:true, keyboardNavigation:true, colorMode:'normal' }), date:'2026-11-01T10:30:00.000Z' },
    { id:'demo-2', name:'Carlos López', email:'carlos@ejemplo.com', dis:['auditiva'], consent:1, prefs:JSON.stringify({ highContrast:false, textScale:1, largeButtons:false, captions:true, signLanguage:true, visualAlerts:true, simpleLanguage:false, extraSpacing:false, readContent:false, keyboardNavigation:false, colorMode:'normal' }), date:'2026-11-05T14:20:00.000Z' },
    { id:'demo-3', name:'Ana Martínez', email:'ana@ejemplo.com', dis:['motriz'], consent:1, prefs:JSON.stringify({ highContrast:false, textScale:1, largeButtons:true, captions:false, signLanguage:false, visualAlerts:false, simpleLanguage:false, extraSpacing:true, readContent:false, keyboardNavigation:true, colorMode:'normal' }), date:'2026-11-10T09:15:00.000Z' },
    { id:'demo-4', name:'Pedro Sánchez', email:'pedro@ejemplo.com', dis:['cognitiva'], consent:1, prefs:JSON.stringify({ highContrast:false, textScale:1, largeButtons:true, captions:false, signLanguage:false, visualAlerts:false, simpleLanguage:true, extraSpacing:true, readContent:false, keyboardNavigation:true, colorMode:'normal' }), date:'2026-11-12T16:45:00.000Z' },
    { id:'demo-5', name:'Laura Fernández', email:'laura@ejemplo.com', dis:['no_indica'], consent:0, prefs:DEFAULT_PREFS, date:'2026-11-15T11:00:00.000Z' },
    { id:'demo-6', name:'Elena Ruiz', email:'elena@ejemplo.com', dis:['visual','motriz'], consent:1, prefs:JSON.stringify({ highContrast:true, textScale:1.5, largeButtons:true, captions:false, signLanguage:false, visualAlerts:false, simpleLanguage:false, extraSpacing:true, readContent:true, keyboardNavigation:true, colorMode:'normal' }), date:'2026-11-18T08:00:00.000Z' },
  ];

  for (const u of demos) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO users (id,name,email,role,password_hash,disabilities,disability_consent,accessibility_prefs,registered_at,active)
            VALUES (?,?,?,?,?,?,?,?,?,1)`,
      args: [u.id, u.name, u.email, 'user', DEMO_HASH, JSON.stringify(u.dis), u.consent, u.prefs, u.date],
    });
    await db.execute({
      sql: `UPDATE users SET password_hash = ?, active = 1 WHERE id = ?`,
      args: [DEMO_HASH, u.id],
    });
  }
}

export async function seedAdmin() {
  const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@comprafacil.com';
  const { rows } = await db.execute({ sql: `SELECT id FROM users WHERE email = ? COLLATE NOCASE`, args: [ADMIN_EMAIL] });
  if (rows.length > 0) return;
  const ADMIN_HASH = 'pbkdf2$a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6$120000$551f20d41369e232874b0ca9a10628d5edb5cead20d692f577602a3d69e06ebb';
  await db.execute({
    sql: `INSERT OR IGNORE INTO users (id,name,email,role,password_hash,disabilities,disability_consent,accessibility_prefs,registered_at)
          VALUES ('admin','Administrador',?,'admin',?,'[]',0,'{}',datetime('now'))`,
    args: [ADMIN_EMAIL, ADMIN_HASH],
  });
}
