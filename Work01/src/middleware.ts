import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'tp_sid';
const REFERRAL_COOKIE = 'tp_ref';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90; // 90 天

const REFERRAL_PATH = /^\/r\/([A-Za-z0-9]{4,16})\/?$/;

/**
 * 兩件事都必須在 Server 端完成，才不會因為換頁或清 LocalStorage 而遺失：
 *
 * 1. 每位訪客配發一個 httpOnly session id（資格判斷的唯一依據）
 * 2. Referral Code 以 httpOnly cookie 記錄，且只記第一次有效來源
 */
export function middleware(request: NextRequest) {
  const response = NextResponse.next();

  const existingSession = request.cookies.get(SESSION_COOKIE)?.value;
  if (!existingSession) {
    response.cookies.set(SESSION_COOKIE, crypto.randomUUID(), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: COOKIE_MAX_AGE,
    });
  }

  const fromQuery = request.nextUrl.searchParams.get('ref');
  const fromPath = REFERRAL_PATH.exec(request.nextUrl.pathname)?.[1];
  const incomingCode = (fromPath || fromQuery || '').toUpperCase();

  // First-touch attribution：已經有來源就不覆蓋
  if (incomingCode && !request.cookies.get(REFERRAL_COOKIE)) {
    response.cookies.set(REFERRAL_COOKIE, incomingCode, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: COOKIE_MAX_AGE,
    });
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)'],
};
