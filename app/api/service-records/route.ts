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
  // 대필 완료 기록은 /대필끝내기 슬래시 명령어로 완료한 요청만 허용합니다.
  // 기존 버튼에서 들어오는 대필 완료 요청은 웹사이트 실적으로 저장하지 않습니다.
  if (service === '대필' && body.status !== 'cancelled' && body.completion_method !== 'slash_command') {
    console.warn('[service-records] daepil completion rejected: slash command required', { requestId, service });
    return NextResponse.json({ error: '대필 기록은 /대필끝내기 명령어로만 등록할 수 있습니다.' }, { status: 400 });
  }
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
    const isCancelled = body.status === 'cancelled';
    const row = {
      source_ticket_id: sourceTicketId,
      service,
      subtype: body.subtype ? String(body.subtype).slice(0, 80) : null,
      discord_user_id: discordUserId,
      admin_discord_id: body.admin_discord_id ? String(body.admin_discord_id) : null,
      // Snapshot: store the final KRW amount once. Never recalculate or overwrite
      // this value when the same Discord ticket is delivered again.
      price_won: priceWon,
      status: isCancelled ? 'cancelled' : 'completed',
      details: {
        ...(body.details && typeof body.details === 'object' ? body.details : {}),
        ...(service === '대필' && !isCancelled ? {
          completion_method: 'slash_command',
          price_input_method: body.price_input_method === 'manual_command' ? 'manual_command' : 'button',
          // 담당자 ID는 service_records.admin_discord_id에 저장하고,
          // 수동 지정 여부와 지정 이력은 details에 보존합니다.
          admin_assignment_method: body.admin_assignment_method === 'manual_command' ? 'manual_command' : 'claim_button',
          admin_assigned_manually_by: body.admin_assignment_method === 'manual_command'
            ? String(body.admin_assigned_manually_by || '') || null
            : null,
          admin_assigned_manually_at: body.admin_assignment_method === 'manual_command'
            ? String(body.admin_assigned_manually_at || '') || null
            : null
        } : {})
      },
      completed_at: isCancelled ? null : (body.completed_at || new Date().toISOString())
    };

    if (isCancelled) {
      // A cancellation may change the state of an existing record, but must not
      // change its stored price or historical metadata.
      const cancelled = await db.from('service_records')
        .update({ status: 'cancelled', completed_at: null })
        .eq('source_ticket_id', sourceTicketId)
        .select('id')
        .maybeSingle();
      if (cancelled.error) {
        console.error('[service-records] cancellation update failed:', { requestId, message: cancelled.error.message });
        return NextResponse.json({ error: '기록 상태 변경 실패: ' + cancelled.error.message }, { status: 500 });
      }
      if (cancelled.data?.id) {
        console.info('[service-records] existing record cancelled; snapshot preserved', { requestId, service });
        return NextResponse.json({ ok: true, id: cancelled.data.id, preserved: true });
      }
    }

    // Insert rather than upsert: a repeated ticket ID must not replace the
    // original service, subtype, user, staff member, details, or price snapshot.
    const inserted = await db.from('service_records').insert(row).select('id').single();
    if (inserted.error) {
      if (inserted.error.code === '23505') {
        const existing = await db.from('service_records')
          .select('id, status')
          .eq('source_ticket_id', sourceTicketId)
          .maybeSingle();
        if (existing.error || !existing.data) {
          console.error('[service-records] duplicate lookup failed:', { requestId, message: existing.error?.message || 'record not found' });
          return NextResponse.json({ error: '중복 기록 확인에 실패했습니다.' }, { status: 500 });
        }

        // If a previously cancelled ticket is completed again, restore its
        // status/date only. Keep the first saved price_won unchanged.
        if (existing.data.status === 'cancelled' && !isCancelled) {
          const restored = await db.from('service_records')
            .update({ status: 'completed', completed_at: row.completed_at })
            .eq('source_ticket_id', sourceTicketId)
            .select('id')
            .single();
          if (restored.error) {
            console.error('[service-records] status restore failed:', { requestId, message: restored.error.message });
            return NextResponse.json({ error: '기록 상태 복구 실패: ' + restored.error.message }, { status: 500 });
          }
          return NextResponse.json({ ok: true, id: restored.data.id, preserved: true });
        }

        console.info('[service-records] duplicate ignored; original snapshot preserved', { requestId, service });
        return NextResponse.json({ ok: true, id: existing.data.id, duplicate: true, preserved: true });
      }
      console.error('[service-records] database insert failed:', { requestId, service, message: inserted.error.message });
      return NextResponse.json({ error: '기록 저장 실패: ' + inserted.error.message }, { status: 500 });
    }
    console.info('[service-records] record accepted', { requestId, service, status: row.status });
    return NextResponse.json({ ok: true, id: inserted.data.id });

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
