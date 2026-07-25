import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { useCan } from './use-session';
import type { Role } from '@shared/roles';

/**
 * Corta el acceso a una pantalla por rol.
 *
 * Enseña un mensaje en vez de redirigir: si alguien llega aquí por un enlace
 * compartido, saber que la pantalla existe pero no le corresponde es más útil
 * que aparecer en otro sitio sin explicación.
 */
export function RequireRole({ min, children }: { min: Role; children: ReactNode }) {
  const allowed = useCan(min);

  if (!allowed) {
    return (
      <EmptyState
        icon={<ShieldOff />}
        title="No tienes acceso a esta sección"
        description="Tu rol actual no permite ver esta información. Pídeselo a un administrador de tu cuenta."
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link to="/app">Volver al inicio</Link>
          </Button>
        }
      />
    );
  }

  return <>{children}</>;
}
