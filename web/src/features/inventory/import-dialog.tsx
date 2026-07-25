import { useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Label } from '@/components/ui/field';
import { Notice } from '@/components/ui/feedback';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { parseCsv, parseNumber } from '@/lib/csv';
import { cn } from '@/lib/utils';
import { useSession } from '@/features/auth/use-session';
import type { ImportItemsInput, ImportItemsResult } from '@shared/callables';
import { useImportItems } from './inventory-api';

const IGNORE = '__ignore__';
const BATCH = 200;

/**
 * Columnas que entiende el importador, con los encabezados que suele traer cada
 * una. `required` va en todas para que el tipo sea uniforme y no haya que
 * comprobar su existencia en cada uso.
 */
const FIELDS = [
  { key: 'sku', label: 'SKU', required: true, aliases: ['sku', 'codigo', 'código', 'clave'] },
  {
    key: 'name',
    label: 'Nombre',
    required: true,
    aliases: ['nombre', 'descripcion', 'descripción', 'articulo', 'artículo', 'producto'],
  },
  {
    key: 'categoryName',
    label: 'Categoría',
    required: false,
    aliases: ['categoria', 'categoría', 'familia', 'grupo'],
  },
  { key: 'baseUnit', label: 'Unidad', required: false, aliases: ['unidad', 'um', 'medida'] },
  {
    key: 'barcode',
    label: 'Código de barras',
    required: false,
    aliases: ['barras', 'barcode', 'ean', 'upc'],
  },
  { key: 'cost', label: 'Costo', required: false, aliases: ['costo', 'coste', 'cost'] },
  { key: 'price', label: 'Precio', required: false, aliases: ['precio', 'venta', 'price'] },
  { key: 'minStock', label: 'Mínimo', required: false, aliases: ['minimo', 'mínimo', 'min'] },
  {
    key: 'reorderPoint',
    label: 'Punto de reorden',
    required: false,
    aliases: ['reorden', 'reorder'],
  },
  {
    key: 'initialQty',
    label: 'Existencia inicial',
    required: false,
    aliases: ['existencia', 'stock', 'cantidad', 'inventario'],
  },
  {
    key: 'locationCode',
    label: 'Código de almacén',
    required: false,
    aliases: ['almacen', 'almacén', 'bodega'],
  },
] as const;

type FieldKey = (typeof FIELDS)[number]['key'];
type Mapping = Record<FieldKey, string>;

const PLANTILLA = [
  'sku,nombre,categoria,unidad,barras,costo,precio,minimo,reorden,existencia,almacen',
  'TOR-8X40,Tornillo hexagonal 8x40 mm,Ferretería,pza,7501234567890,2.50,5.00,100,200,500,PRINCIPAL',
  'PIN-BLA-4L,Pintura blanca 4 litros,Pinturas,l,7509876543210,180.00,320.00,10,20,24,PRINCIPAL',
].join('\n');

/** Adivina el mapeo comparando encabezados sin acentos ni mayúsculas. */
function guessMapping(headers: string[]): Mapping {
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .trim();

  const mapping = {} as Mapping;
  for (const field of FIELDS) {
    const match = headers.find((header) => {
      const clean = normalize(header);
      return field.aliases.some((alias) => clean === normalize(alias));
    });
    mapping[field.key] = match ?? IGNORE;
  }
  return mapping;
}

