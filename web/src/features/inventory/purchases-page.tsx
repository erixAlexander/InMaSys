import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  PackageCheck,
  Plus,
  Send,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader, Stat } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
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
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { useSession } from '@/features/auth/use-session';
import { useMyTenant } from '@/features/tenant/tenant-api';
import {
  extraCostRate,
  landedUnitCost,
  PURCHASE_STATUS_LABEL,
  type PurchaseStatus,
} from '@shared/inventory';
import { useLocations, useSuppliers } from './inventory-api';
import { ItemPicker } from './item-picker';
import type { ItemDoc } from './operations-api';
import {
  useCancelPurchaseOrder,
  usePurchaseLines,
  usePurchaseOrders,
  useReceivePurchase,
  useSavePurchaseOrder,
  useSendPurchaseOrder,
  type PurchaseLineDoc,
} from './purchases-api';

const STATUS_TONE: Record<PurchaseStatus, 'neutral' | 'brand' | 'caution' | 'positive'> = {
  draft: 'neutral',
  sent: 'brand',
  partial: 'caution',
  received: 'positive',
  cancelled: 'neutral',
};

function useRegional() {
  const { data: tenant } = useMyTenant();
  return {
    currency: tenant?.settings?.currency ?? 'MXN',
    locale: tenant?.settings?.locale ?? 'es-MX',
  };
}

// ============================================================== listado

