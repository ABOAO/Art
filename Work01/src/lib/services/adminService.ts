import { repo } from '../db';
import type { AdminStats, AdminUserView } from '../db/types';

function rate(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

/**
 * 後台總覽數據。
 * 加好友人數以 users.line_friend 為準（真正拿到資格的人），而不是登入事件數。
 */
export async function getAdminStats(): Promise<AdminStats> {
  const [visitors, quizStarts, quizCompletes, shares, referralVisitors, referralCompletes, totalTickets, totalUsers] =
    await Promise.all([
      repo().countDistinctSessions(),
      repo().countEvents('quiz_start'),
      repo().countQuizSessions(),
      repo().countEvents('share_click'),
      repo().countEvents('referral_visit'),
      repo().countReferrals('completed'),
      repo().countTickets(),
      repo().countUsers(),
    ]);

  const users = await repo().listUsers(1000);
  const lineJoins = users.filter((user) => user.lineFriend).length;

  return {
    visitors,
    quizStarts,
    quizCompletes,
    // 分母取兩者較大值：若 quiz_start 事件因擋廣告或離線而遺漏，完成率不會超過 100%
    completionRate: rate(quizCompletes, Math.max(quizStarts, quizCompletes)),
    lineJoins,
    lineConversionRate: rate(lineJoins, quizCompletes),
    shares,
    referralVisitors,
    referralCompletes,
    avgReferralPerUser: lineJoins > 0 ? Math.round((referralCompletes / lineJoins) * 100) / 100 : 0,
    totalTickets,
    totalUsers,
  };
}

/** 支援用 LINE User ID 或 Referral Code 搜尋單一使用者。 */
export async function findUserForAdmin(query: string): Promise<AdminUserView | null> {
  const keyword = query.trim();
  if (!keyword) return null;

  const user =
    (await repo().getUserByReferralCode(keyword)) ??
    (await repo().getUserByLineUserId(keyword)) ??
    (await repo().getUserById(keyword));

  if (!user) return null;

  const [ticketCount, referrals, quizSession] = await Promise.all([
    repo().countTicketsByUser(user.id),
    repo().listReferralsByInviter(user.id),
    user.quizResult
      ? repo().getQuizSessionById(user.quizResult)
      : repo().getLatestQuizSessionByUserId(user.id),
  ]);

  return {
    user,
    ticketCount,
    inviteCount: referrals.filter((referral) => referral.status === 'completed').length,
    quizSession,
    referrals,
  };
}

/** 最近參加者列表。 */
export async function listRecentUsers(limit = 50) {
  const users = await repo().listUsers(limit);
  return Promise.all(
    users.map(async (user) => {
      const [ticketCount, referrals] = await Promise.all([
        repo().countTicketsByUser(user.id),
        repo().listReferralsByInviter(user.id),
      ]);
      return {
        id: user.id,
        lineUserId: user.lineUserId,
        displayName: user.displayName,
        referralCode: user.referralCode,
        referredBy: user.referredBy,
        countryCode: user.countryCode,
        personalityType: user.personalityType,
        lineFriend: user.lineFriend,
        ticketCount,
        inviteCount: referrals.filter((referral) => referral.status === 'completed').length,
        createdAt: user.createdAt,
      };
    }),
  );
}
