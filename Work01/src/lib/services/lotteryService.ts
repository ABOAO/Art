import { serverEnv } from '../config/env';
import { repo } from '../db';
import type { LotteryTicketRecord, TicketSource } from '../db/types';
import { track } from './analyticsService';

export interface LotterySummary {
  ticketCount: number;
  tickets: LotteryTicketRecord[];
  milestone: number;
  /** 距離下一個里程碑還需要幾位成功邀請 */
  toNextMilestone: number;
}

/**
 * 發放抽獎券。所有發券都必須經過這裡，且一律具備 idempotency：
 * 同一個 (userId, source, refUserId) 組合永遠只會發出一張。
 * 前端沒有任何路徑可以直接寫入 ticketCount。
 */
async function grantOnce(input: {
  userId: string;
  source: TicketSource;
  refUserId?: string | null;
}): Promise<boolean> {
  const refUserId = input.refUserId ?? null;
  const already = await repo().hasTicketFor(input.userId, input.source, refUserId);
  if (already) return false;
  await repo().addTicket({ userId: input.userId, source: input.source, refUserId });
  return true;
}

/** 加入官方帳號後的第一張券。 */
export async function grantLineJoinTicket(userId: string): Promise<boolean> {
  return grantOnce({ userId, source: 'line_join', refUserId: null });
}

/**
 * 成功邀請一位好友後的券，並在達到里程碑時額外贈送一張。
 * 里程碑券以「觸發它的被邀請人」做去重，因此重複呼叫不會重複發放。
 */
export async function grantReferralTicket(input: {
  inviterUserId: string;
  inviteeUserId: string;
  completedInvites: number;
}): Promise<{ granted: boolean; bonusGranted: boolean }> {
  const granted = await grantOnce({
    userId: input.inviterUserId,
    source: 'referral',
    refUserId: input.inviteeUserId,
  });

  let bonusGranted = false;
  const milestone = serverEnv.referralMilestone;
  if (input.completedInvites > 0 && input.completedInvites % milestone === 0) {
    bonusGranted = await grantOnce({
      userId: input.inviterUserId,
      source: 'bonus',
      refUserId: input.inviteeUserId,
    });
  }

  if (granted || bonusGranted) {
    await track({
      name: 'referral_complete',
      userId: input.inviterUserId,
      payload: { inviteeUserId: input.inviteeUserId, bonusGranted },
    });
  }

  return { granted, bonusGranted };
}

/** 活動加碼用（後台手動發放）。 */
export async function grantCampaignTicket(userId: string, key: string): Promise<boolean> {
  return grantOnce({ userId, source: 'campaign', refUserId: key });
}

/** 抽獎資格一律由 Backend 依 lottery_tickets 即時計算。 */
export async function getLotterySummary(userId: string, completedInvites = 0): Promise<LotterySummary> {
  const tickets = await repo().listTicketsByUser(userId);
  const milestone = serverEnv.referralMilestone;
  const remainder = completedInvites % milestone;

  return {
    ticketCount: tickets.length,
    tickets,
    milestone,
    toNextMilestone: remainder === 0 && completedInvites > 0 ? milestone : milestone - remainder,
  };
}
