'use client';

import { cn } from '@/lib/utils/cn';
import type { QuizOption } from '@/lib/quiz/questions';

interface Props {
  option: QuizOption;
  index: number;
  selected: boolean;
  /** 已經選了別的答案，其餘選項淡出 */
  dimmed: boolean;
  disabled: boolean;
  onSelect: () => void;
}

/** 大型答案 Card（不使用 Radio Button），點擊後有選取動畫。 */
export function QuizCard({ option, index, selected, dimmed, disabled, onSelect }: Props) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        'group relative w-full overflow-hidden rounded-[18px] border bg-paper p-4 text-left',
        'transition-all duration-[240ms] ease-[var(--ease-smooth)] will-change-transform',
        'active:scale-[0.985]',
        selected
          ? 'border-[var(--accent)] shadow-[var(--shadow-lift)]'
          : 'border-hairline shadow-[var(--shadow-soft)] hover:-translate-y-[2px]',
        dimmed && 'opacity-45',
      )}
      style={{ animationDelay: `${0.05 + index * 0.055}s` }}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-0 transition-opacity duration-300',
          selected ? 'opacity-100' : 'opacity-0',
        )}
        style={{ background: 'var(--accent-soft)' }}
      />

      <span className="relative flex items-start gap-3.5">
        <span
          className={cn(
            'mt-[1px] flex size-7 shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold transition-all duration-200',
            selected
              ? 'bg-[var(--accent)] text-white'
              : 'bg-cream-deep text-ink-soft group-hover:bg-cream-deep',
          )}
        >
          {selected ? (
            <svg viewBox="0 0 24 24" className="anim-pop size-[15px]" fill="none" aria-hidden>
              <path
                d="M5 13l4 4L19 7"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            option.id
          )}
        </span>

        <span className="flex-1 text-[15.5px] font-medium leading-[1.55] tracking-[0.005em] text-ink">
          {option.text}
        </span>
      </span>
    </button>
  );
}
