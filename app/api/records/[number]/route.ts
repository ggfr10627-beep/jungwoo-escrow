import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ number: string }> }
) {
  const session = await getCurrentSession();

  if (!session) {
    return NextResponse.json(
      { error: '접근 권한이 없습니다.' },
      { status: 403 }
    );
  }

  const { number } = await params;
  const searchNumber = decodeURIComponent(number).trim();

  if (!searchNumber || searchNumber.length > 100) {
    return NextResponse.json(
      { error: '중개번호를 확인해 주세요.' },
      { status: 400 }
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return NextResponse.json(
      { error: '서버 데이터베이스 설정이 완료되지 않았습니다.' },
      { status: 500 }
    );
  }

  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });

  let ticket: any = null;
  let ticketError: any = null;

  let directQuery = db
    .from('escrow_tickets')
    .select('*')
    .eq('transaction_id', searchNumber);
  if (session.role === 'broker') directQuery = directQuery.eq('broker_id', session.discordUserId);
  const direct = await directQuery.maybeSingle();

  ticket = direct.data;
  ticketError = direct.error;

  if (!ticket) {
    let nestedQuery = db
      .from('escrow_tickets')
      .select('*')
      .filter('ticket_data->>transaction_id', 'eq', searchNumber);
    if (session.role === 'broker') nestedQuery = nestedQuery.eq('broker_id', session.discordUserId);
    const nested = await nestedQuery.maybeSingle();

    ticket = nested.data;
    ticketError = nested.error || ticketError;
  }

  if (!ticket) {
    return NextResponse.json(
      {
        error: ticketError?.message?.includes('transaction_id')
          ? '현재 테이블의 중개번호 컬럼 구조를 확인해야 합니다. 저장 코드와 실제 컬럼명을 맞춰야 합니다.'
          : '해당 중개번호의 기록을 찾지 못했습니다.'
      },
      { status: 404 }
    );
  }

  const messageQuery = await db
    .from('escrow_messages')
    .select('*')
    .eq('transaction_id', searchNumber)
    .order('created_at', { ascending: true });

  if (messageQuery.error) {
    return NextResponse.json(
      {
        error:
          '중개 기록은 찾았지만 채팅 내역 조회에 실패했습니다: ' +
          messageQuery.error.message
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ticket,
      messages: messageQuery.data || []
    },
    {
      headers: { 'Cache-Control': 'no-store' }
    }
  );
}
