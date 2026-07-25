import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  collection,
  getDocs,
  limit as fsLimit,
  orderBy,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { CalendarClock, CircleCheckBig, TriangleAlert } from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Panel, Stat } from '@/components/ui/surface';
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
import { db } from '@/lib/firebase';
import { formatDate, formatNumber, toDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSession } from '@/features/auth/use-session';
import { useMyTenant } from '@/features/tenant/tenant-api';
import { paths } from '@shared/paths';
import type { StockLevel } from '@shared/inventory';

type StockDoc = StockLevel<Timestamp>;

const HORIZONS = [30, 60, 90, 180] as const;

/**
 * Existencias vencidas o próximas a vencer.
 *
 * Se consulta por rango de fecha y no por cantidad: Firestore solo admite una
 * desigualdad por consulta, y acotar por fecha deja una página naturalmente
 * pequeña sobre la que descartar en memoria las líneas ya agotadas. Además no
 * necesita ningún índice compuesto: `expiresAt` tiene el suyo automático.
 */
function useExpiringStock(days: number) {
  const { tenantId } = useSession();

  return useQuery({
    queryKey: ['inv', 'expiry', tenantId, days],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const now = Timestamp.now();
      const horizon = Timestamp.fromMillis(Date.now() + days * 86_400_000);
      const base = collection(db, paths.stock(tenantId as string));

      const [expiredSnap, soonSnap] = await Promise.all([
        getDocs(query(base, where('expiresAt', '<', now), orderBy('expiresAt', 'desc'), fsLimit(200))),
        getDocs(
          query(
            base,
            where('expiresAt', '>=', now),
            where('expiresAt', '<=', horizon),
            orderBy('expiresAt', 'asc'),
            fsLimit(200),
          ),
        ),
      ]);

      const map = (snapshot: typeof expiredSnap) =>
        snapshot.docs
          .map((document) => ({ ...(document.data() as StockDoc), id: document.id }))
          .filter((row) => row.qty > 0);

      return { expired: map(expiredSnap), soon: map(soonSnap) };
    },
  });
}

export function ExpiryPage() {
  const { data: tenant } = useMyTenant();
  const locale = tenant?.settings?.locale ?? 'es-MX';
  const [days, setDays] = useState<number>(90);
  const { data, isLoading, isError, refetch } = useExpiringStock(days);

  const rows = useMemo(() => [...(data?.expired ?? []), ...(data?.soon ?? [])], [data]);

  return (
    <>
      <PageHeader
        title="Caducidades"
        description="Lo que ya venció y lo que está por vencer, en todos los almacenes."
        actions={
          <SelectRoot value={String(days)} onValueChange={(value) => setDays(Number(value))}>
            <SelectTrigger className="w-48" aria-label="Horizonte">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HORIZONS.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  Próximos {option} días
                </SelectItem>
              ))}
            </SelectContent>
          </SelectRoot>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Stat
          label="Vencido"
          value={formatNumber(data?.expired.length ?? 0, locale)}
          hint="Lotes con existencia y fecha pasada"
          icon={<TriangleAlert />}
        />
        <Stat
          label="Por vencer"
          value={formatNumber(data?.soon.length ?? 0, locale)}
          hint={`En los próximos ${days} días`}
          icon={<CalendarClock />}
        />
      </div>

      <Panel>
        {isLoading ? (
          <LoadingBlock />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : !rows.length ? (
          <EmptyState
            icon={<CircleCheckBig />}
            title="Nada por vencer"
            description={`Ningún lote con existencia caduca en los próximos ${days} días.`}
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Artículo</TH>
                  <TH>Lote</TH>
                  <TH>Almacén</TH>
                  <TH>Caducidad</TH>
                  <TH className="text-right">Existencia</TH>
                  <TH>Estado</TH>
                </tr>
              </THead>
              <TBody>
                {rows.map((row) => {
                  const date = toDate(row.expiresAt);
                  const days = date ? Math.ceil((date.getTime() - Date.now()) / 86_400_000) : null;
                  const expired = days !== null && days < 0;
                  const urgent = days !== null && days >= 0 && days <= 15;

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
                      <TD className="text-[13px] text-ink-soft">{row.locationName}</TD>
                      <TD
                        className={cn(
                          'text-[13px] whitespace-nowrap',
                          expired ? 'font-medium text-critical' : 'text-ink-soft',
                        )}
                      >
                        {formatDate(row.expiresAt, locale)}
                      </TD>
                      <TD className="text-right text-[13px] font-medium text-ink tabular-nums">
                        {formatNumber(row.qty, locale)}
                      </TD>
                      <TD>
                        {expired ? (
                          <Badge tone="critical" dot>
                            Vencido hace {Math.abs(days ?? 0)} d
                          </Badge>
                        ) : urgent ? (
                          <Badge tone="caution" dot>
                            Vence en {days} d
                          </Badge>
                        ) : (
                          <Badge tone="neutral">En {days} d</Badge>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
        <TruncationNotice
          shown={rows.length}
          cap={400}
          hint="Reduce el horizonte para ver lo más urgente."
        />
      </Panel>
    </>
  );
}
