import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Logo } from '@/components/brand';
import { Spinner } from '@/components/ui/feedback';
import { useSession } from './use-session';

/** Pantalla de arranque. Sin texto: aparece durante milisegundos. */
export function SplashScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas">
      <Logo className="size-9" />
      <Spinner />
    </div>
  );
}

/**
 * Solo para quien NO ha iniciado sesión.
 *
 * Sin esto, entrar correctamente dejaría al usuario mirando el mismo formulario
 * de login: la autenticación cambia el estado, pero nadie lo saca de la ruta.
 */
export function PublicOnly({ children }: { children: ReactNode }) {
  const { status } = useSession();

  if (status === 'loading') return <SplashScreen />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Exige sesión iniciada. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const location = useLocation();

  if (status === 'loading') return <SplashScreen />;
  if (status === 'anonymous') {
    return <Navigate to="/entrar" state={{ from: location.pathname }} replace />;
  }
  return <>{children}</>;
}

/** Consola de plataforma: solo nosotros. */
export function RequireSuperAdmin({ children }: { children: ReactNode }) {
  const { status, isSuperAdmin } = useSession();

  if (status === 'loading') return <SplashScreen />;
  if (status === 'anonymous') return <Navigate to="/entrar" replace />;
  if (!isSuperAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/**
 * Área de cliente.
 *
 * Espera a que cargue el perfil antes de decidir: si redirigiéramos con los
 * claims a medio resolver, un usuario válido vería la pantalla de "sin acceso"
 * en cada recarga.
 */
export function RequireTenant({ children }: { children: ReactNode }) {
  const { status, tenantId, active, profileLoaded } = useSession();

  if (status === 'loading' || (status === 'authenticated' && !profileLoaded)) {
    return <SplashScreen />;
  }
  if (status === 'anonymous') return <Navigate to="/entrar" replace />;
  if (!tenantId || !active) return <Navigate to="/sin-acceso" replace />;
  return <>{children}</>;
}

/**
 * Reparte al usuario según lo que diga su token.
 *
 * El super admin puede llegar a tener también un tenant; en ese caso manda la
 * consola de plataforma, que es su contexto habitual de trabajo.
 */
export function RootRedirect() {
  const { status, isSuperAdmin, tenantId, active, profileLoaded } = useSession();

  if (status === 'loading') return <SplashScreen />;
  if (status === 'anonymous') return <Navigate to="/entrar" replace />;
  if (isSuperAdmin) return <Navigate to="/plataforma/clientes" replace />;
  if (!profileLoaded) return <SplashScreen />;
  if (tenantId && active) return <Navigate to="/app" replace />;
  return <Navigate to="/sin-acceso" replace />;
}
