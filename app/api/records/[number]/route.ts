import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';
import { addSignedStorageUrls, redactPhoneText } from '@/lib/record-media';

export const dynamic = 'force-dynamic';
function asObject(value: any): any {
  if (!value) return {};
  if (typeof value === 'object') return value;
  if (typeof value === 'string') { try { return JSON.parse(value); } catch { return {}; } }
  return {};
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

export async function GET(_req: Request, { params }: { params: Promise<{ number: string }> }) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: '접근 권한이 없습니다.' }, { status: 403 });
  const { number } = await params; const searchNumber = decodeURIComponent(number).trim();
  if (!searchNumber || searchNumber.length > 100) return NextResponse.json({ error: '중개번호를 확인해 주세요.' }, { status: 400 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  let directQuery = db.from('escrow_tickets').select('*').eq('transaction_id', searchNumber);
  if (session.role === 'broker') directQuery = directQuery.eq('broker_id', session.discordUserId);
  const direct = await directQuery.maybeSingle();
  let ticket: any = direct.data; let ticketError: any = direct.error;
  if (!ticket) {
    let nestedQuery = db.from('escrow_tickets').select('*').filter('ticket_data->>transaction_id', 'eq', searchNumber);
    if (session.role === 'broker') nestedQuery = nestedQuery.eq('broker_id', session.discordUserId);
    const nested = await nestedQuery.maybeSingle(); ticket = nested.data; ticketError = nested.error || ticketError;
  }
  if (!ticket) return NextResponse.json({ error: ticketError?.message?.includes('transaction_id') ? '현재 테이블의 중개번호 컬럼 구조를 확인해야 합니다. 저장 코드와 실제 컬럼명을 맞춰야 합니다.' : '해당 중개번호의 기록을 찾지 못했습니다.' }, { status: 404 });

  // 일반 이용자는 본인이 구매자 또는 판매자인 거래만 볼 수 있습니다.
  const ticketData = asObject(ticket.ticket_data);
  if (session.role === 'user' && ticket.buyer_id !== session.discordUserId && ticket.seller_id !== session.discordUserId && String(ticketData.trader1_id || '') !== session.discordUserId && String(ticketData.trader2_id || '') !== session.discordUserId) {
    return NextResponse.json({ error: '본인이 참여한 거래만 조회할 수 있습니다.' }, { status: 404 });
  }
  if (session.role === 'broker' && ticket.broker_id !== session.discordUserId) {
    return NextResponse.json({ error: '담당 중개 거래만 조회할 수 있습니다.' }, { status: 404 });
  }

  const messageQuery = await db.from('escrow_messages').select('*').eq('transaction_id', searchNumber).order('created_at', { ascending: true });
  if (messageQuery.error) return NextResponse.json({ error: '중개 기록은 찾았지만 채팅 내역 조회에 실패했습니다: ' + messageQuery.error.message }, { status: 500 });
  const safeTicket = session.role === 'user' ? hidePhones(ticket) : ticket;
  const safeMessages = session.role === 'user' ? redactPhoneText(messageQuery.data || []) : (messageQuery.data || []);
  const [ticketWithImages, messagesWithImages] = await Promise.all([addSignedStorageUrls(db, safeTicket), addSignedStorageUrls(db, safeMessages)]);
  return NextResponse.json({ ticket: ticketWithImages, messages: messagesWithImages }, { headers: { 'Cache-Control': 'no-store' } });
}
