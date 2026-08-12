'use client';

import type { ReactNode } from 'react';
import { Button, ButtonLink } from './Button';

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`anim-spin inline-block size-5 rounded-full border-2 border-ink/15 border-t-[var(--accent)] ${className}`}
    />
  );
}

/** Loading State：骨架屏，避免版面跳動。 */
export function LoadingBlock({ label = '載入中…' }: { label?: string }) {
  return (
    <div className="anim-fade-in flex flex-col items-center gap-4 py-16">
      <Spinner />
      <p className="text-[14px] text-muted">{label}</p>
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="card overflow-hidden p-5">
      <div className="skeleton h-4 w-24 rounded-full" />
      <div className="skeleton mt-4 h-9 w-2/3 rounded-lg" />
      <div className="skeleton mt-3 h-4 w-full rounded-full" />
      <div className="skeleton mt-2 h-4 w-4/5 rounded-full" />
    </div>
  );
}

interface StateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

/** Error State */
export function ErrorState({ title, description, actionLabel, actionHref, onAction }: StateProps) {
  return (
    <div className="anim-fade-up card mx-auto max-w-[420px] p-7 text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-[#FBEDEA] text-[22px]">
        ⚠️
      </div>
      <h2 className="text-[19px] font-bold tracking-tight">{title}</h2>
      {description && <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{description}</p>}
      {actionLabel && (
        <div className="mt-6">
          {actionHref ? (
            <ButtonLink href={actionHref} fullWidth>
              {actionLabel}
            </ButtonLink>
          ) : (
            <Button onClick={onAction} fullWidth>
              {actionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Empty State */
export function EmptyState({ title, description, icon, actionLabel, actionHref, onAction }: StateProps) {
  return (
    <div className="anim-fade-up rounded-[var(--radius-card)] border border-dashed border-hairline bg-paper/60 p-8 text-center">
      <div className="mx-auto mb-3 text-[26px]">{icon ?? '🧭'}</div>
      <h3 className="text-[16px] font-bold">{title}</h3>
      {description && <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{description}</p>}
      {actionLabel && (
        <div className="mt-5">
          {actionHref ? (
            <ButtonLink href={actionHref} variant="secondary">
              {actionLabel}
            </ButtonLink>
          ) : (
            <Button onClick={onAction} variant="secondary">
              {actionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
