import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const SERVICES = ['시측', '대판', '대필', '댈현', '커미션', '카톡'];

function monthWindow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit'
  }).formatToParts(now);
  const year = Number(parts.find(p => p.type === 'year')?.value);
  const month = Number(parts.find(p => p.type === 'month')?.value);
  return {
    label: `${year}년 ${month}월`,
    start: new Date(Date.UTC(year, month - 1, 1) - 9 * 3600000),
    end: new Date(Date.UTC(year, month, 1) - 9 * 3600000),
    previousStart: new Date(Date.UTC(year, month - 2, 1) - 9 * 3600000)
  };
}

function obj(value: any): any {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return {}; }
}

function fee(ticket: any): number {
  const data = obj(ticket.ticket_data);
  const raw = ticket.brokerage_fee ?? data.brokerage_fee ?? data.broker_fee ?? data.fee;
  const parsed = typeof raw === 'number' ? raw : Number(String(raw || '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function GET() {
  const session = await getCurrentSession();
  if (session?.role !== 'admin') {
    return NextResponse.json({ error: '최고 관리자만 전체 현황을 볼 수 있습니다.' }, { status: 403 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });
  }

  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const bounds = monthWindow();
    const [ticketsResult, servicesResult, accountsResult] = await Promise.all([
      db.from('escrow_tickets').select('broker_id,broker_info,ticket_data,created_at')
        .order('created_at', { ascending: false }).limit(20000),
      db.from('service_records').select('service,subtype,admin_discord_id,price_won,completed_at')
        .eq('status', 'completed').order('completed_at', { ascending: false }).limit(20000),
      db.from('broker_accounts').select('username,discord_user_id,account_type,is_active')
        .eq('is_active', true).eq('account_type', 'broker').order('created_at', { ascending: true })
    ]);

    if (ticketsResult.error) throw ticketsResult.error;
    if (servicesResult.error) throw servicesResult.error;
    if (accountsResult.error) throw accountsResult.error;

    const tickets = ticketsResult.data || [];
    const serviceRows = servicesResult.data || [];
    const accounts = accountsResult.data || [];
    const nowCurrent = (value: string) => new Date(value) >= bounds.start && new Date(value) < bounds.end;
    const currentTickets = tickets.filter(row => row.created_at && nowCurrent(row.created_at));
    const previousTickets = tickets.filter(row => row.created_at && new Date(row.created_at) >= bounds.previousStart && new Date(row.created_at) < bounds.start);
    const currentServices = serviceRows.filter(row => row.completed_at && nowCurrent(row.completed_at));
    const previousServices = serviceRows.filter(row => row.completed_at && new Date(row.completed_at) >= bounds.previousStart && new Date(row.completed_at) < bounds.start);

    const total = (ticketRows: any[], serviceData: any[]) => ({
      count: ticketRows.length + serviceData.length,
      income: ticketRows.reduce((sum, row) => sum + fee(row), 0) + serviceData.reduce((sum, row) => sum + Number(row.price_won || 0), 0)
    });
    const current = total(currentTickets, currentServices);
    const previous = total(previousTickets, previousServices);
    const nameById = new Map(accounts.map(account => [String(account.discord_user_id), account.username]));

    const managerStats: Record<string, any[]> = {};
    const services = ['중개', ...SERVICES];
    for (const service of services) {
      const grouped = new Map<string, { discordId: string; name: string; count: number; income: number; panGuCount: number; panGuIncome: number; exchangeCount: number; exchangeIncome: number }>();
      for (const account of accounts) {
        const id = String(account.discord_user_id);
        grouped.set(id, { discordId: id, name: account.username, count: 0, income: 0, panGuCount: 0, panGuIncome: 0, exchangeCount: 0, exchangeIncome: 0 });
      }
      if (service === '중개') {
        for (const row of tickets) {
          const id = String(row.broker_id || '');
          if (!id) continue;
          const info = obj(row.broker_info || obj(row.ticket_data).broker_info || obj(row.ticket_data).broker);
          const item = grouped.get(id) || { discordId: id, name: nameById.get(id) || String(info.real_name || info.name || id), count: 0, income: 0, panGuCount: 0, panGuIncome: 0, exchangeCount: 0, exchangeIncome: 0 };
          const brokerageType = String(obj(row.ticket_data).brokerage_type || row.brokerage_type || '') === '계교중개' ? '계교중개' : '판구중개';
          const rowFee = fee(row);
          item.count += 1;
          item.income += rowFee;
          if (brokerageType === '계교중개') { item.exchangeCount += 1; item.exchangeIncome += rowFee; }
          else { item.panGuCount += 1; item.panGuIncome += rowFee; }
          grouped.set(id, item);
        }
      } else {
        for (const row of serviceRows.filter(item => item.service === service)) {
          const id = String(row.admin_discord_id || '');
          if (!id) continue;
          const item = grouped.get(id) || { discordId: id, name: nameById.get(id) || id, count: 0, income: 0, panGuCount: 0, panGuIncome: 0, exchangeCount: 0, exchangeIncome: 0 };
          item.count += 1;
          item.income += Number(row.price_won || 0);
          grouped.set(id, item);
        }
      }
      managerStats[service] = [...grouped.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
    }

    return NextResponse.json({
      month: bounds.label,
      current,
      previous,
      changes: { count: current.count - previous.count, income: current.income - previous.income },
      managerStats
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[admin-dashboard] load failed:', error);
    return NextResponse.json({ error: '관리자 현황을 불러오지 못했습니다.' }, { status: 500 });
  }
}
