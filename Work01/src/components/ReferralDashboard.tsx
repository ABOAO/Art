'use client';

import { useCallback, useEffect, useState } from 'react';
import { LotteryCard } from '@/components/LotteryCard';
import { ReferralProgress } from '@/components/ReferralProgress';
import { CopyLinkButton, ShareButton } from '@/components/ShareButton';
import { EmptyState } from '@/components/ui/States';
import { apiFetch } from '@/lib/client/api';
import { trackEvent } from '@/lib/client/analytics';
import type { AppState } from '@/lib/server/appState';

interface Props {
  initialState: AppState;
  shareText: string;
  imageUrl: string;
  celebrate?: boolean;
}

/**
 * Referral Dashboard。
 * 數字全部來自 Server（/api/me），回到分頁時重新拉一次，
 * 讓剛完成的邀請可以馬上反映在抽獎次數上。
 */
export function ReferralDashboard({ initialState, shareText, imageUrl, celebrate }: Props) {
  const [state, setState] = useState(initialState);

  const refresh = useCallback(async () => {
    try {
      const next = await apiFetch<AppState>('/api/me');
      setState(next);
    } catch {
      /* 靜默失敗：畫面維持上一次的正確數字 */
    }
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    trackEvent('dashboard_view');
  }, []);

  const lottery = state.lottery;
  const referral = state.referral;
  const country = state.result?.country;

  if (!lottery || !referral) {
    return (
      <EmptyState
        title="還沒有抽獎資格"
        description="完成測驗並加入 LINE 官方帳號，就能取得第一次抽獎機會。"
        actionLabel="查看我的結果"
        actionHref="/result"
        icon="🎟"
      />
    );
  }

  return (
    <div className="space-y-4">
      <LotteryCard
        ticketCount={lottery.ticketCount}
        completedInvites={referral.completedInvites}
        celebrate={celebrate}
      />

      <ReferralProgress
        completedInvites={referral.completedInvites}
        milestone={lottery.milestone}
        toNextMilestone={lottery.toNextMilestone}
      />

      <div className="space-y-2.5">
        <ShareButton
          liffId={state.line.liffId}
          url={referral.url}
          text={shareText}
          imageUrl={imageUrl}
          flag={country?.flag ?? '✈️'}
          countryName={country?.name ?? '旅行人格測驗'}
          personalityType={state.result?.personalityType ?? ''}
          matchPercentage={state.result?.matchPercentage ?? 0}
          accent={country?.accent ?? '#0E9F9A'}
          label="分享給朋友"
        />
        <CopyLinkButton url={referral.url} />
      </div>

      <div className="card p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-[13px] font-bold tracking-[0.1em] text-muted">我的專屬連結</p>
          <p className="text-[13px] font-bold tabular-nums" style={{ color: 'var(--accent-deep)' }}>
            {referral.code}
          </p>
        </div>
        <p className="mt-3 break-all rounded-[14px] bg-cream-deep/70 px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-soft">
          {referral.url}
        </p>

        <ul className="mt-4 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
          <li>· 朋友完成測驗並加入 LINE 官方帳號後，才會計入成功邀請</li>
          <li>· 同一位朋友只會計算一次</li>
          <li>· 邀請數與抽獎次數由系統於後台計算</li>
        </ul>
      </div>

      {referral.pendingInvites > 0 && (
        <div className="rounded-[var(--radius-card)] border border-dashed border-hairline p-4">
          <p className="text-[13px] leading-relaxed text-ink-soft">
            有 <span className="font-bold">{referral.pendingInvites}</span> 位朋友已經完成測驗，
            但還沒加入官方帳號。等他們加入之後，你的抽獎次數就會增加。
          </p>
        </div>
      )}
    </div>
  );
}
