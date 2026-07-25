import type { InputHTMLAttributes, ReactNode, Ref, TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const BASE =
  'w-full rounded-md border bg-surface text-sm text-ink placeholder:text-ink-faint ' +
  'transition-colors outline-none ' +
  'focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20 ' +
  'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted';

const STATE = {
  normal: 'border-line hover:border-line-strong',
  invalid: 'border-critical focus-visible:border-critical focus-visible:ring-critical/20',
};

/** `prefix` se omite del tipo nativo: en HTML es un string y aquí es un nodo. */
export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  invalid?: boolean;
  /** Adorno a la izquierda: icono o texto corto. No captura el clic. */
  prefix?: ReactNode;
  suffix?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}

export function Input({ className, invalid, prefix, suffix, ...props }: InputProps) {
  const field = (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        BASE,
        invalid ? STATE.invalid : STATE.normal,
        'h-9 px-3',
        prefix ? 'pl-9' : undefined,
        suffix ? 'pr-9' : undefined,
        className,
      )}
      {...props}
    />
  );

  if (!prefix && !suffix) return field;

  return (
    <div className="relative">
      {prefix ? (
        <span
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint [&_svg]:size-4"
          aria-hidden
        >
          {prefix}
        </span>
      ) : null}
      {field}
      {suffix ? (
        <span className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-faint [&_svg]:size-4">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
}

export function Textarea({ className, invalid, rows = 3, ...props }: TextareaProps) {
  return (
    <textarea
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        BASE,
        invalid ? STATE.invalid : STATE.normal,
        'resize-y px-3 py-2 leading-relaxed',
        className,
      )}
      {...props}
    />
  );
}
