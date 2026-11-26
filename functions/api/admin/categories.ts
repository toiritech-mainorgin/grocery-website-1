// /api/admin/categories — GET/POST (অ্যাডমিন)
import { json, err, readJson } from '../../lib/http';
import { requireAdmin } from '../../lib/admin';
import type { Env } from '../../lib/types';

interface CatRow {
  id: string;
  name: string;
  image: string;
  sort_order: number;
  active: number;
  parent: string;
  seo_title?: string;
  seo_desc?: string;
  _seq?: number;
}

// seq = rowid (তৈরির ক্রম) — অ্যাডমিন তালিকায় নতুন ক্যাটাগরি সবার উপরে দেখাতে লাগে;
// স্টোরফ্রন্টের ক্রম sort_order দিয়েই থাকে, এটা শুধু অ্যাডমিনের জন্য।
const pub = (c: CatRow) => ({ id: c.id, name: c.name, image: c.image, order: c.sort_order, active: !!c.active, parent: c.parent || '', seoTitle: c.seo_title || '', seoDesc: c.seo_desc || '', seq: Number(c._seq || 0) });

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAdmin(env, request);
  if ('response' in auth) return auth.response;
  const res = await env.DB.prepare('SELECT rowid AS _seq, * FROM categories ORDER BY sort_order ASC, name ASC').all<CatRow>();
  return json({ ok: true, categories: (res.results ?? []).map(pub) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAdmin(env, request);
  if ('response' in auth) return auth.response;
  const body = await readJson<{ id?: unknown; name?: unknown; image?: unknown; order?: unknown; active?: unknown; parent?: unknown; seoTitle?: unknown; seoDesc?: unknown }>(request);
  if (!body) return err(400, 'bad_json', 'Invalid request data.');
  const name = String(body.name ?? '').trim();
  if (name.length < 2) return err(400, 'invalid', 'Please enter the category name.');
  let id = String(body.id ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (!id) id = 'cat-' + Date.now().toString(36);
  const dup = await env.DB.prepare('SELECT id FROM categories WHERE id = ?').bind(id).first();
  if (dup) return err(409, 'duplicate', 'A category with this ID already exists.');
  const parent = String(body.parent ?? '').trim();
  if (parent) {
    if (parent === id) return err(400, 'invalid', 'A category cannot be its own parent.');
    const prow = await env.DB.prepare('SELECT parent FROM categories WHERE id = ?').bind(parent).first<{ parent: string }>();
    if (!prow) return err(400, 'invalid', 'Parent category not found.');
    if (prow.parent) return err(400, 'invalid', 'Parent must be a main (top-level) category.');
  }
  await env.DB.prepare('INSERT INTO categories (id, name, image, sort_order, active, parent, seo_title, seo_desc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, name, String(body.image ?? '').slice(0, 1000), Math.floor(Number(body.order ?? 0)), body.active === false ? 0 : 1, parent, String(body.seoTitle ?? '').slice(0, 200), String(body.seoDesc ?? '').slice(0, 400))
    .run();
  const row = await env.DB.prepare('SELECT rowid AS _seq, * FROM categories WHERE id = ?').bind(id).first<CatRow>();
  return json({ ok: true, category: row ? pub(row) : null });
};
