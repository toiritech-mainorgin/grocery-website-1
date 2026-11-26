// GET /api/site-config — পাবলিক সেটিংস + ক্যাটাগরি + রিভিউ + FAQ + পেজ (স্টোরফ্রন্টের জন্য)
import { json } from '../lib/http';
import { getSettings, publicSettings } from '../lib/settings';
import type { Env } from '../lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const all = await getSettings(env);
  const cats = await env.DB.prepare('SELECT id, name, image, parent FROM categories WHERE active = 1 ORDER BY sort_order ASC, name ASC').all();
  const reviews = await env.DB.prepare('SELECT id, name, text, rating, role FROM reviews WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
  const faqs = await env.DB.prepare('SELECT id, q, a FROM faqs WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
  const pages = await env.DB.prepare('SELECT slug, title, body FROM pages').all<{ slug: string; title: string; body: string }>();
  const pageMap: Record<string, { title: string; body: string }> = {};
  for (const p of pages.results ?? []) pageMap[p.slug] = { title: p.title, body: p.body };
  return json({
    ok: true,
    config: publicSettings(all),
    categories: cats.results ?? [],
    reviews: reviews.results ?? [],
    faqs: faqs.results ?? [],
    pages: pageMap,
  });
};
