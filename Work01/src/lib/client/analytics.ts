'use client';

import type { AnalyticsEventName } from '../services/analyticsService';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

interface TrackOptions {
  countryResult?: string | null;
  payload?: Record<string, unknown>;
}

/**
 * 前端事件追蹤。同時送往：
 * 1. 自家 /api/analytics（sessionId / userId / referredBy 由 Server 補齊）
 * 2. GA4（若已設定 NEXT_PUBLIC_GA4_ID）
 * 3. Meta Pixel（若已設定 NEXT_PUBLIC_META_PIXEL_ID）
 *
 * 一律不 throw，避免追蹤失敗擋住使用者操作。
 */
export function trackEvent(name: AnalyticsEventName, options: TrackOptions = {}): void {
  const body = JSON.stringify({
    name,
    countryResult: options.countryResult ?? null,
    payload: options.payload ?? null,
    timestamp: new Date().toISOString(),
  });

  try {
    // 頁面可能正在跳轉，優先用 sendBeacon 保證送出
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/analytics', blob);
      if (!sent) void fireFetch(body);
    } else {
      void fireFetch(body);
    }
  } catch {
    /* 忽略 */
  }

  try {
    window.gtag?.('event', name, {
      country_result: options.countryResult ?? undefined,
      ...options.payload,
    });
  } catch {
    /* 忽略 */
  }

  try {
    // Meta Pixel 標準事件對應；其餘走 trackCustom
    if (name === 'line_join_success') window.fbq?.('track', 'CompleteRegistration');
    else if (name === 'quiz_start') window.fbq?.('trackCustom', 'QuizStart', options.payload);
    else if (name === 'quiz_complete') window.fbq?.('trackCustom', 'QuizComplete', options.payload);
    else window.fbq?.('trackCustom', name, options.payload);
  } catch {
    /* 忽略 */
  }
}

async function fireFetch(body: string): Promise<void> {
  try {
    await fetch('/api/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    });
  } catch {
    /* 忽略 */
  }
}
