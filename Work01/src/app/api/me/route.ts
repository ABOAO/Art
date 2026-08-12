import { getAppState } from '@/lib/server/appState';
import { handleRouteError, ok } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** 前端唯一的狀態來源：抽獎次數、邀請數、測驗結果全部由 Server 計算。 */
export async function GET() {
  try {
    return ok(await getAppState());
  } catch (error) {
    return handleRouteError('me', error);
  }
}
