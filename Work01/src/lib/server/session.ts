import { cookies } from 'next/headers';
import { repo } from '../db';
import type { SessionRecord, UserRecord } from '../db/types';

export const SESSION_COOKIE = 'tp_sid';
export const REFERRAL_COOKIE = 'tp_ref';
export const ADMIN_COOKIE = 'tp_admin';
/** LINE Login 的 CSRF state（含登入完成後要回到的頁面） */
export const LINE_STATE_COOKIE = 'tp_lstate';
/** LINE access token，用於重新查證好友狀態；僅 httpOnly，前端讀不到 */
export const LINE_TOKEN_COOKIE = 'tp_lat';

export const COOKIE_MAX_AGE = 60 * 60 * 24 * 90; // 90 天

export interface RequestContext {
  sessionId: string | null;
  referralCode: string | null;
  session: SessionRecord | null;
  user: UserRecord | null;
}

/**
 * 從 httpOnly cookie 取出目前的 session 與使用者。
 * 資格判斷一律走這裡，不採信任何 Client 傳來的 userId。
 */
export async function getRequestContext(): Promise<RequestContext> {
  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value ?? null;
  const referralCode = jar.get(REFERRAL_COOKIE)?.value?.toUpperCase() ?? null;

  if (!sessionId) {
    return { sessionId: null, referralCode, session: null, user: null };
  }

  const session = await repo().upsertSession({ id: sessionId, referredBy: referralCode });
  const user = session.userId ? await repo().getUserById(session.userId) : null;

  return { sessionId, referralCode: session.referredBy ?? referralCode, session, user };
}

/** 供 Route Handler 使用：沒有 session 就直接視為未初始化。 */
export async function requireSessionId(): Promise<string> {
  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value;
  if (!sessionId) throw new SessionMissingError();
  return sessionId;
}

export class SessionMissingError extends Error {
  constructor() {
    super('session_missing');
    this.name = 'SessionMissingError';
  }
}
