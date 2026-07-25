import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from './button';
import { Notice } from './feedback';

/**
 * Muestra un enlace de alta o cambio de contraseña.
 *
 * La plataforma todavía no envía correos, así que el enlace se entrega en mano.
 * Se ve una sola vez: al cerrar el diálogo no hay forma de recuperarlo, y eso
 * es intencional. Si se pierde, se genera otro desde la ficha del usuario.
 */
export function PasswordLinkNotice({ link, email }: { link: string; email: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Notice tone="caution" title="Enlace para definir la contraseña">
      <p className="text-ink-soft">
        Envíaselo a <span className="font-medium text-ink">{email}</span>. Es de un solo uso y no
        volverá a mostrarse.
      </p>
      <div className="mt-2.5 flex items-center gap-2">
        <code className="scroll-slim min-w-0 flex-1 overflow-x-auto rounded-sm border border-line bg-surface px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap text-ink-soft">
          {link}
        </code>
        <Button
          size="sm"
          variant="secondary"
          icon={copied ? <Check /> : <Copy />}
          onClick={() => void copy()}
        >
          {copied ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
    </Notice>
  );
}
