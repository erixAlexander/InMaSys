import type { ComponentProps, ReactNode } from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export const SelectRoot = SelectPrimitive.Root;
export const SelectValue = SelectPrimitive.Value;

export function SelectTrigger({
  className,
  invalid,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Trigger> & { invalid?: boolean }) {
  return (
    <SelectPrimitive.Trigger
      aria-invalid={invalid || undefined}
      className={cn(
        'flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-surface px-3',
        'text-sm text-ink transition-colors outline-none',
        'data-[placeholder]:text-ink-faint',
        'focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20',
        'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted',
        invalid
          ? 'border-critical focus-visible:border-critical focus-visible:ring-critical/20'
          : 'border-line hover:border-line-strong',
        className,
      )}
      {...props}
    >
      <span className="truncate text-left">{children}</span>
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="size-4 shrink-0 text-ink-faint" aria-hidden />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position="popper"
        sideOffset={4}
        className={cn(
          'z-50 max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden',
          'rounded-md border border-line bg-surface shadow-pop',
          'data-[state=open]:animate-rise-in',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="scroll-slim max-h-72 overflow-y-auto p-1">
          {children}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({
  className,
  children,
  description,
  ...props
}: ComponentProps<typeof SelectPrimitive.Item> & { description?: ReactNode }) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'relative flex cursor-default items-start gap-2 rounded-sm py-1.5 pr-8 pl-2.5',
        'text-sm text-ink outline-none select-none',
        'data-[highlighted]:bg-subtle data-[state=checked]:text-brand',
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-45',
        className,
      )}
      {...props}
    >
      <div className="min-w-0 flex-1">
        <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
        {description ? (
          <p className="mt-0.5 text-xs leading-snug text-ink-muted">{description}</p>
        ) : null}
      </div>
      <SelectPrimitive.ItemIndicator className="absolute top-2 right-2.5">
        <Check className="size-4" aria-hidden />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

export function SelectSeparator({ className }: { className?: string }) {
  return <SelectPrimitive.Separator className={cn('my-1 h-px bg-line', className)} />;
}

export function SelectLabel({ children }: { children: ReactNode }) {
  return (
    <SelectPrimitive.Label className="px-2.5 py-1.5 text-xs font-medium tracking-wide text-ink-faint uppercase">
      {children}
    </SelectPrimitive.Label>
  );
}
