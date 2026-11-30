import { NextResponse } from 'next/server';
import {
  verifyAdminCredentials,
  createAdminSession
} from '@/lib/admin';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const username = String(body.username || '');
    const password = String(body.password || '');

    if (
      username.length > 100 ||
      password.length > 200 ||
      !verifyAdminCredentials(username, password)
    ) {
      return NextResponse.json(
        { error: '아이디 또는 비밀번호를 확인해 주세요.' },
        { status: 401 }
      );
    }

    await createAdminSession();

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: '로그인 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
