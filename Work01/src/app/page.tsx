import type { Metadata } from 'next';
import { BackgroundArt } from '@/components/BackgroundArt';
import { LandingHero } from '@/components/LandingHero';
import { PageViewTracker } from '@/components/PageViewTracker';
import { PersonalityPreview } from '@/components/PersonalityPreview';
import { ReferralCapture } from '@/components/ReferralCapture';
import { SiteFooter } from '@/components/SiteFooter';
import { ButtonLink } from '@/components/ui/Button';
import { serverEnv } from '@/lib/config/env';
import { repo } from '@/lib/db';
import { getInviterPublicProfile } from '@/lib/services/referralService';
import { getCountry } from '@/lib/countries/profiles';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

const STEPS = [
  { title: '回答 10 個問題', body: '沒有對錯，選最接近你的反應就好。' },
  { title: '看見你的旅行人格', body: '六個維度組成你的 Travel DNA。' },
  { title: '拿到命定國家', body: '第一名與第二名，附上契合度。' },
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  const completed = await repo().countQuizSessions();
  const completedQuizzes = serverEnv.socialProofBase + completed;

  const inviter = ref ? await getInviterPublicProfile(ref) : null;
  const inviterCountry = getCountry(inviter?.countryCode);
  const invitedByLabel = inviter
    ? `${inviter.displayName ?? '你的朋友'} 測出的是 ${inviterCountry?.flag ?? ''} ${inviterCountry?.name ?? ''}`
    : null;

  return (
    <main className="relative min-h-dvh overflow-hidden">
      <BackgroundArt />
      <PageViewTracker event="landing_view" />
      {ref && <ReferralCapture code={ref} />}

      <LandingHero completedQuizzes={completedQuizzes} invitedByLabel={invitedByLabel} />

      <PersonalityPreview />

      <section className="mt-16">
        <div className="shell">
          <h2 className="text-[13px] font-bold tracking-[0.14em] text-muted">HOW IT WORKS</h2>
          <ol className="mt-4 space-y-3" data-stagger>
            {STEPS.map((step, index) => (
              <li key={step.title} className="card flex items-start gap-4 p-4">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-cream-deep text-[13px] font-bold text-ink-soft">
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-[15px] font-bold">{step.title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mt-14">
        <div className="shell">
          <div className="rounded-[var(--radius-card)] border border-hairline bg-paper/70 p-5">
            <p className="text-[13.5px] leading-relaxed text-ink-soft">
              完成測驗後，你可以選擇加入 LINE 官方帳號，
              <br />
              領取旅行基金抽獎資格。
            </p>
            <p className="mt-2 text-[12.5px] text-muted">
              先測驗，抽獎的事情等看到結果再說。詳細規則請見
              <a href="/rules" className="mx-1 font-bold text-brand-deep underline underline-offset-2">
                活動辦法
              </a>
              。
            </p>
          </div>

          <div className="mt-8">
            <ButtonLink href="/quiz" size="lg" fullWidth>
              開始測驗
            </ButtonLink>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
