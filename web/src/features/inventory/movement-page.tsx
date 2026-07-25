import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  CalendarClock,
  CheckCircle2,
  Package,
  SlidersHorizontal,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { EmptyState, LoadingBlock, Notice } from '@/components/ui/feedback';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSession } from '@/features/auth/use-session';
import { useMyTenant } from '@/features/tenant/tenant-api';
import { MOVEMENT_TYPE_LABEL, type MovementType } from '@shared/inventory';
import { ItemPicker } from './item-picker';
import { useLocations, usePostMovement, useReasons } from './inventory-api';
import { useStockByItem, type ItemDoc, type StockDoc } from './operations-api';

const NONE = '__none__';

const COPY: Record<
  MovementType,
  { title: string; description: string; action: string; icon: typeof Package }
> = {
  in: {
    title: 'Entradas',
    description: 'Recepción de mercancía. El costo que captures recalcula el promedio del artículo.',
    action: 'Registrar entrada',
    icon: ArrowDownToLine,
  },
  out: {
    title: 'Salidas',
    description: 'Ventas, consumos y mermas. Se valoran al costo promedio vigente.',
    action: 'Registrar salida',
    icon: ArrowUpFromLine,
  },
  adjust: {
    title: 'Ajustes',
    description: 'Correcciones de existencia. El motivo es obligatorio: un ajuste sin explicación es un agujero contable.',
    action: 'Registrar ajuste',
    icon: SlidersHorizontal,
  },
  transfer: {
    title: 'Traspasos',
    description: 'Movimiento entre almacenes. No cambia la existencia total ni el costo.',
    action: 'Registrar traspaso',
    icon: ArrowLeftRight,
  },
};

interface LastResult {
  folio: string;
  itemName: string;
  qty: number;
  unit: string;
  balanceQty: number;
}

/**
 * Captura de movimientos.
 *
 * Una sola pantalla para los cuatro tipos: cambian los campos, no el flujo.
 * Cuatro copias divergirían en cuanto alguien arreglara un detalle en una sola.
 *
 * Usa estado local en lugar de react-hook-form a propósito: aquí lo que importa
 * es el ciclo de captura rápida —escanear, cantidad, Enter, siguiente— y eso
 * pide control directo del foco y de qué se conserva entre movimientos.
 */
