import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

function asObject(value: any): any {
  if (!value) return {};
  if (typeof value === 'object') return value;
  if (typeof value === 'string') { try { return JSON.parse(value); } catch { return {}; } }
  return {};
}
function firstText(...values: any[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}
function feeNumber(ticket: any): number {
  const data = asObject(ticket.ticket_data);
  const raw = ticket.brokerage_fee ?? data.brokerage_fee ?? data.broker_fee ?? data.fee;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') { const parsed = Number(raw.replace(/[^0-9.-]/g, '')); if (Number.isFinite(parsed)) return parsed; }
  return 0;
}
function personName(ticket: any, role: 'buyer' | 'seller' | 'broker'): string {
  const data = asObject(ticket.ticket_data);
  const info = asObject(ticket[`${role}_info`] ?? data[`${role}_info`] ?? data[role]);
  return firstText(info.real_name, info.name, info.full_name, info.username, info.nickname,
    data[`${role}_name`], ticket[`${role}_name`], ticket[`${role}_id`], data[`${role}_id`]) || '정보 없음';
}
function activityText(ticket: any): string {
  const data = asObject(ticket.ticket_data);
  const candidates = [
    data.item_name, data.product_name, data.goods_name, data.trade_item,
    data.transaction_type, data.trade_type, data.category, data.title,
    data.subject, data.description, data.content, data.item, data.product,
    ticket.item_name, ticket.product_name, ticket.title, ticket.description
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object') {
      const nested = firstText(value.name, value.title, value.description, value.type);
      if (nested) return nested;
    }
  }
  return '거래 내용 정보 없음';
}
function amountText(ticket: any): string {
  const data = asObject(ticket.ticket_data);
  const raw = ticket.amount ?? data.amount ?? data.trade_amount ?? data.price ?? data.total_amount;
  if (raw === undefined || raw === null || raw === '') return '정보 없음';
  return typeof raw === 'number' ? `${raw.toLocaleString('ko-KR')}원` : String(raw);
}
function kstMonthWindow(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).formatToParts(date);
  const year = Number(parts.find(p => p.type === 'year')?.value);
  const month = Number(parts.find(p => p.type === 'month')?.value);
  const start = new Date(Date.UTC(year, month - 1, 1) - 9 * 60 * 60 * 1000);
  const end = new Date(Date.UTC(year, month, 1) - 9 * 60 * 60 * 1000);
  const previousStart = new Date(Date.UTC(year, month - 2, 1) - 9 * 60 * 60 * 1000);
  return { year, month, start, end, previousStart };
}
function brokerageType(ticket: any): '판구중개' | '계교중개' {
  const data = asObject(ticket.ticket_data);
  return firstText(ticket.brokerage_type, data.brokerage_type) === '계교중개' ? '계교중개' : '판구중개';
}
function toPerformanceRecord(ticket: any) {
  const created = ticket.created_at ? new Date(ticket.created_at) : null;
  const data = asObject(ticket.ticket_data);
  return {
    brokerageType: brokerageType(ticket),
    trader1: personName(ticket, 'seller'),
    trader2: personName(ticket, 'buyer'),
    transactionId: firstText(ticket.transaction_id, data.transaction_id, ticket.channel_id) || '번호 없음',
    date: created && !Number.isNaN(created.getTime()) ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(created) : '날짜 정보 없음',
    buyer: personName(ticket, 'buyer'),
    seller: personName(ticket, 'seller'),
    activity: activityText(ticket),
    amount: amountText(ticket),
    fee: feeNumber(ticket),
    brokerId: firstText(ticket.broker_id)
  };
}

export async function GET(req: Request) {
  const session = await getCurrentSession();
  if (!session || session.role === 'user') return NextResponse.json({ error: '중개 실적 조회 권한이 없습니다.' }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { searchParams } = new URL(req.url);
  const requestedDiscordId = String(searchParams.get('discordId') || '').trim();
  const targetDiscordId = session.role === 'admin' ? requestedDiscordId : session.discordUserId;
  if (!/^\d{5,25}$/.test(targetDiscordId)) return NextResponse.json({ error: '실적을 조회할 디스코드 ID를 입력해 주세요.' }, { status: 400 });

  const window = kstMonthWindow(new Date());
  const tickets: any[] = [];
  for (let offset = 0; offset < 10000; offset += 1000) {
    let query = db.from('escrow_tickets').select('*')
      .gte('created_at', window.previousStart.toISOString())
      .lt('created_at', window.end.toISOString())
      .order('created_at', { ascending: false });
    query = query.eq('broker_id', targetDiscordId);
    const result = await query.range(offset, offset + 999);
    if (result.error) return NextResponse.json({ error: '실적 조회에 실패했습니다: ' + result.error.message }, { status: 500 });
    tickets.push(...(result.data || []));
    if (!result.data || result.data.length < 1000) break;
  }

  const current = tickets.filter(t => t.created_at && new Date(t.created_at) >= window.start && new Date(t.created_at) < window.end);
  const previous = tickets.filter(t => t.created_at && new Date(t.created_at) >= window.previousStart && new Date(t.created_at) < window.start);
  const totalFee = (rows: any[]) => rows.reduce((sum, ticket) => sum + feeNumber(ticket), 0);
  const monthLabel = `${window.year}년 ${window.month}월`;
  const previousCount = previous.length;
  const previousFee = totalFee(previous);
  const comparison = previousCount === 0
    ? { available: false, label: '비교 데이터 없음 (첫 달)', countChange: null, feeChange: null }
    : { available: true, label: '지난달 대비', countChange: current.length - previousCount, feeChange: totalFee(current) - previousFee };
  const records = current.map(toPerformanceRecord);
  const typeStats = {
    '판구중개': { count: current.filter(ticket => brokerageType(ticket) === '판구중개').length, totalFee: totalFee(current.filter(ticket => brokerageType(ticket) === '판구중개')) },
    '계교중개': { count: current.filter(ticket => brokerageType(ticket) === '계교중개').length, totalFee: totalFee(current.filter(ticket => brokerageType(ticket) === '계교중개')) }
  };
  const base = { month: monthLabel, count: current.length, totalFee: totalFee(current), comparison, typeStats, records };

  if (session.role === 'broker') return NextResponse.json({ role: 'broker', discordId: targetDiscordId, ...base }, { headers: { 'Cache-Control': 'no-store' } });

  const grouped = new Map<string, { discordId: string; name: string; count: number; totalFee: number }>();
  for (const ticket of current) {
    const id = String(ticket.broker_id || '');
    if (!id) continue;
    const data = asObject(ticket.ticket_data);
    const info = asObject(ticket.broker_info ?? data.broker_info ?? data.broker);
    const name = firstText(info.real_name, info.name, info.username, info.nickname, id);
    const item = grouped.get(id) || { discordId: id, name, count: 0, totalFee: 0 };
    item.count++;
    item.totalFee += feeNumber(ticket);
    grouped.set(id, item);
  }
  return NextResponse.json({ role: 'admin', discordId: targetDiscordId, ...base }, { headers: { 'Cache-Control': 'no-store' } });
}
