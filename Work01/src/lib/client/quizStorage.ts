'use client';

import type { QuizAnswers } from '../quiz/scoring';
import type { ResultView } from '../services/resultService';

const ANSWERS_KEY = 'tpq.answers.v1';
const RESULT_KEY = 'tpq.result.v1';

interface StoredProgress {
  answers: QuizAnswers;
  lastQuestionId: number;
  updatedAt: number;
}

function read<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 無痕模式可能寫入失敗，忽略即可 */
  }
}

/**
 * 作答進度只是「重新整理後可以接續」的體驗優化，
 * 不作為任何資格判斷依據（資格一律由 Server 的 quiz_sessions 決定）。
 */
export function saveProgress(answers: QuizAnswers, lastQuestionId: number): void {
  write(ANSWERS_KEY, { answers, lastQuestionId, updatedAt: Date.now() } satisfies StoredProgress);
}

export function loadProgress(): StoredProgress | null {
  const stored = read<StoredProgress>(ANSWERS_KEY);
  if (!stored || typeof stored.answers !== 'object') return null;
  // 超過 24 小時的進度就不再詢問是否恢復
  if (Date.now() - (stored.updatedAt ?? 0) > 24 * 60 * 60 * 1000) return null;
  return stored;
}

export function clearProgress(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ANSWERS_KEY);
  } catch {
    /* 忽略 */
  }
}

/** 快取結果，讓結果頁在 Server 回應前就能先畫出畫面。 */
export function cacheResult(result: ResultView): void {
  write(RESULT_KEY, result);
}

export function loadCachedResult(): ResultView | null {
  return read<ResultView>(RESULT_KEY);
}
