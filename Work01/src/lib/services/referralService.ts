import { absoluteUrl, serverEnv } from '../config/env';
import { repo } from '../db';
import type { ReferralRecord, UserRecord } from '../db/types';
import { isValidReferralCode, makeReferralCode } from '../utils/ids';
import { track } from './analyticsService';
import { grantReferralTicket } from './lotteryService';

export interface ReferralStats {
  code: string;
  url: string;
  completedInvites: number;
  pendingInvites: number;
  referrals: ReferralRecord[];
}

export function referralUrl(code: string): string {
  return absoluteUrl(`/r/${code}`);
}

/** 產生一組尚未被使用的 Referral Code。 */
export async function issueReferralCode(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = makeReferralCode();
    const existing = await repo().getUserByReferralCode(code);
    if (!existing) return code;
  }
  // 極端碰撞情況下加長，確保一定能發出
  return `${serverEnv.referralPrefix}${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

/**
 * 驗證 Referral Code 是否可用於「這位被邀請人」。
 * 這裡就擋掉自我推薦與不存在的 code。
 */
export async function resolveInviter(
  code: string | null | undefined,
  inviteeUserId?: string | null,
): Promise<UserRecord | null> {
  if (!code || !isValidReferralCode(code)) return null;
  const inviter = await repo().getUserByReferralCode(code.toUpperCase());
  if (!inviter) return null;
  if (inviteeUserId && inviter.id === inviteeUserId) return null; // 不能推薦自己
  return inviter;
}

/** Referral Landing Page 使用的公開資訊，只揭露必要欄位。 */
export async function getInviterPublicProfile(code: string) {
  const inviter = await resolveInviter(code);
  if (!inviter) return null;
  return {
    displayName: inviter.displayName,
    countryCode: inviter.countryCode,
    personalityType: inviter.personalityType,
    referralCode: inviter.referralCode,
  };
}

/**
 * 被邀請人剛被建立時，先寫下一筆 pending referral。
 * 每位被邀請人最多只會有一筆，因此不可能被多人重複計算。
 */
export async function createPendingReferral(input: {
  inviteeUser: UserRecord;
  code: string;
}): Promise<ReferralRecord | null> {
  const existing = await repo().getReferralByInviteeUserId(input.inviteeUser.id);
  if (existing) return existing;

  const inviter = await resolveInviter(input.code, input.inviteeUser.id);
  if (!inviter) {
    return null;
  }

  return repo().createReferral({
    inviterUserId: inviter.id,
    inviteeUserId: input.inviteeUser.id,
    referralCode: inviter.referralCode,
    status: 'pending',
    completedAt: null,
  });
}

/**
 * 完成推薦。必須同時滿足：
 * 1. 由 Referral Link 進入（referredBy 已在 Server 記錄）
 * 2. 首次參與活動（LINE User ID 尚未參加過）
 * 3. 完成心理測驗
 * 4. LINE Login
 * 5. 已加入官方帳號
 *
 * 任一條件不成立就維持 pending / invalid，不會發券。
 */
export async function completeReferralIfEligible(inviteeUser: UserRecord): Promise<{
  completed: boolean;
  reason?: string;
}> {
  if (!inviteeUser.referredBy) return { completed: false, reason: 'no_referrer' };
  if (!inviteeUser.lineUserId) return { completed: false, reason: 'no_line_login' };
  if (!inviteeUser.lineFriend) return { completed: false, reason: 'not_friend' };
  if (!inviteeUser.quizResult) return { completed: false, reason: 'quiz_incomplete' };

  const referral = await repo().getReferralByInviteeUserId(inviteeUser.id);
  if (!referral) return { completed: false, reason: 'no_referral_record' };
  if (referral.status === 'completed') return { completed: true };
  if (referral.status === 'invalid') return { completed: false, reason: 'invalid' };

  const inviter = await repo().getUserById(referral.inviterUserId);
  if (!inviter || inviter.id === inviteeUser.id) {
    await repo().updateReferral(referral.id, { status: 'invalid' });
    return { completed: false, reason: 'invalid_inviter' };
  }

  await repo().updateReferral(referral.id, {
    status: 'completed',
    completedAt: new Date().toISOString(),
  });

  const completedInvites = (await repo().listReferralsByInviter(inviter.id)).filter(
    (r) => r.status === 'completed',
  ).length;

  await grantReferralTicket({
    inviterUserId: inviter.id,
    inviteeUserId: inviteeUser.id,
    completedInvites,
  });

  await track({
    name: 'referral_line_join',
    userId: inviteeUser.id,
    referredBy: inviteeUser.referredBy,
    countryResult: inviteeUser.countryCode,
  });

  return { completed: true };
}

export async function getReferralStats(user: UserRecord): Promise<ReferralStats> {
  const referrals = await repo().listReferralsByInviter(user.id);
  return {
    code: user.referralCode,
    url: referralUrl(user.referralCode),
    completedInvites: referrals.filter((r) => r.status === 'completed').length,
    pendingInvites: referrals.filter((r) => r.status === 'pending').length,
    referrals,
  };
}
