'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils/cn';

interface Props {
  ticketCount: number;
  completedInvites: number;
  /** 剛拿到新券時播一次 +1 動畫 */
  celebrate?: boolean;
}

/** Ticket Count 是整個頁面的視覺焦點。 */
export function LotteryCard({ ticketCount, completedInvites, celebrate }: Props) {
  const [bump, setBump] = useState(false);
  const [showPlus, setShowPlus] = useState(false);
  const previous = useRef(ticketCount);

  useEffect(() => {
    const increased = ticketCount > previous.current;
    previous.current = ticketCount;
    if (!increased && !celebrate) return;

    setBump(true);
    setShowPlus(true);
    const bumpTimer = window.setTimeout(() => setBump(false), 520);
    const plusTimer = window.setTimeout(() => setShowPlus(false), 1500);
    return () => {
      window.clearTimeout(bumpTimer);
      window.clearTimeout(plusTimer);
    };
  }, [celebrate, ticketCount]);

  return (
    <div className="relative overflow-hidden rounded-[26px] bg-paper p-7 text-center shadow-[var(--shadow-lift)]">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[130px] opacity-70"
        style={{ background: 'linear-gradient(180deg, var(--accent-soft) 0%, transparent 100%)' }}
      />

      <div className="relative">
        <p className="text-[13px] font-bold tracking-[0.14em] text-ink-soft/80">我的抽獎機會</p>

        <div className="relative mt-4 flex items-center justify-center gap-2">
          <span className="text-[34px] leading-none">🎟</span>
          <span
            className={cn('text-[62px] font-bold leading-none tabular-nums tracking-[-0.03em]', bump && 'anim-bump')}
            style={{ color: 'var(--accent-deep)' }}
          >
            {ticketCount}
          </span>
          <span className="mt-5 text-[17px] font-bold text-ink-soft">次</span>

          {showPlus && (
            <span
              className="anim-float-out absolute -top-2 right-[18%] text-[17px] font-bold"
              style={{ color: 'var(--accent)' }}
            >
              +1 🎟
            </span>
          )}
        </div>

        <p className="mt-4 text-[14px] text-ink-soft">
          目前成功邀請 <span className="font-bold text-ink">{completedInvites}</span> 位朋友
        </p>
      </div>
    </div>
  );
}
