import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
function asObject(value: any) { if (!value) return {}; if (typeof value === 'object') return value; if (typeof value === 'string') { try { return JSON.parse(value); } catch { return {}; } } return {}; }
function feeNumber(ticket: any): number {
  const data = asObject(ticket.ticket_data);
  const raw = ticket.brokerage_fee ?? data.brokerage_fee ?? data.broker_fee ?? data.fee;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') { const parsed = Number(raw.replace(/[^0-9.-]/g, '')); if (Number.isFinite(parsed)) return parsed; }
  return 0;
}
function brokerName(ticket: any) { const data = asObject(ticket.ticket_data); const info = asObject(ticket.broker_info ?? data.broker_info ?? data.broker); return info.real_name || info.name || info.username || info.nickname || ticket.broker_name || ticket.broker_id || '정보 없음'; }
export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: '접근 권한이 없습니다.' }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date(); const monthStart = new Date(now.getFullYear(), now.getMonth(), 1); const tickets: any[] = [];
  for (let offset = 0; offset < 10000; offset += 1000) {
    let query = db.from('escrow_tickets').select('*').order('created_at', { ascending: false });
    if (session.role === 'broker') query = query.eq('broker_id', session.discordUserId);
    const result = await query.range(offset, offset + 999);
    if (result.error) return NextResponse.json({ error: '실적 조회에 실패했습니다: ' + result.error.message }, { status: 500 });
    tickets.push(...(result.data || [])); if (!result.data || result.data.length < 1000) break;
  }
  const thisMonth = tickets.filter(t => t.created_at && new Date(t.created_at) >= monthStart);
  const totalFee = thisMonth.reduce((sum, t) => sum + feeNumber(t), 0);
  const month = `${now.getFullYear()}년 ${now.getMonth()+1}월`;
  if (session.role === 'broker') return NextResponse.json({ role: 'broker', count: thisMonth.length, totalFee, month }, { headers: { 'Cache-Control': 'no-store' } });
  const grouped = new Map<string, { discordId: string; name: string; count: number; totalFee: number }>();
  for (const ticket of thisMonth) { const id = String(ticket.broker_id || ''); if (!id) continue; const item = grouped.get(id) || { discordId: id, name: brokerName(ticket), count: 0, totalFee: 0 }; item.count++; item.totalFee += feeNumber(ticket); grouped.set(id, item); }
  return NextResponse.json({ role: 'admin', month, count: thisMonth.length, totalFee, brokers: [...grouped.values()].sort((a,b) => b.totalFee-a.totalFee) }, { headers: { 'Cache-Control': 'no-store' } });
}
