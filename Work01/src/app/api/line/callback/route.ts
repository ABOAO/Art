import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { lineAdapter } from '@/lib/adapters/line';
import { serverEnv } from '@/lib/config/env';
import { completeLineLogin, verifyFriendshipAndGrant } from '@/lib/services/lineService';
import { handleRouteError } from '@/lib/server/http';
import {
  getRequestContext,
  LINE_STATE_COOKIE,
  LINE_TOKEN_COOKIE,
} from '@/lib/server/session';

export const dynamic = 'force-dynamic';

/** LINE Login callback：交換 profile → 建立 / 取回使用者 → 確認好友 → 發券。 */
export async function GET(request: Request) {
  const url = new URL(request.url);

  try {
    const ctx = await getRequestContext();
    if (!ctx.sessionId) throw new Error('session_missing');

    const error = url.searchParams.get('error');
    if (error) {
      return NextResponse.redirect(new URL('/lottery?status=cancelled', url.origin));
    }

    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const jar = await cookies();
    const cookieValue = jar.get(LINE_STATE_COOKIE)?.value ?? '';
    const [expectedState, returnTo = '/lottery'] = cookieValue.split('::');

    if (!code || !state || !expectedState || state !== expectedState) {
      return NextResponse.redirect(new URL('/lottery?status=state_mismatch', url.origin));
    }

    const adapter = lineAdapter();
    const { profile, accessToken } = await adapter.login({
      code,
      redirectUri: serverEnv.lineLoginCallbackUrl,
    });

    const outcome = await completeLineLogin({
      sessionId: ctx.sessionId,
      profile,
      referredBy: ctx.session?.referredBy ?? ctx.referralCode,
    });

    const friendship = await verifyFriendshipAndGrant({ user: outcome.user, accessToken });

    const destination = new URL(returnTo.startsWith('/') ? returnTo : '/lottery', url.origin);
    destination.searchParams.set('status', friendship.isFriend ? 'joined' : 'need_friend');

    const response = NextResponse.redirect(destination);
    response.cookies.delete(LINE_STATE_COOKIE);
    // 保留 access token 以便使用者稍後按下「我已加入」時重新查證好友狀態
    response.cookies.set(LINE_TOKEN_COOKIE, accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60,
    });
    return response;
  } catch (err) {
    handleRouteError('line/callback', err);
    return NextResponse.redirect(new URL('/lottery?status=error', url.origin));
  }
}
