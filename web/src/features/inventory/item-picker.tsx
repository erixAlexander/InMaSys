import { useEffect, useId, useRef, useState } from 'react';
import { Barcode, Package, ScanLine, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/format';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/feedback';
import { useSession } from '@/features/auth/use-session';
import { findItemByBarcode, useItemSearch, type ItemDoc } from './operations-api';

/**
 * Selector de artículo pensado para el almacén.
 *
 * Un lector de código de barras USB se comporta como un teclado: escribe muy
 * rápido y termina con Enter. Por eso lo primero que hace Enter es una búsqueda
 * exacta por código; si acierta, selecciona el artículo sin más clics. Si no,
 * cae en la búsqueda por prefijo de siempre.
 *
 * Eso cubre el caso real de una bodega sin pedir permisos de cámara ni añadir
 * una librería de reconocimiento de imagen.
 */
export function ItemPicker({
  value,
  onChange,
  autoFocus,
  invalid,
}: {
  value: ItemDoc | null;
  onChange: (item: ItemDoc | null) => void;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const { tenantId } = useSession();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [scanning, setScanning] = useState(false);

  const { data: results, isFetching } = useItemSearch(debounced);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(term), 220);
    return () => clearTimeout(id);
  }, [term]);

  useEffect(() => {
    setHighlight(0);
  }, [results]);

  const select = (item: ItemDoc | null) => {
    onChange(item);
    setOpen(false);
    setTerm('');
  };

  const onEnter = async () => {
    const typed = term.trim();
    if (!typed || !tenantId) return;

    // Primero el código exacto: es lo que manda un lector.
    setScanning(true);
    try {
      const scanned = await findItemByBarcode(tenantId, typed);
      if (scanned) {
        select(scanned);
        return;
      }
    } finally {
      setScanning(false);
    }

    const candidate = results?.[highlight] ?? results?.[0];
    if (candidate) select(candidate);
  };

  if (value) {
    return (
      <div
        className={cn(
          'flex items-center gap-2.5 rounded-md border bg-surface px-3 py-2',
          invalid ? 'border-critical' : 'border-line',
        )}
      >
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-faint"
          aria-hidden
        >
          <Package className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{value.name}</span>
          <span className="block truncate font-mono text-[11px] text-ink-muted">
            {value.sku}
            <span className="ml-2 font-sans">
              Existencia: {formatNumber(value.totalStock ?? 0)} {value.baseUnit}
            </span>
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            select(null);
            setTimeout(() => inputRef.current?.focus(), 0);
          }}
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-ink-faint transition-colors hover:bg-subtle hover:text-ink"
          aria-label="Cambiar artículo"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    );
  }

  const options = results ?? [];

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        autoFocus={autoFocus}
        value={term}
        invalid={invalid}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="Escanea el código o escribe el nombre…"
        prefix={scanning ? <ScanLine className="animate-pulse" /> : <Barcode />}
        suffix={isFetching ? <Spinner className="size-3.5" /> : undefined}
        onChange={(event) => {
          setTerm(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void onEnter();
          } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setHighlight((current) => Math.min(current + 1, options.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setHighlight((current) => Math.max(current - 1, 0));
          } else if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
      />

      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="scroll-slim absolute z-40 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-line bg-surface p-1 shadow-pop"
        >
          {options.length === 0 ? (
            <li className="px-2.5 py-3 text-[13px] text-ink-muted">
              {debounced.length >= 2
                ? 'Ningún artículo coincide.'
                : 'Escribe al menos dos letras, o escanea un código.'}
            </li>
          ) : (
            options.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === highlight}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(item)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left transition-colors',
                    index === highlight ? 'bg-subtle' : 'hover:bg-subtle',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">
                      {item.name}
                    </span>
                    <span className="block truncate font-mono text-[11px] text-ink-muted">
                      {item.sku}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-[12px] tabular-nums text-ink-soft">
                    {formatNumber(item.totalStock ?? 0)}
                    <span className="ml-1 text-[10px] text-ink-faint">{item.baseUnit}</span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
