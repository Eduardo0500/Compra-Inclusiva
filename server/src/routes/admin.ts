import { Router } from 'express';
import { db } from '../db';
import { requireAuth, requireRole } from '../middleware';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

adminRouter.get('/stats', async (req, res) => {
  const q = async (sql: string) => {
    const { rows } = await db.execute(sql);
    return rows[0] as Record<string, number>;
  };
  const [users, products, lowStock, orders, revenue] = await Promise.all([
    q(`SELECT COUNT(*) as n FROM users WHERE role='user' AND active=1`),
    q(`SELECT COUNT(*) as n FROM products WHERE deleted_at IS NULL AND available=1`),
    q(`SELECT COUNT(*) as n FROM products WHERE deleted_at IS NULL AND available=1 AND stock<=5`),
    q(`SELECT COUNT(*) as n FROM orders`),
    q(`SELECT COALESCE(SUM(total),0) as s FROM orders WHERE status!='Cancelado'`),
  ]);
  const { rows: byStatus } = await db.execute(`SELECT status, COUNT(*) as n FROM orders GROUP BY status`);
  res.json({
    totalUsers: users.n, totalProducts: products.n, lowStock: lowStock.n,
    totalOrders: orders.n, totalRevenue: revenue.s, ordersByStatus: byStatus,
  });
});

adminRouter.get('/audit', async (req, res) => {
  const { rows } = await db.execute(`SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 500`);
  res.json(rows);
});
