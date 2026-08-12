import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import { BackgroundArt } from '@/components/BackgroundArt';
import { PageViewTracker } from '@/components/PageViewTracker';
import { PersonalityPreview } from '@/components/PersonalityPreview';
import { ReferralCapture } from '@/components/ReferralCapture';
import { SiteFooter } from '@/components/SiteFooter';
import { ButtonLink } from '@/components/ui/Button';
import { getCountry } from '@/lib/countries/profiles';
import { absoluteUrl, serverEnv } from '@/lib/config/env';
import { repo } from '@/lib/db';
import { getInviterPublicProfile } from '@/lib/services/referralService';
import { formatNumber } from '@/lib/utils/cn';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const inviter = await getInviterPublicProfile(code);
  const country = getCountry(inviter?.countryCode);

  const title = country
    ? `${inviter?.displayName ?? '你的朋友'} 測出最適合的旅行國家是 ${country.flag} ${country.name}`
    : '60 秒找到你的命定旅行國家';

  const description = '10 個問題，測出你的旅行人格與命定旅行目的地。約 60 秒完成，不需要登入。';

  const ogUrl = new URL(absoluteUrl('/api/og'));
  ogUrl.searchParams.set('mode', 'referral');
  if (country) ogUrl.searchParams.set('c', country.code);
  if (inviter?.displayName) ogUrl.searchParams.set('name', inviter.displayName);

  return {
    title,
    description,
    alternates: { canonical: `/r/${code.toUpperCase()}` },
    openGraph: {
      title,
      description,
      url: absoluteUrl(`/r/${code.toUpperCase()}`),
      images: [{ url: ogUrl.toString(), width: 1200, height: 630, alt: title }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [ogUrl.toString()] },
    robots: { index: false, follow: true },
  };
}

/**
 * 好友 Referral Landing。
 * 刻意不強調抽獎，先讓訪客看到「朋友的旅行人格結果」，再引導他測自己的。
 */
export default async function ReferralLandingPage({ params }: PageProps) {
  const { code } = await params;
  const inviter = await getInviterPublicProfile(code);
  const country = getCountry(inviter?.countryCode);

  const completed = await repo().countQuizSessions();
  const completedQuizzes = serverEnv.socialProofBase + completed;

  const accentStyle = {
    '--accent': country?.accent ?? 'var(--color-brand)',
    '--accent-deep': country?.accentDeep ?? 'var(--color-brand-deep)',
    '--accent-soft': country?.accentSoft ?? 'var(--color-brand-soft)',
  } as CSSProperties;

  return (
    <main className="relative min-h-dvh overflow-hidden" style={accentStyle}>
      <BackgroundArt tone="accent" />
      <PageViewTracker event="referral_visit" payload={{ code: code.toUpperCase() }} />
      <ReferralCapture code={code} />

      <section className="pt-14">
        <div className="shell" data-stagger>
          {country ? (
            <>
              <p className="text-[14px] leading-relaxed text-ink-soft">
                {inviter?.displayName ?? '你的朋友'} 測出最適合他的旅行國家是
              </p>

              <div className="mt-5 flex items-center gap-4">
                <span className="anim-pop text-[58px] leading-none">{country.flag}</span>
                <div>
                  <p className="text-[30px] font-bold leading-tight tracking-[-0.02em]">{country.name}</p>
                  <p className="mt-1 text-[14px] font-bold" style={{ color: country.accent }}>
                    {inviter?.personalityType ?? country.personalityType}
                  </p>
                </div>
              </div>

              <p
                className="mt-6 border-l-[3px] pl-4 text-[15px] font-medium leading-[1.7] text-ink-soft"
                style={{ borderColor: country.accent }}
              >
                {country.hook}
              </p>

              <p className="mt-8 text-[15px] font-bold">那你呢？</p>
            </>
          ) : (
            <p className="text-[14px] leading-relaxed text-ink-soft">
              有人把這個測驗分享給你了。
            </p>
          )}

          <h1 className="mt-3 text-[clamp(28px,7.8vw,36px)] font-bold leading-[1.26] tracking-[-0.02em] text-balance">
            60 秒找到你的
            <br />
            命定旅行國家
          </h1>

          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            10 個問題，測出你的旅行人格與最適合你的國家。
          </p>

          <ul className="mt-6 flex flex-wrap gap-2">
            {['約 60 秒完成', '不需要登入', '免費測驗'].map((chip) => (
              <li
                key={chip}
                className="rounded-[var(--radius-pill)] border border-hairline bg-paper/80 px-3 py-1.5 text-[12.5px] font-medium text-ink-soft"
              >
                {chip}
              </li>
            ))}
          </ul>

          <div className="mt-8">
            <ButtonLink href="/quiz" size="lg" fullWidth>
              開始測驗
            </ButtonLink>
            <p className="mt-4 text-center text-[13px] text-muted">
              已有 <span className="font-bold text-ink-soft">{formatNumber(completedQuizzes)}</span>{' '}
              人完成旅行人格測驗
            </p>
          </div>
        </div>
      </section>

      <PersonalityPreview />

      <SiteFooter />
    </main>
  );
}
