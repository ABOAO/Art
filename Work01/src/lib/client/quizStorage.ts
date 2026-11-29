'use client';

import type { QuizAnswers } from '../quiz/scoring';
import { QUIZ_QUESTIONS } from '../quiz/questions';
import type { ResultView } from '../services/resultService';

const ANSWERS_KEY = 'tpq.answers.v1';
const RESULT_KEY = 'tpq.result.v1';

interface StoredProgress {
  answers: QuizAnswers;
  lastQuestionId: number;
  updatedAt: number;
}

// Keep answers across client-side routes when the browser blocks persistence.
let volatileProgress: StoredProgress | undefined;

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
  const progress = { answers, lastQuestionId, updatedAt: Date.now() };
  try {
    window.localStorage.setItem(ANSWERS_KEY, JSON.stringify(progress));
    volatileProgress = undefined;
  } catch {
    volatileProgress = progress;
  }
}

export function loadProgress(): StoredProgress | null {
  const stored = volatileProgress ?? read<StoredProgress>(ANSWERS_KEY);
  if (!stored?.answers || !Number.isFinite(stored.updatedAt)) return null;
  const age = Date.now() - stored.updatedAt;
  if (age < 0 || age > 24 * 60 * 60 * 1000) return null;
  const answers: QuizAnswers = {};
  for (const question of QUIZ_QUESTIONS) {
    const value = stored.answers[question.id];
    if (question.options.some((option) => option.id === value)) answers[question.id] = value;
  }
  return Object.keys(answers).length ? { ...stored, answers } : null;
}

export function clearProgress(): void {
  volatileProgress = undefined;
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
