import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/brand';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-canvas px-5 text-center">
      <Logo className="size-9" />
      <div>
        <p className="font-mono text-[13px] text-ink-faint">404</p>
        <h1 className="mt-1 text-lg font-semibold tracking-tight text-ink">Página no encontrada</h1>
        <p className="mt-1.5 text-[13px] text-ink-muted">
          El enlace no existe o ya no está disponible.
        </p>
      </div>
      <Button variant="secondary" size="sm" asChild>
        <Link to="/">Volver al inicio</Link>
      </Button>
    </div>
  );
}