export function MovementPage({ type }: { type: MovementType }) {
  const copy = COPY[type];
  const Icon = copy.icon;

  const { tenantId } = useSession();
  const { data: tenant } = useMyTenant();
  const { data: locations } = useLocations();
  const { data: reasons } = useReasons();
  const post = usePostMovement();

  const [item, setItem] = useState<ItemDoc | null>(null);
  const [locationId, setLocationId] = useState('');
  const [toLocationId, setToLocationId] = useState('');
  const [lotCode, setLotCode] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [qty, setQty] = useState('');
  const [packCode, setPackCode] = useState(NONE);
  const [unitCost, setUnitCost] = useState('');
  const [direction, setDirection] = useState<'increase' | 'decrease'>('decrease');
  const [reasonId, setReasonId] = useState(NONE);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<LastResult | null>(null);

  const currency = tenant?.settings?.currency ?? 'MXN';
  const locale = tenant?.settings?.locale ?? 'es-MX';

  const usable = useMemo(
    () => (locations ?? []).filter((location) => location.active),
    [locations],
  );

  // El almacén por defecto se propone solo, y se conserva entre capturas.
  useEffect(() => {
    if (locationId || !usable.length) return;
    setLocationId((usable.find((location) => location.isDefault) ?? usable[0])?.id ?? '');
  }, [usable, locationId]);

  const { data: stock, isLoading: loadingStock } = useStockByItem(item?.id ?? null);

  const lotsHere = useMemo(() => {
    if (!stock || !locationId) return [] as StockDoc[];
    return stock.filter((row) => row.locationId === locationId && row.qty > 0);
  }, [stock, locationId]);

  const availableHere = useMemo(() => {
    if (!stock || !locationId) return 0;
    return stock
      .filter((row) => row.locationId === locationId)
      .filter((row) => (item?.tracking === 'lot' && lotCode ? row.lotCode === lotCode : true))
      .reduce((sum, row) => sum + row.qty, 0);
  }, [stock, locationId, lotCode, item]);

  const needsLot = item?.tracking === 'lot';
  const picksExistingLot = needsLot && type !== 'in';
  const isTransfer = type === 'transfer';

  // Al recibir, la caducidad se propone a partir de la vida útil del artículo.
  useEffect(() => {
    if (type !== 'in' || !item?.shelfLifeDays || expiresAt) return;
    const date = new Date();
    date.setDate(date.getDate() + item.shelfLifeDays);
    setExpiresAt(date.toISOString().slice(0, 10));
  }, [type, item, expiresAt]);

  const typeReasons = useMemo(
    () => (reasons ?? []).filter((reason) => reason.active && reason.type === type),
    [reasons, type],
  );

  const packs = item?.packs ?? [];
  const factor = packCode === NONE ? 1 : (packs.find((p) => p.code === packCode)?.factor ?? 1);
  const baseQty = Number(qty || 0) * factor;

  const reset = (keepContext: boolean) => {
    setItem(null);
    setQty('');
    setLotCode('');
    setExpiresAt('');
    setPackCode(NONE);
    setUnitCost('');
    setError(null);
    if (!keepContext) {
      setReference('');
      setNote('');
      setReasonId(NONE);
    }
  };

  const submit = async () => {
    setError(null);
    if (!tenantId) return;

    if (!item) return setError('Elige un artículo.');
    if (!locationId) return setError('Elige el almacén.');
    if (isTransfer && !toLocationId) return setError('Elige el almacén de destino.');
    if (isTransfer && toLocationId === locationId) {
      return setError('El destino debe ser distinto del origen.');
    }
    if (!qty || Number(qty) <= 0) return setError('Escribe una cantidad mayor que cero.');
    if (needsLot && !lotCode) return setError('Este artículo exige indicar el lote.');
    if (type === 'in' && unitCost === '') return setError('El costo unitario es obligatorio.');
    if (type === 'adjust' && reasonId === NONE) return setError('Elige el motivo del ajuste.');

    try {
      const result = await post.mutateAsync({
        tenantId,
        type,
        itemId: item.id,
        locationId,
        toLocationId: isTransfer ? toLocationId : null,
        qty: Number(qty),
        packCode: packCode === NONE ? null : packCode,
        direction,
        lotCode: needsLot ? lotCode : null,
        expiresAt: needsLot && expiresAt ? expiresAt : null,
        unitCost: type === 'in' ? Number(unitCost) : null,
        reasonId: reasonId === NONE ? null : reasonId,
        reference,
        note,
      });

      setLast({
        folio: result.folio,
        itemName: item.name,
        qty: baseQty,
        unit: item.baseUnit,
        balanceQty: result.balanceQty,
      });
      toast.success(`${MOVEMENT_TYPE_LABEL[type]} ${result.folio}`, {
        description: `${item.name} · saldo ${formatNumber(result.balanceQty, locale)} ${item.baseUnit}`,
      });
      reset(true);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <>
      <PageHeader title={copy.title} description={copy.description} />

      {last ? (
        <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-md border border-positive-line bg-positive-soft px-3.5 py-2.5 text-[13px]">
          <CheckCircle2 className="size-4 shrink-0 text-positive" aria-hidden />
          <span className="text-ink-soft">
            <span className="font-mono font-medium text-ink">{last.folio}</span> · {last.itemName}{' '}
            · {formatNumber(last.qty, locale)} {last.unit} · saldo{' '}
            <strong className="text-ink">{formatNumber(last.balanceQty, locale)}</strong>
          </span>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-start">
        <Panel>
          <PanelHeader
            title={
              <span className="flex items-center gap-2">
                <Icon className="size-4 text-brand" aria-hidden />
                Nuevo movimiento
              </span>
            }
          />
          <PanelBody className="flex flex-col gap-4">
            <Field label="Artículo" required>
              {() => <ItemPicker value={item} onChange={setItem} autoFocus invalid={false} />}
            </Field>

            <div className={cn('grid gap-4', isTransfer ? 'sm:grid-cols-2' : undefined)}>
              <Field label={isTransfer ? 'Almacén de origen' : 'Almacén'} required>
                {({ id }) => (
                  <SelectRoot value={locationId} onValueChange={setLocationId}>
                    <SelectTrigger id={id}>
                      <SelectValue placeholder="Elige un almacén" />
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

              {isTransfer ? (
                <Field label="Almacén de destino" required>
                  {({ id }) => (
                    <SelectRoot value={toLocationId} onValueChange={setToLocationId}>
                      <SelectTrigger id={id}>
                        <SelectValue placeholder="Elige el destino" />
                      </SelectTrigger>
                      <SelectContent>
                        {usable
                          .filter((location) => location.id !== locationId)
                          .map((location) => (
                            <SelectItem key={location.id} value={location.id}>
                              {location.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </SelectRoot>
                  )}
                </Field>
              ) : null}
            </div>

            {needsLot ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Lote"
                  hint={picksExistingLot ? 'Solo los lotes con existencia aquí.' : undefined}
                  required
                >
                  {({ id }) =>
                    picksExistingLot ? (
                      <SelectRoot value={lotCode} onValueChange={setLotCode}>
                        <SelectTrigger id={id}>
                          <SelectValue placeholder="Elige el lote" />
                        </SelectTrigger>
                        <SelectContent>
                          {lotsHere.length === 0 ? (
                            <SelectItem value={NONE} disabled>
                              Sin lotes con existencia
                            </SelectItem>
                          ) : (
                            lotsHere.map((row) => (
                              <SelectItem
                                key={row.id}
                                value={row.lotCode ?? ''}
                                description={`${formatNumber(row.qty, locale)} ${item?.baseUnit ?? ''}${
                                  row.expiresAt ? ` · vence ${formatDate(row.expiresAt, locale)}` : ''
                                }`}
                              >
                                {row.lotCode}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </SelectRoot>
                    ) : (
                      <Input
                        id={id}
                        value={lotCode}
                        onChange={(event) => setLotCode(event.target.value)}
                        placeholder="L-2026-A"
                        className="font-mono text-[13px] uppercase"
                      />
                    )
                  }
                </Field>

                {type === 'in' ? (
                  <Field label="Caducidad" hint="Se propone según la vida útil del artículo.">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="date"
                        value={expiresAt}
                        onChange={(event) => setExpiresAt(event.target.value)}
                        prefix={<CalendarClock />}
                      />
                    )}
                  </Field>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Cantidad"
                hint={
                  packCode !== NONE && qty
                    ? `Equivale a ${formatNumber(baseQty, locale)} ${item?.baseUnit ?? ''}`
                    : undefined
                }
                required
              >
                {({ id }) => (
                  <div className="flex gap-2">
                    <Input
                      id={id}
                      type="number"
                      step="any"
                      min={0}
                      value={qty}
                      onChange={(event) => setQty(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void submit();
                        }
                      }}
                      className="flex-1"
                    />
                    {packs.length > 0 ? (
                      <SelectRoot value={packCode} onValueChange={setPackCode}>
                        <SelectTrigger className="w-36" aria-label="Presentación">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>{item?.baseUnit}</SelectItem>
                          {packs.map((pack) => (
                            <SelectItem
                              key={pack.code}
                              value={pack.code}
                              description={`× ${pack.factor}`}
                            >
                              {pack.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </SelectRoot>
                    ) : null}
                  </div>
                )}
              </Field>

              {type === 'in' ? (
                <Field label="Costo unitario" hint="Recalcula el costo promedio." required>
                  {({ id }) => (
                    <Input
                      id={id}
                      type="number"
                      step="any"
                      min={0}
                      value={unitCost}
                      onChange={(event) => setUnitCost(event.target.value)}
                    />
                  )}
                </Field>
              ) : null}

              {type === 'adjust' ? (
                <Field label="Sentido" required>
                  {({ id }) => (
                    <SelectRoot
                      value={direction}
                      onValueChange={(value) => setDirection(value as 'increase' | 'decrease')}
                    >
                      <SelectTrigger id={id}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="increase" description="Sobra mercancía">
                          Aumentar existencia
                        </SelectItem>
                        <SelectItem value="decrease" description="Falta mercancía">
                          Disminuir existencia
                        </SelectItem>
                      </SelectContent>
                    </SelectRoot>
                  )}
                </Field>
              ) : null}
            </div>

            {!isTransfer ? (
              <Field label="Motivo" required={type === 'adjust'}>
                {({ id }) => (
                  <SelectRoot value={reasonId} onValueChange={setReasonId}>
                    <SelectTrigger id={id}>
                      <SelectValue placeholder="Elige un motivo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Sin motivo</SelectItem>
                      {typeReasons.map((reason) => (
                        <SelectItem key={reason.id} value={reason.id}>
                          {reason.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </SelectRoot>
                )}
              </Field>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Referencia" hint="Factura, orden o remisión.">
                {({ id }) => (
                  <Input
                    id={id}
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                  />
                )}
              </Field>
              <Field label="Nota">
                {({ id }) => (
                  <Textarea
                    id={id}
                    rows={1}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                )}
              </Field>
            </div>

            {error ? <Notice tone="critical">{error}</Notice> : null}

            <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
              <Button variant="ghost" size="sm" onClick={() => reset(false)}>
                Limpiar
              </Button>
              <Button
                variant="primary"
                loading={post.isPending}
                icon={<Icon />}
                onClick={() => void submit()}
              >
                {copy.action}
              </Button>
            </div>
          </PanelBody>
        </Panel>

        <Panel className="lg:sticky lg:top-6">
          <PanelHeader
            title="Existencia del artículo"
            description={item ? undefined : 'Elige un artículo para verla.'}
            actions={
              item && locationId ? (
                <Badge tone={availableHere > 0 ? 'positive' : 'caution'}>
                  {formatNumber(availableHere, locale)} aquí
                </Badge>
              ) : undefined
            }
          />
          {!item ? (
            <EmptyState icon={<Package />} title="Sin artículo seleccionado" />
          ) : loadingStock ? (
            <LoadingBlock />
          ) : !stock?.length ? (
            <EmptyState
              icon={<Package />}
              title="Sin existencias"
              description="Este artículo todavía no tiene movimientos registrados."
            />
          ) : (
            <>
              <TableWrap>
                <Table>
                  <THead>
                    <tr>
                      <TH>Almacén</TH>
                      {needsLot ? <TH>Lote</TH> : null}
                      <TH className="text-right">Cantidad</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {stock
                      .filter((row) => row.qty !== 0)
                      .map((row) => (
                        <TR key={row.id}>
                          <TD className="text-[13px]">{row.locationName}</TD>
                          {needsLot ? (
                            <TD className="font-mono text-[12px]">
                              {row.lotCode ?? '—'}
                              {row.expiresAt ? (
                                <span className="block font-sans text-[11px] text-ink-muted">
                                  vence {formatDate(row.expiresAt, locale)}
                                </span>
                              ) : null}
                            </TD>
                          ) : null}
                          <TD className="text-right text-[13px] tabular-nums">
                            {formatNumber(row.qty, locale)}
                          </TD>
                        </TR>
                      ))}
                  </TBody>
                </Table>
              </TableWrap>
              <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[13px]">
                <span className="text-ink-muted">Costo promedio</span>
                <span className="font-medium text-ink tabular-nums">
                  {formatCurrency(item.cost ?? 0, currency, locale)}
                </span>
              </div>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}

export function InboundPage() {
  return <MovementPage type="in" />;
}
export function OutboundPage() {
  return <MovementPage type="out" />;
}
export function AdjustPage() {
  return <MovementPage type="adjust" />;
}
export function TransferPage() {
  return <MovementPage type="transfer" />;
}
