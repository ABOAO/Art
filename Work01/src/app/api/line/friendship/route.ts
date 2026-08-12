import { cookies } from 'next/headers';
import { verifyFriendshipAndGrant } from '@/lib/services/lineService';
import { fail, handleRouteError, ok, readJson } from '@/lib/server/http';
import { getRequestContext, LINE_TOKEN_COOKIE } from '@/lib/server/session';
import { repo } from '@/lib/db';

export const dynamic = 'force-dynamic';

interface Body {
  /** LIFF 環境可傳入 liff.getAccessToken() 取得的 token */
  accessToken?: string;
}

/**
 * 「我已經加入官方帳號」→ 重新向 LINE 查證好友狀態，通過才發券。
 * 前端無論回傳什麼都不影響結果，是否為好友完全由 LINE API 決定。
 */
export async function POST(request: Request) {
  try {
    const ctx = await getRequestContext();
    if (!ctx.user) return fail('not_logged_in', '請先完成 LINE 登入。', 401);

    const body = await readJson<Body>(request);
    const jar = await cookies();
    const accessToken = (body.accessToken ?? jar.get(LINE_TOKEN_COOKIE)?.value ?? '').trim() || null;

    const fresh = (await repo().getUserById(ctx.user.id)) ?? ctx.user;
    const outcome = await verifyFriendshipAndGrant({ user: fresh, accessToken });

    const ticketCount = await repo().countTicketsByUser(outcome.user.id);

    return ok({
      isFriend: outcome.isFriend,
      ticketGranted: outcome.ticketGranted,
      ticketCount,
    });
  } catch (error) {
    return handleRouteError('line/friendship', error);
  }
}
