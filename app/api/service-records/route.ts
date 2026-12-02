import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const SERVICES = ['시측', '대판', '대필', '댈현', '커미션', '카톡'] as const;
type ServiceName = typeof SERVICES[number];

function dbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('서버 데이터베이스 설정이 완료되지 않았습니다.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Bot -> website ingestion. The bot sends the final, ticket-time price in KRW.
export async function POST(req: Request) {
  const requestId = req.headers.get('x-vercel-id') || 'unknown';
  console.info('[service-records] POST received', { requestId });
  // Keep the existing key for the brokerage bot and accept the separate key
  // for the additional service bot. Neither key needs to be replaced.
  const acceptedSecrets = [
    process.env.SERVICE_BOT_INGEST_SECRET,
    process.env.SERVICE_BOT_INGEST_SECRET_2,
  ].filter((value): value is string => Boolean(value));
  const authorization = req.headers.get('authorization');
  if (!authorization || !acceptedSecrets.some(secret => authorization === `Bearer ${secret}`)) {
    console.warn('[service-records] authentication rejected', { requestId, hasAuthorization: Boolean(authorization), configuredSecretCount: acceptedSecrets.length });
    return NextResponse.json({ error: '인증에 실패했습니다.' }, { status: 401 });
  }

  let body: any;
  try { body = await req.json(); } catch {
    console.warn('[service-records] invalid JSON body', { requestId });
    return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
  }

  const service = String(body.service || '') as ServiceName;
  const sourceTicketId = String(body.source_ticket_id || '').trim();
  const discordUserId = String(body.discord_user_id || '').trim();
  // 댈현은 1회당 고정 수익 500원입니다. 고객의 현질 금액이나
  // 봇 측 단위 변환 오류가 수익으로 저장되지 않도록 서버에서 강제합니다.
  const priceWon = service === '댈현' ? 500 : Number(body.price_won);
  if (!SERVICES.includes(service) || !sourceTicketId || !discordUserId ||
      !Number.isSafeInteger(priceWon) || priceWon < 0) {
    console.warn('[service-records] payload validation failed', { requestId, service, hasTicketId: Boolean(sourceTicketId), hasDiscordUserId: Boolean(discordUserId), validPrice: Number.isSafeInteger(priceWon) && priceWon >= 0 });
    return NextResponse.json({ error: '서비스, 티켓 ID, 이용자 Discord ID, 원화 가격을 확인해 주세요.' }, { status: 400 });
  }

  try {
    const db = dbClient();
    const row = {
      source_ticket_id: sourceTicketId,
      service,
      subtype: body.subtype ? String(body.subtype).slice(0, 80) : null,
      discord_user_id: discordUserId,
      admin_discord_id: body.admin_discord_id ? String(body.admin_discord_id) : null,
      price_won: priceWon,
      status: body.status === 'cancelled' ? 'cancelled' : 'completed',
      details: body.details && typeof body.details === 'object' ? body.details : {},
      completed_at: body.status === 'cancelled' ? null : (body.completed_at || new Date().toISOString())
    };
    const result = await db.from('service_records').upsert(row, { onConflict: 'source_ticket_id' }).select('id').single();
    if (result.error) {
      console.error('[service-records] database upsert failed:', { requestId, service, message: result.error.message });
      return NextResponse.json({ error: '기록 저장 실패: ' + result.error.message }, { status: 500 });
    }
    console.info('[service-records] record accepted', { requestId, service, status: row.status });
    return NextResponse.json({ ok: true, id: result.data.id });
  } catch (error) {
    console.error('[service-records] POST failed:', { requestId, message: error instanceof Error ? error.message : 'unknown error' });
    return NextResponse.json({ error: error instanceof Error ? error.message : '서버 오류가 발생했습니다.' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const session = await getCurrentSession();
  if (!session || session.role === 'user') {
    return NextResponse.json({ error: '서비스 기록 조회 권한이 없습니다.' }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const service = String(searchParams.get('service') || '');
  const discordId = String(searchParams.get('discordId') || '').trim();
  if (!SERVICES.includes(service as ServiceName)) {
    return NextResponse.json({ error: '서비스 종류를 확인해 주세요.' }, { status: 400 });
  }
  try {
    const db = dbClient();
    let query = db.from('service_records').select('*').eq('service', service)
      .eq('status', 'completed').order('completed_at', { ascending: false }).limit(500);
    if (discordId) query = query.eq('discord_user_id', discordId);
    const result = await query;
    if (result.error) return NextResponse.json({ error: '서비스 기록 조회 실패: ' + result.error.message }, { status: 500 });
    return NextResponse.json({ records: result.data || [], total: result.data?.length || 0 }, {
      headers: { 'Cache-Control': 'no-store' }
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '서버 오류가 발생했습니다.' }, { status: 500 });
  }
}
