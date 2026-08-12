import { serverEnv } from '@/lib/config/env';
import { repo } from '@/lib/db';
import { handleRouteError, ok } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/**
 * Landing Page 的 Social Proof。
 * 顯示數字 = 後台設定的基數 + 真實完成測驗數，隨時可由環境變數調整，不寫死在畫面裡。
 */
export async function GET() {
  try {
    const completed = await repo().countQuizSessions();
    return ok({
      completedQuizzes: serverEnv.socialProofBase + completed,
      realCompletedQuizzes: completed,
    });
  } catch (error) {
    return handleRouteError('stats', error);
  }
}
