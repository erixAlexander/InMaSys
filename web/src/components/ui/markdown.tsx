import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

/**
 * Markdown con los estilos del sistema de diseño.
 *
 * Se sobrescribe cada etiqueta a mano en vez de usar un plugin de tipografía:
 * son treinta líneas y evitan una dependencia cuyo aspecto por defecto habría
 * que pelear igualmente para que encaje con el resto del producto.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div
      className={cn(
        'text-[13px] leading-relaxed text-ink-soft',
        // El primer y ultimo bloque no arrastran el margen de separacion:
        // si no, el contenido queda descolgado dentro de su contenedor.
        '[&>*:first-child]:mt-0 [&>*:last-child]:mb-0',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children: c }) => (
            <h1 className="mt-0 mb-4 text-xl leading-tight font-semibold tracking-tight text-ink">
              {c}
            </h1>
          ),
          h2: ({ children: c }) => (
            <h2 className="mt-8 mb-3 border-b border-line pb-2 text-[15px] font-semibold text-ink">
              {c}
            </h2>
          ),
          h3: ({ children: c }) => (
            <h3 className="mt-6 mb-2 text-[13px] font-semibold text-ink">{c}</h3>
          ),
          p: ({ children: c }) => <p className="my-3">{c}</p>,
          a: ({ children: c, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-brand underline-offset-2 hover:underline"
            >
              {c}
            </a>
          ),
          strong: ({ children: c }) => <strong className="font-semibold text-ink">{c}</strong>,
          ul: ({ children: c }) => <ul className="my-3 flex flex-col gap-1.5 pl-5">{c}</ul>,
          ol: ({ children: c }) => (
            <ol className="my-3 flex list-decimal flex-col gap-1.5 pl-5">{c}</ol>
          ),
          li: ({ children: c }) => (
            <li className="marker:text-ink-faint [ul>&]:list-disc">{c}</li>
          ),
          blockquote: ({ children: c }) => (
            <blockquote className="my-4 rounded-sm border-l-2 border-brand-line bg-brand-soft/60 py-2 pr-3 pl-3.5 text-ink-soft [&_p]:my-1">
              {c}
            </blockquote>
          ),
          hr: () => <hr className="my-7 border-line" />,
          code: ({ children: c, className: cls }) => {
            // Sin lenguaje = código en línea; con lenguaje = bloque.
            const isBlock = Boolean(cls?.startsWith('language-'));
            if (isBlock) {
              return <code className="font-mono text-[12px] text-ink-soft">{c}</code>;
            }
            return (
              <code className="rounded-xs border border-line bg-subtle px-1 py-0.5 font-mono text-[12px] text-ink">
                {c}
              </code>
            );
          },
          pre: ({ children: c }) => (
            <pre className="scroll-slim my-4 overflow-x-auto rounded-md border border-line bg-subtle px-3.5 py-3">
              {c}
            </pre>
          ),
          table: ({ children: c }) => (
            <div className="scroll-slim my-4 overflow-x-auto rounded-md border border-line">
              <table className="w-full border-collapse text-[13px]">{c}</table>
            </div>
          ),
          thead: ({ children: c }) => <thead className="bg-subtle/70">{c}</thead>,
          th: ({ children: c }) => (
            <th className="border-b border-line px-3 py-2 text-left text-xs font-medium text-ink-muted">
              {c}
            </th>
          ),
          td: ({ children: c }) => (
            <td className="border-b border-line px-3 py-2 align-top last:border-0">{c}</td>
          ),
          tbody: ({ children: c }) => <tbody className="divide-y divide-line">{c}</tbody>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
