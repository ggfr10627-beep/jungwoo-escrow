import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

function toObject(value: any): any {
  if (!value) return {};
  if (typeof value === 'object') return value;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return {};
}

function getPerson(ticket: any, role: 'buyer' | 'seller' | 'broker') {
  const data = toObject(ticket.ticket_data);
  return toObject(
    ticket[`${role}_info`] ||
    data[`${role}_info`] ||
    data[role]
  );
}

function getName(ticket: any, role: 'buyer' | 'seller' | 'broker') {
  const data = toObject(ticket.ticket_data);
  const person = getPerson(ticket, role);

  const candidates = [
    person.real_name,
    person.name,
    person.full_name,
    person.fullname,
    person.username,
    person.nickname,
    data[`${role}_name`],
    ticket[`${role}_name`]
  ];

  return candidates.find(
    value => typeof value === 'string' && value.trim()
  )?.trim() || '';
}

function getDiscordId(ticket: any, role: 'buyer' | 'seller' | 'broker') {
  const data = toObject(ticket.ticket_data);
  const person = getPerson(ticket, role);

  const candidates = [
    ticket[`${role}_id`],
    data[`${role}_id`],
    person.discord_id,
    person.user_id,
    person.discord_user_id
  ];

  return candidates.find(
    value => value !== undefined && value !== null && String(value).trim()
  )?.toString() || '';
}

export async function GET(req: Request) {
  const session = await getCurrentSession();

  if (!session) {
    return NextResponse.json(
      { error: '접근 권한이 없습니다.' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type');
  const keyword = searchParams.get('q')?.trim() || '';

  if (!['name', 'discord'].includes(type || '') || !keyword || keyword.length > 100) {
    return NextResponse.json(
      { error: '검색어를 확인해 주세요.' },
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

  const tickets: any[] = [];
  const pageSize = 1000;
  const maxRows = 10000;

  for (let offset = 0; offset < maxRows; offset += pageSize) {
    let query = db
      .from('escrow_tickets')
      .select('*')
      .order('created_at', { ascending: false });
    // Broker scope is enforced in the database query, never by client input.
    if (session.role === 'broker') query = query.eq('broker_id', session.discordUserId);
    const result = await query.range(offset, offset + pageSize - 1);

    if (result.error) {
      return NextResponse.json(
        { error: '중개 기록 조회에 실패했습니다: ' + result.error.message },
        { status: 500 }
      );
    }

    tickets.push(...(result.data || []));

    if (!result.data || result.data.length < pageSize) break;
  }

  const lowered = keyword.toLocaleLowerCase();
  const roles = ['buyer', 'seller', 'broker'] as const;

  const matched = tickets.filter(ticket => {
    return roles.some(role => {
      if (type === 'discord') {
        return getDiscordId(ticket, role) === keyword;
      }

      return getName(ticket, role)
        .toLocaleLowerCase()
        .includes(lowered);
    });
  });

  const transactionIds = matched
    .map(ticket => {
      const data = toObject(ticket.ticket_data);
      return ticket.transaction_id || data.transaction_id;
    })
    .filter(Boolean);

  const messages: any[] = [];

  for (let i = 0; i < transactionIds.length; i += 500) {
    const batch = transactionIds.slice(i, i + 500);
    const result = await db
      .from('escrow_messages')
      .select('*')
      .in('transaction_id', batch)
      .order('created_at', { ascending: true });

    if (result.error) {
      return NextResponse.json(
        { error: '채팅 내역 조회에 실패했습니다: ' + result.error.message },
        { status: 500 }
      );
    }

    messages.push(...(result.data || []));
  }

  const records = matched.map(ticket => {
    const data = toObject(ticket.ticket_data);
    const transactionId = ticket.transaction_id || data.transaction_id;

    return {
      ticket,
      messages: messages.filter(
        message => message.transaction_id === transactionId
      )
    };
  });

  return NextResponse.json(
    { records, total: records.length },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
