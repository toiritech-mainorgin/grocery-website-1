// /api/customer/tickets — সাপোর্ট টিকিট: তৈরি, নিজের টিকিটের থ্রেড দেখা, রিপ্লাই
import { json, err, readJson } from '../../lib/http';
import { requireCustomer } from '../../lib/customer';
import type { Env } from '../../lib/types';

interface TicketRow { id: number; subject: string; topic?: string; status: string; created_at: string; updated_at: string }

const TOPICS = ['General Support', 'Technical Issue', 'Order Issue', 'Payment Issue'];
interface MsgRow { id: number; sender: string; body: string; created_at: string }

async function myTickets(env: Env, customerId: number) {
  const res = await env.DB.prepare('SELECT * FROM support_tickets WHERE customer_id = ? ORDER BY updated_at DESC, id DESC LIMIT 50')
    .bind(customerId).all<TicketRow>();
  const out = [];
  for (const t of res.results ?? []) {
    const msgs = await env.DB.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC')
      .bind(t.id).all<MsgRow>();
    out.push({
      id: t.id, subject: t.subject, topic: t.topic || 'General Support', status: t.status, createdAt: t.created_at, updatedAt: t.updated_at,
      messages: (msgs.results ?? []).map((m) => ({ sender: m.sender, body: m.body, createdAt: m.created_at })),
    });
  }
  return out;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireCustomer(env, request);
  if ('response' in auth) return auth.response;
  return json({ ok: true, tickets: await myTickets(env, auth.customer.id) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireCustomer(env, request);
  if ('response' in auth) return auth.response;
  const cid = auth.customer.id;
  const body = await readJson<{ op?: unknown; subject?: unknown; topic?: unknown; body?: unknown; ticketId?: unknown }>(request);
  const op = String(body?.op ?? 'create');
  const text = String(body?.body ?? '').trim().slice(0, 2000);

  if (op === 'reply') {
    const ticketId = Number(body?.ticketId ?? 0);
    const own = await env.DB.prepare('SELECT id, status FROM support_tickets WHERE id = ? AND customer_id = ?')
      .bind(ticketId, cid).first<{ id: number; status: string }>();
    if (!own) return err(404, 'not_found', 'Ticket not found.');
    if (own.status === 'Closed') return err(400, 'closed', 'This ticket is closed. Please open a new ticket.');
    if (text.length < 2) return err(400, 'empty', 'Please write a message.');
    await env.DB.batch([
      env.DB.prepare("INSERT INTO ticket_messages (ticket_id, sender, body) VALUES (?, 'customer', ?)").bind(ticketId, text),
      env.DB.prepare("UPDATE support_tickets SET status = 'Open', updated_at = datetime('now') WHERE id = ?").bind(ticketId),
    ]);
    return json({ ok: true, tickets: await myTickets(env, cid) });
  }

  const subject = String(body?.subject ?? '').trim().slice(0, 120);
  const topicIn = String(body?.topic ?? '');
  const topic = TOPICS.includes(topicIn) ? topicIn : 'General Support';
  if (subject.length < 3) return err(400, 'invalid_subject', 'Please give your ticket a subject.');
  if (text.length < 5) return err(400, 'empty', 'Please describe your issue in a few words.');
  const ins = await env.DB.prepare('INSERT INTO support_tickets (customer_id, subject, topic) VALUES (?, ?, ?)')
    .bind(cid, subject, topic).run();
  await env.DB.prepare("INSERT INTO ticket_messages (ticket_id, sender, body) VALUES (?, 'customer', ?)")
    .bind(ins.meta.last_row_id, text).run();
  return json({ ok: true, tickets: await myTickets(env, cid) });
};
