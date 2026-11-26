// /api/admin/categories/:id — PUT/DELETE (অ্যাডমিন)
import { json, err, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../lib/admin';
import type { Env } from '../../../lib/types';

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAdmin(env, request);
  if ('response' in auth) return auth.response;
  const id = String(params.id);
  const existing = await env.DB.prepare('SELECT * FROM categories WHERE id = ?')
    .bind(id)
    .first<{ id: string; name: string; image: string; sort_order: number; active: number; parent: string; seo_title?: string; seo_desc?: string }>();
  if (!existing) return err(404, 'not_found', 'Category not found.');
  const body = await readJson<{ name?: unknown; image?: unknown; order?: unknown; active?: unknown; parent?: unknown; seoTitle?: unknown; seoDesc?: unknown }>(request);
  if (!body) return err(400, 'bad_json', 'Invalid request data.');
  const name = String(body.name ?? existing.name).trim();
  if (name.length < 2) return err(400, 'invalid', 'Please enter the category name.');
  let parent = existing.parent || '';
  if (body.parent !== undefined) {
    parent = String(body.parent ?? '').trim();
    if (parent) {
      if (parent === id) return err(400, 'invalid', 'A category cannot be its own parent.');
      const prow = await env.DB.prepare('SELECT parent FROM categories WHERE id = ?').bind(parent).first<{ parent: string }>();
      if (!prow) return err(400, 'invalid', 'Parent category not found.');
      if (prow.parent) return err(400, 'invalid', 'Parent must be a main (top-level) category.');
      const kids = await env.DB.prepare('SELECT COUNT(*) AS n FROM categories WHERE parent = ?').bind(id).first<{ n: number }>();
      if (kids && kids.n > 0) return err(400, 'invalid', 'This category has subcategories — move them first.');
    }
  }
  await env.DB.prepare('UPDATE categories SET name = ?, image = ?, sort_order = ?, active = ?, parent = ?, seo_title = ?, seo_desc = ? WHERE id = ?')
    .bind(
      name,
      body.image === undefined ? existing.image : String(body.image).slice(0, 1000),
      body.order === undefined ? existing.sort_order : Math.floor(Number(body.order)),
      body.active === undefined ? existing.active : body.active ? 1 : 0,
      parent,
      body.seoTitle === undefined ? existing.seo_title || '' : String(body.seoTitle).slice(0, 200),
      body.seoDesc === undefined ? existing.seo_desc || '' : String(body.seoDesc).slice(0, 400),
      id
    )
    .run();
  return json({ ok: true });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAdmin(env, request);
  if ('response' in auth) return auth.response;
  const id = String(params.id);
  const existing = await env.DB.prepare('SELECT id FROM categories WHERE id = ?').bind(id).first();
  if (!existing) return err(404, 'not_found', 'Category not found.');
  await env.DB.prepare("UPDATE categories SET parent = '' WHERE parent = ?").bind(id).run();
  await env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
  return json({ ok: true });
};
