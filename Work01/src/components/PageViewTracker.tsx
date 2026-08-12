'use client';

import { useEffect, useRef } from 'react';
import { trackEvent } from '@/lib/client/analytics';
import type { AnalyticsEventName } from '@/lib/services/analyticsService';

/** 進頁面時送出一次事件（React Strict Mode 下也只會送一次）。 */
export function PageViewTracker({
  event,
  countryResult,
  payload,
}: {
  event: AnalyticsEventName;
  countryResult?: string | null;
  payload?: Record<string, unknown>;
}) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    trackEvent(event, { countryResult, payload });
  }, [event, countryResult, payload]);

  return null;
}
