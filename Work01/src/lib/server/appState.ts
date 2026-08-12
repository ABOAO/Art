import { lineAddFriendUrl, publicEnv } from '../config/env';
import type { TicketSource } from '../db/types';
import { getLatestQuiz } from '../services/quizService';
import { buildResultView, type ResultView } from '../services/resultService';
import { getLotterySummary } from '../services/lotteryService';
import { getReferralStats } from '../services/referralService';
import { getRequestContext } from './session';

export interface PublicUser {
  id: string;
  displayName: string | null;
  pictureUrl: string | null;
  referralCode: string;
  countryCode: string | null;
  personalityType: string | null;
  lineFriend: boolean;
}

export interface AppState {
  sessionId: string | null;
  /** 目前這位訪客是被誰邀請來的（Server 端 cookie，不可被前端偽造） */
  referredBy: string | null;
  user: PublicUser | null;
  result: ResultView | null;
  lottery: {
    ticketCount: number;
    milestone: number;
    toNextMilestone: number;
    tickets: Array<{ source: TicketSource; createdAt: string }>;
  } | null;
  referral: {
    code: string;
    url: string;
    completedInvites: number;
    pendingInvites: number;
  } | null;
  line: {
    driver: 'mock' | 'real';
    liffId: string;
    oaId: string;
    addFriendUrl: string;
  };
}

/**
 * 頁面（RSC）與 /api/me 共用的狀態組裝。
 * 所有數字都在這裡由 Server 計算，前端只負責顯示。
 */
export async function getAppState(): Promise<AppState> {
  const ctx = await getRequestContext();

  const line = {
    driver: publicEnv.lineDriver,
    liffId: publicEnv.liffId,
    oaId: publicEnv.lineOaId,
    addFriendUrl: lineAddFriendUrl(),
  };

  const quizSession = await getLatestQuiz({ sessionId: ctx.sessionId, userId: ctx.user?.id ?? null });
  const result = quizSession ? buildResultView(quizSession) : null;

  if (!ctx.user) {
    return {
      sessionId: ctx.sessionId,
      referredBy: ctx.referralCode,
      user: null,
      result,
      lottery: null,
      referral: null,
      line,
    };
  }

  const referral = await getReferralStats(ctx.user);
  const lottery = await getLotterySummary(ctx.user.id, referral.completedInvites);

  return {
    sessionId: ctx.sessionId,
    referredBy: ctx.user.referredBy ?? ctx.referralCode,
    user: {
      id: ctx.user.id,
      displayName: ctx.user.displayName,
      pictureUrl: ctx.user.pictureUrl,
      referralCode: ctx.user.referralCode,
      countryCode: ctx.user.countryCode,
      personalityType: ctx.user.personalityType,
      lineFriend: ctx.user.lineFriend,
    },
    result,
    lottery: {
      ticketCount: lottery.ticketCount,
      milestone: lottery.milestone,
      toNextMilestone: lottery.toNextMilestone,
      tickets: lottery.tickets.map((ticket) => ({ source: ticket.source, createdAt: ticket.createdAt })),
    },
    referral: {
      code: referral.code,
      url: referral.url,
      completedInvites: referral.completedInvites,
      pendingInvites: referral.pendingInvites,
    },
    line,
  };
}
