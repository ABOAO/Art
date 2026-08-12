'use client';

import { useEffect, useState } from 'react';

interface Props {
  completedInvites: number;
  milestone: number;
  toNextMilestone: number;
}

/** 邀請進度：3 / 5。刻意保持克制，不做成遊戲化的關卡地圖。 */
export function ReferralProgress({ completedInvites, milestone, toNextMilestone }: Props) {
  const [mounted, setMounted] = useState(false);
  const current = completedInvites % milestone;
  const shown = completedInvites > 0 && current === 0 ? milestone : current;
  const percent = Math.round((shown / milestone) * 100);

  useEffect(() => {
    const id = window.setTimeout(() => setMounted(true), 100);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="card p-5">
      <div className="flex items-baseline justify-between">
        <p className="text-[13px] font-bold tracking-[0.1em] text-muted">邀請進度</p>
        <p className="text-[14px] font-bold tabular-nums">
          {shown} <span className="text-muted">/ {milestone}</span>
        </p>
      </div>

      <div className="mt-3 h-[10px] w-full overflow-hidden rounded-full bg-cream-deep">
        <div
          className="h-full rounded-full"
          style={{
            width: mounted ? `${percent}%` : '0%',
            background: 'var(--accent)',
            transition: 'width 900ms var(--ease-smooth)',
          }}
        />
      </div>

      <p className="mt-3.5 text-[13.5px] leading-relaxed text-ink-soft">
        再成功邀請 <span className="font-bold text-ink">{toNextMilestone}</span> 位，就可以獲得額外抽獎機會。
      </p>
    </div>
  );
}
