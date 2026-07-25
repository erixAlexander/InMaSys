import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel, Stat } from '@/components/ui/surface';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from '@/components/ui/dropdown';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/lib/toast';
import { formatDate, formatNumber } from '@/lib/format';
import { errorMessage } from '@/lib/errors';
import { PLAN_CATALOG, TENANT_STATUSES, TENANT_STATUS_LABEL, type TenantStatus } from '@shared/tenant';
import { TenantFormDialog } from './tenant-form-dialog';
import { TenantStatusBadge } from './tenant-status';
import { PasswordLinkNotice } from '@/components/ui/password-link';
import { DeleteTenantDialog } from './delete-tenant-dialog';
import { useSetTenantStatus, useTenants, type TenantDoc } from './tenants-api';

type StatusFilter = 'all' | TenantStatus;

export default function TenantsPage() {
  const navigate = useNavigate();
  const { data: tenants, isLoading, isError, refetch } = useTenants();
  const setStatus = useSetTenantStatus();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TenantDoc | null>(null);
  const [deleting, setDeleting] = useState<TenantDoc | null>(null);
  const [createdLink, setCreatedLink] = useState<{ email: string; link: string } | null>(null);

  const filtered = useMemo(() => {
    if (!tenants) return [];
    const needle = search.trim().toLowerCase();
    return tenants.filter((tenant) => {
      if (statusFilter !== 'all' && tenant.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        tenant.name.toLowerCase().includes(needle) ||
        tenant.slug.includes(needle) ||
        (tenant.ownerEmail ?? '').toLowerCase().includes(needle)
      );
    });
  }, [tenants, search, statusFilter]);

  const counts = useMemo(() => {
    const base = { total: 0, active: 0, trial: 0, suspended: 0 };
    for (const tenant of tenants ?? []) {
      base.total += 1;
      if (tenant.status === 'active') base.active += 1;
      if (tenant.status === 'trial') base.trial += 1;
      if (tenant.status === 'suspended') base.suspended += 1;
    }
    return base;
  }, [tenants]);

  const changeStatus = async (tenant: TenantDoc, status: TenantStatus) => {
    try {
      const result = await setStatus.mutateAsync({ tenantId: tenant.id, status });
      toast.success(`Cuenta ${TENANT_STATUS_LABEL[status].toLowerCase()}`, {
        description: `${result.membersAffected} usuario(s) actualizados.`,
      });
    } catch (error) {
      toast.error('No se pudo cambiar el estado', { description: errorMessage(error) });
    }
  };

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Cuentas dadas de alta en la plataforma. Cada una es un espacio de datos aislado."
        actions={
          <Button
            variant="primary"
            icon={<Plus />}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Nuevo cliente
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total" value={formatNumber(counts.total)} icon={<Building2 />} />
        <Stat label="Activos" value={formatNumber(counts.active)} icon={<CheckCircle2 />} />
        <Stat label="En prueba" value={formatNumber(counts.trial)} icon={<PlayCircle />} />
        <Stat label="Suspendidos" value={formatNumber(counts.suspended)} icon={<PauseCircle />} />
      </div>

      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <div className="min-w-55 flex-1">
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre, identificador o correo…"
              prefix={<Search />}
              aria-label="Buscar clientes"
            />
          </div>
          <SelectRoot
            value={statusFilter}
            onValueChange={(value) => setStatusFilter(value as StatusFilter)}
          >
            <SelectTrigger className="w-44" aria-label="Filtrar por estado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              {TENANT_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {TENANT_STATUS_LABEL[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </SelectRoot>
        </div>

        {isLoading ? (
          <LoadingBlock label="Cargando clientes…" />
        ) : isError ? (
          <ErrorState message="Revisa tu conexión o tus permisos." onRetry={() => void refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Building2 />}
            title={tenants?.length ? 'Sin resultados' : 'Todavía no hay clientes'}
            description={
              tenants?.length
                ? 'Prueba con otro término de búsqueda o cambia el filtro de estado.'
                : 'Crea la primera cuenta para empezar a operar la plataforma.'
            }
            action={
              tenants?.length ? undefined : (
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus />}
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  Nuevo cliente
                </Button>
              )
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Empresa</TH>
                  <TH>Plan</TH>
                  <TH>Estado</TH>
                  <TH className="text-right">Usuarios</TH>
                  <TH className="text-right">Artículos</TH>
                  <TH>Alta</TH>
                  <TH className="w-12" />
                </tr>
              </THead>
              <TBody>
                {filtered.map((tenant) => (
                  <TR
                    key={tenant.id}
                    interactive
                    onClick={() => navigate(`/plataforma/clientes/${tenant.id}`)}
                  >
                    <TD>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-[11px] font-semibold text-ink-soft"
                          aria-hidden
                        >
                          {tenant.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-ink">
                            {tenant.name}
                          </span>
                          <span className="block truncate font-mono text-[11px] text-ink-muted">
                            {tenant.slug}
                          </span>
                        </span>
                      </div>
                    </TD>
                    <TD>
                      <Badge>{PLAN_CATALOG[tenant.planId]?.label ?? tenant.planId}</Badge>
                    </TD>
                    <TD>
                      <TenantStatusBadge status={tenant.status} />
                    </TD>
                    <TD className="text-right text-[13px] tabular-nums text-ink-soft">
                      {tenant.counters?.members ?? 0}
                      <span className="text-ink-faint"> / {tenant.limits?.members ?? '—'}</span>
                    </TD>
                    <TD className="text-right text-[13px] tabular-nums text-ink-soft">
                      {formatNumber(tenant.counters?.items ?? 0)}
                    </TD>
                    <TD className="text-[13px] whitespace-nowrap text-ink-muted">
                      {formatDate(tenant.createdAt)}
                    </TD>
                    <TD onClick={(event) => event.stopPropagation()}>
                      <Dropdown>
                        <DropdownTrigger asChild>
                          <Button variant="ghost" size="iconSm" aria-label="Acciones">
                            <MoreHorizontal />
                          </Button>
                        </DropdownTrigger>
                        <DropdownContent>
                          <DropdownItem
                            onSelect={() => {
                              setEditing(tenant);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil />
                            Editar
                          </DropdownItem>
                          <DropdownItem
                            onSelect={() => navigate(`/plataforma/clientes/${tenant.id}`)}
                          >
                            <Users />
                            Ver detalle
                          </DropdownItem>
                          <DropdownSeparator />
                          {tenant.status === 'suspended' || tenant.status === 'archived' ? (
                            <DropdownItem onSelect={() => void changeStatus(tenant, 'active')}>
                              <PlayCircle />
                              Reactivar
                            </DropdownItem>
                          ) : (
                            <DropdownItem onSelect={() => void changeStatus(tenant, 'suspended')}>
                              <PauseCircle />
                              Suspender
                            </DropdownItem>
                          )}
                          <DropdownSeparator />
                          <DropdownItem danger onSelect={() => setDeleting(tenant)}>
                            <Trash2 />
                            Eliminar
                          </DropdownItem>
                        </DropdownContent>
                      </Dropdown>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <TenantFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        tenant={editing}
        onCreated={({ ownerEmail, link }) => {
          if (link) setCreatedLink({ email: ownerEmail, link });
        }}
      />

      <DeleteTenantDialog tenant={deleting} onClose={() => setDeleting(null)} />

      <Dialog open={Boolean(createdLink)} onOpenChange={() => setCreatedLink(null)}>
        <DialogContent
          title="Cuenta creada"
          description="Entrega el enlace al propietario para que defina su contraseña."
          size="md"
          footer={
            <Button variant="primary" size="sm" onClick={() => setCreatedLink(null)}>
              Entendido
            </Button>
          }
        >
          {createdLink ? (
            <PasswordLinkNotice link={createdLink.link} email={createdLink.email} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
