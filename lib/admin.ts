
import { cookies } from 'next/headers';
import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'escrow_admin_session';
const SESSION_HOURS = 12;

type Session =
  | { role: 'admin' }
  | { role: 'broker'; discordUserId: string; username: string }
  | { role: 'user'; discordUserId: string; username: string };

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function secret() {
  const value = process.env.ADMIN_SESSION_SECRET;
  if (!value) throw new Error('ADMIN_SESSION_SECRET 설정이 필요합니다.');
  return value;
}

function sign(value: string) {
  return createHmac('sha256', secret()).update(value).digest('hex');
}

export function verifyAdminCredentials(username: string, password: string) {
  const u = process.env.ADMIN_USERNAME;
  const p = process.env.ADMIN_PASSWORD;
  return !!u && !!p && safeEqual(username, u) && safeEqual(password, p);
}

export async function createSession(session: Session) {
  const expires = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ ...session, expires })
  ).toString('base64url');

  const token = `${payload}.${sign(payload)}`;
  const store = await cookies();

  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_HOURS * 60 * 60,
  });
}

export async function createAdminSession() {
  return createSession({ role: 'admin' });
}

export async function clearAdminSession() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

export async function getCurrentSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;

  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra || !safeEqual(signature, sign(payload))) {
    return null;
  }

  try {
    const data = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );

    if (!Number.isFinite(data.expires) || data.expires < Date.now()) {
      return null;
    }

    if (data.role === 'admin') {
      return { role: 'admin' };
    }

    if (
      (data.role === 'broker' || data.role === 'user') &&
      typeof data.discordUserId === 'string' &&
      typeof data.username === 'string'
    ) {
      return {
        role: data.role,
        discordUserId: data.discordUserId,
        username: data.username,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export async function isAllowedAdmin() {
  return (await getCurrentSession())?.role === 'admin';
}
