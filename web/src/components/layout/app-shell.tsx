import { useState, type ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  ChevronsUpDown,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Sun,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSession } from '@/features/auth/use-session';
import { useTheme, type Theme } from '@/features/theme/use-theme';
import { Avatar } from '@/components/ui/avatar';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { Logo } from '@/components/brand';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  disabled?: boolean;
  badge?: string;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

interface AppShellProps {
  /** Identidad del espacio actual: la cuenta cliente o la consola de plataforma. */
  workspace: { name: string; caption: string; accent?: 'brand' | 'ink' };
  /**
   * La navegación la aporta cada área.
   *
   * La consola de plataforma usa una lista plana; el área de cliente, un mapa
   * de módulos con mega menú. La carcasa no tiene por qué saber cuál es cuál:
   * solo le pide que se dibuje y le pasa el cierre del cajón móvil.
   */
  renderNav: (options: { onNavigate: () => void }) => ReactNode;
  homeTo: string;
  profileTo: string;
}

/**
 * Estructura de la aplicación: barra lateral fija en escritorio, cajón en móvil.
 *
 * La misma carcasa sirve para las dos consolas. Duplicarla significaría
 * arreglar cada detalle del encabezado, el menú de usuario y el móvil dos veces.
 */
export function AppShell({ workspace, renderNav, homeTo, profileTo }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);

  return (
    <div className="min-h-dvh bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface lg:flex">
        <SidebarShell workspace={workspace} homeTo={homeTo} profileTo={profileTo}>
          {renderNav({ onNavigate: () => undefined })}
        </SidebarShell>
      </aside>

      <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px] data-[state=open]:animate-fade-in lg:hidden" />
          <DialogPrimitive.Content
            className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-line bg-surface lg:hidden"
            aria-label="Navegación"
          >
            <DialogPrimitive.Title className="sr-only">Navegación</DialogPrimitive.Title>
            <DialogPrimitive.Close
              className="absolute top-3.5 right-3 flex size-8 items-center justify-center rounded-md text-ink-faint hover:bg-subtle hover:text-ink"
              aria-label="Cerrar"
            >
              <X className="size-4" aria-hidden />
            </DialogPrimitive.Close>
            <SidebarShell workspace={workspace} homeTo={homeTo} profileTo={profileTo}>
              {renderNav({ onNavigate: close })}
            </SidebarShell>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-sm lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex size-9 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-subtle"
            aria-label="Abrir navegación"
          >
            <Menu className="size-4.5" aria-hidden />
          </button>
          <Logo className="size-6" />
          <span className="truncate text-sm font-medium text-ink">{workspace.name}</span>
        </header>

        <main className="mx-auto w-full max-w-350 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function SidebarShell({
  workspace,
  homeTo,
  profileTo,
  children,
}: {
  workspace: AppShellProps['workspace'];
  homeTo: string;
  profileTo: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-4">
        <NavLink to={homeTo} className="flex items-center gap-2.5">
          <Logo className="size-7" />
          <span className="text-[15px] font-semibold tracking-tight text-ink">Inmasys</span>
        </NavLink>
      </div>

      <div className="border-b border-line px-3 py-3">
        <div className="flex items-center gap-2.5 rounded-md bg-subtle px-2.5 py-2">
          <span
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-sm text-[11px] font-semibold',
              workspace.accent === 'ink' ? 'bg-ink text-canvas' : 'bg-brand text-on-brand',
            )}
            aria-hidden
          >
            {workspace.name.slice(0, 2).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] leading-tight font-medium text-ink">
              {workspace.name}
            </span>
            <span className="block truncate text-[11px] leading-tight text-ink-muted">
              {workspace.caption}
            </span>
          </span>
        </div>
      </div>

      <nav className="scroll-slim flex-1 overflow-y-auto px-3 py-3">{children}</nav>

      <UserMenu profileTo={profileTo} />
    </>
  );
}

/** Navegación plana. La usa la consola de plataforma. */
export function FlatNav({
  sections,
  onNavigate,
}: {
  sections: NavSection[];
  onNavigate: () => void;
}) {
  return (
    <>
      {sections.map((section, index) => (
        <div key={section.title ?? index} className={index > 0 ? 'mt-5' : undefined}>
          {section.title ? (
            <p className="mb-1.5 px-2.5 text-[11px] font-medium tracking-wide text-ink-faint uppercase">
              {section.title}
            </p>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => (
              <li key={item.to}>
                <FlatNavLink item={item} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

function FlatNavLink({ item, onNavigate }: { item: NavItem; onNavigate: () => void }) {
  const Icon = item.icon;

  if (item.disabled) {
    return (
      <span className="flex h-9 cursor-not-allowed items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium text-ink-faint">
        <Icon className="size-4.5 shrink-0" aria-hidden />
        <span className="truncate">{item.label}</span>
        {item.badge ? <SoonBadge>{item.badge}</SoonBadge> : null}
      </span>
    );
  }

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors',
          isActive ? 'bg-brand-soft text-brand' : 'text-ink-soft hover:bg-subtle hover:text-ink',
        )
      }
    >
      <Icon className="size-4.5 shrink-0" aria-hidden />
      <span className="truncate">{item.label}</span>
      {item.badge ? <SoonBadge>{item.badge}</SoonBadge> : null}
    </NavLink>
  );
}

export function SoonBadge({ children }: { children: ReactNode }) {
  return (
    <span className="ml-auto rounded-sm border border-line px-1.5 py-px text-[10px] font-medium text-ink-faint">
      {children}
    </span>
  );
}

const THEME_OPTIONS: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Oscuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
];

function UserMenu({ profileTo }: { profileTo: string }) {
  const { user, profile, isSuperAdmin, signOut } = useSession();
  const { theme, setTheme } = useTheme();

  const name = profile?.displayName || user?.displayName || user?.email || 'Usuario';
  const email = user?.email ?? '';

  return (
    <div className="shrink-0 border-t border-line p-3">
      <Dropdown>
        <DropdownTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-subtle"
          >
            <Avatar name={name} src={user?.photoURL} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] leading-tight font-medium text-ink">
                {name}
              </span>
              <span className="block truncate text-[11px] leading-tight text-ink-muted">
                {isSuperAdmin ? 'Super administrador' : email}
              </span>
            </span>
            <ChevronsUpDown className="size-3.5 shrink-0 text-ink-faint" aria-hidden />
          </button>
        </DropdownTrigger>

        <DropdownContent align="start" side="top" className="w-54">
          <DropdownLabel className="truncate">{email}</DropdownLabel>
          <DropdownSeparator />

          <DropdownItem asChild>
            <NavLink to={profileTo}>
              <UserRound aria-hidden />
              Mi perfil
            </NavLink>
          </DropdownItem>

          <DropdownSeparator />
          <DropdownLabel>Apariencia</DropdownLabel>
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <DropdownItem
                key={option.value}
                onSelect={(event) => {
                  event.preventDefault();
                  setTheme(option.value);
                }}
              >
                <Icon aria-hidden />
                {option.label}
                {theme === option.value ? (
                  <span className="ml-auto size-1.5 rounded-full bg-brand" aria-hidden />
                ) : null}
              </DropdownItem>
            );
          })}

          <DropdownSeparator />
          <DropdownItem danger onSelect={() => void signOut()}>
            <LogOut aria-hidden />
            Cerrar sesión
          </DropdownItem>
        </DropdownContent>
      </Dropdown>
    </div>
  );
}
