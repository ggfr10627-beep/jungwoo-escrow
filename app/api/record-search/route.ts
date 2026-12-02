import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';
import { addSignedStorageUrls, redactPhoneText } from '@/lib/record-media';

export const dynamic = 'force-dynamic';
function toObject(value: any): any {
  if (!value) return {};
  if (typeof value === 'object') return value;
  if (typeof value === 'string') { try { return JSON.parse(value); } catch { return {}; } }
  return {};
}
function getPerson(ticket: any, role: 'buyer' | 'seller' | 'broker') {
  const data = toObject(ticket.ticket_data);
  return toObject(ticket[`${role}_info`] || data[`${role}_info`] || data[role]);
}
function getName(ticket: any, role: 'buyer' | 'seller' | 'broker') {
  const data = toObject(ticket.ticket_data); const person = getPerson(ticket, role);
  const candidates = [person.real_name, person.name, person.full_name, person.fullname, person.username, person.nickname, data[`${role}_name`], ticket[`${role}_name`]];
  return candidates.find(value => typeof value === 'string' && value.trim())?.trim() || '';
}
function getDiscordId(ticket: any, role: 'buyer' | 'seller' | 'broker') {
  const data = toObject(ticket.ticket_data); const person = getPerson(ticket, role);
  const candidates = [ticket[`${role}_id`], data[`${role}_id`], person.discord_id, person.user_id, person.discord_user_id];
  return candidates.find(value => value !== undefined && value !== null && String(value).trim())?.toString() || '';
}
function removePhoneFields(value: any): any {
  if (Array.isArray(value)) return value.map(removePhoneFields);
  if (!value || typeof value !== 'object') return value;
  const clean: Record<string, any> = {};
  for (const [key, child] of Object.entries(value)) {
    if (/phone|mobile|tel|전화/i.test(key)) continue;
    clean[key] = removePhoneFields(child);
  }
  return clean;
}
function hidePhones(ticket: any) { return removePhoneFields(ticket); }

export async function GET(req: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: '접근 권한이 없습니다.' }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type');
  const keyword = searchParams.get('q')?.trim() || '';
  if (session.role !== 'user' && (!['name', 'discord'].includes(type || '') || !keyword || keyword.length > 100)) {
    return NextResponse.json({ error: '검색어를 확인해 주세요.' }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const tickets: any[] = []; const pageSize = 1000; const maxRows = 10000;

  for (let offset = 0; offset < maxRows; offset += pageSize) {
    let query = db.from('escrow_tickets').select('*').order('created_at', { ascending: false });
    if (session.role === 'broker') query = query.eq('broker_id', session.discordUserId);
    if (session.role === 'user') query = query.or(`buyer_id.eq.${session.discordUserId},seller_id.eq.${session.discordUserId}`);
    const result = await query.range(offset, offset + pageSize - 1);
    if (result.error) return NextResponse.json({ error: '중개 기록 조회에 실패했습니다: ' + result.error.message }, { status: 500 });
    tickets.push(...(result.data || []));
    if (!result.data || result.data.length < pageSize) break;
  }

  const matched = session.role === 'user' ? tickets : tickets.filter(ticket => {
    const roles = ['buyer', 'seller', 'broker'] as const;
    return roles.some(role => type === 'discord'
      ? getDiscordId(ticket, role) === keyword
      : getName(ticket, role).toLocaleLowerCase().includes(keyword.toLocaleLowerCase()));
  });

  const transactionIds = matched.map(ticket => {
    const data = toObject(ticket.ticket_data); return ticket.transaction_id || data.transaction_id;
  }).filter(Boolean);
  const messages: any[] = [];
  for (let i = 0; i < transactionIds.length; i += 500) {
    const batch = transactionIds.slice(i, i + 500);
    const result = await db.from('escrow_messages').select('*').in('transaction_id', batch).order('created_at', { ascending: true });
    if (result.error) return NextResponse.json({ error: '채팅 내역 조회에 실패했습니다: ' + result.error.message }, { status: 500 });
    messages.push(...(result.data || []));
  }
  const records = await Promise.all(matched.map(async ticket => {
    const data = toObject(ticket.ticket_data); const transactionId = ticket.transaction_id || data.transaction_id;
    const rawTicket = session.role === 'user' ? hidePhones(ticket) : ticket;
    const rawMessages = messages.filter(message => message.transaction_id === transactionId);
    const safeMessages = session.role === 'user' ? redactPhoneText(rawMessages) : rawMessages;
    const [ticketWithImages, messagesWithImages] = await Promise.all([addSignedStorageUrls(db, rawTicket), addSignedStorageUrls(db, safeMessages)]);
    return { ticket: ticketWithImages, messages: messagesWithImages };
  }));
  return NextResponse.json({ records, total: records.length }, { headers: { 'Cache-Control': 'no-store' } });
}
