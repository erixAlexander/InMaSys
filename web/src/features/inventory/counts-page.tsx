import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Plus,
  Scale,
  TriangleAlert,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel, Stat } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, LoadingBlock, Notice } from '@/components/ui/feedback';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSession } from '@/features/auth/use-session';
import { useMyTenant } from '@/features/tenant/tenant-api';
import {
  buildLotId,
  buildStockId,
  COUNT_STATUS_LABEL,
  normalizeLotCode,
  type CountStatus,
} from '@shared/inventory';
import { useCategories, useLocations, useReasons } from './inventory-api';
import { ItemPicker } from './item-picker';
import type { ItemDoc } from './operations-api';
import {
  useAddCountLine,
  useApplyCount,
  useCancelCount,
  useCountLines,
  useCounts,
  useOpenCount,
  useSaveCountLine,
  type CountDoc,
  type CountLineDoc,
} from './counts-api';

const ALL = '__all__';

const STATUS_TONE: Record<CountStatus, 'brand' | 'positive' | 'neutral'> = {
  open: 'brand',
  applied: 'positive',
  cancelled: 'neutral',
};

// ============================================================== listado

export function CountsPage() {
  const navigate = useNavigate();
  const { data: counts, isLoading } = useCounts();
  const [openDialog, setOpenDialog] = useState(false);

  const inProgress = counts?.find((count) => count.status === 'open');

  return (
    <>
      <PageHeader
        title="Conteos físicos"
        description="Cuenta lo que hay en el almacén y deja que el sistema genere los ajustes."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setOpenDialog(true)}>
            Nuevo conteo
          </Button>
        }
      />

      {inProgress ? (
        <div className="mb-5">
          <Notice tone="brand" title={`Conteo ${inProgress.folio} en captura`}>
            Hay un conteo abierto en {inProgress.locationName}.{' '}
            <Link
              to={`/app/inventario/conteos/${inProgress.id}`}
              className="font-medium text-brand underline underline-offset-2"
            >
              Continuar la captura
            </Link>
          </Notice>
        </div>
      ) : null}

      <Panel>
        {isLoading ? (
          <LoadingBlock />
        ) : !counts?.length ? (
          <EmptyState
            icon={<ClipboardList />}
            title="Sin conteos"
            description="Al abrir un conteo se toma una foto de las existencias del almacén. Capturar cantidades no mueve nada hasta que lo apliques."
            action={
              <Button variant="primary" size="sm" icon={<Plus />} onClick={() => setOpenDialog(true)}>
                Nuevo conteo
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Folio</TH>
                  <TH>Almacén</TH>
                  <TH>Alcance</TH>
                  <TH>Estado</TH>
                  <TH className="text-right">Líneas</TH>
                  <TH className="text-right">Ajustes</TH>
                  <TH>Abierto</TH>
                </tr>
              </THead>
              <TBody>
                {counts.map((count) => (
                  <TR
                    key={count.id}
                    interactive
                    onClick={() => navigate(`/app/inventario/conteos/${count.id}`)}
                  >
                    <TD className="font-mono text-[12px] font-medium text-ink">{count.folio}</TD>
                    <TD className="text-[13px] text-ink">{count.locationName}</TD>
                    <TD className="text-[13px] text-ink-soft">
                      {count.categoryName ?? 'Todo el almacén'}
                    </TD>
                    <TD>
                      <Badge tone={STATUS_TONE[count.status]} dot>
                        {COUNT_STATUS_LABEL[count.status]}
                      </Badge>
                    </TD>
                    <TD className="text-right text-[13px] tabular-nums text-ink-soft">
                      {count.lineCount}
                    </TD>
                    <TD className="text-right text-[13px] tabular-nums text-ink-soft">
                      {count.status === 'applied' ? count.adjustments : '—'}
                    </TD>
                    <TD className="text-[12px] whitespace-nowrap text-ink-muted">
                      {formatDateTime(count.createdAt)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <OpenCountDialog
        open={openDialog}
        onOpenChange={setOpenDialog}
        onOpened={(countId) => navigate(`/app/inventario/conteos/${countId}`)}
      />
    </>
  );
}

function OpenCountDialog({
  open,
  onOpenChange,
  onOpened,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpened: (countId: string) => void;
}) {
  const { tenantId } = useSession();
  const { data: locations } = useLocations();
  const { data: categories } = useCategories();
  const openCount = useOpenCount();

  const [locationId, setLocationId] = useState('');
  const [categoryId, setCategoryId] = useState(ALL);
  const [notes, setNotes] = useState('');

  const usable = (locations ?? []).filter((location) => location.active);

  const submit = async () => {
    if (!tenantId || !locationId) {
      toast.error('Elige el almacén que vas a contar');
      return;
    }
    try {
      const result = await openCount.mutateAsync({
        tenantId,
        locationId,
        categoryId: categoryId === ALL ? null : categoryId,
        notes,
      });
      toast.success(`Conteo ${result.folio} abierto`, {
        description: `${result.lineCount} líneas por contar`,
      });
      onOpenChange(false);
      onOpened(result.countId);
    } catch (error) {
      toast.error('No se pudo abrir el conteo', { description: errorMessage(error) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Nuevo conteo físico"
        description="Se toma una foto de las existencias actuales. Nada se mueve hasta que apliques el conteo."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={openCount.isPending}
              onClick={() => void submit()}
            >
              Abrir conteo
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Almacén" required>
            {({ id }) => (
              <SelectRoot value={locationId} onValueChange={setLocationId}>
                <SelectTrigger id={id}>
                  <SelectValue placeholder="Elige el almacén" />
                </SelectTrigger>
                <SelectContent>
                  {usable.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </SelectRoot>
            )}
          </Field>

          <Field
            label="Alcance"
            hint="Contar por categoría permite repartir el trabajo en varias sesiones."
          >
            {({ id }) => (
              <SelectRoot value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger id={id}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todo el almacén</SelectItem>
                  {(categories ?? []).map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </SelectRoot>
            )}
          </Field>

          <Field label="Notas">
            {({ id }) => (
              <Textarea
                id={id}
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Conteo trimestral, revisión por auditoría…"
              />
            )}
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================== captura

export function CountDetailPage() {
  const { countId } = useParams<{ countId: string }>();
  const navigate = useNavigate();
  const { tenantId } = useSession();
  const { data: tenant } = useMyTenant();
  const { data: counts } = useCounts();
  const { data: lines, isLoading } = useCountLines(countId);
  const { data: reasons } = useReasons();

  const saveLine = useSaveCountLine(countId ?? '');
  const cancelCount = useCancelCount();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const applyCount = useApplyCount((done, total) => setProgress({ done, total }));

  const [confirmApply, setConfirmApply] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [onlyPending, setOnlyPending] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const locale = tenant?.settings?.locale ?? 'es-MX';
  const count: CountDoc | undefined = counts?.find((c) => c.id === countId);
  const editable = count?.status === 'open';

  const countReason = useMemo(
    () => (reasons ?? []).find((r) => r.type === 'adjust' && /conteo/i.test(r.label)),
    [reasons],
  );

  const stats = useMemo(() => {
    const list = lines ?? [];
    const counted = list.filter((line) => line.countedQty !== null);
    const diffs = counted.filter((line) => (line.countedQty ?? 0) !== line.expectedQty);
    return { total: list.length, counted: counted.length, diffs: diffs.length };
  }, [lines]);

  const visible = useMemo(() => {
    const list = lines ?? [];
    return onlyPending ? list.filter((line) => line.countedQty === null) : list;
  }, [lines, onlyPending]);

  const apply = async () => {
    if (!tenantId || !countId) return;
    try {
      const totals = await applyCount.mutateAsync({
        tenantId,
        countId,
        reasonId: countReason?.id ?? null,
      });
      toast.success('Conteo aplicado', {
        description: `${totals.adjustments} ajuste(s) generados`,
      });
      if (totals.drifted > 0) {
        toast.warning(`${totals.drifted} línea(s) cambiaron durante el conteo`, {
          description: 'Se ajustaron contra la existencia del momento de aplicar.',
        });
      }
      setConfirmApply(false);
    } catch (error) {
      toast.error('No se pudo aplicar', { description: errorMessage(error) });
    } finally {
      setProgress(null);
    }
  };

  if (!count && !isLoading) {
    return (
      <EmptyState
        icon={<ClipboardList />}
        title="Conteo no encontrado"
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link to="/app/inventario/conteos">Volver</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <Link
        to="/app/inventario/conteos"
        className="mb-5 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Conteos
      </Link>

      <PageHeader
        title={count?.folio ?? 'Conteo'}
        description={
          count
            ? `${count.locationName} · ${count.categoryName ?? 'Todo el almacén'}`
            : undefined
        }
        actions={
          editable ? (
            <>
              <Button
                variant="secondary"
                icon={<X />}
                onClick={() => setConfirmCancel(true)}
                disabled={applyCount.isPending}
              >
                Cancelar conteo
              </Button>
              <Button
                variant="primary"
                icon={<Check />}
                loading={applyCount.isPending}
                disabled={stats.counted === 0}
                onClick={() => setConfirmApply(true)}
              >
                {progress ? `Aplicando ${progress.done}/${progress.total}…` : 'Aplicar conteo'}
              </Button>
            </>
          ) : count ? (
            <Badge tone={STATUS_TONE[count.status]} dot>
              {COUNT_STATUS_LABEL[count.status]}
            </Badge>
          ) : undefined
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Líneas" value={formatNumber(stats.total, locale)} icon={<ClipboardList />} />
        <Stat
          label="Contadas"
          value={`${formatNumber(stats.counted, locale)} / ${formatNumber(stats.total, locale)}`}
          icon={<Check />}
        />
        <Stat
          label="Con diferencia"
          value={formatNumber(stats.diffs, locale)}
          hint="Generarán un ajuste al aplicar"
          icon={<Scale />}
        />
      </div>

      {editable ? (
        <div className="mb-5">
          <Notice tone="brand">
            Escribe la cantidad que <strong>realmente</strong> hay. Una línea que dejes en blanco
            no se toca: no es lo mismo &laquo;no la conté&raquo; que &laquo;hay cero&raquo;.
          </Notice>
        </div>
      ) : null}

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <span className="text-[13px] text-ink-muted">
            {visible.length} de {stats.total} líneas
          </span>
          <div className="flex gap-2">
            {editable ? (
              <Button size="sm" variant="secondary" icon={<Plus />} onClick={() => setAddOpen(true)}>
                Encontré algo no registrado
              </Button>
            ) : null}
            <Button
              size="sm"
              variant={onlyPending ? 'primary' : 'secondary'}
              onClick={() => setOnlyPending((current) => !current)}
            >
              {onlyPending ? 'Ver todas' : 'Solo pendientes'}
            </Button>
          </div>
        </div>

        {isLoading ? (
          <LoadingBlock />
        ) : !visible.length ? (
          <EmptyState
            icon={<ClipboardList />}
            title={onlyPending ? 'No quedan líneas pendientes' : 'Este conteo no tiene líneas'}
            description={
              onlyPending ? undefined : 'El almacén no tenía existencias cuando se abrió el conteo.'
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Artículo</TH>
                  <TH>Lote</TH>
                  <TH className="text-right">Sistema</TH>
                  <TH className="w-36 text-right">Contado</TH>
                  <TH className="text-right">Diferencia</TH>
                </tr>
              </THead>
              <TBody>
                {visible.map((line) => (
                  <CountLineRow
                    key={line.id}
                    line={line}
                    locale={locale}
                    editable={editable}
                    onSave={(countedQty) =>
                      saveLine.mutate({ lineId: line.id, countedQty })
                    }
                  />
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      {count && countId ? (
        <AddFoundLineDialog
          open={addOpen}
          onOpenChange={setAddOpen}
          countId={countId}
          locationId={count.locationId}
          existingLineIds={new Set((lines ?? []).map((line) => line.id))}
        />
      ) : null}

      <ConfirmDialog
        open={confirmApply}
        onOpenChange={setConfirmApply}
        title="Aplicar el conteo"
        description={
          <>
            Se generará un ajuste por cada una de las{' '}
            <strong className="text-ink">{stats.diffs}</strong> líneas con diferencia, cada uno con
            su folio en el kardex. Las {stats.total - stats.counted} líneas sin contar no se tocan.
            <br />
            <br />
            El ajuste se calcula contra la existencia del momento de aplicar, no contra la foto
            inicial: el conteo físico es la verdad.
          </>
        }
        confirmLabel="Aplicar"
        loading={applyCount.isPending}
        onConfirm={() => void apply()}
      />

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        tone="danger"
        title="Cancelar el conteo"
        description="Se descarta la hoja de trabajo. Las existencias quedan como están y no se genera ningún ajuste."
        confirmLabel="Cancelar conteo"
        loading={cancelCount.isPending}
        onConfirm={async () => {
          if (!tenantId || !countId) return;
          try {
            await cancelCount.mutateAsync({ tenantId, countId });
            toast.success('Conteo cancelado');
            navigate('/app/inventario/conteos');
          } catch (error) {
            toast.error('No se pudo cancelar', { description: errorMessage(error) });
          }
        }}
      />
    </>
  );
}

/**
 * Añade una línea para mercancía hallada que el sistema no tenía registrada.
 *
 * Nace con existencia esperada cero, así que al aplicar el conteo la diferencia
 * es toda la cantidad encontrada y se registra como un ajuste al alza. Es el
 * caso del sobrante que aparece en un rincón del almacén.
 */
function AddFoundLineDialog({
  open,
  onOpenChange,
  countId,
  locationId,
  existingLineIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  countId: string;
  locationId: string;
  existingLineIds: Set<string>;
}) {
  const addLine = useAddCountLine(countId);
  const [item, setItem] = useState<ItemDoc | null>(null);
  const [lotCode, setLotCode] = useState('');
  const [qty, setQty] = useState('');
  const [error, setError] = useState<string | null>(null);

  const needsLot = item?.tracking === 'lot';

  const submit = async () => {
    setError(null);
    if (!item) return setError('Elige un artículo.');
    if (needsLot && !lotCode.trim()) return setError('Este artículo exige indicar el lote.');
    if (!qty || Number(qty) <= 0) return setError('Escribe la cantidad encontrada.');

    const code = needsLot ? normalizeLotCode(lotCode) : null;
    const lineId = buildStockId(item.id, locationId, code);

    if (existingLineIds.has(lineId)) {
      return setError('Esa combinación ya está en la hoja de conteo. Búscala en la lista.');
    }

    try {
      await addLine.mutateAsync({
        lineId,
        itemId: item.id,
        itemSku: item.sku,
        itemName: item.name,
        baseUnit: item.baseUnit,
        lotId: code ? buildLotId(item.id, code) : null,
        lotCode: code,
        countedQty: Number(qty),
      });
      toast.success('Línea añadida al conteo');
      setItem(null);
      setLotCode('');
      setQty('');
      onOpenChange(false);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Mercancía no registrada"
        description="Aparece en el almacén pero el sistema no la tenía. Se sumará como ajuste al aplicar el conteo."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={addLine.isPending}
              onClick={() => void submit()}
            >
              Añadir
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Artículo" required>
            {() => <ItemPicker value={item} onChange={setItem} autoFocus />}
          </Field>

          {needsLot ? (
            <Field label="Lote" required>
              {({ id }) => (
                <Input
                  id={id}
                  value={lotCode}
                  onChange={(event) => setLotCode(event.target.value)}
                  className="font-mono text-[13px] uppercase"
                  placeholder="L-2026-A"
                />
              )}
            </Field>
          ) : null}

          <Field label="Cantidad encontrada" required>
            {({ id }) => (
              <Input
                id={id}
                type="number"
                step="any"
                min={0}
                value={qty}
                onChange={(event) => setQty(event.target.value)}
              />
            )}
          </Field>

          {error ? <Notice tone="critical">{error}</Notice> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CountLineRow({
  line,
  locale,
  editable,
  onSave,
}: {
  line: CountLineDoc;
  locale: string;
  editable: boolean;
  onSave: (countedQty: number | null) => void;
}) {
  const [draft, setDraft] = useState(
    line.countedQty === null || line.countedQty === undefined ? '' : String(line.countedQty),
  );

  const counted = draft === '' ? null : Number(draft);
  const difference = counted === null ? null : counted - line.expectedQty;

  return (
    <TR>
      <TD>
        <span className="block truncate text-[13px] font-medium text-ink">{line.itemName}</span>
        <span className="block truncate font-mono text-[11px] text-ink-muted">{line.itemSku}</span>
      </TD>
      <TD className="font-mono text-[12px] text-ink-soft">{line.lotCode ?? '—'}</TD>
      <TD className="text-right text-[13px] text-ink-soft tabular-nums">
        {formatNumber(line.expectedQty, locale)}
        <span className="ml-1 text-[10px] text-ink-faint">{line.baseUnit}</span>
      </TD>
      <TD>
        {editable ? (
          <Input
            type="number"
            step="any"
            min={0}
            value={draft}
            aria-label={`Contado de ${line.itemName}`}
            className="h-8 text-right text-[13px]"
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => onSave(draft === '' ? null : Number(draft))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
            }}
          />
        ) : (
          <span className="block text-right text-[13px] tabular-nums text-ink">
            {line.countedQty === null ? '—' : formatNumber(line.countedQty, locale)}
          </span>
        )}
      </TD>
      <TD className="text-right">
        {difference === null ? (
          <span className="text-[13px] text-ink-faint">—</span>
        ) : difference === 0 ? (
          <span className="inline-flex items-center gap-1 text-[13px] text-positive">
            <Check className="size-3.5" aria-hidden />
            Cuadra
          </span>
        ) : (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-[13px] font-medium tabular-nums',
              difference > 0 ? 'text-caution' : 'text-critical',
            )}
          >
            <TriangleAlert className="size-3.5" aria-hidden />
            {difference > 0 ? '+' : '−'}
            {formatNumber(Math.abs(difference), locale)}
          </span>
        )}
      </TD>
    </TR>
  );
}

