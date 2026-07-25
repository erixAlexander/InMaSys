import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerSoft' | 'link';
type Size = 'sm' | 'md' | 'lg' | 'icon' | 'iconSm';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-active',
  secondary: 'bg-surface text-ink border border-line hover:bg-subtle active:bg-line/60',
  ghost: 'text-ink-soft hover:bg-subtle hover:text-ink active:bg-line/60',
  danger: 'bg-critical text-white hover:bg-critical-hover',
  dangerSoft: 'text-critical hover:bg-critical-soft border border-transparent hover:border-critical-line',
  link: 'text-brand hover:text-brand-hover underline-offset-4 hover:underline px-0 h-auto',
};

const SIZE: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-10 px-4 text-sm gap-2',
  icon: 'h-9 w-9',
  iconSm: 'h-8 w-8',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /**
   * Aplica los estilos al hijo en lugar de renderizar un <button>. Para envolver
   * un <Link>. En este modo `icon` y `loading` se ignoran: Slot exige un único
   * hijo, así que el icono va dentro del propio enlace.
   */
  asChild?: boolean;
  icon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  className,
  variant = 'secondary',
  size = 'md',
  loading = false,
  asChild = false,
  icon,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : 'button';

  return (
    <Component
      className={cn(
        'inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap',
        'transition-colors duration-100 select-none',
        'disabled:pointer-events-none disabled:opacity-45',
        '[&_svg]:size-4 [&_svg]:shrink-0',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      disabled={asChild ? undefined : disabled || loading}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <Loader2 className="animate-spin" aria-hidden /> : icon}
          {children}
        </>
      )}
    </Component>
  );
}
