import { track } from '@/lib/services/analyticsService';
import { handleRouteError, ok, readJson } from '@/lib/server/http';
import { getRequestContext } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

interface Body {
  code?: string;
}

/**
 * 記錄 Referral 造訪。
 * 歸因本身已由 middleware 寫進 httpOnly cookie（只記第一次），
 * 這裡只負責記錄事件，回傳實際生效的來源給前端顯示用。
 */
export async function POST(request: Request) {
  try {
    const body = await readJson<Body>(request);
    const ctx = await getRequestContext();
    const effective = ctx.session?.referredBy ?? ctx.referralCode;

    await track({
      name: 'referral_visit',
      sessionId: ctx.sessionId,
      userId: ctx.user?.id ?? null,
      referredBy: effective,
      payload: { requestedCode: body.code?.toUpperCase() ?? null, effectiveCode: effective },
    });

    return ok({ referredBy: effective });
  } catch (error) {
    return handleRouteError('referral/visit', error);
  }
}
