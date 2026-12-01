import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { verifyAdminCredentials, createSession } from '@/lib/admin';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (username.length > 100 || password.length > 200 || !username || !password) return NextResponse.json({ error: '아이디 또는 비밀번호를 확인해 주세요.' }, { status: 401 });

    // 기존 관리자 로그인은 그대로 유지합니다.
    if (verifyAdminCredentials(username, password)) {
      await createSession({ role: 'admin' });
      return NextResponse.json({ success: true, role: 'admin' });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) return NextResponse.json({ error: '서버 데이터베이스 설정이 완료되지 않았습니다.' }, { status: 500 });
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const account = await admin.from('broker_accounts').select('auth_user_id, username, discord_user_id, is_active').eq('username', username).maybeSingle();
    if (account.error || !account.data || !account.data.is_active) return NextResponse.json({ error: '아이디 또는 비밀번호를 확인해 주세요.' }, { status: 401 });

    // Supabase Auth 계정 이메일은 username@broker.local 규칙으로 생성합니다.
    const auth = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '', { auth: { persistSession: false, autoRefreshToken: false } });
    const email = `${username}@broker.local`;
    const signedIn = await auth.auth.signInWithPassword({ email, password });
    if (signedIn.error || signedIn.data.user?.id !== account.data.auth_user_id) return NextResponse.json({ error: '아이디 또는 비밀번호를 확인해 주세요.' }, { status: 401 });
    await createSession({ role: 'broker', username, discordUserId: account.data.discord_user_id });
    return NextResponse.json({ success: true, role: 'broker' });
  } catch {
    return NextResponse.json({ error: '로그인 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
