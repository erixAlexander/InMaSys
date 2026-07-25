import type { ReactNode } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-4 animate-spin text-ink-faint', className)} aria-hidden />;
}

export function LoadingBlock({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-14 text-sm text-ink-muted">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('relative overflow-hidden rounded-sm bg-subtle', className)}
      aria-hidden
    >
      <div className="absolute inset-0 -translate-x-full bg-line/60 [animation:shimmer_1.4s_infinite]" />
    </div>
  );
}

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-16 text-center', className)}>
      {icon ? (
        <span
          className="mb-3.5 flex size-11 items-center justify-center rounded-lg border border-line bg-subtle text-ink-faint [&_svg]:size-5"
          aria-hidden
        >
          {icon}
        </span>
      ) : null}
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'No se pudo cargar la información',
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <EmptyState
      icon={<AlertCircle />}
      title={title}
      description={message}
      action={
        onRetry ? (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Reintentar
          </Button>
        ) : undefined
      }
    />
  );
}

/**
 * Avisa de que la lista se cortó.
 *
 * Una tabla truncada en silencio se lee como «esto es todo», y en un inventario
 * eso lleva a conclusiones falsas. Si hay un tope, se dice.
 */
export function TruncationNotice({
  shown,
  cap,
  hint = 'Afina los filtros para ver el resto.',
}: {
  shown: number;
  cap: number;
  hint?: string;
}) {
  if (shown < cap) return null;
  return (
    <p className="border-t border-line px-4 py-2.5 text-xs text-ink-muted">
      Mostrando los primeros {cap} resultados. {hint}
    </p>
  );
}

/** Aviso en línea. Para contexto persistente, no para confirmaciones efímeras. */
export function Notice({
  tone = 'brand',
  title,
  children,
}: {
  tone?: 'brand' | 'caution' | 'critical' | 'positive';
  title?: string;
  children: ReactNode;
}) {
  const TONES = {
    brand: 'border-brand-line bg-brand-soft text-brand',
    caution: 'border-caution-line bg-caution-soft text-caution',
    critical: 'border-critical-line bg-critical-soft text-critical',
    positive: 'border-positive-line bg-positive-soft text-positive',
  } as const;

  return (
    <div className={cn('rounded-md border px-3.5 py-3 text-[13px] leading-relaxed', TONES[tone])}>
      {title ? <p className="mb-0.5 font-semibold">{title}</p> : null}
      <div className="[&_a]:underline [&_a]:underline-offset-2">{children}</div>
    </div>
  );
}
