import { isKnownEvent, track } from '@/lib/services/analyticsService';
import { fail, handleRouteError, ok, readJson } from '@/lib/server/http';
import { getRequestContext } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

interface Body {
  name?: string;
  countryResult?: string | null;
  payload?: Record<string, unknown> | null;
  timestamp?: string;
}

/**
 * 前端事件收集端點。
 * sessionId / userId / referredBy 一律由 Server 端 cookie 補上，前端無法偽造歸因。
 */
export async function POST(request: Request) {
  try {
    const body = await readJson<Body>(request);
    if (!body.name || !isKnownEvent(body.name)) {
      return fail('unknown_event', '未定義的事件名稱。', 422);
    }

    const ctx = await getRequestContext();

    await track({
      name: body.name,
      sessionId: ctx.sessionId,
      userId: ctx.user?.id ?? null,
      countryResult: body.countryResult ?? ctx.user?.countryCode ?? null,
      referralCode: ctx.user?.referralCode ?? null,
      referredBy: ctx.session?.referredBy ?? ctx.referralCode,
      payload: body.payload ?? null,
      timestamp: body.timestamp,
    });

    return ok({ received: true });
  } catch (error) {
    return handleRouteError('analytics', error);
  }
}
