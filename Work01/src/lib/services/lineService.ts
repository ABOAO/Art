import { lineAdapter } from '../adapters/line';
import type { LineProfile } from '../adapters/line/types';
import { repo } from '../db';
import type { UserRecord } from '../db/types';
import { track } from './analyticsService';
import { grantLineJoinTicket } from './lotteryService';
import { completeReferralIfEligible, createPendingReferral, issueReferralCode } from './referralService';

export interface LoginOutcome {
  user: UserRecord;
  /** 這次登入是否為全新參加者 */
  isNewParticipant: boolean;
  /** 是否已加入官方帳號 */
  isFriend: boolean;
  /** 是否在這次流程中取得第一張抽獎券 */
  ticketGranted: boolean;
}

/**
 * LINE Login 完成後的核心流程。
 *
 * 防作弊要點：
 * - LINE User ID 唯一：同一個 LINE 帳號永遠對應同一筆 user
 * - 同一 LINE User 只能參加一次：既有使用者不會重新綁定推薦人、也不會重複發券
 * - Referral 只認第一次有效來源：referredBy 一旦寫入就不再變更
 * - 不能推薦自己：由 referralService.resolveInviter 擋掉
 */
export async function completeLineLogin(input: {
  sessionId: string;
  profile: LineProfile;
  referredBy: string | null;
}): Promise<LoginOutcome> {
  const existing = await repo().getUserByLineUserId(input.profile.lineUserId);
  const isNewParticipant = !existing;

  let user: UserRecord;

  if (existing) {
    // 既有參加者：只更新 profile，資格與推薦人一律保持原樣
    user = await repo().updateUser(existing.id, {
      displayName: input.profile.displayName,
      pictureUrl: input.profile.pictureUrl,
    });
  } else {
    // 新參加者：把這個瀏覽器 session 的匿名測驗結果接過來
    const quizSession = await repo().getLatestQuizSessionBySessionId(input.sessionId);

    user = await repo().createUser({
      lineUserId: input.profile.lineUserId,
      displayName: input.profile.displayName,
      pictureUrl: input.profile.pictureUrl,
      referralCode: await issueReferralCode(),
      referredBy: input.referredBy,
      quizResult: quizSession?.id ?? null,
      countryCode: quizSession?.countryResult ?? null,
      personalityType: quizSession?.personalityType ?? null,
      personalityVector: quizSession?.personalityVector ?? null,
      lineFriend: false,
    });

    // 自我推薦或無效 code 會回 null，此時清掉 referredBy 避免留下髒資料
    if (input.referredBy) {
      const referral = await createPendingReferral({ inviteeUser: user, code: input.referredBy });
      if (!referral) {
        user = await repo().updateUser(user.id, { referredBy: null });
      }
    }

    await repo().attachQuizSessionsToUser(input.sessionId, user.id);
  }

  await repo().upsertSession({ id: input.sessionId, userId: user.id });

  await track({
    name: 'line_join_success',
    sessionId: input.sessionId,
    userId: user.id,
    countryResult: user.countryCode,
    referralCode: user.referralCode,
    referredBy: user.referredBy,
    payload: { isNewParticipant },
  });

  return { user, isNewParticipant, isFriend: user.lineFriend, ticketGranted: false };
}

/**
 * 向 LINE 確認好友狀態，確認為好友後才發放抽獎資格。
 * Client 只能提供 access token，是否為好友一律由 Server 向 LINE 查證。
 */
export async function verifyFriendshipAndGrant(input: {
  user: UserRecord;
  accessToken: string | null;
}): Promise<{ user: UserRecord; isFriend: boolean; ticketGranted: boolean }> {
  let isFriend = input.user.lineFriend;

  if (!isFriend) {
    if (!input.accessToken) {
      return { user: input.user, isFriend: false, ticketGranted: false };
    }
    try {
      const friendship = await lineAdapter().getFriendship({ accessToken: input.accessToken });
      isFriend = friendship.friendFlag;
    } catch (error) {
      console.error('[line] friendship check failed', error);
      return { user: input.user, isFriend: false, ticketGranted: false };
    }
  }

  if (!isFriend) {
    return { user: input.user, isFriend: false, ticketGranted: false };
  }

  const user = input.user.lineFriend
    ? input.user
    : await repo().updateUser(input.user.id, { lineFriend: true });

  const ticketGranted = await grantLineJoinTicket(user.id);

  // 好友確認完成後，才回頭讓邀請人得到獎勵
  await completeReferralIfEligible(user);

  return { user, isFriend: true, ticketGranted };
}

/** 把匿名測驗結果補寫到已登入的使用者身上（例如先加好友、後才做完測驗）。 */
export async function syncQuizResultToUser(input: {
  sessionId: string;
  user: UserRecord;
}): Promise<UserRecord> {
  const quizSession = await repo().getLatestQuizSessionBySessionId(input.sessionId);
  if (!quizSession) return input.user;

  await repo().attachQuizSessionsToUser(input.sessionId, input.user.id);

  const user = await repo().updateUser(input.user.id, {
    quizResult: quizSession.id,
    countryCode: quizSession.countryResult,
    personalityType: quizSession.personalityType,
    personalityVector: quizSession.personalityVector,
  });

  await completeReferralIfEligible(user);
  return user;
}
