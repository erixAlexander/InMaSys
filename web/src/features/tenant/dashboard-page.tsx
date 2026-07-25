import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  PackageSearch,
  ShoppingCart,
  TrendingDown,
  Warehouse,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Panel, PanelHeader, Stat } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, LoadingBlock, Notice } from '@/components/ui/feedback';
import { formatDateTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSession } from '@/features/auth/use-session';
import { MOVEMENT_TYPE_LABEL, type MovementType } from '@shared/inventory';
import { useLocations } from '@/features/inventory/inventory-api';
import { useLowStockItems, useMovements } from '@/features/inventory/operations-api';
import { usePurchaseOrders } from '@/features/inventory/purchases-api';
import { useMyTenant } from './tenant-api';

const TYPE_TONE: Record<MovementType, 'positive' | 'critical' | 'caution' | 'brand'> = {
  in: 'positive',
  out: 'critical',
  adjust: 'caution',
  transfer: 'brand',
};

/**
 * Inicio del área de cliente.
 *
 * Los indicadores salen de datos que ya se leen en otras pantallas y quedan en
 * caché: el documento de la cuenta trae los contadores, y el resto reutiliza
 * las mismas consultas del módulo. Entrar al inicio no debería costar lecturas
 * que ya se pagaron hace un minuto.
 */
export default function DashboardPage() {
  const { data: tenant } = useMyTenant();
  const { profile, user } = useSession();
  const { data: locations } = useLocations();
  const { data: lowStock } = useLowStockItems();
  const { data: orders } = usePurchaseOrders();
  const { data: movements, isLoading: loadingMovements } = useMovements({
    type: '',
    locationId: '',
    itemId: '',
  });

  const locale = tenant?.settings?.locale ?? 'es-MX';
  const firstName = (profile?.displayName || user?.displayName || '').split(' ')[0];

  const openOrders = (orders ?? []).filter(
    (order) => order.status === 'sent' || order.status === 'partial',
  ).length;
  const recent = (movements ?? []).slice(0, 8);

  return (
    <>
      <PageHeader
        title={firstName ? `Hola, ${firstName}` : 'Inicio'}
        description="Resumen de la actividad de tu cuenta."
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Artículos"
          value={formatNumber(tenant?.counters?.items ?? 0, locale)}
          hint={tenant ? `Límite del plan: ${formatNumber(tenant.limits.items, locale)}` : undefined}
          icon={<Boxes />}
        />
        <Stat
          label="Bajo mínimo"
          value={formatNumber(lowStock?.length ?? 0, locale)}
          hint={lowStock?.length ? 'Requieren reposición' : 'Todo por encima del mínimo'}
          icon={<TrendingDown />}
        />
        <Stat
          label="Almacenes"
          value={formatNumber((locations ?? []).filter((l) => l.active).length, locale)}
          icon={<Warehouse />}
        />
        <Stat
          label="Compras abiertas"
          value={formatNumber(openOrders, locale)}
          hint={openOrders ? 'Pendientes de recibir' : 'Nada en camino'}
          icon={<ShoppingCart />}
        />
      </div>

      {tenant?.status === 'trial' ? (
        <div className="mb-6">
          <Notice tone="brand" title="Cuenta en periodo de prueba">
            Estás usando la versión completa. Cuando termine la prueba te avisaremos antes de
            suspender el acceso.
          </Notice>
        </div>
      ) : null}

      {lowStock?.length ? (
        <div className="mb-6">
          <Notice tone="caution" title={`${lowStock.length} artículo(s) por debajo del mínimo`}>
            <Link
              to="/app/inventario/bajo-minimo"
              className="font-medium underline underline-offset-2"
            >
              Ver qué hay que reponer
            </Link>
          </Notice>
        </div>
      ) : null}

      <Panel>
        <PanelHeader
          title="Movimientos recientes"
          description="Últimas entradas, salidas y ajustes de tu inventario."
          actions={
            <Button size="sm" variant="secondary" asChild>
              <Link to="/app/inventario/kardex">
                Ver kardex
                <ArrowRight />
              </Link>
            </Button>
          }
        />
        {loadingMovements ? (
          <LoadingBlock />
        ) : !recent.length ? (
          <EmptyState
            icon={<PackageSearch />}
            title="Aún no hay movimientos"
            description="En cuanto registres tu primera entrada de mercancía, el historial aparecerá aquí."
            action={
              <Button variant="primary" size="sm" asChild>
                <Link to="/app/inventario/entradas">Registrar entrada</Link>
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Folio</TH>
                  <TH>Tipo</TH>
                  <TH>Artículo</TH>
                  <TH>Almacén</TH>
                  <TH className="text-right">Cantidad</TH>
                  <TH>Fecha</TH>
                </tr>
              </THead>
              <TBody>
                {recent.map((movement) => (
                  <TR key={movement.id}>
                    <TD className="font-mono text-[12px] font-medium text-ink">{movement.folio}</TD>
                    <TD>
                      <Badge tone={TYPE_TONE[movement.type]}>
                        {MOVEMENT_TYPE_LABEL[movement.type]}
                      </Badge>
                    </TD>
                    <TD className="text-[13px] text-ink">{movement.itemName}</TD>
                    <TD className="text-[13px] text-ink-soft">{movement.locationName}</TD>
                    <TD
                      className={cn(
                        'text-right text-[13px] font-medium tabular-nums',
                        movement.sign === 1
                          ? 'text-positive'
                          : movement.sign === -1
                            ? 'text-critical'
                            : 'text-ink-soft',
                      )}
                    >
                      {movement.sign === 1 ? '+' : movement.sign === -1 ? '−' : ''}
                      {formatNumber(movement.qty, locale)}
                      <span className="ml-1 text-[10px] text-ink-faint">{movement.baseUnit}</span>
                    </TD>
                    <TD className="text-[12px] whitespace-nowrap text-ink-muted">
                      {formatDateTime(movement.createdAt, locale)}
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
