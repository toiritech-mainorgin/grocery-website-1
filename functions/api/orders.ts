// POST /api/orders — নতুন অর্ডার (দাম সার্ভার থেকেই হিসাব হয়)
import { json, err, readJson, normalizePhone, isValidBdPhone } from '../lib/http';
import { randomOrderNo } from '../lib/crypto';
import { getSettings } from '../lib/settings';
import { bkashConfig } from '../lib/bkash';
import { nagadConfig } from '../lib/nagad';
import { findCoupon, couponDiscount } from '../lib/coupon';
import { sendMetaPurchase } from '../lib/capi';
import type { Env } from '../lib/types';

interface OrderItemIn {
  id?: unknown;
  qty?: unknown;
  size?: unknown;
  color?: unknown;
  vars?: unknown;
}

// ক্রেতার বেছে নেওয়া ভেরিয়েন্ট সিলেকশন {নাম: মান} — সর্বোচ্চ ৮টি, নাম ≤৪০, মান ≤৩০ অক্ষর
function sanitizeVars(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, 8)) {
    const key = String(k).trim().slice(0, 40);
    const value = String(val ?? '').trim().slice(0, 30);
    if (key && value) out[key] = value;
  }
  return out;
}

export const ORDER_STATUSES = ['New', 'Confirmed', 'Delivered', 'Cancelled', 'Returned'];

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { request, env } = ctx;
  const body = await readJson<{
    name?: unknown;
    phone?: unknown;
    address?: unknown;
    note?: unknown;
    zone?: unknown;
    paymentMethod?: unknown;
    senderNo?: unknown;
    trxId?: unknown;
    couponCode?: unknown;
    fbp?: unknown;
    fbc?: unknown;
    items?: OrderItemIn[];
  }>(request);
  if (!body) return err(400, 'bad_json', 'Invalid request data.');

  const name = String(body.name ?? '').trim();
  const phone = normalizePhone(body.phone);
  const address = String(body.address ?? '').trim();
  const zone = body.zone === 'outside' ? 'outside' : 'inside';
  const method = ['cod', 'bkash', 'nagad'].includes(String(body.paymentMethod)) ? String(body.paymentMethod) : 'cod';
  {
    const pm = await getSettings(env, ['pay_cod', 'pay_bkash', 'pay_nagad']);
    const enabled = (method === 'cod' && pm.pay_cod !== '0') || (method === 'bkash' && pm.pay_bkash !== '0') || (method === 'nagad' && pm.pay_nagad !== '0');
    if (!enabled) return err(400, 'method_off', 'This payment method is not available right now.');
  }
  if (!name) return err(400, 'invalid', 'Please enter your name.');
  if (!isValidBdPhone(phone)) return err(400, 'invalid_phone', 'Please enter a valid mobile number (01XXXXXXXXX).');
  if (address.length < 8) return err(400, 'invalid', 'Please enter your full address.');
  if (method !== 'cod') {
    // গেটওয়ে মোডে বিকাশ পেমেন্টে sender/TrxID লাগে না — পেমেন্ট বিকাশের পেজে হবে
    const viaGateway = (method === 'bkash' && !!(await bkashConfig(env))) || (method === 'nagad' && !!(await nagadConfig(env)));
    if (!viaGateway) {
      const sender = normalizePhone(body.senderNo);
      const trx = String(body.trxId ?? '').trim();
      if (!isValidBdPhone(sender)) return err(400, 'invalid', 'Enter the number you sent the money from.');
      if (trx.length < 6) return err(400, 'invalid', 'Enter the transaction ID (TrxID).');
    }
  }
  const itemsIn = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  if (!itemsIn.length) return err(400, 'empty_cart', 'Your cart is empty — add some products first.');

  // সার্ভার-সাইড দাম যাচাই
  const ids = [...new Set(itemsIn.map((i) => String(i.id ?? '')).filter(Boolean))];
  if (!ids.length) return err(400, 'empty_cart', 'Your cart is empty — add some products first.');
  const prods = await env.DB.prepare(`SELECT id, name, price, stock, active FROM products WHERE id IN (${ids.map(() => '?').join(',')})`)
    .bind(...ids)
    .all<{ id: string; name: string; price: number; stock: number; active: number }>();
  const byId = new Map((prods.results ?? []).map((p) => [p.id, p]));

  const items: { id: string; name: string; price: number; qty: number; size: string; color: string; vars: Record<string, string> }[] = [];
  let subtotal = 0;
  for (const it of itemsIn) {
    const p = byId.get(String(it.id ?? ''));
    if (!p || !p.active) return err(400, 'invalid_item', 'One of the cart products is unavailable — please review your cart and try again.');
    const qty = Math.max(1, Math.min(20, Math.floor(Number(it.qty) || 1)));
    items.push({
      id: p.id,
      name: p.name,
      price: p.price,
      qty,
      size: String(it.size ?? '').slice(0, 30),
      color: String(it.color ?? '').slice(0, 30),
      vars: sanitizeVars(it.vars),
    });
    subtotal += p.price * qty;
  }

  const s = await getSettings(env, ['delivery_inside', 'delivery_outside', 'coupon_code', 'coupon_percent']);
  // কুপন — অ্যাডমিন সেটিংসে একটি কোড ও শতাংশ ছাড়; কোড মিললেই ছাড়, না মিললে অর্ডার আটকে যাবে
  let discount = 0;
  const couponIn = String(body.couponCode ?? '').trim().toUpperCase();
  if (couponIn) {
    const c = await findCoupon(env, couponIn);
    if (!c) return err(400, 'invalid_coupon', 'This coupon code is not valid.');
    discount = couponDiscount(c, subtotal);
  }
  // ডেলিভারি চার্জ — শুধু ক্রেতার বাছাই করা জোন অনুযায়ী সার্ভার-সাইডে হিসাব (ক্লায়েন্টের পাঠানো টাকার অঙ্ক কখনোই নয়)
  const delivery = zone === 'inside' ? Number(s.delivery_inside || 60) : Number(s.delivery_outside || 120);
  const total = subtotal - discount + delivery;

  const orderNo = randomOrderNo();
  await env.DB.prepare(
    `INSERT INTO orders (order_no, name, phone, address, note, zone, items, subtotal, discount, delivery, total, payment_method, sender_no, trx_id, status, stock_applied)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', 1)`
  )
    .bind(
      orderNo,
      name,
      phone,
      address,
      String(body.note ?? '').slice(0, 300),
      zone,
      JSON.stringify(items),
      subtotal,
      discount,
      delivery,
      total,
      method,
      method === 'cod' ? '' : normalizePhone(body.senderNo),
      method === 'cod' ? '' : String(body.trxId ?? '').trim().toUpperCase()
    )
    .run();

  // স্টক হিসাব — অর্ডারের প্রতিটা আইটেমের qty অনুযায়ী প্রোডাক্টের স্টক কমে (0-এর নিচে নয়)
  for (const it of items) {
    await env.DB.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?').bind(it.qty, it.id).run();
  }

  // Server-side tracking (Meta CAPI) — ব্যর্থ হলেও অর্ডার সফল; waitUntil দিয়ে রেসপন্স আটকায় না
  try {
    const ts = await getSettings(env, ['trk_meta_capi_on', 'trk_meta_pixel_id', 'trk_meta_token', 'trk_meta_test_code']);
    if (ts.trk_meta_capi_on === '1') {
      const origin = new URL(request.url).origin;
      ctx.waitUntil(
        sendMetaPurchase(env, ts, {
          orderNo,
          total,
          itemIds: items.map((i) => String((i as { id?: unknown }).id ?? '')).filter(Boolean),
          contents: items.map((i) => ({ id: String((i as { id?: unknown }).id ?? ''), quantity: Number((i as { qty?: unknown }).qty ?? 1) || 1, item_price: Number((i as { price?: unknown }).price ?? 0) || 0 })),
          numItems: items.reduce((sum, i) => sum + (Number((i as { qty?: unknown }).qty ?? 1) || 1), 0),
          name,
          phone,
          ip: request.headers.get('cf-connecting-ip') || '',
          userAgent: request.headers.get('user-agent') || '',
          sourceUrl: origin + '/checkout',
          fbp: String(body.fbp ?? '').slice(0, 100) || undefined,
          fbc: String(body.fbc ?? '').slice(0, 200) || undefined,
        })
      );
    }
  } catch {
    // নীরব
  }

  return json({ ok: true, orderNo, subtotal, discount, delivery, total });
};
