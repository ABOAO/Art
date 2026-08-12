import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import { BackgroundArt } from '@/components/BackgroundArt';
import { ReferralDashboard } from '@/components/ReferralDashboard';
import { SiteFooter } from '@/components/SiteFooter';
import { StatusNotice } from '@/components/StatusNotice';
import { absoluteUrl } from '@/lib/config/env';
import { getAppState } from '@/lib/server/appState';
import { buildShareText } from '@/lib/services/resultService';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '我的抽獎機會',
  robots: { index: false, follow: true },
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const state = await getAppState();
  const country = state.result?.country;

  const accentStyle = {
    '--accent': country?.accent ?? 'var(--color-brand)',
    '--accent-deep': country?.accentDeep ?? 'var(--color-brand-deep)',
    '--accent-soft': country?.accentSoft ?? 'var(--color-brand-soft)',
  } as CSSProperties;

  const shareUrl = state.referral?.url ?? absoluteUrl('/');
  const imageUrl = absoluteUrl(
    `/api/og?c=${country?.code ?? 'JP'}&m=${state.result?.matchPercentage ?? 0}`,
  );
  const shareText = country
    ? buildShareText({
        country,
        personalityType: state.result?.personalityType ?? '',
        url: shareUrl,
      })
    : `60 秒測出你的命定旅行國家👇\n${shareUrl}`;

  return (
    <main className="relative min-h-dvh overflow-hidden" style={accentStyle}>
      <BackgroundArt tone="accent" />
      <StatusNotice status={status} />

      <div className="shell pt-14">
        <header className="mb-6">
          <p className="text-[13px] font-bold tracking-[0.14em] text-muted">MY TICKETS</p>
          <h1 className="mt-2 text-[26px] font-bold leading-snug tracking-[-0.02em]">
            {state.user?.displayName ? `${state.user.displayName}，` : ''}
            邀請朋友可以增加抽獎次數
          </h1>
        </header>

        <ReferralDashboard
          initialState={state}
          shareText={shareText}
          imageUrl={imageUrl}
          celebrate={status === 'joined'}
        />
      </div>

      <SiteFooter />
    </main>
  );
}
