'use client';

import { useEffect, useRef } from 'react';
import { postJson } from '@/lib/client/api';

/**
 * 記錄 Referral 造訪。
 *
 * 實際歸因是由 middleware 寫進 httpOnly cookie（且只記第一次），
 * 這裡只是補上事件記錄，並在 localStorage 留一份備援提示，
 * 因此就算使用者清掉 localStorage 也不會影響推薦計算。
 */
export function ReferralCapture({ code }: { code: string }) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current || !code) return;
    sent.current = true;

    try {
      if (!window.localStorage.getItem('tpq.ref')) {
        window.localStorage.setItem('tpq.ref', code.toUpperCase());
      }
    } catch {
      /* 無痕模式忽略 */
    }

    void postJson('/api/referral/visit', { code }).catch(() => {
      /* 追蹤失敗不影響體驗 */
    });
  }, [code]);

  return null;
}
