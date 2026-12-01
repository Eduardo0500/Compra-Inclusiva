import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { initDb, runSeed } from './db';
import { authRouter } from './routes/auth';
import { productsRouter } from './routes/products';
import { categoriesRouter } from './routes/categories';
import { usersRouter, registerRouter } from './routes/users';
import { ordersRouter } from './routes/orders';
import { adminRouter } from './routes/admin';

const PORT = parseInt(process.env.PORT ?? '3001', 10);
const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5173';

const app = express();

app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.use('/api/auth',         authRouter);
app.use('/api/products',     productsRouter);
app.use('/api/categories',   categoriesRouter);
app.use('/api/users',        registerRouter);
app.use('/api/admin/users',  usersRouter);
app.use('/api/admin/orders', ordersRouter);
app.use('/api/admin',        adminRouter);
app.use('/api/orders',       ordersRouter);

app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

async function start() {
  await initDb();
  await runSeed();
  if (process.env.NODE_ENV !== 'test') {
    app.listen(PORT, () => {
      console.log(`🚀 CompraFácil Inclusiva API → http://localhost:${PORT}`);
      console.log(`   Admin: admin@comprafacil.com / Admin123`);
    });
  }
}

start().catch(console.error);

export { app };