export function ImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { tenantId } = useSession();
  const importItems = useImportItems();
  const fileRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [summary, setSummary] = useState<ImportItemsResult | null>(null);

  const reset = () => {
    setFileName('');
    setHeaders([]);
    setRows([]);
    setMapping(null);
    setProgress(null);
    setSummary(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const onFile = async (file: File) => {
    const text = await file.text();
    const parsed = parseCsv(text);
    if (!parsed.headers.length || !parsed.rows.length) {
      toast.error('El archivo está vacío o no se pudo leer');
      return;
    }
    setFileName(file.name);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
    setMapping(guessMapping(parsed.headers));
    setSummary(null);
  };

  const missing = useMemo(() => {
    if (!mapping) return [];
    return FIELDS.filter((field) => field.required && mapping[field.key] === IGNORE).map(
      (field) => field.label,
    );
  }, [mapping]);

  const buildRows = (): ImportItemsInput['rows'] => {
    if (!mapping) return [];
    const indexOf = (key: FieldKey) => headers.indexOf(mapping[key]);
    const idx = Object.fromEntries(FIELDS.map((f) => [f.key, indexOf(f.key)])) as Record<
      FieldKey,
      number
    >;

    const cell = (row: string[], key: FieldKey) => (idx[key] >= 0 ? (row[idx[key]] ?? '') : '');

    return rows
      .map((row) => ({
        sku: cell(row, 'sku'),
        name: cell(row, 'name'),
        categoryName: cell(row, 'categoryName'),
        baseUnit: cell(row, 'baseUnit') || 'pza',
        barcode: cell(row, 'barcode'),
        cost: parseNumber(cell(row, 'cost')),
        price: parseNumber(cell(row, 'price')),
        minStock: parseNumber(cell(row, 'minStock')),
        reorderPoint: parseNumber(cell(row, 'reorderPoint')),
        initialQty: parseNumber(cell(row, 'initialQty')),
        locationCode: cell(row, 'locationCode'),
      }))
      .filter((row) => row.sku && row.name);
  };

  const run = async () => {
    if (!tenantId || !mapping) return;
    const payload = buildRows();
    if (!payload.length) {
      toast.error('No hay filas válidas', { description: 'Revisa las columnas de SKU y nombre.' });
      return;
    }

    const total = payload.length;
    const totals: ImportItemsResult = { created: 0, updated: 0, errors: [] };
    setProgress({ done: 0, total });

    try {
      // Por lotes: la function acota cada llamada para no agotar su tiempo ni
      // los limites de una transaccion.
      for (let start = 0; start < total; start += BATCH) {
        const slice = payload.slice(start, start + BATCH);
        const result = await importItems.mutateAsync({ tenantId, rows: slice });
        totals.created += result.created;
        totals.updated += result.updated;
        totals.errors.push(
          ...result.errors.map((error) => ({ ...error, row: error.row + start })),
        );
        setProgress({ done: Math.min(start + BATCH, total), total });
      }

      setSummary(totals);
      toast.success('Importación terminada', {
        description: `${totals.created} creados, ${totals.updated} actualizados`,
      });
    } catch (error) {
      toast.error('La importación falló', { description: errorMessage(error) });
    } finally {
      setProgress(null);
    }
  };

  const downloadTemplate = () => {
    // El BOM hace que Excel abra el CSV en UTF-8 y no destroce los acentos.
    const blob = new Blob([`\uFEFF${PLANTILLA}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'plantilla-articulos.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent
        title="Importar artículos"
        description="Desde un CSV exportado de Excel o de tu sistema anterior."
        size="xl"
        footer={
          summary ? (
            <Button variant="primary" size="sm" onClick={() => onOpenChange(false)}>
              Cerrar
            </Button>
          ) : (
            <>
              <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={Boolean(progress)}
                disabled={!rows.length || missing.length > 0}
                onClick={() => void run()}
              >
                {progress
                  ? `Importando ${progress.done} de ${progress.total}…`
                  : `Importar ${rows.length || ''} filas`}
              </Button>
            </>
          )
        }
      >
        {summary ? (
          <ImportSummary summary={summary} />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-subtle/60 px-4 py-3">
              <div className="flex items-center gap-2.5 text-[13px] text-ink-soft">
                <FileSpreadsheet className="size-4 text-ink-faint" aria-hidden />
                {fileName || 'Ningún archivo seleccionado'}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" icon={<Download />} onClick={downloadTemplate}>
                  Plantilla
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Upload />}
                  onClick={() => fileRef.current?.click()}
                >
                  Elegir archivo
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void onFile(file);
                  }}
                />
              </div>
            </div>

            {!rows.length ? (
              <Notice tone="brand" title="Cómo preparar el archivo">
                Guarda tu hoja de cálculo como CSV. La primera fila deben ser los encabezados.
                Reconozco los nombres habituales en español, así que normalmente no hay que tocar
                nada. Solo <strong>SKU</strong> y <strong>Nombre</strong> son obligatorios.
              </Notice>
            ) : (
              <>
                <div>
                  <Label className="mb-2 block">Correspondencia de columnas</Label>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {FIELDS.map((field) => (
                      <div key={field.key} className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-ink-muted">
                          {field.label}
                          {field.required ? <span className="text-critical"> *</span> : null}
                        </span>
                        <SelectRoot
                          value={mapping?.[field.key] ?? IGNORE}
                          onValueChange={(value) =>
                            setMapping((current) =>
                              current ? { ...current, [field.key]: value } : current,
                            )
                          }
                        >
                          <SelectTrigger
                            className="h-8 text-[13px]"
                            invalid={field.required && mapping?.[field.key] === IGNORE}
                            aria-label={field.label}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={IGNORE}>No importar</SelectItem>
                            {headers.map((header) => (
                              <SelectItem key={header} value={header}>
                                {header}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </SelectRoot>
                      </div>
                    ))}
                  </div>
                </div>

                {missing.length ? (
                  <Notice tone="critical">
                    Falta asignar: <strong>{missing.join(', ')}</strong>.
                  </Notice>
                ) : null}

                <div>
                  <Label className="mb-2 block">
                    Vista previa · {rows.length} filas detectadas
                  </Label>
                  <div className="overflow-hidden rounded-md border border-line">
                    <TableWrap>
                      <Table>
                        <THead>
                          <tr>
                            {headers.map((header) => (
                              <TH key={header}>{header}</TH>
                            ))}
                          </tr>
                        </THead>
                        <TBody>
                          {rows.slice(0, 5).map((row, index) => (
                            <TR key={index}>
                              {headers.map((header, cell) => (
                                <TD key={header} className="text-[12px] whitespace-nowrap">
                                  {row[cell] ?? ''}
                                </TD>
                              ))}
                            </TR>
                          ))}
                        </TBody>
                      </Table>
                    </TableWrap>
                  </div>
                </div>

                <Notice tone="caution">
                  Las filas cuyo SKU ya exista se <strong>actualizan</strong>, no se duplican. La
                  existencia inicial se carga como una entrada real, para que quede su línea en el
                  kardex.
                </Notice>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ImportSummary({ summary }: { summary: ImportItemsResult }) {
  const clean = summary.errors.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-md',
            clean ? 'bg-positive-soft text-positive' : 'bg-caution-soft text-caution',
          )}
          aria-hidden
        >
          {clean ? <CheckCircle2 className="size-4.5" /> : <AlertCircle className="size-4.5" />}
        </span>
        <div>
          <p className="text-[15px] font-semibold text-ink">
            {clean ? 'Importación completada' : 'Importación completada con avisos'}
          </p>
          <p className="mt-0.5 text-[13px] text-ink-muted">
            {summary.created} artículos creados · {summary.updated} actualizados
            {summary.errors.length ? ` · ${summary.errors.length} filas con error` : ''}
          </p>
        </div>
      </div>

      {summary.errors.length ? (
        <div className="overflow-hidden rounded-md border border-critical-line">
          <TableWrap className="max-h-64 overflow-y-auto">
            <Table>
              <THead>
                <tr>
                  <TH className="w-16">Fila</TH>
                  <TH className="w-40">SKU</TH>
                  <TH>Motivo</TH>
                </tr>
              </THead>
              <TBody>
                {summary.errors.map((error) => (
                  <TR key={`${error.row}-${error.sku}`}>
                    <TD className="text-[12px] text-ink-muted tabular-nums">{error.row}</TD>
                    <TD className="font-mono text-[12px]">{error.sku}</TD>
                    <TD className="text-[12px] text-critical">{error.message}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </div>
      ) : null}
    </div>
  );
}
