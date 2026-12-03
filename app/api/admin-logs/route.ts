import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await getCurrentSession();
  if (session?.role !== 'admin') return NextResponse.json({ error: '관리자만 로그를 확인할 수 있습니다.' }, { status: 403 });
  const type = new URL(req.url).searchParams.get('type');
  if (type !== 'activity' && type !== 'search') return NextResponse.json({ error: '로그 종류를 확인해 주세요.' }, { status: 400 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });

  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    if (type === 'search') {
      const result = await db.from('search_usage_logs').select('id,searched_discord_id,created_at')
        .order('created_at', { ascending: false }).limit(500);
      if (result.error) throw result.error;
      return NextResponse.json({ logs: (result.data || []).map(row => ({
        id: row.id, created_at: row.created_at,
        message: `${row.searched_discord_id}님이 검색되었습니다.`
      })) }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const [ticketsResult, servicesResult, accountsResult] = await Promise.all([
      db.from('escrow_tickets').select('broker_id,broker_info,ticket_data,brokerage_fee,created_at,amount')
        .order('created_at', { ascending: false }).limit(500),
      db.from('service_records').select('id,service,subtype,admin_discord_id,price_won,completed_at,status')
        .eq('status', 'completed').order('completed_at', { ascending: false }).limit(500),
      db.from('broker_accounts').select('username,discord_user_id').eq('account_type', 'broker')
    ]);
    if (ticketsResult.error) throw ticketsResult.error;
    if (servicesResult.error) throw servicesResult.error;
    if (accountsResult.error) throw accountsResult.error;
    const names = new Map((accountsResult.data || []).map(row => [String(row.discord_user_id), row.username]));
    const logs: any[] = [];

    for (const ticket of ticketsResult.data || []) {
      const id = String(ticket.broker_id || '');
      if (!id) continue;
      const data = ticket.ticket_data && typeof ticket.ticket_data === 'object' ? ticket.ticket_data : {};
      const feeRaw = ticket.brokerage_fee ?? data.brokerage_fee ?? data.broker_fee ?? data.fee ?? 0;
      const fee = Number(String(feeRaw).replace(/[^0-9.-]/g, '')) || 0;
      const amount = ticket.amount ?? data.amount ?? data.trade_amount ?? data.price ?? '거래';
      logs.push({
        id: 'broker-' + ticket.created_at + '-' + id,
        created_at: ticket.created_at,
        message: `${names.get(id) || id}님이 ${amount}원 중개를 해서 ${fee.toLocaleString('ko-KR')}원을 벌었습니다.`
      });
    }
    for (const row of servicesResult.data || []) {
      const id = String(row.admin_discord_id || '');
      if (!id) continue;
      const income = Number(row.price_won || 0);
      logs.push({
        id: row.id, created_at: row.completed_at,
        message: `${names.get(id) || id}님이 ${row.service}${row.subtype ? ' (' + row.subtype + ')' : ''}를 해서 ${income.toLocaleString('ko-KR')}원을 벌었습니다.`
      });
    }
    logs.sort((a,b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
    return NextResponse.json({ logs: logs.slice(0, 500) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[admin-logs] query failed:', error);
    return NextResponse.json({ error: '로그를 불러오지 못했습니다.' }, { status: 500 });
  }
}
