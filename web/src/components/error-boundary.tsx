import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/brand';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Última red de seguridad de la interfaz.
 *
 * Un fallo de render no debe dejar una pantalla en blanco sin explicación. Aquí
 * solo se captura para mostrar algo útil; el detalle técnico queda en la consola
 * y en producción se enviaría al servicio de monitoreo.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[inmasys] error no controlado', error, info.componentStack);
  }

  override render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-canvas px-5 text-center">
        <Logo className="size-9" />
        <div className="max-w-md">
          <h1 className="text-lg font-semibold tracking-tight text-ink">Algo salió mal</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">
            La aplicación encontró un error inesperado. Recargar suele bastar; si vuelve a pasar,
            avísanos.
          </p>
          <p className="mt-3 rounded-md border border-line bg-subtle px-3 py-2 font-mono text-[11px] break-words text-ink-muted">
            {this.state.error.message}
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => window.location.reload()}>
          Recargar
        </Button>
      </div>
    );
  }
}
