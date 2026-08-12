'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'line';
type Size = 'md' | 'lg';

const BASE =
  'relative inline-flex items-center justify-center gap-2 font-bold rounded-[var(--radius-pill)] ' +
  'transition-all duration-200 ease-[var(--ease-smooth)] active:scale-[0.985] ' +
  'disabled:opacity-55 disabled:pointer-events-none select-none text-center';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-[var(--accent)] text-white shadow-[var(--shadow-lift)] hover:brightness-[1.06] hover:-translate-y-[1px]',
  secondary:
    'bg-paper text-ink border border-hairline hover:bg-cream-deep/70 shadow-[var(--shadow-soft)]',
  ghost: 'bg-transparent text-ink-soft hover:text-ink hover:bg-cream-deep/60',
  // LINE 綠只用於 LINE CTA
  line: 'bg-line text-white shadow-[0_10px_28px_-12px_rgb(6_199_85/0.75)] hover:bg-line-deep hover:-translate-y-[1px]',
};

const SIZES: Record<Size, string> = {
  md: 'text-[15px] px-5 min-h-[46px]',
  lg: 'text-[17px] px-6 min-h-[56px]',
};

interface CommonProps {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}

interface ButtonProps extends CommonProps {
  type?: 'button' | 'submit';
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth,
  className,
  children,
  type = 'button',
  onClick,
  disabled,
  loading,
}: ButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && 'w-full', className)}
    >
      {loading && (
        <span
          aria-hidden
          className="anim-spin size-[16px] rounded-full border-2 border-white/35 border-t-white"
        />
      )}
      {children}
    </button>
  );
}

interface ButtonLinkProps extends CommonProps {
  href: string;
  onClick?: () => void;
  prefetch?: boolean;
  external?: boolean;
}

export function ButtonLink({
  href,
  variant = 'primary',
  size = 'md',
  fullWidth,
  className,
  children,
  onClick,
  prefetch,
  external,
}: ButtonLinkProps) {
  const classes = cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && 'w-full', className);

  if (external) {
    return (
      <a href={href} onClick={onClick} className={classes} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }

  return (
    <Link href={href} onClick={onClick} prefetch={prefetch} className={classes}>
      {children}
    </Link>
  );
}
