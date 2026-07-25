import { Toaster as Sonner } from 'sonner';
import { CheckCircle2, AlertCircle, Info, AlertTriangle } from 'lucide-react';
import { useTheme } from '@/features/theme/use-theme';

/**
 * Avisos efímeros.
 *
 * Se reestiliza sonner con los tokens del sistema en vez de usar su tema por
 * defecto: sin sombras de colores ni degradados, y con la misma paleta que el
 * resto de la interfaz.
 */
export function Toaster() {
  const { resolved } = useTheme();

  return (
    <Sonner
      theme={resolved}
      position="bottom-right"
      gap={8}
      offset={16}
      duration={4500}
      icons={{
        success: <CheckCircle2 className="size-4.5 text-positive" />,
        error: <AlertCircle className="size-4.5 text-critical" />,
        warning: <AlertTriangle className="size-4.5 text-caution" />,
        info: <Info className="size-4.5 text-brand" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-full items-start gap-3 rounded-md border border-line bg-surface px-3.5 py-3 shadow-pop',
          title: 'text-[13px] font-medium text-ink leading-snug',
          description: 'text-xs text-ink-muted leading-relaxed mt-0.5',
          actionButton:
            'ml-auto shrink-0 rounded-sm bg-brand px-2.5 py-1 text-xs font-medium text-on-brand',
          cancelButton:
            'ml-auto shrink-0 rounded-sm border border-line px-2.5 py-1 text-xs font-medium text-ink-soft',
          closeButton: 'border-line bg-surface text-ink-faint hover:text-ink',
        },
      }}
    />
  );
}
