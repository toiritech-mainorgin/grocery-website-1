// /api/admin/categories/:id/products — PUT: এই ক্যাটাগরিতে কোন পণ্য থাকবে তা সেট করা (অ্যাডমিন)
// body: { productIds: string[] } — টিক দেওয়া পণ্যগুলো এই ক্যাটাগরিতে যাবে;
// এই ক্যাটাগরিতে থাকা কিন্তু টিক-ছাড়া পণ্যগুলো ক্যাটাগরি থেকে সরে যাবে (category_id = '')।
import { json, err, readJson } from '../../../../lib/http';
import { requireAdmin } from '../../../../lib/admin';
import type { Env } from '../../../../lib/types';

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAdmin(env, request);
  if ('response' in auth) return auth.response;
  const id = String(params.id);
  const cat = await env.DB.prepare('SELECT id FROM categories WHERE id = ?').bind(id).first();
  if (!cat) return err(404, 'not_found', 'Category not found.');
  const body = await readJson<{ productIds?: unknown }>(request);
  if (!body || !Array.isArray(body.productIds)) return err(400, 'bad_json', 'Invalid request data.');
  const wanted = [...new Set(body.productIds.map((x) => String(x)).filter(Boolean))].slice(0, 1000);

  const stmts: D1PreparedStatement[] = [];
  // ১) এই ক্যাটাগরিতে আছে কিন্তু এখন টিক নেই — সরিয়ে দাও
  if (wanted.length) {
    for (let i = 0; i < wanted.length; i += 50) {
      const chunk = wanted.slice(i, i + 50);
      const ph = chunk.map(() => '?').join(',');
      stmts.push(
        env.DB.prepare(`UPDATE products SET category_id = '' WHERE category_id = ? AND id NOT IN (${ph})`).bind(id, ...chunk)
      );
    }
  } else {
    stmts.push(env.DB.prepare("UPDATE products SET category_id = '' WHERE category_id = ?").bind(id));
  }
  // ২) টিক দেওয়া পণ্যগুলো এই ক্যাটাগরিতে বসাও (অন্য ক্যাটাগরিতে থাকলে সেখান থেকে সরে আসবে)
  for (let i = 0; i < wanted.length; i += 50) {
    const chunk = wanted.slice(i, i + 50);
    const ph = chunk.map(() => '?').join(',');
    stmts.push(env.DB.prepare(`UPDATE products SET category_id = ? WHERE id IN (${ph})`).bind(id, ...chunk));
  }
  if (stmts.length) await env.DB.batch(stmts);
  const cnt = await env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE category_id = ?')
    .bind(id)
    .first<{ n: number }>();
  return json({ ok: true, count: cnt ? Number(cnt.n) : 0 });
};
