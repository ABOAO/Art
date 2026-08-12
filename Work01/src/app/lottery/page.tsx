import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BackgroundArt } from '@/components/BackgroundArt';
import { LineCTA } from '@/components/LineCTA';
import { LotteryCard } from '@/components/LotteryCard';
import { SiteFooter } from '@/components/SiteFooter';
import { StatusNotice } from '@/components/StatusNotice';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { getAppState } from '@/lib/server/appState';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '旅行抽獎資格',
  robots: { index: false, follow: true },
};

export default async function LotteryPage({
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

  const ticketCount = state.lottery?.ticketCount ?? 0;
  const hasTicket = ticketCount > 0;

  return (
    <main className="relative min-h-dvh overflow-hidden" style={accentStyle}>
      <BackgroundArt tone="accent" />
      <StatusNotice status={status} />

      <div className="shell pt-14">
        {!state.result && (
          <div className="mb-6">
            <EmptyState
              title="先完成測驗吧"
              description="抽獎資格需要搭配你的測驗結果，60 秒就能完成。"
              actionLabel="開始測驗"
              actionHref="/quiz"
            />
          </div>
        )}

        {hasTicket ? (
          <div className="space-y-5" data-stagger>
            <div>
              <p className="text-[13px] font-bold tracking-[0.14em] text-muted">STEP 3 / 3</p>
              <h1 className="mt-2 text-[26px] font-bold leading-snug tracking-[-0.02em]">
                已取得 {ticketCount} 次抽獎資格
              </h1>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ink-soft">
                接下來可以邀請朋友一起測，看看你們的旅行人格差多少，順便增加抽獎次數。
              </p>
            </div>

            <LotteryCard
              ticketCount={ticketCount}
              completedInvites={state.referral?.completedInvites ?? 0}
              celebrate={status === 'joined'}
            />

            <ButtonLink href="/dashboard" size="lg" fullWidth>
              查看我的抽獎機會與專屬連結
            </ButtonLink>

            <p className="text-center text-[12.5px] text-muted">
              抽獎結果將於活動結束後由 LINE 官方帳號通知，詳見
              <Link href="/rules" className="ml-1 font-bold text-ink-soft underline underline-offset-2">
                活動辦法
              </Link>
            </p>
          </div>
        ) : (
          <div className="space-y-5" data-stagger>
            <div>
              <p className="text-[13px] font-bold tracking-[0.14em] text-muted">STEP 2 / 3</p>
              <h1 className="mt-2 text-[26px] font-bold leading-snug tracking-[-0.02em]">
                想讓下一趟旅行真的成行嗎？
              </h1>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ink-soft">
                加入 LINE 官方帳號，即可取得 1 次旅行抽獎資格。
              </p>
            </div>

            <LineCTA
              liffId={state.line.liffId}
              addFriendUrl={state.line.addFriendUrl}
              isLoggedIn={Boolean(state.user)}
              isFriend={Boolean(state.user?.lineFriend)}
              ticketCount={ticketCount}
              countryResult={country?.code ?? null}
              variant="lottery"
            />

            {state.result && (
              <p className="text-center text-[12.5px] text-muted">
                <Link href="/result" className="font-bold text-ink-soft underline underline-offset-2">
                  回到我的測驗結果
                </Link>
              </p>
            )}
          </div>
        )}
      </div>

      <SiteFooter />
    </main>
  );
}
