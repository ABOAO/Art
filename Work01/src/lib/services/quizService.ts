import { repo } from '../db';
import type { QuizSessionRecord } from '../db/types';
import { QUIZ_QUESTIONS } from '../quiz/questions';
import { isComplete, scoreQuiz, type QuizAnswers, type QuizResult } from '../quiz/scoring';
import { track } from './analyticsService';

export class InvalidAnswersError extends Error {
  constructor(message = 'invalid_answers') {
    super(message);
    this.name = 'InvalidAnswersError';
  }
}

/** 只接受題庫內存在的題號與選項，其他一律丟掉。 */
export function sanitizeAnswers(raw: unknown): QuizAnswers {
  if (!raw || typeof raw !== 'object') throw new InvalidAnswersError();
  const input = raw as Record<string, unknown>;
  const answers: QuizAnswers = {};

  for (const question of QUIZ_QUESTIONS) {
    const value = input[String(question.id)] ?? input[question.id as unknown as string];
    if (typeof value !== 'string') continue;
    if (question.options.some((option) => option.id === value)) {
      answers[question.id] = value;
    }
  }

  return answers;
}

/**
 * 完成測驗：Server 端重新計分並寫入 quiz_sessions。
 * 結果一律以此為準，前端傳來的分數不採信。
 */
export async function submitQuiz(input: {
  sessionId: string;
  answers: unknown;
  referredBy?: string | null;
  userId?: string | null;
}): Promise<{ quizSession: QuizSessionRecord; result: QuizResult }> {
  const answers = sanitizeAnswers(input.answers);
  if (!isComplete(answers)) throw new InvalidAnswersError('incomplete_answers');

  const result = scoreQuiz(answers);

  const quizSession = await repo().createQuizSession({
    userId: input.userId ?? null,
    sessionId: input.sessionId,
    answers,
    personalityVector: result.personalityVector,
    countryResult: result.countryCode,
    matchPercentage: result.matchPercentage,
    secondaryCountry: result.secondary.code,
    secondaryMatchPercentage: result.secondary.matchPercentage,
    personalityType: result.personalityType,
    referredBy: input.referredBy ?? null,
  });

  if (input.userId) {
    await repo().updateUser(input.userId, {
      quizResult: quizSession.id,
      countryCode: result.countryCode,
      personalityType: result.personalityType,
      personalityVector: result.personalityVector,
    });
  }

  await track({
    name: 'quiz_complete',
    sessionId: input.sessionId,
    userId: input.userId ?? null,
    countryResult: result.countryCode,
    referredBy: input.referredBy ?? null,
    payload: { matchPercentage: result.matchPercentage, quizSessionId: quizSession.id },
  });

  if (input.referredBy) {
    await track({
      name: 'referral_quiz_complete',
      sessionId: input.sessionId,
      countryResult: result.countryCode,
      referredBy: input.referredBy,
    });
  }

  return { quizSession, result };
}

/** 取回這個瀏覽器 session（或使用者）最近一次的測驗結果。 */
export async function getLatestQuiz(input: {
  sessionId: string | null;
  userId?: string | null;
}): Promise<QuizSessionRecord | null> {
  if (input.userId) {
    const byUser = await repo().getLatestQuizSessionByUserId(input.userId);
    if (byUser) return byUser;
  }
  if (!input.sessionId) return null;
  return repo().getLatestQuizSessionBySessionId(input.sessionId);
}
