
import { cookies } from 'next/headers';
import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'escrow_admin_session';

function safeEqual(a: string, b: string) {
  const first = Buffer.from(a);
  const second = Buffer.from(b);

  return first.length === second.length &&
    timingSafeEqual(first, second);
}

function getSignature(expires: string) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) throw new Error('ADMIN_SESSION_SECRET 설정이 필요합니다.');

  return createHmac('sha256', secret)
    .update(expires)
    .digest('hex');
}

export function verifyAdminCredentials(username: string, password: string) {
  const savedUsername = process.env.ADMIN_USERNAME;
  const savedPassword = process.env.ADMIN_PASSWORD;

  if (!savedUsername || !savedPassword) return false;

  return safeEqual(username, savedUsername) &&
    safeEqual(password, savedPassword);
}

export async function createAdminSession() {
  const expires = String(Date.now() + 12 * 60 * 60 * 1000);
  const token = `${expires}.${getSignature(expires)}`;

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 12 * 60 * 60
  });
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function isAllowedAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [expires, signature] = parts;

  if (!/^\d+$/.test(expires) || Number(expires) < Date.now()) {
    return false;
  }

  try {
    return safeEqual(signature, getSignature(expires));
  } catch {
    return false;
  }
}
