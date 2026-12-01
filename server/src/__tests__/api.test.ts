import request from 'supertest';
import { app } from '../index';
import { db } from '../db';

// Usar base de datos en memoria para tests
process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';

let adminToken = '';
let userToken  = '';

beforeAll(async () => {
  process.env.DB_PATH = ':memory:';
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-secret';

  const { initDb, runSeed } = await import('../db');
  await initDb();
  await runSeed();

  const { hashPbkdf2 } = await import('../auth');
  const hash = await hashPbkdf2('Admin123');
  await db.execute({ sql: `INSERT OR REPLACE INTO users (id,name,email,role,password_hash,disabilities,disability_consent,accessibility_prefs) VALUES ('admin-test','Admin Test','admin@test.com','admin',?,'[]',0,'{}')`, args: [hash] });

  const userHash = await hashPbkdf2('User1234!');
  await db.execute({ sql: `INSERT OR REPLACE INTO users (id,name,email,role,password_hash,disabilities,disability_consent,accessibility_prefs) VALUES ('user-test','User Test','user@test.com','user',?,'[]',0,'{}')`, args: [userHash] });

  // Login admin
  const adminRes = await request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: 'Admin123' });
  const adminCookies = (adminRes.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  adminToken = (adminRes.body as { token?: string }).token ?? adminCookies.find(c => c.startsWith('token='))?.split(';')[0]?.replace('token=', '') ?? '';

  // Login user
  const userRes = await request(app).post('/api/auth/login').send({ email: 'user@test.com', password: 'User1234!' });
  const userCookies = (userRes.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  userToken = (userRes.body as { token?: string }).token ?? userCookies.find(c => c.startsWith('token='))?.split(';')[0]?.replace('token=', '') ?? '';
});

describe('productos', () => {
  it('GET /api/products devuelve la lista', async () => {
    const res = await request(app).get('/api/products');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('GET /api/products/:id devuelve un producto', async () => {
    const res = await request(app).get('/api/products/arroz');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('arroz');
    expect(res.body.name).toBe('Arroz integral');
  });

  it('GET /api/products/:id devuelve 404 si no existe', async () => {
    const res = await request(app).get('/api/products/no-existe');
    expect(res.status).toBe(404);
  });
});

describe('permisos admin', () => {
  it('usuario normal recibe 403 en /api/admin/users', async () => {
    const res = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });

  it('sin token recibe 401', async () => {
    const res = await request(app).get('/api/admin/users');
    expect(res.status).toBe(401);
  });

  it('admin puede listar usuarios', async () => {
    const res = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

describe('CRUD productos (admin)', () => {
  let createdId = '';

  it('admin puede crear un producto', async () => {
    const res = await request(app)
      .post('/api/products/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        id: 'test-prod',
        name: 'Producto Test',
        description: 'Descripción larga del producto de prueba',
        simpleDescription: 'Producto de prueba',
        details: ['Detalle 1'],
        transcript: 'Producto test para pruebas',
        price: 1000,
        category: 'Alimentos',
        available: true,
        stock: 10,
        image: '',
        imageAlt: 'Imagen del producto test',
        icon: '🧪',
        tags: ['test'],
      });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Producto Test');
    createdId = res.body.id;
  });

  it('admin puede editar el producto', async () => {
    const res = await request(app)
      .put(`/api/products/admin/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Producto Test Editado',
        description: 'Descripción editada',
        simpleDescription: 'Producto editado',
        details: [],
        transcript: 'Editado',
        price: 2000,
        category: 'Alimentos',
        available: true,
        stock: 5,
        image: '',
        imageAlt: 'Alt editado',
        icon: '🧪',
        tags: [],
      });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Producto Test Editado');
  });

  it('admin puede bajar el stock a 0', async () => {
    const res = await request(app)
      .patch(`/api/products/admin/${createdId}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stock: 0 });
    expect(res.status).toBe(200);
    expect(res.body.stock).toBe(0);
  });

  it('admin puede borrar lógicamente el producto', async () => {
    const res = await request(app)
      .delete(`/api/products/admin/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    // Ya no aparece en la lista pública
    const list = await request(app).get('/api/products');
    expect(list.body.find((p: { id: string }) => p.id === createdId)).toBeUndefined();
  });
});

describe('descuento atómico de stock', () => {
  it('crear pedido descuenta stock del producto', async () => {
    const before = await request(app).get('/api/products/arroz');
    const stockBefore = before.body.stock as number;

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        items: [{ productId: 'arroz', quantity: 2 }],
        delivery: { fullName: 'Test', address: 'Calle 1', city: 'Quito', phone: '0999', paymentMethod: 'efectivo' },
      });
    expect(res.status).toBe(201);

    const after = await request(app).get('/api/products/arroz');
    expect(after.body.stock).toBe(stockBefore - 2);
  });

  it('no permite pedir más stock del disponible', async () => {
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        items: [{ productId: 'arroz', quantity: 9999 }],
        delivery: { fullName: 'Test', address: 'Calle 1', city: 'Quito', phone: '0999', paymentMethod: 'efectivo' },
      });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/stock/i);
  });
});

describe('borrado lógico', () => {
  it('un producto con pedidos solo se borra lógicamente', async () => {
    // Crear pedido con 'agua'
    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        items: [{ productId: 'agua', quantity: 1 }],
        delivery: { fullName: 'Test', address: 'Calle 1', city: 'Quito', phone: '0999', paymentMethod: 'efectivo' },
      });
    // Eliminar agua
    await request(app)
      .delete('/api/products/admin/agua')
      .set('Authorization', `Bearer ${adminToken}`);
    // Verificar que sigue en order_items (no se borró el registro)
    const { rows: items } = await db.execute({ sql: `SELECT * FROM order_items WHERE product_id='agua' LIMIT 1`, args: [] });
    expect(items.length).toBeGreaterThan(0);
    // Pero no aparece en la lista pública
    const list = await request(app).get('/api/products');
    expect(list.body.find((p: { id: string }) => p.id === 'agua')).toBeUndefined();
  });
});
