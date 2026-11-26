// /api/admin/tickets — সাপোর্ট টিকিট: তালিকা, রিপ্লাই, স্ট্যাটাস (Open / Answered / Closed)
import { json, err, readJson } from '../../lib/http';
import { requireAdmin } from '../../lib/admin';
import type { Env } from '../../lib/types';

interface TicketRow { id: number; subject: string; topic?: string; status: string; created_at: string; updated_at: string; cname: string; cphone: string }
interface MsgRow { sender: string; body: string; created_at: string }

async function fullList(env: Env) {
  const res = await env.DB.prepare(
    'SELECT t.*, c.name AS cname, c.phone AS cphone FROM support_tickets t LEFT JOIN customers c ON c.id = t.customer_id ORDER BY t.updated_at DESC, t.id DESC LIMIT 100'
  ).all<TicketRow>();
  const out = [];
  for (const t of res.results ?? []) {
    const msgs = await env.DB.prepare('SELECT sender, body, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC')
      .bind(t.id).all<MsgRow>();
    out.push({
      id: t.id, subject: t.subject, topic: t.topic || 'General Support', status: t.status, createdAt: t.created_at, updatedAt: t.updated_at,
      customer: { name: t.cname || '', phone: t.cphone || '' },
      messages: (msgs.results ?? []).map((m) => ({ sender: m.sender, body: m.body, createdAt: m.created_at })),
    });
  }
  return out;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAdmin(env, request);
  if ('response' in auth) return auth.response;
  return json({ ok: true, tickets: await fullList(env) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAdmin(env, request);
  if ('response' in auth) return auth.response;
  const body = await readJson<{ op?: unknown; ticketId?: unknown; body?: unknown; status?: unknown }>(request);
  const op = String(body?.op ?? 'reply');
  const ticketId = Number(body?.ticketId ?? 0);
  const ticket = await env.DB.prepare('SELECT id FROM support_tickets WHERE id = ?').bind(ticketId).first<{ id: number }>();
  if (!ticket) return err(404, 'not_found', 'Ticket not found.');

  if (op === 'status') {
    const status = String(body?.status ?? '');
    if (!['Open', 'Answered', 'Closed'].includes(status)) return err(400, 'bad_status', 'Invalid status.');
    await env.DB.prepare("UPDATE support_tickets SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(status, ticketId).run();
    return json({ ok: true, tickets: await fullList(env) });
  }
  const text = String(body?.body ?? '').trim().slice(0, 2000);
  if (text.length < 2) return err(400, 'empty', 'Please write a reply.');
  await env.DB.batch([
    env.DB.prepare("INSERT INTO ticket_messages (ticket_id, sender, body) VALUES (?, 'admin', ?)").bind(ticketId, text),
    env.DB.prepare("UPDATE support_tickets SET status = 'Answered', updated_at = datetime('now') WHERE id = ?").bind(ticketId),
  ]);
  return json({ ok: true, tickets: await fullList(env) });
};
