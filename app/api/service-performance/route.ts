import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
const SERVICES = ['시측', '대판', '대필', '댈현', '커미션', '카톡'];

function monthBounds(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).formatToParts(now);
  const year = Number(parts.find(p => p.type === 'year')?.value);
  const month = Number(parts.find(p => p.type === 'month')?.value);
  return {
    label: `${year}년 ${month}월`,
    start: new Date(Date.UTC(year, month - 1, 1) - 9 * 3600000),
    end: new Date(Date.UTC(year, month, 1) - 9 * 3600000),
    previousStart: new Date(Date.UTC(year, month - 2, 1) - 9 * 3600000)
  };
}

export async function GET() {
  const session = await getCurrentSession();
  if (!session || session.role === 'user') return NextResponse.json({ error: '서비스 실적 조회 권한이 없습니다.' }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const bounds = monthBounds();
  // Supabase REST 기본 반환 개수 제한에 걸려 월별 실적이 누락되지 않도록 페이지 단위로 전부 조회합니다.
  const rows: any[] = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    const result = await db.from('service_records').select('service, price_won, completed_at, admin_discord_id')
      .eq('status', 'completed').gte('completed_at', bounds.previousStart.toISOString())
      .lt('completed_at', bounds.end.toISOString()).order('completed_at', { ascending: false })
      .range(offset, offset + 999);
    if (result.error) return NextResponse.json({ error: '서비스 실적 조회 실패: ' + result.error.message }, { status: 500 });
    rows.push(...(result.data || []));
    if (!result.data || result.data.length < 1000) break;
  }
  const current = rows.filter(row => row.completed_at && new Date(row.completed_at) >= bounds.start);
  const previous = rows.filter(row => row.completed_at && new Date(row.completed_at) < bounds.start);
  const summarize = (items: any[]) => {
    const map = new Map<string, { service: string; count: number; totalIncome: number }>();
    for (const service of SERVICES) map.set(service, { service, count: 0, totalIncome: 0 });
    for (const row of items) {
      const item = map.get(row.service);
      if (!item) continue;
      item.count += 1;
      item.totalIncome += Number(row.price_won || 0);
    }
    return [...map.values()];
  };
  const currentByService = summarize(current);
  const previousByService = summarize(previous);
  return NextResponse.json({
    month: bounds.label,
    count: current.length,
    totalIncome: current.reduce((sum, row) => sum + Number(row.price_won || 0), 0),
    previousCount: previous.length,
    previousIncome: previous.reduce((sum, row) => sum + Number(row.price_won || 0), 0),
    services: currentByService.map(item => {
      const old = previousByService.find(row => row.service === item.service)!;
      return { ...item, countChange: item.count - old.count, incomeChange: item.totalIncome - old.totalIncome };
    })
  }, { headers: { 'Cache-Control': 'no-store' } });
}
