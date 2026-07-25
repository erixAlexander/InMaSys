import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  Coins,
  ListChecks,
  ScrollText,
  TrendingDown,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel, PanelHeader, Stat } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingBlock, TruncationNotice } from '@/components/ui/feedback';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatCurrency, formatDate, formatDateTime, formatNumber, toDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useMyTenant } from '@/features/tenant/tenant-api';
import {
  MOVEMENT_TYPE_LABEL,
  MOVEMENT_TYPES,
  type MovementType,
} from '@shared/inventory';
import { useLocations } from './inventory-api';
import {
  useLowStockItems,
  useMovements,
  useStockByLocation,
  useValuation,
  type MovementDoc,
} from './operations-api';

const ALL = '__all__';

/** Días a partir de los cuales una caducidad se considera urgente. */
const EXPIRY_WARNING_DAYS = 30;

function useRegional() {
  const { data: tenant } = useMyTenant();
  return {
    currency: tenant?.settings?.currency ?? 'MXN',
    locale: tenant?.settings?.locale ?? 'es-MX',
  };
}

// ============================================================== existencias

export function StockPage() {
  const { locale } = useRegional();
  const { data: locations } = useLocations();
  const [locationId, setLocationId] = useState('');

  useEffect(() => {
    if (locationId || !locations?.length) return;
    setLocationId((locations.find((l) => l.isDefault) ?? locations[0])?.id ?? '');
  }, [locations, locationId]);

  const { data: rows, isLoading, isError, refetch } = useStockByLocation(locationId);

  const totals = useMemo(() => {
    const list = rows ?? [];
    const soon = list.filter((row) => {
      const date = toDate(row.expiresAt);
      if (!date) return false;
      const days = (date.getTime() - Date.now()) / 86_400_000;
      return days <= EXPIRY_WARNING_DAYS;
    });
    return { lines: list.length, soon: soon.length };
  }, [rows]);

  return (
    <>
      <PageHeader
        title="Existencias"
        description="Qué hay, dónde está y en qué lote."
        actions={
          <SelectRoot value={locationId} onValueChange={setLocationId}>
            <SelectTrigger className="w-56" aria-label="Almacén">
              <SelectValue placeholder="Elige un almacén" />
            </SelectTrigger>
            <SelectContent>
              {(locations ?? []).map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  {location.name}
                </SelectItem>
              ))}
            </SelectContent>
          </SelectRoot>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Stat label="Líneas con existencia" value={formatNumber(totals.lines, locale)} icon={<ListChecks />} />
        <Stat
          label="Lotes por vencer"
          value={formatNumber(totals.soon, locale)}
          hint={`En los próximos ${EXPIRY_WARNING_DAYS} días`}
          icon={<AlertTriangle />}
        />
      </div>

      <Panel>
        {isLoading ? (
          <LoadingBlock />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : !rows?.length ? (
          <EmptyState
            icon={<ListChecks />}
            title="Este almacén está vacío"
            description="Registra una entrada para que aparezcan existencias aquí."
            action={
              <Button variant="primary" size="sm" icon={<ArrowDownToLine />} asChild>
                <Link to="/app/inventario/entradas">Registrar entrada</Link>
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Artículo</TH>
                  <TH>Lote</TH>
                  <TH>Caducidad</TH>
                  <TH className="text-right">Cantidad</TH>
                  <TH className="text-right">Apartado</TH>
                </tr>
              </THead>
              <TBody>
                {rows.map((row) => {
                  const expiry = toDate(row.expiresAt);
                  const days = expiry ? (expiry.getTime() - Date.now()) / 86_400_000 : null;
                  const urgent = days !== null && days <= EXPIRY_WARNING_DAYS;

                  return (
                    <TR key={row.id}>
                      <TD>
                        <span className="block truncate text-[13px] font-medium text-ink">
                          {row.itemName}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-ink-muted">
                          {row.itemSku}
                        </span>
                      </TD>
                      <TD className="font-mono text-[12px] text-ink-soft">{row.lotCode ?? '—'}</TD>
                      <TD>
                        {expiry ? (
                          <span
                            className={cn(
                              'text-[13px]',
                              days !== null && days < 0
                                ? 'font-medium text-critical'
                                : urgent
                                  ? 'font-medium text-caution'
                                  : 'text-ink-soft',
                            )}
                          >
                            {formatDate(row.expiresAt, locale)}
                            {days !== null && days < 0 ? ' · vencido' : ''}
                          </span>
                        ) : (
                          <span className="text-[13px] text-ink-faint">—</span>
                        )}
                      </TD>
                      <TD className="text-right text-[13px] font-medium text-ink tabular-nums">
                        {formatNumber(row.qty, locale)}
                      </TD>
                      <TD className="text-right text-[13px] text-ink-muted tabular-nums">
                        {row.reserved ? formatNumber(row.reserved, locale) : '—'}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
        <TruncationNotice
          shown={rows?.length ?? 0}
          cap={200}
          hint="Filtra por almacén o revisa el catálogo completo."
        />
      </Panel>
    </>
  );
}

// ============================================================== kardex

const TYPE_TONE: Record<MovementType, 'positive' | 'critical' | 'caution' | 'brand'> = {
  in: 'positive',
  out: 'critical',
  adjust: 'caution',
  transfer: 'brand',
};

export function KardexPage() {
  const { currency, locale } = useRegional();
  const { data: locations } = useLocations();

  const [type, setType] = useState<MovementType | typeof ALL>(ALL);
  const [locationId, setLocationId] = useState(ALL);

  const { data: movements, isLoading, isError, refetch } = useMovements({
    type: type === ALL ? '' : type,
    locationId: locationId === ALL ? '' : locationId,
    itemId: '',
  });

  return (
    <>
      <PageHeader
        title="Kardex"
        description="Historial de movimientos. Cada línea guarda el costo con el que se registró y el saldo resultante."
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <SelectRoot value={type} onValueChange={(value) => setType(value as MovementType)}>
            <SelectTrigger className="w-44" aria-label="Tipo de movimiento">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los tipos</SelectItem>
              {MOVEMENT_TYPES.map((option) => (
                <SelectItem key={option} value={option}>
                  {MOVEMENT_TYPE_LABEL[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </SelectRoot>

          <SelectRoot value={locationId} onValueChange={setLocationId}>
            <SelectTrigger className="w-56" aria-label="Almacén">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los almacenes</SelectItem>
              {(locations ?? []).map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  {location.name}
                </SelectItem>
              ))}
            </SelectContent>
          </SelectRoot>
        </div>

        {isLoading ? (
          <LoadingBlock />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : !movements?.length ? (
          <EmptyState
            icon={<ScrollText />}
            title="Sin movimientos"
            description="En cuanto registres una entrada, su línea aparecerá aquí."
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Folio</TH>
                  <TH>Fecha</TH>
                  <TH>Tipo</TH>
                  <TH>Artículo</TH>
                  <TH>Almacén</TH>
                  <TH>Motivo</TH>
                  <TH className="text-right">Cantidad</TH>
                  <TH className="text-right">Costo unit.</TH>
                  <TH className="text-right">Saldo</TH>
                  <TH>Usuario</TH>
                </tr>
              </THead>
              <TBody>
                {movements.map((movement) => (
                  <KardexRow
                    key={movement.id}
                    movement={movement}
                    currency={currency}
                    locale={locale}
                  />
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}

        <TruncationNotice shown={movements?.length ?? 0} cap={200} />
      </Panel>
    </>
  );
}

function KardexRow({
  movement,
  currency,
  locale,
}: {
  movement: MovementDoc;
  currency: string;
  locale: string;
}) {
  const sign = movement.sign ?? 0;
  const prefix = sign === 1 ? '+' : sign === -1 ? '−' : '';

  return (
    <TR>
      <TD className="font-mono text-[12px] font-medium text-ink">{movement.folio}</TD>
      <TD className="text-[12px] whitespace-nowrap text-ink-muted">
        {formatDateTime(movement.createdAt, locale)}
      </TD>
      <TD>
        <Badge tone={TYPE_TONE[movement.type]}>{MOVEMENT_TYPE_LABEL[movement.type]}</Badge>
      </TD>
      <TD>
        <span className="block truncate text-[13px] text-ink">{movement.itemName}</span>
        <span className="block truncate font-mono text-[11px] text-ink-muted">
          {movement.itemSku}
          {movement.lotCode ? ` · ${movement.lotCode}` : ''}
        </span>
      </TD>
      <TD className="text-[13px] text-ink-soft">
        {movement.locationName}
        {movement.toLocationName ? (
          <span className="block text-[11px] text-ink-muted">→ {movement.toLocationName}</span>
        ) : null}
      </TD>
      {/* El "por qué" es la mitad del valor de un kardex: sin motivo ni
          referencia, la línea dice qué pasó pero no permite auditarlo. */}
      <TD className="text-[13px] text-ink-soft">
        {movement.reasonLabel || <span className="text-ink-faint">—</span>}
        {movement.reference ? (
          <span className="block truncate font-mono text-[11px] text-ink-muted">
            {movement.reference}
          </span>
        ) : null}
      </TD>
      <TD
        className={cn(
          'text-right text-[13px] font-medium tabular-nums',
          sign === 1 ? 'text-positive' : sign === -1 ? 'text-critical' : 'text-ink-soft',
        )}
      >
        {prefix}
        {formatNumber(movement.qty, locale)}
        <span className="ml-1 text-[10px] text-ink-faint">{movement.baseUnit}</span>
      </TD>
      <TD className="text-right text-[13px] text-ink-soft tabular-nums">
        {formatCurrency(movement.unitCost ?? 0, currency, locale)}
      </TD>
      <TD className="text-right text-[13px] text-ink tabular-nums">
        {formatNumber(movement.balanceQty ?? 0, locale)}
      </TD>
      <TD className="text-[11px] text-ink-muted">{movement.userEmail}</TD>
    </TR>
  );
}

// ============================================================== bajo minimo

export function LowStockPage() {
  const { locale } = useRegional();
  const { data: items, isLoading, isError, refetch } = useLowStockItems();

  return (
    <>
      <PageHeader
        title="Bajo mínimo"
        description="Qué hay que reponer. El punto de reorden va por delante del mínimo: avisa antes de quedarte corto."
      />

      <Panel>
        {isLoading ? (
          <LoadingBlock />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : !items?.length ? (
          <EmptyState
            icon={<TrendingDown />}
            title="Nada por debajo del mínimo"
            description="Todos los artículos con control de existencias están por encima de su nivel mínimo."
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Artículo</TH>
                  <TH>Categoría</TH>
                  <TH className="text-right">Existencia</TH>
                  <TH className="text-right">En camino</TH>
                  <TH className="text-right">Mínimo</TH>
                  <TH className="text-right">Punto de reorden</TH>
                  <TH className="text-right">Faltante</TH>
                </tr>
              </THead>
              <TBody>
                {items.map((item) => {
                  const target = item.reorderPoint || item.minStock;
                  const onOrder = item.onOrder ?? 0;
                  // El faltante descuenta lo que ya viene en camino: sin eso,
                  // esta pantalla hace comprar dos veces lo mismo.
                  const gap = Math.max(target - (item.totalStock ?? 0) - onOrder, 0);
                  return (
                    <TR key={item.id}>
                      <TD>
                        <span className="block truncate text-[13px] font-medium text-ink">
                          {item.name}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-ink-muted">
                          {item.sku}
                        </span>
                      </TD>
                      <TD className="text-[13px] text-ink-soft">{item.categoryName || '—'}</TD>
                      <TD className="text-right text-[13px] font-medium text-critical tabular-nums">
                        {formatNumber(item.totalStock ?? 0, locale)}
                      </TD>
                      <TD className="text-right text-[13px] tabular-nums">
                        {onOrder > 0 ? (
                          <span className="font-medium text-brand">
                            +{formatNumber(onOrder, locale)}
                          </span>
                        ) : (
                          <span className="text-ink-faint">—</span>
                        )}
                      </TD>
                      <TD className="text-right text-[13px] text-ink-soft tabular-nums">
                        {formatNumber(item.minStock ?? 0, locale)}
                      </TD>
                      <TD className="text-right text-[13px] text-ink-soft tabular-nums">
                        {item.reorderPoint ? formatNumber(item.reorderPoint, locale) : '—'}
                      </TD>
                      <TD className="text-right text-[13px] font-medium tabular-nums">
                        {gap > 0 ? (
                          <span className="text-ink">
                            {formatNumber(gap, locale)}
                            <span className="ml-1 text-[10px] text-ink-faint">{item.baseUnit}</span>
                          </span>
                        ) : (
                          <span className="text-positive">Ya pedido</span>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
        <TruncationNotice shown={items?.length ?? 0} cap={200} />
      </Panel>
    </>
  );
}

// ============================================================== valorizacion

/**
 * Valorización del inventario.
 *
 * Sale de los campos ya denormalizados en cada artículo: no recorre el kardex
 * ni suma existencias en el cliente. Es la razón por la que el motor mantiene
 * `stockValue` en cada movimiento.
 */
export function ValuationPage() {
  const { currency, locale } = useRegional();
  const { totals: totalsQuery, top } = useValuation();

  const totals = totalsQuery.data ?? { value: 0, units: 0, items: 0 };
  const sorted = top.data ?? [];
  const isLoading = totalsQuery.isLoading || top.isLoading;
  const isError = totalsQuery.isError || top.isError;
  const refetch = () => {
    void totalsQuery.refetch();
    void top.refetch();
  };

  return (
    <>
      <PageHeader
        title="Valorización"
        description="Cuánto vale tu inventario al costo promedio ponderado."
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Valor total"
          value={formatCurrency(totals.value, currency, locale)}
          icon={<Coins />}
        />
        <Stat label="Unidades" value={formatNumber(totals.units, locale)} icon={<ListChecks />} />
        <Stat label="Artículos" value={formatNumber(totals.items, locale)} icon={<ListChecks />} />
      </div>

      <Panel>
        <PanelHeader
          title="Artículos por valor"
          description="Los totales de arriba abarcan el catálogo completo; esta tabla muestra los de mayor valor."
        />
        {isLoading ? (
          <LoadingBlock />
        ) : isError ? (
          <ErrorState onRetry={refetch} />
        ) : !sorted.length ? (
          <EmptyState icon={<Coins />} title="Sin artículos que valorizar" />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Artículo</TH>
                  <TH className="text-right">Existencia</TH>
                  <TH className="text-right">Costo promedio</TH>
                  <TH className="text-right">Valor</TH>
                  <TH className="text-right">% del total</TH>
                </tr>
              </THead>
              <TBody>
                {sorted.map((item) => {
                  const share = totals.value > 0 ? ((item.stockValue ?? 0) / totals.value) * 100 : 0;
                  return (
                    <TR key={item.id}>
                      <TD>
                        <span className="block truncate text-[13px] font-medium text-ink">
                          {item.name}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-ink-muted">
                          {item.sku}
                        </span>
                      </TD>
                      <TD className="text-right text-[13px] text-ink-soft tabular-nums">
                        {formatNumber(item.totalStock ?? 0, locale)}
                      </TD>
                      <TD className="text-right text-[13px] text-ink-soft tabular-nums">
                        {formatCurrency(item.cost ?? 0, currency, locale)}
                      </TD>
                      <TD className="text-right text-[13px] font-medium text-ink tabular-nums">
                        {formatCurrency(item.stockValue ?? 0, currency, locale)}
                      </TD>
                      <TD className="text-right text-[13px] text-ink-muted tabular-nums">
                        {share.toFixed(1)}%
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
        <TruncationNotice
          shown={sorted.length}
          cap={200}
          hint="Los totales de arriba sí incluyen todo el catálogo."
        />
      </Panel>
    </>
  );
}
