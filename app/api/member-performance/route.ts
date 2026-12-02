import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

function dbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('서버 데이터베이스 설정이 완료되지 않았습니다.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function kstParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  return {
    year: Number(parts.find(p => p.type === 'year')?.value),
    month: Number(parts.find(p => p.type === 'month')?.value),
    day: Number(parts.find(p => p.type === 'day')?.value),
  };
}

function kstMonthStart(year: number, month: number) {
  return new Date(Date.UTC(year, month - 1, 1) - 9 * 60 * 60 * 1000);
}

function kstDateLabel(value: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}

function feeNumber(ticket: any): number {
  const data = ticket.ticket_data && typeof ticket.ticket_data === 'object'
    ? ticket.ticket_data
    : (() => { try { return JSON.parse(ticket.ticket_data || '{}'); } catch { return {}; } })();
  const raw = ticket.brokerage_fee ?? data.brokerage_fee ?? data.broker_fee ?? data.fee;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const parsed = Number(raw.replace(/[^0-9.-]/g, ''));
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

async function fetchTickets(db: any, discordId: string, start: Date, end: Date) {
  const rows: any[] = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    const result = await db.from('escrow_tickets').select('channel_id, transaction_id, ticket_data, brokerage_fee, broker_id, created_at')
      .eq('broker_id', discordId).gte('created_at', start.toISOString()).lt('created_at', end.toISOString())
      .order('created_at', { ascending: true }).range(offset, offset + 999);
    if (result.error) throw new Error('중개 실적 조회 실패: ' + result.error.message);
    rows.push(...(result.data || []));
    if (!result.data || result.data.length < 1000) break;
  }
  return rows;
}

async function fetchServices(db: any, discordId: string, start: Date, end: Date) {
  const rows: any[] = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    const result = await db.from('service_records').select('id, service, subtype, price_won, completed_at, admin_discord_id')
      .eq('admin_discord_id', discordId).eq('status', 'completed')
      .gte('completed_at', start.toISOString()).lt('completed_at', end.toISOString())
      .order('completed_at', { ascending: true }).range(offset, offset + 999);
    if (result.error) throw new Error('서비스 실적 조회 실패: ' + result.error.message);
    rows.push(...(result.data || []));
    if (!result.data || result.data.length < 1000) break;
  }
  return rows;
}

export async function GET(req: Request) {
  const session = await getCurrentSession();
  if (!session || session.role === 'user') {
    return NextResponse.json({ error: '실적 조회 권한이 없습니다.' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const requestedId = String(searchParams.get('discordId') || '').trim();
  const discordId = session.role === 'admin' ? requestedId : session.discordUserId;
  if (!/^\d{5,25}$/.test(discordId)) {
    return NextResponse.json({ error: '숫자로 된 디스코드 ID를 입력해 주세요.' }, { status: 400 });
  }

  const now = new Date();
  const today = kstParts(now);
  const currentStart = kstMonthStart(today.year, today.month);
  const currentEnd = new Date(now.getTime() + 1);
  const previousYear = today.month === 1 ? today.year - 1 : today.year;
  const previousMonth = today.month === 1 ? 12 : today.month - 1;
  const previousStart = kstMonthStart(previousYear, previousMonth);
  const previousDay = Math.min(today.day, new Date(Date.UTC(previousYear, previousMonth, 0)).getUTCDate());
  const previousEnd = new Date(Date.UTC(previousYear, previousMonth - 1, previousDay + 1) - 9 * 60 * 60 * 1000);

  const monthParam = String(searchParams.get('month') || '').trim();
  const monthMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(monthParam);
  const calendarYear = monthMatch ? Number(monthMatch[1]) : today.year;
  const calendarMonth = monthMatch ? Number(monthMatch[2]) : today.month;
  const calendarStart = kstMonthStart(calendarYear, calendarMonth);
  const calendarEnd = kstMonthStart(calendarYear, calendarMonth + 1);

  try {
    const db = dbClient();
    const [summaryTickets, summaryServices, calendarTickets, calendarServices] = await Promise.all([
      fetchTickets(db, discordId, previousStart, currentEnd),
      fetchServices(db, discordId, previousStart, currentEnd),
      fetchTickets(db, discordId, calendarStart, calendarEnd),
      fetchServices(db, discordId, calendarStart, calendarEnd),
    ]);

    const currentTickets = summaryTickets.filter(row => new Date(row.created_at) >= currentStart);
    const previousTickets = summaryTickets.filter(row => new Date(row.created_at) >= previousStart && new Date(row.created_at) < previousEnd);
    const currentServices = summaryServices.filter(row => new Date(row.completed_at) >= currentStart);
    const previousServices = summaryServices.filter(row => new Date(row.completed_at) >= previousStart && new Date(row.completed_at) < previousEnd);

    const currentCount = currentTickets.length + currentServices.length;
    const previousCount = previousTickets.length + previousServices.length;
    const currentIncome = currentTickets.reduce((sum, row) => sum + feeNumber(row), 0)
      + currentServices.reduce((sum, row) => sum + Number(row.price_won || 0), 0);
    const previousIncome = previousTickets.reduce((sum, row) => sum + feeNumber(row), 0)
      + previousServices.reduce((sum, row) => sum + Number(row.price_won || 0), 0);

    const calendarRecords = [
      ...calendarTickets.map(row => ({
        id: String(row.channel_id || row.transaction_id || row.created_at),
        date: kstDateLabel(row.created_at),
        service: '중개',
        income: feeNumber(row),
      })),
      ...calendarServices.map(row => ({
        id: String(row.id),
        date: kstDateLabel(row.completed_at),
        service: row.service + (row.subtype ? ' · ' + row.subtype : ''),
        income: Number(row.price_won || 0),
      })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));

    return NextResponse.json({
      discordId,
      month: `${today.year}-${String(today.month).padStart(2, '0')}`,
      currentCount,
      currentIncome,
      previousCount,
      previousIncome,
      countChange: currentCount - previousCount,
      incomeChange: currentIncome - previousIncome,
      calendarMonth: `${calendarYear}-${String(calendarMonth).padStart(2, '0')}`,
      calendarRecords,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '실적을 불러오지 못했습니다.' }, { status: 500 });
  }
}
