import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request) {
  const session = await getCurrentSession();
  if (session?.role !== 'admin') {
    return NextResponse.json({ error: '관리자만 중개기록을 삭제할 수 있습니다.' }, { status: 403 });
  }

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: '삭제할 기록 정보가 올바르지 않습니다.' }, { status: 400 });
  }
  const channelId = String(body?.channelId || '').trim();
  if (!channelId || channelId.length > 200) {
    return NextResponse.json({ error: '중개 채널 ID가 올바르지 않습니다.' }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });
  }

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const ticketResult = await db.from('escrow_tickets')
    .select('channel_id,transaction_id,ticket_data')
    .eq('channel_id', channelId)
    .maybeSingle();

  if (ticketResult.error) {
    console.error('[record-delete] ticket lookup failed:', ticketResult.error.message);
    return NextResponse.json({ error: '중개기록을 확인하지 못했습니다.' }, { status: 500 });
  }
  if (!ticketResult.data) {
    return NextResponse.json({ error: '이미 삭제되었거나 존재하지 않는 중개기록입니다.' }, { status: 404 });
  }

  const ticketData = ticketResult.data.ticket_data && typeof ticketResult.data.ticket_data === 'object'
    ? ticketResult.data.ticket_data
    : (() => { try { return JSON.parse(ticketResult.data.ticket_data || '{}'); } catch { return {}; } })();
  const transactionId = String(ticketResult.data.transaction_id || ticketData.transaction_id || '').trim();

  // Delete the source ticket first: all broker counts and fee totals are derived from escrow_tickets.
  const deleteTicket = await db.from('escrow_tickets').delete().eq('channel_id', channelId).select('channel_id');
  if (deleteTicket.error || !deleteTicket.data?.length) {
    console.error('[record-delete] ticket delete failed:', deleteTicket.error?.message || 'no row deleted');
    return NextResponse.json({ error: '중개기록 DB 삭제에 실패했습니다.' }, { status: 500 });
  }

  if (transactionId) {
    const deleteMessages = await db.from('escrow_messages').delete().eq('transaction_id', transactionId);
    if (deleteMessages.error) {
      console.error('[record-delete] message delete failed:', deleteMessages.error.message);
      return NextResponse.json({
        success: true,
        warning: '중개기록과 실적에서는 제외했지만 연결된 채팅 내역 일부를 삭제하지 못했습니다. 관리자에게 문의해 주세요.'
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
  }

  return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
}
