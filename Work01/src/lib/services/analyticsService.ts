import { repo } from '../db';

/** 全站追蹤事件名稱。新增事件請一律加在這裡，避免各處自由拼字。 */
export const ANALYTICS_EVENTS = [
  'landing_view',
  'quiz_start',
  'quiz_answer',
  'quiz_complete',
  'result_view',
  'line_cta_click',
  'line_join_success',
  'share_click',
  'share_success',
  'referral_visit',
  'referral_quiz_complete',
  'referral_line_join',
  'referral_complete',
  'dashboard_view',
  'copy_link',
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export interface TrackInput {
  name: string;
  sessionId?: string | null;
  userId?: string | null;
  countryResult?: string | null;
  referralCode?: string | null;
  referredBy?: string | null;
  payload?: Record<string, unknown> | null;
  timestamp?: string;
}

export function isKnownEvent(name: string): name is AnalyticsEventName {
  return (ANALYTICS_EVENTS as readonly string[]).includes(name);
}

/**
 * Server 端記錄事件。永遠不 throw：追蹤失敗不應該影響使用者流程。
 */
export async function track(input: TrackInput): Promise<void> {
  try {
    await repo().recordEvent({
      name: input.name,
      sessionId: input.sessionId ?? null,
      userId: input.userId ?? null,
      countryResult: input.countryResult ?? null,
      referralCode: input.referralCode ?? null,
      referredBy: input.referredBy ?? null,
      payload: input.payload ?? null,
      timestamp: input.timestamp ?? new Date().toISOString(),
    });
  } catch (error) {
    console.error('[analytics] track failed', input.name, error);
  }
}