export function PurchasesPage() {
  const navigate = useNavigate();
  const { currency, locale } = useRegional();
  const { data: orders, isLoading } = usePurchaseOrders();

  const totals = useMemo(() => {
    const list = orders ?? [];
    return {
      open: list.filter((o) => o.status === 'sent' || o.status === 'partial').length,
      pending: list
        .filter((o) => o.status === 'sent' || o.status === 'partial')
        .reduce((sum, o) => sum + (o.total ?? 0), 0),
    };
  }, [orders]);

  return (
    <>
      <PageHeader
        title="Órdenes de compra"
        description="Lo que pediste a tus proveedores y todavía no llega."
        actions={
          <Button
            variant="primary"
            icon={<Plus />}
            onClick={() => navigate('/app/inventario/compras/nueva')}
          >
            Nueva orden
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Stat label="Órdenes abiertas" value={formatNumber(totals.open, locale)} icon={<ShoppingCart />} />
        <Stat
          label="Comprometido"
          value={formatCurrency(totals.pending, currency, locale)}
          hint="Incluye flete y aduana"
          icon={<Truck />}
        />
      </div>

      <Panel>
        {isLoading ? (
          <LoadingBlock />
        ) : !orders?.length ? (
          <EmptyState
            icon={<ShoppingCart />}
            title="Sin órdenes de compra"
            description="Una orden no mueve inventario: es un compromiso. La mercancía entra al recibirla."
            action={
              <Button
                variant="primary"
                size="sm"
                icon={<Plus />}
                onClick={() => navigate('/app/inventario/compras/nueva')}
              >
                Nueva orden
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Folio</TH>
                  <TH>Proveedor</TH>
                  <TH>Recepción</TH>
                  <TH>Estado</TH>
                  <TH className="text-right">Líneas</TH>
                  <TH className="text-right">Total</TH>
                  <TH>Esperada</TH>
                </tr>
              </THead>
              <TBody>
                {orders.map((order) => (
                  <TR
                    key={order.id}
                    interactive
                    onClick={() => navigate(`/app/inventario/compras/${order.id}`)}
                  >
                    <TD className="font-mono text-[12px] font-medium text-ink">{order.folio}</TD>
                    <TD className="text-[13px] text-ink">{order.supplierName}</TD>
                    <TD className="text-[13px] text-ink-soft">{order.locationName}</TD>
                    <TD>
                      <Badge tone={STATUS_TONE[order.status]} dot>
                        {PURCHASE_STATUS_LABEL[order.status]}
                      </Badge>
                    </TD>
                    <TD className="text-right text-[13px] tabular-nums text-ink-soft">
                      {order.receivedLines}/{order.lineCount}
                    </TD>
                    <TD className="text-right text-[13px] font-medium text-ink tabular-nums">
                      {formatCurrency(order.total ?? 0, currency, locale)}
                    </TD>
                    <TD className="text-[12px] whitespace-nowrap text-ink-muted">
                      {order.expectedAt ? formatDate(order.expectedAt, locale) : '—'}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>
    </>
  );
}

// ============================================================== editor

interface DraftLine {
  key: string;
  item: ItemDoc | null;
  qty: string;
  cost: string;
}

const emptyLine = (): DraftLine => ({
  key: Math.random().toString(36).slice(2),
  item: null,
  qty: '',
  cost: '',
});

export function PurchaseEditorPage() {
  const navigate = useNavigate();
  const { tenantId } = useSession();
  const { currency, locale } = useRegional();
  const { data: suppliers } = useSuppliers();
  const { data: locations } = useLocations();
  const save = useSavePurchaseOrder();

  const [supplierId, setSupplierId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [reference, setReference] = useState('');
  const [expectedAt, setExpectedAt] = useState('');
  const [extraCosts, setExtraCosts] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);
  const [error, setError] = useState<string | null>(null);

  const usableLocations = (locations ?? []).filter((l) => l.active && l.type !== 'transit');

  useEffect(() => {
    if (locationId || !usableLocations.length) return;
    setLocationId((usableLocations.find((l) => l.isDefault) ?? usableLocations[0])?.id ?? '');
  }, [usableLocations, locationId]);

  const subtotal = lines.reduce(
    (sum, line) => sum + Number(line.qty || 0) * Number(line.cost || 0),
    0,
  );
  const extras = Number(extraCosts || 0);
  const rate = extraCostRate(subtotal, extras);

  const setLine = (key: string, patch: Partial<DraftLine>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  const submit = async () => {
    setError(null);
    if (!tenantId) return;
    if (!supplierId) return setError('Elige el proveedor.');
    if (!locationId) return setError('Elige el almacén donde se recibirá.');

    const valid = lines.filter((line) => line.item && Number(line.qty) > 0);
    if (!valid.length) return setError('Añade al menos un artículo con cantidad.');

    try {
      const result = await save.mutateAsync({
        tenantId,
        supplierId,
        locationId,
        reference,
        notes,
        expectedAt: expectedAt || null,
        extraCosts: extras,
        lines: valid.map((line) => ({
          itemId: (line.item as ItemDoc).id,
          orderedQty: Number(line.qty),
          unitCost: Number(line.cost || 0),
          notes: '',
        })),
      });
      toast.success(`Orden ${result.folio} guardada`);
      navigate(`/app/inventario/compras/${result.poId}`);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <>
      <Link
        to="/app/inventario/compras"
        className="mb-5 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Órdenes de compra
      </Link>

      <PageHeader
        title="Nueva orden de compra"
        description="Guardar no mueve inventario. La mercancía entra cuando la recibas."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)] lg:items-start">
        <div className="flex flex-col gap-5">
          <Panel>
            <PanelHeader title="Datos de la orden" />
            <PanelBody className="grid gap-4 sm:grid-cols-2">
              <Field label="Proveedor" required>
                {({ id }) => (
                  <SelectRoot value={supplierId} onValueChange={setSupplierId}>
                    <SelectTrigger id={id}>
                      <SelectValue placeholder="Elige el proveedor" />
                    </SelectTrigger>
                    <SelectContent>
                      {(suppliers ?? [])
                        .filter((s) => s.active)
                        .map((supplier) => (
                          <SelectItem key={supplier.id} value={supplier.id}>
                            {supplier.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </SelectRoot>
                )}
              </Field>

              <Field label="Recibir en" required>
                {({ id }) => (
                  <SelectRoot value={locationId} onValueChange={setLocationId}>
                    <SelectTrigger id={id}>
                      <SelectValue placeholder="Elige el almacén" />
                    </SelectTrigger>
                    <SelectContent>
                      {usableLocations.map((location) => (
                        <SelectItem key={location.id} value={location.id}>
                          {location.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </SelectRoot>
                )}
              </Field>

              <Field label="Referencia" hint="Número de pedido o cotización del proveedor.">
                {({ id }) => (
                  <Input
                    id={id}
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                  />
                )}
              </Field>

              <Field label="Fecha esperada">
                {({ id }) => (
                  <Input
                    id={id}
                    type="date"
                    value={expectedAt}
                    onChange={(event) => setExpectedAt(event.target.value)}
                    prefix={<CalendarClock />}
                  />
                )}
              </Field>

              <Field label="Notas" className="sm:col-span-2">
                {({ id }) => (
                  <Textarea
                    id={id}
                    rows={2}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                )}
              </Field>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Artículos"
              actions={
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Plus />}
                  onClick={() => setLines((current) => [...current, emptyLine()])}
                >
                  Añadir línea
                </Button>
              }
            />
            <PanelBody className="flex flex-col gap-3">
              {lines.map((line) => (
                <div
                  key={line.key}
                  className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px_130px_auto] sm:items-start"
                >
                  <ItemPicker
                    value={line.item}
                    onChange={(item) =>
                      setLine(line.key, {
                        item,
                        cost: line.cost || (item ? String(item.cost ?? '') : ''),
                      })
                    }
                  />
                  <Input
                    type="number"
                    step="any"
                    min={0}
                    placeholder="Cantidad"
                    aria-label="Cantidad"
                    value={line.qty}
                    onChange={(event) => setLine(line.key, { qty: event.target.value })}
                  />
                  <Input
                    type="number"
                    step="any"
                    min={0}
                    placeholder="Costo unit."
                    aria-label="Costo unitario"
                    value={line.cost}
                    onChange={(event) => setLine(line.key, { cost: event.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="iconSm"
                    aria-label="Quitar línea"
                    disabled={lines.length === 1}
                    onClick={() =>
                      setLines((current) => current.filter((l) => l.key !== line.key))
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </PanelBody>
          </Panel>
        </div>

        <Panel className="lg:sticky lg:top-6">
          <PanelHeader title="Importe" />
          <PanelBody className="flex flex-col gap-3">
            <Row label="Subtotal" value={formatCurrency(subtotal, currency, locale)} />

            <Field
              label="Flete, aduana y maniobras"
              hint="Se reparten entre las líneas al recibir, en proporción a su valor."
            >
              {({ id }) => (
                <Input
                  id={id}
                  type="number"
                  step="any"
                  min={0}
                  value={extraCosts}
                  onChange={(event) => setExtraCosts(event.target.value)}
                />
              )}
            </Field>

            {rate > 0 ? (
              <Notice tone="brand">
                Cada artículo entrará con un <strong>{(rate * 100).toFixed(2)}%</strong> adicional
                sobre su costo. Sin esto, el margen que ves es una ilusión.
              </Notice>
            ) : null}

            <div className="border-t border-line pt-3">
              <Row
                label="Total"
                value={formatCurrency(subtotal + extras, currency, locale)}
                strong
              />
            </div>

            {error ? <Notice tone="critical">{error}</Notice> : null}

            <Button
              variant="primary"
              className="mt-1 w-full"
              loading={save.isPending}
              onClick={() => void submit()}
            >
              Guardar orden
            </Button>
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="text-ink-muted">{label}</span>
      <span
        className={
          strong
            ? 'text-[15px] font-semibold text-ink tabular-nums'
            : 'font-medium text-ink tabular-nums'
        }
      >
        {value}
      </span>
    </div>
  );
}

// ============================================================== detalle

export function PurchaseDetailPage() {
  const { poId } = useParams<{ poId: string }>();
  const navigate = useNavigate();
  const { tenantId } = useSession();
  const { currency, locale } = useRegional();

  const { data: orders } = usePurchaseOrders();
  const { data: lines, isLoading } = usePurchaseLines(poId);
  const send = useSendPurchaseOrder();
  const cancel = useCancelPurchaseOrder();

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const order = orders?.find((o) => o.id === poId);
  const rate = order ? extraCostRate(order.subtotal ?? 0, order.extraCosts ?? 0) : 0;

  if (!order && !isLoading) {
    return (
      <EmptyState
        icon={<ShoppingCart />}
        title="Orden no encontrada"
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link to="/app/inventario/compras">Volver</Link>
          </Button>
        }
      />
    );
  }

  const canSend = order?.status === 'draft';
  const canReceive = order?.status === 'sent' || order?.status === 'partial';
  const canCancel = order && order.status !== 'received' && order.status !== 'cancelled';

  return (
    <>
      <Link
        to="/app/inventario/compras"
        className="mb-5 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Órdenes de compra
      </Link>

      <PageHeader
        title={order?.folio ?? 'Orden'}
        description={order ? `${order.supplierName} · recibir en ${order.locationName}` : undefined}
        actions={
          <>
            {canCancel ? (
              <Button variant="secondary" icon={<X />} onClick={() => setConfirmCancel(true)}>
                Cancelar
              </Button>
            ) : null}
            {canSend ? (
              <Button
                variant="primary"
                icon={<Send />}
                loading={send.isPending}
                onClick={async () => {
                  if (!tenantId || !poId) return;
                  try {
                    await send.mutateAsync({ tenantId, poId });
                    toast.success('Orden enviada', {
                      description: 'Sus artículos ya cuentan como pendientes de recibir.',
                    });
                  } catch (error) {
                    toast.error('No se pudo enviar', { description: errorMessage(error) });
                  }
                }}
              >
                Enviar al proveedor
              </Button>
            ) : null}
            {canReceive ? (
              <Button variant="primary" icon={<PackageCheck />} onClick={() => setReceiveOpen(true)}>
                Recibir mercancía
              </Button>
            ) : null}
          </>
        }
      />

      {order ? (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[order.status]} dot>
            {PURCHASE_STATUS_LABEL[order.status]}
          </Badge>
          {order.reference ? <Badge>Ref. {order.reference}</Badge> : null}
          {order.expectedAt ? (
            <Badge tone="neutral">Esperada {formatDate(order.expectedAt, locale)}</Badge>
          ) : null}
          {rate > 0 ? <Badge tone="caution">+{(rate * 100).toFixed(2)}% indirectos</Badge> : null}
        </div>
      ) : null}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Subtotal"
          value={formatCurrency(order?.subtotal ?? 0, currency, locale)}
          icon={<ShoppingCart />}
        />
        <Stat
          label="Flete y aduana"
          value={formatCurrency(order?.extraCosts ?? 0, currency, locale)}
          icon={<Truck />}
        />
        <Stat
          label="Total"
          value={formatCurrency(order?.total ?? 0, currency, locale)}
          icon={<PackageCheck />}
        />
      </div>

      <Panel>
        <PanelHeader
          title="Artículos"
          description={
            rate > 0
              ? 'El costo de aterrizaje incluye la parte proporcional de flete y aduana.'
              : undefined
          }
        />
        {isLoading ? (
          <LoadingBlock />
        ) : !lines?.length ? (
          <EmptyState icon={<ShoppingCart />} title="Sin líneas" />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Artículo</TH>
                  <TH className="text-right">Pedido</TH>
                  <TH className="text-right">Recibido</TH>
                  <TH className="text-right">Pendiente</TH>
                  <TH className="text-right">Costo unit.</TH>
                  {rate > 0 ? <TH className="text-right">Con indirectos</TH> : null}
                  <TH className="text-right">Importe</TH>
                </tr>
              </THead>
              <TBody>
                {lines.map((line) => {
                  const pending = line.orderedQty - (line.receivedQty ?? 0);
                  return (
                    <TR key={line.id}>
                      <TD>
                        <span className="block truncate text-[13px] font-medium text-ink">
                          {line.itemName}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-ink-muted">
                          {line.itemSku}
                        </span>
                      </TD>
                      <TD className="text-right text-[13px] tabular-nums text-ink-soft">
                        {formatNumber(line.orderedQty, locale)}
                        <span className="ml-1 text-[10px] text-ink-faint">{line.baseUnit}</span>
                      </TD>
                      <TD className="text-right text-[13px] tabular-nums text-ink-soft">
                        {formatNumber(line.receivedQty ?? 0, locale)}
                      </TD>
                      <TD
                        className={
                          pending > 0
                            ? 'text-right text-[13px] font-medium text-caution tabular-nums'
                            : 'text-right text-[13px] text-positive tabular-nums'
                        }
                      >
                        {pending > 0 ? formatNumber(pending, locale) : 'Completo'}
                      </TD>
                      <TD className="text-right text-[13px] tabular-nums text-ink-soft">
                        {formatCurrency(line.unitCost, currency, locale)}
                      </TD>
                      {rate > 0 ? (
                        <TD className="text-right text-[13px] font-medium text-ink tabular-nums">
                          {formatCurrency(landedUnitCost(line.unitCost, rate), currency, locale)}
                        </TD>
                      ) : null}
                      <TD className="text-right text-[13px] tabular-nums text-ink">
                        {formatCurrency(line.unitCost * line.orderedQty, currency, locale)}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      {order && poId ? (
        <ReceiveDialog
          open={receiveOpen}
          onOpenChange={setReceiveOpen}
          poId={poId}
          folio={order.folio}
          lines={lines ?? []}
          rate={rate}
        />
      ) : null}

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        tone="danger"
        title="Cancelar la orden"
        description="Lo que ya se recibió se queda en el inventario. Solo deja de esperarse el resto."
        confirmLabel="Cancelar orden"
        loading={cancel.isPending}
        onConfirm={async () => {
          if (!tenantId || !poId) return;
          try {
            await cancel.mutateAsync({ tenantId, poId });
            toast.success('Orden cancelada');
            navigate('/app/inventario/compras');
          } catch (error) {
            toast.error('No se pudo cancelar', { description: errorMessage(error) });
          }
        }}
      />
    </>
  );
}

// ============================================================== recepcion

function ReceiveDialog({
  open,
  onOpenChange,
  poId,
  folio,
  lines,
  rate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  poId: string;
  folio: string;
  lines: PurchaseLineDoc[];
  rate: number;
}) {
  const { tenantId } = useSession();
  const { locale } = useRegional();
  const receive = useReceivePurchase();

  const pendingLines = useMemo(
    () => lines.filter((line) => line.orderedQty - (line.receivedQty ?? 0) > 0),
    [lines],
  );

  const [draft, setDraft] = useState<Record<string, { qty: string; lot: string; expires: string }>>(
    {},
  );
  const [error, setError] = useState<string | null>(null);

  // Al abrir se propone recibir todo lo pendiente: es el caso habitual.
  useEffect(() => {
    if (!open) return;
    const next: Record<string, { qty: string; lot: string; expires: string }> = {};
    for (const line of pendingLines) {
      next[line.id] = {
        qty: String(line.orderedQty - (line.receivedQty ?? 0)),
        lot: '',
        expires: '',
      };
    }
    setDraft(next);
    setError(null);
  }, [open, pendingLines]);

  const submit = async () => {
    setError(null);
    if (!tenantId) return;

    const payload = pendingLines
      .map((line) => ({ line, entry: draft[line.id] }))
      .filter(({ entry }) => entry && Number(entry.qty) > 0)
      .map(({ line, entry }) => ({
        lineId: line.id,
        qty: Number(entry?.qty ?? 0),
        lotCode: entry?.lot ? entry.lot : null,
        expiresAt: entry?.expires ? entry.expires : null,
      }));

    if (!payload.length) return setError('Indica al menos una cantidad recibida.');

    try {
      const result = await receive.mutateAsync({
        tenantId,
        poId,
        lines: payload,
        reference: folio,
      });
      toast.success('Mercancía recibida', {
        description:
          result.status === 'received'
            ? 'La orden queda completa.'
            : 'La orden queda recibida en parte.',
      });
      onOpenChange(false);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Recibir mercancía"
        description="Ajusta las cantidades que llegaron. Cada línea genera su entrada en el kardex."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={receive.isPending}
              onClick={() => void submit()}
            >
              Recibir
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {rate > 0 ? (
            <Notice tone="brand">
              Entrará con un <strong>{(rate * 100).toFixed(2)}%</strong> adicional sobre el costo,
              por el flete y la aduana de esta orden.
            </Notice>
          ) : null}

          {!pendingLines.length ? (
            <EmptyState icon={<PackageCheck />} title="No queda nada por recibir" />
          ) : (
            <div className="flex flex-col gap-3">
              {pendingLines.map((line) => {
                const pending = line.orderedQty - (line.receivedQty ?? 0);
                const entry = draft[line.id] ?? { qty: '', lot: '', expires: '' };
                return (
                  <div key={line.id} className="rounded-md border border-line p-3">
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-ink">
                          {line.itemName}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-ink-muted">
                          {line.itemSku}
                        </span>
                      </span>
                      <span className="shrink-0 text-[12px] text-ink-muted">
                        Pendiente: {formatNumber(pending, locale)} {line.baseUnit}
                      </span>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-3">
                      <Input
                        type="number"
                        step="any"
                        min={0}
                        max={pending}
                        aria-label={`Cantidad recibida de ${line.itemName}`}
                        value={entry.qty}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            [line.id]: { ...entry, qty: event.target.value },
                          }))
                        }
                      />
                      <Input
                        placeholder="Lote (si aplica)"
                        aria-label={`Lote de ${line.itemName}`}
                        className="font-mono text-[13px] uppercase"
                        value={entry.lot}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            [line.id]: { ...entry, lot: event.target.value },
                          }))
                        }
                      />
                      <Input
                        type="date"
                        aria-label={`Caducidad de ${line.itemName}`}
                        value={entry.expires}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            [line.id]: { ...entry, expires: event.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {error ? <Notice tone="critical">{error}</Notice> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
