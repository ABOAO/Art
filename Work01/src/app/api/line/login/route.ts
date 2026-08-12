import { NextResponse } from 'next/server';
import { lineAdapter } from '@/lib/adapters/line';
import { serverEnv } from '@/lib/config/env';
import { handleRouteError } from '@/lib/server/http';
import { track } from '@/lib/services/analyticsService';
import { getRequestContext, LINE_STATE_COOKIE } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

/**
 * 開始 LINE Login。
 * state / nonce 由 Server 產生並存在 httpOnly cookie，callback 時比對，避免 CSRF。
 */
export async function GET(request: Request) {
  try {
    const ctx = await getRequestContext();
    const url = new URL(request.url);
    const returnTo = url.searchParams.get('returnTo') || '/lottery';

    await track({
      name: 'line_cta_click',
      sessionId: ctx.sessionId,
      userId: ctx.user?.id ?? null,
      countryResult: ctx.user?.countryCode ?? null,
      referredBy: ctx.session?.referredBy ?? ctx.referralCode,
    });

    const state = crypto.randomUUID();
    const nonce = crypto.randomUUID();
    const redirectUri = serverEnv.lineLoginCallbackUrl;

    const authorizeUrl = lineAdapter().buildAuthorizeUrl({ state, nonce, redirectUri });
    // Mock adapter 回傳相對路徑，接上目前 origin 才能導向
    const destination = authorizeUrl.startsWith('http')
      ? authorizeUrl
      : new URL(authorizeUrl, url.origin).toString();

    const response = NextResponse.redirect(destination);
    response.cookies.set(LINE_STATE_COOKIE, `${state}::${returnTo}`, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 10,
    });
    return response;
  } catch (error) {
    return handleRouteError('line/login', error);
  }
}
