import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import { CountryRecommendation } from '@/components/CountryRecommendation';
import { LineCTA } from '@/components/LineCTA';
import { PageViewTracker } from '@/components/PageViewTracker';
import { ResultHero } from '@/components/ResultHero';
import { ShareButton } from '@/components/ShareButton';
import { ShareResultCard } from '@/components/ShareResultCard';
import { SiteFooter } from '@/components/SiteFooter';
import { TravelDNA } from '@/components/TravelDNA';
import { EmptyState } from '@/components/ui/States';
import { absoluteUrl } from '@/lib/config/env';
import { getAppState } from '@/lib/server/appState';
import { buildShareText } from '@/lib/services/resultService';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '我的旅行人格結果',
  // 個人化頁面不需要被索引
  robots: { index: false, follow: true },
};

export default async function ResultPage() {
  const state = await getAppState();

  if (!state.result) {
    return (
      <main className="min-h-dvh">
        <div className="shell pt-24">
          <EmptyState
            title="還沒有測驗結果"
            description="花 60 秒完成 10 題，就能看到你的旅行人格與命定國家。"
            actionLabel="開始測驗"
            actionHref="/quiz"
          />
        </div>
        <SiteFooter />
      </main>
    );
  }

  const { result } = state;
  const country = result.country;

  const accentStyle = {
    '--accent': country.accent,
    '--accent-deep': country.accentDeep,
    '--accent-soft': country.accentSoft,
  } as CSSProperties;

  // 已經有 Referral Code 就帶上，讓每一次分享都能算進推薦
  const shareUrl = state.referral?.url ?? absoluteUrl('/');
  const imageUrl = absoluteUrl(
    `/api/og?c=${country.code}&m=${result.matchPercentage}`,
  );
  const storyImageUrl = absoluteUrl(
    `/api/og?c=${country.code}&m=${result.matchPercentage}&size=story`,
  );

  const shareText = buildShareText({
    country,
    personalityType: result.personalityType,
    url: shareUrl,
  });

  return (
    <main className="min-h-dvh" style={accentStyle}>
      <PageViewTracker event="result_view" countryResult={country.code} />

      <ResultHero country={country} matchPercentage={result.matchPercentage} />

      <TravelDNA
        radar={result.radar}
        metrics={result.travelDna}
        accent={country.accent}
        accentSoft={country.accentSoft}
      />

      <CountryRecommendation
        country={country}
        secondary={result.secondaryCountry}
        secondaryMatchPercentage={result.secondaryMatchPercentage}
      />

      {/* 活動從結果頁中段才出現：先給人格結果，再談抽獎 */}
      <section className="mt-14">
        <div className="shell space-y-4">
          <LineCTA
            liffId={state.line.liffId}
            addFriendUrl={state.line.addFriendUrl}
            isLoggedIn={Boolean(state.user)}
            isFriend={Boolean(state.user?.lineFriend)}
            ticketCount={state.lottery?.ticketCount ?? 0}
            countryResult={country.code}
            variant="result"
          />
        </div>
      </section>

      <section className="mt-12">
        <div className="shell space-y-4">
          <h2 className="text-[13px] font-bold tracking-[0.14em] text-muted">SHARE</h2>
          <ShareResultCard
            imageUrl={imageUrl}
            storyImageUrl={storyImageUrl}
            countryName={country.name}
            personalityType={result.personalityType}
          />
          <ShareButton
            liffId={state.line.liffId}
            url={shareUrl}
            text={shareText}
            imageUrl={imageUrl}
            flag={country.flag}
            countryName={country.name}
            personalityType={result.personalityType}
            matchPercentage={result.matchPercentage}
            accent={country.accent}
            label="分享我的旅行人格"
            variant="secondary"
          />
          <p className="text-center text-[12px] text-muted">
            想重新測一次？
            <a href="/quiz" className="ml-1 font-bold text-ink-soft underline underline-offset-2">
              再測一遍
            </a>
          </p>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
