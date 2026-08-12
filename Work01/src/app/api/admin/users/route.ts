import { findUserForAdmin } from '@/lib/services/adminService';
import { fail, handleRouteError, ok } from '@/lib/server/http';
import { isAdminRequest } from '@/lib/server/admin';

export const dynamic = 'force-dynamic';

/** 用 LINE User ID / Referral Code / User ID 搜尋單一參加者。 */
export async function GET(request: Request) {
  try {
    if (!(await isAdminRequest(request))) return fail('unauthorized', '請先登入後台。', 401);

    const query = new URL(request.url).searchParams.get('q') ?? '';
    if (!query.trim()) return fail('missing_query', '請輸入搜尋條件。', 422);

    const result = await findUserForAdmin(query);
    if (!result) return fail('not_found', '查不到這位使用者。', 404);

    return ok(result);
  } catch (error) {
    return handleRouteError('admin/users', error);
  }
}
