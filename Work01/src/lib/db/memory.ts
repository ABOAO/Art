import { randomUUID } from 'node:crypto';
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

interface Store {
  sessions: Map<string, SessionRecord>;
  users: Map<string, UserRecord>;
  quizSessions: Map<string, QuizSessionRecord>;
  referrals: Map<string, ReferralRecord>;
  tickets: Map<string, LotteryTicketRecord>;
  events: AnalyticsEventRecord[];
}

/**
 * 開發 / Demo 用的記憶體資料庫。
 * 掛在 globalThis 上，讓 Next.js dev 熱更新不會清空資料。
 * 注意：Serverless 環境每個 instance 各自獨立，正式上線請改用 DB_DRIVER=supabase。
 */
const globalStore = globalThis as unknown as { __tpqStore?: Store };

function store(): Store {
  if (!globalStore.__tpqStore) {
    globalStore.__tpqStore = {
      sessions: new Map(),
      users: new Map(),
      quizSessions: new Map(),
      referrals: new Map(),
      tickets: new Map(),
      events: [],
    };
  }
  return globalStore.__tpqStore;
}

function now(): string {
  return new Date().toISOString();
}

export const memoryRepository: Repository = {
  async getSession(id) {
    return store().sessions.get(id) ?? null;
  },

  async upsertSession({ id, userId, referredBy }) {
    const db = store();
    const existing = db.sessions.get(id);
    const record: SessionRecord = existing
      ? {
          ...existing,
          userId: userId !== undefined ? userId : existing.userId,
          // Referral 只記第一次有效來源
          referredBy: existing.referredBy ?? referredBy ?? null,
        }
      : {
          id,
          userId: userId ?? null,
          referredBy: referredBy ?? null,
          createdAt: now(),
        };
    db.sessions.set(id, record);
    return record;
  },

  async getUserById(id) {
    return store().users.get(id) ?? null;
  },

  async getUserByLineUserId(lineUserId) {
    for (const user of store().users.values()) {
      if (user.lineUserId === lineUserId) return user;
    }
    return null;
  },

  async getUserByReferralCode(code) {
    const normalized = code.toUpperCase();
    for (const user of store().users.values()) {
      if (user.referralCode === normalized) return user;
    }
    return null;
  },

  async createUser(input) {
    const db = store();
    const timestamp = now();
    const user: UserRecord = {
      id: input.id ?? randomUUID(),
      lineUserId: input.lineUserId ?? null,
      displayName: input.displayName ?? null,
      pictureUrl: input.pictureUrl ?? null,
      personalityType: input.personalityType ?? null,
      countryCode: input.countryCode ?? null,
      personalityVector: input.personalityVector ?? null,
      quizResult: input.quizResult ?? null,
      referralCode: input.referralCode.toUpperCase(),
      referredBy: input.referredBy ?? null,
      lineFriend: input.lineFriend ?? false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    db.users.set(user.id, user);
    return user;
  },

  async updateUser(id, patch) {
    const db = store();
    const existing = db.users.get(id);
    if (!existing) throw new Error(`user not found: ${id}`);
    const updated: UserRecord = { ...existing, ...patch, id: existing.id, updatedAt: now() };
    db.users.set(id, updated);
    return updated;
  },

  async listUsers(limit = 100) {
    return [...store().users.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async countUsers() {
    return store().users.size;
  },

  async createQuizSession(input) {
    const db = store();
    const record: QuizSessionRecord = { ...input, id: randomUUID(), createdAt: now() };
    db.quizSessions.set(record.id, record);
    return record;
  },

  async getQuizSessionById(id) {
    return store().quizSessions.get(id) ?? null;
  },

  async getLatestQuizSessionBySessionId(sessionId) {
    return (
      [...store().quizSessions.values()]
        .filter((q) => q.sessionId === sessionId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null
    );
  },

  async getLatestQuizSessionByUserId(userId) {
    return (
      [...store().quizSessions.values()]
        .filter((q) => q.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null
    );
  },

  async attachQuizSessionsToUser(sessionId, userId) {
    const db = store();
    for (const [id, record] of db.quizSessions) {
      if (record.sessionId === sessionId && !record.userId) {
        db.quizSessions.set(id, { ...record, userId });
      }
    }
  },

  async countQuizSessions() {
    return store().quizSessions.size;
  },

  async createReferral(input) {
    const db = store();
    const record: ReferralRecord = { ...input, id: randomUUID(), createdAt: now() };
    db.referrals.set(record.id, record);
    return record;
  },

  async getReferralByInviteeUserId(inviteeUserId) {
    for (const referral of store().referrals.values()) {
      if (referral.inviteeUserId === inviteeUserId) return referral;
    }
    return null;
  },

  async updateReferral(id, patch) {
    const db = store();
    const existing = db.referrals.get(id);
    if (!existing) throw new Error(`referral not found: ${id}`);
    const updated: ReferralRecord = { ...existing, ...patch, id: existing.id };
    db.referrals.set(id, updated);
    return updated;
  },

  async listReferralsByInviter(inviterUserId) {
    return [...store().referrals.values()]
      .filter((r) => r.inviterUserId === inviterUserId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async countReferrals(status?: ReferralStatus) {
    const all = [...store().referrals.values()];
    return status ? all.filter((r) => r.status === status).length : all.length;
  },

  async addTicket(input) {
    const db = store();
    const record: LotteryTicketRecord = { ...input, id: randomUUID(), createdAt: now() };
    db.tickets.set(record.id, record);
    return record;
  },

  async countTicketsByUser(userId) {
    return [...store().tickets.values()].filter((t) => t.userId === userId).length;
  },

  async listTicketsByUser(userId) {
    return [...store().tickets.values()]
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async hasTicketFor(userId, source: TicketSource, refUserId) {
    return [...store().tickets.values()].some(
      (t) =>
        t.userId === userId &&
        t.source === source &&
        (refUserId === undefined || (t.refUserId ?? null) === (refUserId ?? null)),
    );
  },

  async countTickets() {
    return store().tickets.size;
  },

  async recordEvent(input) {
    store().events.push({ ...input, id: randomUUID() });
  },

  async countEvents(name) {
    return store().events.filter((e) => e.name === name).length;
  },

  async countDistinctSessions() {
    // 每位訪客在 middleware 就會拿到一個 session，因此 sessions 數 = 造訪人數
    return store().sessions.size;
  },
};
