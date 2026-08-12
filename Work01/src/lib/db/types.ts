import type { PersonalityVector } from '../quiz/dimensions';
import type { QuizAnswers } from '../quiz/scoring';

export type ReferralStatus = 'pending' | 'completed' | 'invalid';
export type TicketSource = 'line_join' | 'referral' | 'bonus' | 'campaign';

export interface UserRecord {
  id: string;
  lineUserId: string | null;
  displayName: string | null;
  pictureUrl: string | null;
  /** 最終結果的人格名稱，例如「秩序型探索者」 */
  personalityType: string | null;
  countryCode: string | null;
  personalityVector: PersonalityVector | null;
  /** 最近一次 quiz_session 的 id */
  quizResult: string | null;
  referralCode: string;
  referredBy: string | null;
  lineFriend: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuizSessionRecord {
  id: string;
  /** 匿名作答時為 null，LINE Login 之後補上 */
  userId: string | null;
  /** 瀏覽器 session（httpOnly cookie），用來把匿名作答接回使用者 */
  sessionId: string;
  answers: QuizAnswers;
  personalityVector: PersonalityVector;
  countryResult: string;
  matchPercentage: number;
  secondaryCountry: string;
  secondaryMatchPercentage: number;
  personalityType: string;
  referredBy: string | null;
  createdAt: string;
}

export interface ReferralRecord {
  id: string;
  inviterUserId: string;
  inviteeUserId: string | null;
  referralCode: string;
  status: ReferralStatus;
  createdAt: string;
  completedAt: string | null;
}

export interface LotteryTicketRecord {
  id: string;
  userId: string;
  source: TicketSource;
  /** referral 來源時記錄被邀請人，用於稽核與去重 */
  refUserId: string | null;
  createdAt: string;
}

export interface AnalyticsEventRecord {
  id: string;
  name: string;
  sessionId: string | null;
  userId: string | null;
  countryResult: string | null;
  referralCode: string | null;
  referredBy: string | null;
  payload: Record<string, unknown> | null;
  timestamp: string;
}

export interface SessionRecord {
  id: string;
  userId: string | null;
  referredBy: string | null;
  createdAt: string;
}

export interface AdminStats {
  visitors: number;
  quizStarts: number;
  quizCompletes: number;
  completionRate: number;
  lineJoins: number;
  lineConversionRate: number;
  shares: number;
  referralVisitors: number;
  referralCompletes: number;
  avgReferralPerUser: number;
  totalTickets: number;
  totalUsers: number;
}

export interface AdminUserView {
  user: UserRecord;
  ticketCount: number;
  inviteCount: number;
  quizSession: QuizSessionRecord | null;
  referrals: ReferralRecord[];
}

/**
 * 資料存取介面。UI 與 Service 只依賴這個介面，
 * 因此 memory ↔ supabase 可以直接替換，不需要改動任何畫面邏輯。
 */
export interface Repository {
  // sessions
  getSession(id: string): Promise<SessionRecord | null>;
  upsertSession(input: { id: string; userId?: string | null; referredBy?: string | null }): Promise<SessionRecord>;

  // users
  getUserById(id: string): Promise<UserRecord | null>;
  getUserByLineUserId(lineUserId: string): Promise<UserRecord | null>;
  getUserByReferralCode(code: string): Promise<UserRecord | null>;
  createUser(input: Partial<UserRecord> & { referralCode: string }): Promise<UserRecord>;
  updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord>;
  listUsers(limit?: number): Promise<UserRecord[]>;
  countUsers(): Promise<number>;

  // quiz sessions
  createQuizSession(input: Omit<QuizSessionRecord, 'id' | 'createdAt'>): Promise<QuizSessionRecord>;
  getQuizSessionById(id: string): Promise<QuizSessionRecord | null>;
  getLatestQuizSessionBySessionId(sessionId: string): Promise<QuizSessionRecord | null>;
  getLatestQuizSessionByUserId(userId: string): Promise<QuizSessionRecord | null>;
  attachQuizSessionsToUser(sessionId: string, userId: string): Promise<void>;
  countQuizSessions(): Promise<number>;

  // referrals
  createReferral(input: Omit<ReferralRecord, 'id' | 'createdAt'>): Promise<ReferralRecord>;
  getReferralByInviteeUserId(inviteeUserId: string): Promise<ReferralRecord | null>;
  updateReferral(id: string, patch: Partial<ReferralRecord>): Promise<ReferralRecord>;
  listReferralsByInviter(inviterUserId: string): Promise<ReferralRecord[]>;
  countReferrals(status?: ReferralStatus): Promise<number>;

  // lottery
  addTicket(input: Omit<LotteryTicketRecord, 'id' | 'createdAt'>): Promise<LotteryTicketRecord>;
  countTicketsByUser(userId: string): Promise<number>;
  listTicketsByUser(userId: string): Promise<LotteryTicketRecord[]>;
  hasTicketFor(userId: string, source: TicketSource, refUserId?: string | null): Promise<boolean>;
  countTickets(): Promise<number>;

  // analytics
  recordEvent(input: Omit<AnalyticsEventRecord, 'id'>): Promise<void>;
  countEvents(name: string): Promise<number>;
  countDistinctSessions(): Promise<number>;
}
