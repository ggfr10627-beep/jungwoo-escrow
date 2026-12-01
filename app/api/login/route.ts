import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { verifyAdminCredentials, createSession } from '@/lib/admin';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (username.length > 100 || password.length > 200 || !username || !password) return NextResponse.json({ error: '아이디 또는 비밀번호를 확인해 주세요.' }, { status: 401 });

    // 기존 관리자 로그인 방식은 변경하지 않습니다.
    if (verifyAdminCredentials(username, password)) {
      await createSession({ role: 'admin' });
      return NextResponse.json({ success: true, role: 'admin' });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !serviceKey || !anonKey) return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const account = await admin.from('broker_accounts').select('auth_user_id, username, discord_user_id, is_active, account_type').eq('username', username).maybeSingle();
    if (account.error || !account.data || !account.data.is_active) return NextResponse.json({ error: '아이디 또는 비밀번호를 확인해 주세요.' }, { status: 401 });
    const role = account.data.account_type;
    if (role !== 'broker' && role !== 'user') return NextResponse.json({ error: '계정 유형을 확인할 수 없습니다. 관리자에게 문의해 주세요.' }, { status: 403 });

    const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const signedIn = await auth.auth.signInWithPassword({ email: `${username}@broker.local`, password });
    if (signedIn.error || signedIn.data.user?.id !== account.data.auth_user_id) return NextResponse.json({ error: '아이디 또는 비밀번호를 확인해 주세요.' }, { status: 401 });
    await createSession({ role, username, discordUserId: account.data.discord_user_id });
    return NextResponse.json({ success: true, role });
  } catch {
    return NextResponse.json({ error: '로그인 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
