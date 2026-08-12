import { NextResponse } from 'next/server';
import { lineAdapter } from '@/lib/adapters/line';
import { completeLineLogin, verifyFriendshipAndGrant } from '@/lib/services/lineService';
import { fail, handleRouteError, ok, readJson } from '@/lib/server/http';
import { getRequestContext, LINE_TOKEN_COOKIE } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

interface Body {
  accessToken?: string;
}

/**
 * LIFF 環境下的登入。
 * Client 只送 access token，profile 與好友狀態一律由 Server 向 LINE 查證後才建立資格。
 */
export async function POST(request: Request) {
  try {
    const ctx = await getRequestContext();
    if (!ctx.sessionId) throw new Error('session_missing');

    const body = await readJson<Body>(request);
    const accessToken = (body.accessToken ?? '').trim();
    if (!accessToken) return fail('missing_token', '缺少 LINE 授權資訊。', 422);

    const profile = await lineAdapter().getProfile({ accessToken });

    const outcome = await completeLineLogin({
      sessionId: ctx.sessionId,
      profile,
      referredBy: ctx.session?.referredBy ?? ctx.referralCode,
    });

    const friendship = await verifyFriendshipAndGrant({ user: outcome.user, accessToken });

    const response = ok({
      isFriend: friendship.isFriend,
      ticketGranted: friendship.ticketGranted,
      isNewParticipant: outcome.isNewParticipant,
    });

    (response as NextResponse).cookies.set(LINE_TOKEN_COOKIE, accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60,
    });

    return response;
  } catch (error) {
    return handleRouteError('line/liff', error);
  }
}
