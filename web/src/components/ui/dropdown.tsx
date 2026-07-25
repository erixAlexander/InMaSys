import type { ComponentProps } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/utils';

export const Dropdown = Menu.Root;
export const DropdownTrigger = Menu.Trigger;

export function DropdownContent({
  className,
  align = 'end',
  sideOffset = 6,
  ...props
}: ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 min-w-48 overflow-hidden rounded-md border border-line bg-surface p-1 shadow-pop',
          'data-[state=open]:animate-rise-in',
          className,
        )}
        {...props}
      />
    </Menu.Portal>
  );
}

export function DropdownItem({
  className,
  danger,
  ...props
}: ComponentProps<typeof Menu.Item> & { danger?: boolean }) {
  return (
    <Menu.Item
      className={cn(
        'flex cursor-default items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-[13px] outline-none select-none',
        '[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-faint',
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-45',
        danger
          ? 'text-critical data-[highlighted]:bg-critical-soft [&_svg]:text-critical'
          : 'text-ink data-[highlighted]:bg-subtle',
        className,
      )}
      {...props}
    />
  );
}

export function DropdownSeparator({ className }: { className?: string }) {
  return <Menu.Separator className={cn('my-1 h-px bg-line', className)} />;
}

export function DropdownLabel({ className, ...props }: ComponentProps<typeof Menu.Label>) {
  return (
    <Menu.Label
      className={cn('px-2.5 py-1.5 text-xs font-medium text-ink-faint', className)}
      {...props}
    />
  );
}
