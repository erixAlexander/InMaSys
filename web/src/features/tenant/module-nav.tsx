import { useMemo } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SoonBadge } from '@/components/layout/app-shell';
import { useSession } from '@/features/auth/use-session';
import { ROLE_RANK, type Role } from '@shared/roles';
import { MODULE_MAP, type ModuleDefinition, type SubModule } from './modules';
import { useMyTenant } from './tenant-api';

/**
 * Navegación por módulos con mega menú.
 *
 * Al pulsar un módulo se despliega un panel con sus submódulos agrupados por
 * lo que hace la gente con ellos —catálogo, operación, análisis— y no por cómo
 * están guardados los datos. Un almacenista busca "dar entrada", no "escribir
 * en la colección de movimientos".
 *
 * Los submódulos que aún no existen se muestran apagados en vez de esconderse:
 * enseñar el mapa completo evita que alguien crea que la función no va a llegar.
 */
export function ModuleNav({ onNavigate }: { onNavigate: () => void }) {
  const { pathname } = useLocation();
  const { role, isSuperAdmin } = useSession();
  const { data: tenant } = useMyTenant();

  const allows = useMemo(() => {
    return (minRole?: Role) => {
      if (isSuperAdmin) return true;
      if (!minRole) return true;
      if (!role) return false;
      return ROLE_RANK[role] >= ROLE_RANK[minRole];
    };
  }, [role, isSuperAdmin]);

  const modules = useMemo(() => {
    return MODULE_MAP.filter((module) => {
      if (module.requires && tenant && !tenant.modules?.[module.requires]) return false;
      return allows(module.minRole);
    });
  }, [tenant, allows]);

  const activeKey = useMemo(() => {
    // El más específico gana: /app/inventario debe ganarle a /app.
    return modules
      .filter((module) => pathname === module.match || pathname.startsWith(`${module.match}/`))
      .sort((a, b) => b.match.length - a.match.length)[0]?.key;
  }, [modules, pathname]);

  return (
    <ul className="flex flex-col gap-0.5">
      {modules.map((module) => (
        <li key={module.key}>
          {module.groups?.length ? (
            <ModuleMenu
              module={module}
              active={activeKey === module.key}
              allows={allows}
              onNavigate={onNavigate}
            />
          ) : (
            <NavLink
              to={module.to}
              end
              onClick={onNavigate}
              className={({ isActive }) => moduleClasses(isActive)}
            >
              <module.icon className="size-4.5 shrink-0" aria-hidden />
              <span className="truncate">{module.label}</span>
            </NavLink>
          )}
        </li>
      ))}
    </ul>
  );
}

function moduleClasses(active: boolean): string {
  return cn(
    'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors',
    active ? 'bg-brand-soft text-brand' : 'text-ink-soft hover:bg-subtle hover:text-ink',
  );
}

function ModuleMenu({
  module,
  active,
  allows,
  onNavigate,
}: {
  module: ModuleDefinition;
  active: boolean;
  allows: (minRole?: Role) => boolean;
  onNavigate: () => void;
}) {
  const Icon = module.icon;
  const { pathname } = useLocation();

  const groups = (module.groups ?? [])
    .map((group) => ({ ...group, items: group.items.filter((item) => allows(item.minRole)) }))
    .filter((group) => group.items.length > 0);

  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <button type="button" className={moduleClasses(active)}>
          <Icon className="size-4.5 shrink-0" aria-hidden />
          <span className="truncate">{module.label}</span>
          <ChevronRight
            className="ml-auto size-3.5 shrink-0 text-ink-faint transition-transform data-[state=open]:rotate-90"
            aria-hidden
          />
        </button>
      </Menu.Trigger>

      <Menu.Portal>
        <Menu.Content
          side="right"
          align="start"
          sideOffset={10}
          collisionPadding={12}
          className={cn(
            'z-50 w-[min(660px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-line bg-surface shadow-panel',
            'data-[state=open]:animate-rise-in',
          )}
        >
          <header className="border-b border-line bg-subtle/60 px-4 py-3">
            <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              <Icon className="size-4 text-brand" aria-hidden />
              {module.label}
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">{module.description}</p>
          </header>

          {/* `items-start`: sin esto las columnas se estiran a la altura de la
              más larga y sus enlaces quedan separados por hueco muerto. */}
          <div className="grid items-start gap-x-4 gap-y-5 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((group) => (
              <section key={group.title} className="self-start">
                <p className="mb-1.5 px-2 text-[11px] font-medium tracking-wide text-ink-faint uppercase">
                  {group.title}
                </p>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((item) => (
                    <li key={item.to}>
                      <SubModuleLink
                        item={item}
                        active={pathname === item.to}
                        onNavigate={onNavigate}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

/**
 * Enlace a un submódulo.
 *
 * El estado activo llega por prop y no por la función `className` de NavLink:
 * `Menu.Item asChild` mezcla props con Slot, que concatena los `className` como
 * texto. Con una función, lo que acaba en el DOM es su código fuente y el
 * enlace se queda sin estilos.
 */
function SubModuleLink({
  item,
  active,
  onNavigate,
}: {
  item: SubModule;
  active: boolean;
  onNavigate: () => void;
}) {
  const Icon = item.icon;

  if (item.soon) {
    return (
      <span className="flex cursor-not-allowed items-start gap-2.5 rounded-md px-2 py-1.5 opacity-60">
        <Icon className="mt-0.5 size-4 shrink-0 text-ink-faint" aria-hidden />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-medium text-ink-muted">{item.label}</span>
            <SoonBadge>Pronto</SoonBadge>
          </span>
          <span className="block truncate text-[11px] text-ink-faint">{item.description}</span>
        </span>
      </span>
    );
  }

  return (
    <Menu.Item asChild>
      <NavLink
        to={item.to}
        onClick={onNavigate}
        className={cn(
          'flex items-start gap-2.5 rounded-md px-2 py-1.5 outline-none transition-colors',
          active ? 'bg-brand-soft' : 'hover:bg-subtle data-highlighted:bg-subtle',
        )}
      >
        <Icon
          className={cn('mt-0.5 size-4 shrink-0', active ? 'text-brand' : 'text-ink-faint')}
          aria-hidden
        />
        <span className="min-w-0">
          <span
            className={cn(
              'block truncate text-[13px] font-medium',
              active ? 'text-brand' : 'text-ink',
            )}
          >
            {item.label}
          </span>
          <span className="block truncate text-[11px] text-ink-muted">{item.description}</span>
        </span>
      </NavLink>
    </Menu.Item>
  );
}
