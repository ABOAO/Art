import type { SupabaseClient } from '@supabase/supabase-js';
import { serverEnv } from '../config/env';
import type {
  AnalyticsEventRecord,
  LotteryTicketRecord,
  QuizSessionRecord,
  ReferralRecord,
  ReferralStatus,
  Repository,
  SessionRecord,
  TicketSource,
  UserRecord,
} from './types';

let clientPromise: Promise<SupabaseClient> | null = null;

/**
 * Service Role Key 只在 Server 端使用，因此永遠以動態 import 取得 client，
 * 確保這個模組不會被打包進 Client Bundle。
 */
function getClient(): Promise<SupabaseClient> {
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(serverEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    );
  }
  return clientPromise;
}

/* ── row ↔ record mapping ─────────────────────────────────────── */

type Row = Record<string, any>;

function toUser(row: Row): UserRecord {
  return {
    id: row.id,
    lineUserId: row.line_user_id ?? null,
    displayName: row.display_name ?? null,
    pictureUrl: row.picture_url ?? null,
    personalityType: row.personality_type ?? null,
    countryCode: row.country_code ?? null,
    personalityVector: row.personality_vector ?? null,
    quizResult: row.quiz_result ?? null,
    referralCode: row.referral_code,
    referredBy: row.referred_by ?? null,
    lineFriend: Boolean(row.line_friend),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function fromUser(patch: Partial<UserRecord>): Row {
  const row: Row = {};
  if (patch.id !== undefined) row.id = patch.id;
  if (patch.lineUserId !== undefined) row.line_user_id = patch.lineUserId;
  if (patch.displayName !== undefined) row.display_name = patch.displayName;
  if (patch.pictureUrl !== undefined) row.picture_url = patch.pictureUrl;
  if (patch.personalityType !== undefined) row.personality_type = patch.personalityType;
  if (patch.countryCode !== undefined) row.country_code = patch.countryCode;
  if (patch.personalityVector !== undefined) row.personality_vector = patch.personalityVector;
  if (patch.quizResult !== undefined) row.quiz_result = patch.quizResult;
  if (patch.referralCode !== undefined) row.referral_code = patch.referralCode.toUpperCase();
  if (patch.referredBy !== undefined) row.referred_by = patch.referredBy;
  if (patch.lineFriend !== undefined) row.line_friend = patch.lineFriend;
  return row;
}

function toQuizSession(row: Row): QuizSessionRecord {
  return {
    id: row.id,
    userId: row.user_id ?? null,
    sessionId: row.session_id,
    answers: row.answers ?? {},
    personalityVector: row.personality_vector,
    countryResult: row.country_result,
    matchPercentage: row.match_percentage,
    secondaryCountry: row.secondary_country,
    secondaryMatchPercentage: row.secondary_match_percentage,
    personalityType: row.personality_type,
    referredBy: row.referred_by ?? null,
    createdAt: row.created_at,
  };
}

function toReferral(row: Row): ReferralRecord {
  return {
    id: row.id,
    inviterUserId: row.inviter_user_id,
    inviteeUserId: row.invitee_user_id ?? null,
    referralCode: row.referral_code,
    status: row.status,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? null,
  };
}

function toTicket(row: Row): LotteryTicketRecord {
  return {
    id: row.id,
    userId: row.user_id,
    source: row.source,
    refUserId: row.ref_user_id ?? null,
    createdAt: row.created_at,
  };
}

function toSession(row: Row): SessionRecord {
  return {
    id: row.id,
    userId: row.user_id ?? null,
    referredBy: row.referred_by ?? null,
    createdAt: row.created_at,
  };
}

async function count(table: string, filter?: (q: any) => any): Promise<number> {
  const supabase = await getClient();
  let query = supabase.from(table).select('*', { count: 'exact', head: true });
  if (filter) query = filter(query);
  const { count: total, error } = await query;
  if (error) throw error;
  return total ?? 0;
}

/* ── repository ───────────────────────────────────────────────── */

export const supabaseRepository: Repository = {
  async getSession(id) {
    const supabase = await getClient();
    const { data, error } = await supabase.from('sessions').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? toSession(data) : null;
  },

  async upsertSession({ id, userId, referredBy }) {
    const supabase = await getClient();
    const existing = await this.getSession(id);

    if (!existing) {
      const { data, error } = await supabase
        .from('sessions')
        .insert({ id, user_id: userId ?? null, referred_by: referredBy ?? null })
        .select()
        .single();
      if (error) {
        // 併發下可能已被其他請求建立，重讀即可
        const retry = await this.getSession(id);
        if (retry) return retry;
        throw error;
      }
      return toSession(data);
    }

    const patch: Row = {};
    if (userId !== undefined && userId !== existing.userId) patch.user_id = userId;
    // Referral 只記第一次有效來源
    if (!existing.referredBy && referredBy) patch.referred_by = referredBy;
    if (Object.keys(patch).length === 0) return existing;

    const { data, error } = await supabase.from('sessions').update(patch).eq('id', id).select().single();
    if (error) throw error;
    return toSession(data);
  },

  async getUserById(id) {
    const supabase = await getClient();
    const { data, error } = await supabase.from('users').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? toUser(data) : null;
  },

  async getUserByLineUserId(lineUserId) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('line_user_id', lineUserId)
      .maybeSingle();
    if (error) throw error;
    return data ? toUser(data) : null;
  },

  async getUserByReferralCode(code) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('referral_code', code.toUpperCase())
      .maybeSingle();
    if (error) throw error;
    return data ? toUser(data) : null;
  },

  async createUser(input) {
    const supabase = await getClient();
    const { data, error } = await supabase.from('users').insert(fromUser(input)).select().single();
    if (error) throw error;
    return toUser(data);
  },

  async updateUser(id, patch) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('users')
      .update({ ...fromUser(patch), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return toUser(data);
  },

  async listUsers(limit = 100) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map(toUser);
  },

  async countUsers() {
    return count('users');
  },

  async createQuizSession(input) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('quiz_sessions')
      .insert({
        user_id: input.userId,
        session_id: input.sessionId,
        answers: input.answers,
        personality_vector: input.personalityVector,
        country_result: input.countryResult,
        match_percentage: input.matchPercentage,
        secondary_country: input.secondaryCountry,
        secondary_match_percentage: input.secondaryMatchPercentage,
        personality_type: input.personalityType,
        referred_by: input.referredBy,
      })
      .select()
      .single();
    if (error) throw error;
    return toQuizSession(data);
  },

  async getQuizSessionById(id) {
    const supabase = await getClient();
    const { data, error } = await supabase.from('quiz_sessions').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? toQuizSession(data) : null;
  },

  async getLatestQuizSessionBySessionId(sessionId) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('quiz_sessions')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) throw error;
    return data && data[0] ? toQuizSession(data[0]) : null;
  },

  async getLatestQuizSessionByUserId(userId) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('quiz_sessions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) throw error;
    return data && data[0] ? toQuizSession(data[0]) : null;
  },

  async attachQuizSessionsToUser(sessionId, userId) {
    const supabase = await getClient();
    const { error } = await supabase
      .from('quiz_sessions')
      .update({ user_id: userId })
      .eq('session_id', sessionId)
      .is('user_id', null);
    if (error) throw error;
  },

  async countQuizSessions() {
    return count('quiz_sessions');
  },

  async createReferral(input) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('referrals')
      .insert({
        inviter_user_id: input.inviterUserId,
        invitee_user_id: input.inviteeUserId,
        referral_code: input.referralCode,
        status: input.status,
        completed_at: input.completedAt,
      })
      .select()
      .single();
    if (error) throw error;
    return toReferral(data);
  },

  async getReferralByInviteeUserId(inviteeUserId) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('referrals')
      .select('*')
      .eq('invitee_user_id', inviteeUserId)
      .maybeSingle();
    if (error) throw error;
    return data ? toReferral(data) : null;
  },

  async updateReferral(id, patch) {
    const supabase = await getClient();
    const row: Row = {};
    if (patch.inviteeUserId !== undefined) row.invitee_user_id = patch.inviteeUserId;
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.completedAt !== undefined) row.completed_at = patch.completedAt;
    const { data, error } = await supabase.from('referrals').update(row).eq('id', id).select().single();
    if (error) throw error;
    return toReferral(data);
  },

  async listReferralsByInviter(inviterUserId) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('referrals')
      .select('*')
      .eq('inviter_user_id', inviterUserId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toReferral);
  },

  async countReferrals(status?: ReferralStatus) {
    return count('referrals', status ? (q) => q.eq('status', status) : undefined);
  },

  async addTicket(input) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('lottery_tickets')
      .insert({ user_id: input.userId, source: input.source, ref_user_id: input.refUserId })
      .select()
      .single();
    if (error) throw error;
    return toTicket(data);
  },

  async countTicketsByUser(userId) {
    return count('lottery_tickets', (q) => q.eq('user_id', userId));
  },

  async listTicketsByUser(userId) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from('lottery_tickets')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toTicket);
  },

  async hasTicketFor(userId, source: TicketSource, refUserId) {
    const total = await count('lottery_tickets', (q) => {
      let next = q.eq('user_id', userId).eq('source', source);
      if (refUserId !== undefined) {
        next = refUserId === null ? next.is('ref_user_id', null) : next.eq('ref_user_id', refUserId);
      }
      return next;
    });
    return total > 0;
  },

  async countTickets() {
    return count('lottery_tickets');
  },

  async recordEvent(input: Omit<AnalyticsEventRecord, 'id'>) {
    const supabase = await getClient();
    const { error } = await supabase.from('analytics_events').insert({
      name: input.name,
      session_id: input.sessionId,
      user_id: input.userId,
      country_result: input.countryResult,
      referral_code: input.referralCode,
      referred_by: input.referredBy,
      payload: input.payload,
      timestamp: input.timestamp,
    });
    // Analytics 不應該讓主流程失敗
    if (error) console.error('[analytics] insert failed', error.message);
  },

  async countEvents(name) {
    return count('analytics_events', (q) => q.eq('name', name));
  },

  async countDistinctSessions() {
    return count('sessions');
  },
};
