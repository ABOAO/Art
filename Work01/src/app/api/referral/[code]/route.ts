import { getInviterPublicProfile } from '@/lib/services/referralService';
import { fail, handleRouteError, ok } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** Referral Landing 用的邀請人公開資訊（只揭露暱稱與測驗結果）。 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params;
    const inviter = await getInviterPublicProfile(code);
    if (!inviter) return fail('not_found', '找不到這個邀請連結。', 404);
    return ok({ inviter });
  } catch (error) {
    return handleRouteError('referral/[code]', error);
  }
}
