'use client';

import { ButtonLink } from '@/components/ui/Button';
import Image from 'next/image';
import { trackEvent } from '@/lib/client/analytics';
import { formatNumber } from '@/lib/utils/cn';

const INFO_CHIPS = ['約 60 秒完成', '不需要登入', '免費測驗'];

interface Props {
  completedQuizzes: number;
  /** 由 Referral 進站時顯示的一行提示（不強調抽獎） */
  invitedByLabel?: string | null;
}

export function LandingHero({ completedQuizzes, invitedByLabel }: Props) {
  return (
    <section className="relative pt-6 pb-4">
      <div className="shell" data-stagger>
        <Image src="/art/coastal-railway.webp" width={1200} height={600}
          sizes="(min-width: 768px) 600px, (min-width: 480px) 440px, calc(100vw - 40px)" priority
          className="mb-6 h-auto w-full rounded-[var(--radius-card)]"
          alt="一列紅色列車沿著山海之間的鐵道駛出隧道。" />
        {invitedByLabel && (
          <p className="mb-5 inline-flex items-center gap-2 rounded-[var(--radius-pill)] bg-brand-soft px-3.5 py-1.5 text-[12.5px] font-bold text-brand-deep">
            {invitedByLabel}
          </p>
        )}

        <h1 className="text-[clamp(30px,8.6vw,40px)] font-bold leading-[1.22] tracking-[-0.02em] text-balance">
          如果明天可以消失 7 天，
          <br />
          你的個性最適合去
          <span className="relative whitespace-nowrap">
            <span className="relative z-10">哪個國家</span>
            <span
              aria-hidden
              className="absolute inset-x-0 bottom-[3px] z-0 h-[10px] rounded-full bg-brand/25"
            />
          </span>
          ？
        </h1>

        <p className="mt-5 text-[16px] leading-relaxed text-ink-soft">
          10 個問題，測出你的旅行人格與命定旅行目的地。
        </p>

        <ul className="mt-6 flex flex-wrap gap-2">
          {INFO_CHIPS.map((chip) => (
            <li
              key={chip}
              className="rounded-[var(--radius-pill)] border border-hairline bg-paper/80 px-3 py-1.5 text-[12.5px] font-medium text-ink-soft"
            >
              {chip}
            </li>
          ))}
        </ul>

        <div className="mt-8">
          {/* quiz_start 統一在 /quiz 進頁時送出，避免同一位使用者被計算兩次 */}
          <ButtonLink
            href="/quiz"
            size="lg"
            fullWidth
            onClick={() => trackEvent('landing_view', { payload: { action: 'cta_click', from: 'hero' } })}
          >
            開始測出我的旅行人格
          </ButtonLink>

          <p className="mt-4 text-center text-[13px] text-muted">
            已有 <span className="font-bold text-ink-soft">{formatNumber(completedQuizzes)}</span>{' '}
            人完成旅行人格測驗
          </p>
        </div>
      </div>
    </section>
  );
}
