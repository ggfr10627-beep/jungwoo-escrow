import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getCurrentSession } from '@/lib/admin';

export const dynamic = 'force-dynamic';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('서버 데이터베이스 설정이 완료되지 않았습니다.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function GET() {
  const session = await getCurrentSession();
  if (session?.role !== 'admin') return NextResponse.json({ error: '관리자만 계정을 관리할 수 있습니다.' }, { status: 403 });
  try {
    const db = getAdminClient();
    const { data, error } = await db.from('broker_accounts').select('username, discord_user_id, account_type, is_active, created_at').order('created_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ accounts: data || [] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '계정 목록 조회에 실패했습니다.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (session?.role !== 'admin') return NextResponse.json({ error: '관리자만 계정을 등록할 수 있습니다.' }, { status: 403 });
  let authUserId: string | null = null;
  try {
    const body = await req.json();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const discordUserId = String(body.discordUserId || '').trim();
    const accountType = String(body.accountType || 'broker');
    if (accountType !== 'broker' && accountType !== 'user') return NextResponse.json({ error: '계정 유형을 선택해 주세요.' }, { status: 400 });
    if (!/^[a-z0-9][a-z0-9_-]{2,29}$/.test(username)) return NextResponse.json({ error: '아이디는 영문 소문자, 숫자, _ 또는 - 조합 3~30자로 입력해 주세요.' }, { status: 400 });
    if (password.length < 8 || password.length > 72) return NextResponse.json({ error: '비밀번호는 8~72자로 입력해 주세요.' }, { status: 400 });
    if (!/^\d{5,25}$/.test(discordUserId)) return NextResponse.json({ error: '디스코드 사용자 ID는 숫자 5~25자리로 입력해 주세요.' }, { status: 400 });

    const db = getAdminClient();
    const email = `${username}@broker.local`;
    const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) {
      const message = created.error?.message || 'Supabase 로그인 계정을 생성하지 못했습니다.';
      return NextResponse.json({ error: message.includes('already') ? '이미 사용 중인 아이디입니다.' : message }, { status: 400 });
    }
    authUserId = created.data.user.id;
    const inserted = await db.from('broker_accounts').insert({ auth_user_id: authUserId, username, discord_user_id: discordUserId, account_type: accountType, is_active: true });
    if (inserted.error) {
      await db.auth.admin.deleteUser(authUserId);
      authUserId = null;
      const message = inserted.error.message;
      return NextResponse.json({ error: message.includes('duplicate') ? '이미 등록된 아이디 또는 디스코드 ID입니다.' : `계정 정보 저장 실패: ${message}` }, { status: 400 });
    }
    return NextResponse.json({ success: true, account: { username, discord_user_id: discordUserId, account_type: accountType, is_active: true } });
  } catch (error) {
    if (authUserId) {
      try { await getAdminClient().auth.admin.deleteUser(authUserId); } catch { /* best-effort rollback */ }
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : '계정 등록 중 오류가 발생했습니다.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await getCurrentSession();
  if (session?.role !== 'admin') return NextResponse.json({ error: '관리자만 계정 상태를 변경할 수 있습니다.' }, { status: 403 });
  try {
    const body = await req.json();
    const username = String(body.username || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{2,29}$/.test(username) || typeof body.isActive !== 'boolean') return NextResponse.json({ error: '요청 정보를 확인해 주세요.' }, { status: 400 });
    const db = getAdminClient();
    const { error } = await db.from('broker_accounts').update({ is_active: body.isActive }).eq('username', username);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '계정 상태 변경에 실패했습니다.' }, { status: 500 });
  }
}
