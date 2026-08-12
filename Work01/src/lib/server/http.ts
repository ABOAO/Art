import { NextResponse } from 'next/server';

export interface ApiError {
  error: string;
  message: string;
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data as Record<string, unknown>, {
    ...init,
    headers: { 'Cache-Control': 'no-store', ...(init?.headers ?? {}) },
  });
}

export function fail(error: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ error, message } satisfies ApiError, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/** 統一的錯誤出口：對外只回安全訊息，細節留在 Server log。 */
export function handleRouteError(scope: string, error: unknown): NextResponse {
  console.error(`[api:${scope}]`, error);
  const message = error instanceof Error ? error.message : 'unknown_error';

  if (message === 'session_missing') {
    return fail('session_missing', '連線資訊已失效，請重新整理頁面。', 400);
  }
  if (message === 'invalid_answers' || message === 'incomplete_answers') {
    return fail(message, '測驗答案不完整，請重新作答。', 422);
  }
  return fail('internal_error', '系統忙碌中，請稍後再試。', 500);
}

export async function readJson<T = unknown>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}
