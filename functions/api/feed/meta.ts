// GET /api/feed/meta — Meta Catalog (Commerce Manager) scheduled data feed.
// Public CSV in Meta/Google catalog format; Meta fetches it on a schedule so
// catalog / dynamic ads always see current names, prices, stock and photos.
import { getSettings, safeJson } from '../../lib/settings';
import { toCsv } from '../../lib/csv';
import type { Env } from '../../lib/types';

interface FeedProduct {
  id: string;
  name: string;
  price: number;
  old_price: number | null;
  description: string | null;
  images: string;
  stock: number;
}

function plainText(raw: string): string {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 5000);
}

function money(n: number): string {
  return Number(n || 0).toFixed(2) + ' BDT';
}

function absUrl(origin: string, v: string): string {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/')) return origin + s;
  return origin + '/api/media/' + s; // bare media id
}

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const origin = new URL(request.url).origin;
  const settings = await getSettings(env, ['shop_name']);
  const brand = String(settings.shop_name || 'My Shop').trim() || 'My Shop';
  const res = await env.DB.prepare(
    'SELECT id, name, price, old_price, description, images, stock FROM products WHERE active = 1 ORDER BY sort_order ASC, created_at DESC',
  ).all<FeedProduct>();
  const rows: Record<string, unknown>[] = [];
  for (const p of res.results ?? []) {
    const price = Number(p.price || 0);
    const old = p.old_price === null || p.old_price === undefined ? 0 : Number(p.old_price);
    const onSale = old > price;
    const imgs = safeJson<string[]>(p.images, []);
    const firstImg = Array.isArray(imgs) && imgs.length ? String(imgs[0]) : '';
    const stock = Number(p.stock || 0);
    rows.push({
      id: p.id,
      title: p.name,
      description: plainText(p.description || '') || p.name,
      availability: stock > 0 ? 'in stock' : 'out of stock',
      condition: 'new',
      price: money(onSale ? old : price),
      sale_price: onSale ? money(price) : '',
      link: origin + '/product?id=' + encodeURIComponent(p.id),
      image_link: absUrl(origin, firstImg),
      brand,
      quantity: stock,
    });
  }
  const csv = toCsv(
    ['id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price', 'link', 'image_link', 'brand', 'quantity'],
    rows,
  );
  return new Response(csv, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'public, max-age=1800' },
  });
};
