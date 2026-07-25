import type { ReactNode } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  loading?: boolean;
  /** Contenido extra: por ejemplo el campo de confirmación por escrito. */
  children?: ReactNode;
  confirmDisabled?: boolean;
  onConfirm: () => void;
}

/**
 * Confirmación para acciones que no se pueden deshacer.
 *
 * Usa AlertDialog y no Dialog a propósito: atrapa el foco en el botón seguro y
 * no se cierra con clic fuera, que es justo lo que hay que evitar cuando la
 * acción borra datos.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'default',
  loading = false,
  children,
  confirmDisabled = false,
  onConfirm,
}: ConfirmDialogProps) {
  const danger = tone === 'danger';

  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <AlertDialog.Content
          className={cn(
            'fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2',
            'rounded-lg border border-line bg-surface p-5 shadow-panel',
            'data-[state=open]:animate-rise-in',
          )}
        >
          <div className="flex gap-3.5">
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-md',
                danger ? 'bg-critical-soft text-critical' : 'bg-brand-soft text-brand',
              )}
              aria-hidden
            >
              <AlertTriangle className="size-4.5" />
            </span>

            <div className="min-w-0 flex-1">
              <AlertDialog.Title className="text-[15px] leading-tight font-semibold text-ink">
                {title}
              </AlertDialog.Title>
              <AlertDialog.Description asChild>
                <div className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">
                  {description}
                </div>
              </AlertDialog.Description>
              {children ? <div className="mt-4">{children}</div> : null}
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary" size="sm" disabled={loading}>
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            <Button
              variant={danger ? 'danger' : 'primary'}
              size="sm"
              loading={loading}
              disabled={confirmDisabled}
              onClick={(event) => {
                event.preventDefault();
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
