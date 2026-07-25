import { useMemo, useState } from 'react';
import { Boxes, Package, Pencil, Plus, Search, Upload } from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel, Stat } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useMyTenant } from '@/features/tenant/tenant-api';
import { TRACKING_LABEL } from '@shared/inventory';
import { ItemDialog } from './item-dialog';
import { ImportDialog } from './import-dialog';
import { useCategories, useItems, type ItemDoc } from './inventory-api';

const ALL = '__all__';

export default function ItemsPage() {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState(ALL);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ItemDoc | null>(null);

  const { data: tenant } = useMyTenant();
  const { data: categories } = useCategories();
  const {
    data: items,
    isLoading,
    isError,
    refetch,
  } = useItems(search, categoryId === ALL ? '' : categoryId);

  const currency = tenant?.settings?.currency ?? 'MXN';
  const locale = tenant?.settings?.locale ?? 'es-MX';

  const totals = useMemo(() => {
    const list = items ?? [];
    return {
      count: list.length,
      low: list.filter((item) => item.lowStock).length,
      value: list.reduce((sum, item) => sum + (item.stockValue ?? 0), 0),
    };
  }, [items]);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Artículos"
        description="El catálogo de lo que guardas, compras y vendes."
        actions={
          <>
            <Button variant="secondary" icon={<Upload />} onClick={() => setImportOpen(true)}>
              Importar
            </Button>
            <Button variant="primary" icon={<Plus />} onClick={openNew}>
              Nuevo artículo
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Artículos"
          value={formatNumber(tenant?.counters?.items ?? 0)}
          hint={tenant ? `Límite del plan: ${formatNumber(tenant.limits.items)}` : undefined}
          icon={<Package />}
        />
        <Stat
          label="Bajo mínimo"
          value={formatNumber(totals.low)}
          hint="En los resultados mostrados"
          icon={<Boxes />}
        />
        <Stat
          label="Valor mostrado"
          value={formatCurrency(totals.value, currency, locale)}
          hint="Existencia por costo promedio"
          icon={<Boxes />}
        />
      </div>

      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <div className="min-w-55 flex-1">
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre, SKU o código…"
              prefix={<Search />}
              aria-label="Buscar artículos"
            />
          </div>
          <SelectRoot value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger className="w-52" aria-label="Filtrar por categoría">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas las categorías</SelectItem>
              {(categories ?? []).map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </SelectRoot>
        </div>

        {isLoading ? (
          <LoadingBlock label="Cargando catálogo…" />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : !items?.length ? (
          <EmptyState
            icon={<Package />}
            title={search || categoryId !== ALL ? 'Sin resultados' : 'Tu catálogo está vacío'}
            description={
              search || categoryId !== ALL
                ? 'Prueba con otro término o quita el filtro de categoría.'
                : 'Crea el primer artículo a mano, o importa tu inventario desde una hoja de cálculo.'
            }
            action={
              search || categoryId !== ALL ? undefined : (
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" icon={<Upload />} onClick={() => setImportOpen(true)}>
                    Importar CSV
                  </Button>
                  <Button variant="primary" size="sm" icon={<Plus />} onClick={openNew}>
                    Nuevo artículo
                  </Button>
                </div>
              )
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Artículo</TH>
                  <TH>Categoría</TH>
                  <TH>Trazabilidad</TH>
                  <TH className="text-right">Existencia</TH>
                  <TH className="text-right">Costo prom.</TH>
                  <TH className="text-right">Precio</TH>
                  <TH className="w-12" />
                </tr>
              </THead>
              <TBody>
                {items.map((item) => (
                  <TR key={item.id}>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-faint"
                          aria-hidden
                        >
                          <Package className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-medium text-ink">
                              {item.name}
                            </span>
                            {!item.active ? <Badge>Inactivo</Badge> : null}
                          </span>
                          <span className="block truncate font-mono text-[11px] text-ink-muted">
                            {item.sku}
                          </span>
                        </span>
                      </div>
                    </TD>
                    <TD className="text-[13px] text-ink-soft">{item.categoryName || '—'}</TD>
                    <TD>
                      {item.tracking === 'none' ? (
                        <span className="text-[13px] text-ink-faint">—</span>
                      ) : (
                        <Badge tone="brand">{TRACKING_LABEL[item.tracking]}</Badge>
                      )}
                    </TD>
                    <TD className="text-right">
                      {item.trackStock ? (
                        <span
                          className={
                            item.lowStock
                              ? 'text-[13px] font-medium text-critical tabular-nums'
                              : 'text-[13px] text-ink tabular-nums'
                          }
                        >
                          {formatNumber(item.totalStock ?? 0, locale)}
                          <span className="ml-1 text-[11px] text-ink-faint">{item.baseUnit}</span>
                        </span>
                      ) : (
                        <span className="text-[13px] text-ink-faint">No aplica</span>
                      )}
                    </TD>
                    <TD className="text-right text-[13px] text-ink-soft tabular-nums">
                      {formatCurrency(item.cost ?? 0, currency, locale)}
                    </TD>
                    <TD className="text-right text-[13px] text-ink tabular-nums">
                      {formatCurrency(item.price ?? 0, currency, locale)}
                    </TD>
                    <TD>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label={`Editar ${item.name}`}
                        onClick={() => {
                          setEditing(item);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil />
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}

        {items && items.length >= 100 ? (
          <p className="border-t border-line px-4 py-2.5 text-xs text-ink-muted">
            Mostrando los primeros 100 resultados. Afina la búsqueda para ver el resto.
          </p>
        ) : null}
      </Panel>

      <ItemDialog open={dialogOpen} onOpenChange={setDialogOpen} item={editing} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </>
  );
}
