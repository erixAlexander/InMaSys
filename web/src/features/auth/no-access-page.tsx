import { useNavigate } from 'react-router-dom';
import { LogOut, PauseCircle, RefreshCw, ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/brand';
import { useSession } from './use-session';

/**
 * Destino de quien inicia sesión pero no tiene a dónde entrar.
 *
 * Distingue dos situaciones porque exigen acciones distintas: una cuenta
 * suspendida se resuelve pagando o hablando con nosotros; una cuenta sin alta
 * se resuelve con su administrador. Un mensaje genérico dejaría al usuario sin
 * saber a quién acudir.
 */
export default function NoAccessPage() {
  const { user, tenantId, active, signOut, refreshClaims } = useSession();
  const navigate = useNavigate();

  const suspended = Boolean(tenantId) && !active;

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-12">
      <div className="w-full max-w-md">
        <Logo className="mb-8 size-9" />

        <div className="rounded-lg border border-line bg-surface p-6">
          <span
            className={
              suspended
                ? 'flex size-10 items-center justify-center rounded-md bg-caution-soft text-caution'
                : 'flex size-10 items-center justify-center rounded-md bg-subtle text-ink-muted'
            }
            aria-hidden
          >
            {suspended ? <PauseCircle className="size-5" /> : <ShieldOff className="size-5" />}
          </span>

          <h1 className="mt-4 text-lg font-semibold tracking-tight text-ink">
            {suspended ? 'Cuenta suspendida' : 'Tu cuenta aún no tiene acceso'}
          </h1>

          <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
            {suspended ? (
              <>
                El acceso de tu empresa está temporalmente detenido. Si crees que es un error,
                escríbenos y lo revisamos de inmediato.
              </>
            ) : (
              <>
                Entraste correctamente con{' '}
                <span className="font-medium text-ink">{user?.email}</span>, pero ese correo todavía
                no está dado de alta en ninguna empresa. Pide a tu administrador que te agregue.
              </>
            )}
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw />}
              onClick={async () => {
                await refreshClaims();
                navigate('/', { replace: true });
              }}
            >
              Volver a comprobar
            </Button>
            <Button variant="ghost" size="sm" icon={<LogOut />} onClick={() => void signOut()}>
              Cerrar sesión
            </Button>
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-ink-muted">
          ¿Necesitas ayuda?{' '}
          <a
            href="mailto:soporte@inmasys.com"
            className="font-medium text-brand underline-offset-2 hover:underline"
          >
            soporte@inmasys.com
          </a>
        </p>
      </div>
    </div>
  );
}
