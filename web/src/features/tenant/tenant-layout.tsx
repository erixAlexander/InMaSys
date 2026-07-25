import { AppShell } from '@/components/layout/app-shell';
import { useSession } from '@/features/auth/use-session';
import { ROLE_LABEL } from '@shared/roles';
import { ModuleNav } from './module-nav';
import { useMyTenant } from './tenant-api';

/** Carcasa del área de cliente. La navegación es el mapa de módulos. */
export default function TenantLayout() {
  const { data: tenant } = useMyTenant();
  const { role } = useSession();

  return (
    <AppShell
      homeTo="/app"
      profileTo="/app/perfil"
      workspace={{
        name: tenant?.name ?? 'Cargando…',
        caption: role ? ROLE_LABEL[role] : '',
      }}
      renderNav={({ onNavigate }) => <ModuleNav onNavigate={onNavigate} />}
    />
  );
}
