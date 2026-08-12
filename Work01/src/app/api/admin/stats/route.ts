import { getAdminStats, listRecentUsers } from '@/lib/services/adminService';
import { fail, handleRouteError, ok } from '@/lib/server/http';
import { isAdminRequest } from '@/lib/server/admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    if (!(await isAdminRequest(request))) return fail('unauthorized', '請先登入後台。', 401);

    const [stats, recentUsers] = await Promise.all([getAdminStats(), listRecentUsers(50)]);
    return ok({ stats, recentUsers });
  } catch (error) {
    return handleRouteError('admin/stats', error);
  }
}
