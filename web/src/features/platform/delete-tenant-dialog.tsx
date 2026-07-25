import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { useDeleteTenant, type TenantDoc } from './tenants-api';

/**
 * Borrado definitivo de un cliente.
 *
 * Exige escribir el identificador a mano. Es fricción a propósito: esta acción
 * elimina el inventario completo, el historial de movimientos y las cuentas de
 * acceso de la empresa, y no hay papelera de la que recuperarlo.
 */
export function DeleteTenantDialog({
  tenant,
  onClose,
  onDeleted,
}: {
  tenant: TenantDoc | null;
  onClose: () => void;
  /** Se dispara solo si el borrado terminó bien, nunca al cancelar. */
  onDeleted?: () => void;
}) {
  const [confirmation, setConfirmation] = useState('');
  const deleteTenant = useDeleteTenant();

  useEffect(() => {
    if (tenant) setConfirmation('');
  }, [tenant]);

  const onConfirm = async () => {
    if (!tenant) return;
    try {
      const result = await deleteTenant.mutateAsync({
        tenantId: tenant.id,
        confirmSlug: confirmation.trim(),
      });
      toast.success('Cliente eliminado', {
        description: `${tenant.name} · ${result.membersRemoved} usuario(s) dados de baja.`,
      });
      onClose();
      onDeleted?.();
    } catch (error) {
      toast.error('No se pudo eliminar', { description: errorMessage(error) });
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(tenant)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      tone="danger"
      title={`Eliminar ${tenant?.name ?? 'cliente'}`}
      description={
        <>
          Se borrarán de forma permanente los artículos, movimientos, almacenes y usuarios de esta
          cuenta. <span className="font-medium text-ink">Esta acción no se puede deshacer.</span>
        </>
      }
      confirmLabel="Eliminar definitivamente"
      loading={deleteTenant.isPending}
      confirmDisabled={confirmation.trim() !== tenant?.slug}
      onConfirm={() => void onConfirm()}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirm-slug">
          Escribe <code className="font-mono text-ink">{tenant?.slug}</code> para confirmar
        </Label>
        <Input
          id="confirm-slug"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          className="font-mono text-[13px]"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
    </ConfirmDialog>
  );
}
