'use client';

interface Props {
  current: number;
  total: number;
  onBack?: () => void;
  canGoBack: boolean;
}

export function QuizProgress({ current, total, onBack, canGoBack }: Props) {
  const percent = Math.round((current / total) * 100);

  return (
    <div className="sticky top-0 z-20 bg-cream/88 pt-3 pb-3 backdrop-blur-md">
      <div className="shell">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack}
            aria-label="上一題"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper text-ink-soft transition-all duration-200 active:scale-95 disabled:opacity-35"
          >
            <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" aria-hidden>
              <path
                d="M15 5l-7 7 7 7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <div className="flex-1">
            <div
              className="h-[6px] w-full overflow-hidden rounded-full bg-cream-deep"
              role="progressbar"
              aria-valuenow={current}
              aria-valuemin={1}
              aria-valuemax={total}
              aria-label={`第 ${current} 題，共 ${total} 題`}
            >
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500 ease-[var(--ease-smooth)]"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>

          <p className="w-[52px] shrink-0 text-right text-[13px] font-bold tabular-nums text-ink-soft">
            <span className="text-ink">{current}</span>
            <span className="text-muted"> / {total}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
