import { buildResultView } from '@/lib/services/resultService';
import { submitQuiz } from '@/lib/services/quizService';
import { syncQuizResultToUser } from '@/lib/services/lineService';
import { handleRouteError, ok, readJson } from '@/lib/server/http';
import { getRequestContext } from '@/lib/server/session';
import { repo } from '@/lib/db';

export const dynamic = 'force-dynamic';

interface Body {
  answers?: Record<string, string>;
}

/**
 * 完成測驗。Server 重新計分後寫入 quiz_sessions，並回傳結果頁需要的 View Model。
 * 若使用者已經 LINE Login，順便把結果同步到 users 並檢查推薦是否可完成。
 */
export async function POST(request: Request) {
  try {
    const ctx = await getRequestContext();
    if (!ctx.sessionId) throw new Error('session_missing');

    const body = await readJson<Body>(request);

    const { quizSession } = await submitQuiz({
      sessionId: ctx.sessionId,
      answers: body.answers,
      referredBy: ctx.session?.referredBy ?? ctx.referralCode,
      userId: ctx.user?.id ?? null,
    });

    if (ctx.user) {
      const refreshed = await repo().getUserById(ctx.user.id);
      if (refreshed) await syncQuizResultToUser({ sessionId: ctx.sessionId, user: refreshed });
    }

    return ok({ result: buildResultView(quizSession) });
  } catch (error) {
    return handleRouteError('quiz/complete', error);
  }
}
