import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Boxes,
  Building2,
  Mail,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader, Stat } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, LoadingBlock, Notice } from '@/components/ui/feedback';
import { toast } from '@/lib/toast';
import { formatDateTime, formatNumber } from '@/lib/format';
import { errorMessage } from '@/lib/errors';
import { MODULE_LABEL, MODULES, PLAN_CATALOG, TENANT_STATUS_LABEL } from '@shared/tenant';
import { MembersPanel } from '@/features/members/members-panel';
import { TenantFormDialog } from './tenant-form-dialog';
import { TenantStatusBadge } from './tenant-status';
import { DeleteTenantDialog } from './delete-tenant-dialog';
import { useSetTenantStatus, useTenant, type TenantDoc } from './tenants-api';

export default function TenantDetailPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const navigate = useNavigate();

  const { data: tenant, isLoading, isError, refetch } = useTenant(tenantId);
  const setStatus = useSetTenantStatus();

  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<TenantDoc | null>(null);

  if (isLoading) return <LoadingBlock label="Cargando cliente…" />;
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
  if (!tenant) {
    return (
      <EmptyState
        icon={<Building2 />}
        title="Cliente no encontrado"
        description="Es posible que se haya eliminado."
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link to="/plataforma/clientes">Volver al listado</Link>
          </Button>
        }
      />
    );
  }

  const suspended = tenant.status === 'suspended' || tenant.status === 'archived';

  const changeStatus = async (status: 'active' | 'suspended') => {
    try {
      await setStatus.mutateAsync({ tenantId: tenant.id, status });
      toast.success(`Cuenta ${TENANT_STATUS_LABEL[status].toLowerCase()}`);
    } catch (error) {
      toast.error('No se pudo cambiar el estado', { description: errorMessage(error) });
    }
  };

  return (
    <>
      <Link
        to="/plataforma/clientes"
        className="mb-5 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Clientes
      </Link>

      <PageHeader
        title={tenant.name}
        description={`Identificador: ${tenant.slug}`}
        actions={
          <>
            <Button variant="secondary" icon={<Pencil />} onClick={() => setEditOpen(true)}>
              Editar
            </Button>
            {suspended ? (
              <Button
                variant="secondary"
                icon={<PlayCircle />}
                loading={setStatus.isPending}
                onClick={() => void changeStatus('active')}
              >
                Reactivar
              </Button>
            ) : (
              <Button
                variant="secondary"
                icon={<PauseCircle />}
                loading={setStatus.isPending}
                onClick={() => void changeStatus('suspended')}
              >
                Suspender
              </Button>
            )}
          </>
        }
      />

      {suspended ? (
        <div className="mb-6">
          <Notice tone="caution" title="Acceso detenido">
            Los usuarios de esta cuenta no pueden entrar. Las sesiones abiertas se cerraron al
            suspenderla.
          </Notice>
        </div>
      ) : null}

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <TenantStatusBadge status={tenant.status} />
        <Badge tone="brand">{PLAN_CATALOG[tenant.planId]?.label ?? tenant.planId}</Badge>
        {MODULES.filter((moduleKey) => tenant.modules?.[moduleKey]).map((moduleKey) => (
          <Badge key={moduleKey}>{MODULE_LABEL[moduleKey]}</Badge>
        ))}
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Usuarios"
          value={`${tenant.counters?.members ?? 0} / ${tenant.limits?.members ?? '—'}`}
          icon={<Users />}
        />
        <Stat
          label="Artículos"
          value={formatNumber(tenant.counters?.items ?? 0)}
          hint={`Límite del plan: ${formatNumber(tenant.limits?.items ?? 0)}`}
          icon={<Boxes />}
        />
        <Stat
          label="Alta"
          value={<span className="text-base">{formatDateTime(tenant.createdAt)}</span>}
          hint={tenant.trialEndsAt ? `Prueba hasta ${formatDateTime(tenant.trialEndsAt)}` : undefined}
          icon={<Building2 />}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <MembersPanel
          tenantId={tenant.id}
          seatsTotal={tenant.limits?.members}
          description="Alta, roles, bloqueo y restablecimiento de contraseña."
        />

        <div className="flex flex-col gap-5">
          <Panel>
            <PanelHeader title="Contacto" />
            <PanelBody className="flex flex-col gap-3">
              <DetailRow icon={<User />} label="Persona" value={tenant.contact?.name} />
              <DetailRow icon={<Mail />} label="Correo" value={tenant.contact?.email} />
              <DetailRow icon={<Phone />} label="Teléfono" value={tenant.contact?.phone} />
              <DetailRow icon={<Mail />} label="Propietario" value={tenant.ownerEmail} />
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Configuración" />
            <PanelBody className="flex flex-col gap-3">
              <DetailRow label="Moneda" value={tenant.settings?.currency} />
              <DetailRow label="Zona horaria" value={tenant.settings?.timezone} />
              <DetailRow label="Formato regional" value={tenant.settings?.locale} />
            </PanelBody>
          </Panel>

          {tenant.notes ? (
            <Panel>
              <PanelHeader title="Notas internas" />
              <PanelBody>
                <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-ink-soft">
                  {tenant.notes}
                </p>
              </PanelBody>
            </Panel>
          ) : null}

          <Panel className="border-critical-line">
            <PanelHeader
              title={<span className="text-critical">Zona de riesgo</span>}
              description="Acciones irreversibles sobre esta cuenta."
            />
            <PanelBody>
              <Button
                variant="dangerSoft"
                size="sm"
                icon={<Trash2 />}
                onClick={() => setDeleting(tenant)}
              >
                Eliminar cliente
              </Button>
            </PanelBody>
          </Panel>
        </div>
      </div>

      <TenantFormDialog open={editOpen} onOpenChange={setEditOpen} tenant={tenant} />
      <DeleteTenantDialog
        tenant={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => navigate('/plataforma/clientes', { replace: true })}
      />
    </>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon?: React.ReactNode;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex items-start justify-between gap-3 text-[13px]">
      <span className="flex items-center gap-2 text-ink-muted [&_svg]:size-3.5 [&_svg]:text-ink-faint">
        {icon}
        {label}
      </span>
      <span className="min-w-0 truncate text-right font-medium text-ink">{value || '—'}</span>
    </div>
  );
}
