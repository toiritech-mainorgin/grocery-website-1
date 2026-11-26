// /api/admin/orders/:id — POST { status } অর্ডারের অবস্থা বদল (অ্যাডমিন)
// স্টক হিসাবের একমাত্র চোক-পয়েন্ট: সক্রিয় অবস্থা (New/Confirmed/Delivered) থেকে
// Cancelled/Returned-এ গেলে স্টক ফেরত, উল্টোটা হলে আবার কমে। stock_applied ফ্ল্যাগ
// দিয়ে ডাবল-ফেরত/ডাবল-কমানো আটকানো হয়; একই অবস্থা আবার সেভ করলে কিছুই হয় না।
import { json, err, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../lib/admin';
import { ORDER_STATUSES } from '../../orders';
import type { Env } from '../../../lib/types';

const ACTIVE_STATUSES = ['New', 'Confirmed', 'Delivered'];

interface OrderItemRow {
  id?: string;
  qty?: number;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAdmin(env, request);
  if ('response' in auth) return auth.response;
  const id = Math.floor(Number(params.id));
  if (!id) return err(404, 'not_found', 'Order not found.');
  const body = await readJson<{ status?: unknown }>(request);
  const status = String(body?.status ?? '');
  if (!ORDER_STATUSES.includes(status)) return err(400, 'invalid_status', 'Invalid status.');
  const existing = await env.DB.prepare('SELECT id, status, items, stock_applied, imported FROM orders WHERE id = ?')
    .bind(id)
    .first<{ id: number; status: string; items: string; stock_applied: number; imported: number }>();
  if (!existing) return err(404, 'not_found', 'Order not found.');

  let applied = existing.stock_applied ? 1 : 0;
  if (existing.status !== status) {
    const wasActive = ACTIVE_STATUSES.includes(existing.status);
    const nowActive = ACTIVE_STATUSES.includes(status);
    let items: OrderItemRow[] = [];
    try {
      items = JSON.parse(existing.items) as OrderItemRow[];
    } catch {
      items = [];
    }
    const stmts: D1PreparedStatement[] = [];
    // Import করা অর্ডার: স্টক-প্রভাব পুরনো সাইটেই হয়ে গেছে — স্ট্যাটাস বদলালেও স্টক নড়বে না
    if (wasActive && !nowActive && applied && !existing.imported) {
      // Cancelled/Returned — স্টক ফেরত
      for (const it of items) {
        const qty = Math.max(0, Math.floor(Number(it.qty) || 0));
        if (it.id && qty > 0) stmts.push(env.DB.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').bind(qty, String(it.id)));
      }
      applied = 0;
    } else if (!wasActive && nowActive && !applied && !existing.imported) {
      // আবার সক্রিয় — স্টক কমাও (0-এর নিচে নয়)
      for (const it of items) {
        const qty = Math.max(0, Math.floor(Number(it.qty) || 0));
        if (it.id && qty > 0) stmts.push(env.DB.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?').bind(qty, String(it.id)));
      }
      applied = 1;
    }
    stmts.push(env.DB.prepare('UPDATE orders SET status = ?, stock_applied = ? WHERE id = ?').bind(status, applied, id));
    await env.DB.batch(stmts);
  }
  return json({ ok: true, status });
};
