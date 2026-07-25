import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'brand' | 'positive' | 'caution' | 'critical';

const TONE: Record<Tone, string> = {
  neutral: 'bg-neutral-soft text-ink-soft border-neutral-line',
  brand: 'bg-brand-soft text-brand border-brand-line',
  positive: 'bg-positive-soft text-positive border-positive-line',
  caution: 'bg-caution-soft text-caution border-caution-line',
  critical: 'bg-critical-soft text-critical border-critical-line',
};

const DOT: Record<Tone, string> = {
  neutral: 'bg-ink-faint',
  brand: 'bg-brand',
  positive: 'bg-positive',
  caution: 'bg-caution',
  critical: 'bg-critical',
};

interface BadgeProps {
  tone?: Tone;
  /** Punto de color a la izquierda. Aporta lectura rápida en tablas densas. */
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', dot = false, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5',
        'text-xs leading-5 font-medium whitespace-nowrap',
        TONE[tone],
        className,
      )}
    >
      {dot ? <span className={cn('size-1.5 rounded-full', DOT[tone])} aria-hidden /> : null}
      {children}
    </span>
  );
}
