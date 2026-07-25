import { useState } from 'react';
import { KeyRound, MoreHorizontal, Plus, ShieldCheck, Trash2, UserCheck, UserX, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Panel, PanelHeader } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, LoadingBlock } from '@/components/ui/feedback';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { ROLE_LABEL, type Role } from '@shared/roles';
import { PasswordLinkNotice } from '@/components/ui/password-link';
import {
  useMembers,
  usePasswordResetLink,
  useRemoveMember,
  useUpdateMember,
  type MemberDoc,
} from '@/features/members/members-api';
import { AddMemberDialog } from './add-member-dialog';

/** El rol de propietario no se reparte: se transfiere, y eso es otra operacion. */
const ASSIGNABLE = ['admin', 'manager', 'viewer'] as const satisfies readonly Role[];

interface MembersPanelProps {
  tenantId: string;
  /** uid de quien mira. Se usa para bloquear la auto-edicion y marcar "(tu)". */
  currentUid?: string;
  seatsTotal?: number;
  /** El super admin ve el panel de una cuenta ajena; el titulo cambia. */
  title?: string;
  description?: string;
}

/**
 * Gestion del equipo de una cuenta.
 *
 * Lo usan la consola de plataforma y el area de cliente. Son la misma pantalla
 * con distinto contexto: duplicarla significaria arreglar cada detalle dos
 * veces y arriesgarse a que una de las dos se quede corta en permisos.
 */
export function MembersPanel({
  tenantId,
  currentUid,
  seatsTotal,
  title = 'Equipo',
  description = 'Usuarios con acceso a esta cuenta.',
}: MembersPanelProps) {
  const { data: members, isLoading } = useMembers(tenantId);
  const updateMember = useUpdateMember();
  const removeMember = useRemoveMember();
  const resetLink = usePasswordResetLink();

  const [addOpen, setAddOpen] = useState(false);
  const [removing, setRemoving] = useState<MemberDoc | null>(null);
  const [link, setLink] = useState<{ email: string; link: string } | null>(null);

  const seatsUsed = members?.length ?? 0;
  const seatsLeft = seatsTotal ? Math.max(seatsTotal - seatsUsed, 0) : undefined;

  const changeRole = async (member: MemberDoc, role: Role) => {
    if (member.role === role) return;
    try {
      await updateMember.mutateAsync({ tenantId, uid: member.uid, role });
      toast.success('Rol actualizado', { description: `${member.email} → ${ROLE_LABEL[role]}` });
    } catch (error) {
      toast.error('No se pudo cambiar el rol', { description: errorMessage(error) });
    }
  };

  const toggleStatus = async (member: MemberDoc) => {
    const status = member.status === 'active' ? 'disabled' : 'active';
    try {
      await updateMember.mutateAsync({ tenantId, uid: member.uid, status });
      toast.success(
        status === 'active' ? 'Usuario habilitado' : 'Usuario bloqueado',
        { description: member.email },
      );
    } catch (error) {
      toast.error('No se pudo actualizar', { description: errorMessage(error) });
    }
  };

  const generateLink = async (member: MemberDoc) => {
    try {
      const result = await resetLink.mutateAsync({ uid: member.uid });
      setLink({ email: member.email, link: result.link });
    } catch (error) {
      toast.error('No se pudo generar el enlace', { description: errorMessage(error) });
    }
  };

  const confirmRemove = async () => {
    if (!removing) return;
    try {
      await removeMember.mutateAsync({ tenantId, uid: removing.uid });
      toast.success('Usuario eliminado', { description: removing.email });
      setRemoving(null);
    } catch (error) {
      toast.error('No se pudo eliminar', { description: errorMessage(error) });
    }
  };

  return (
    <>
      <Panel>
        <PanelHeader
          title={title}
          description={description}
          actions={
            <>
              {seatsTotal ? (
                <span className="text-xs whitespace-nowrap text-ink-muted">
                  {seatsUsed} de {seatsTotal}
                </span>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                icon={<Plus />}
                disabled={seatsLeft === 0}
                onClick={() => setAddOpen(true)}
              >
                Agregar
              </Button>
            </>
          }
        />

        {isLoading ? (
          <LoadingBlock />
        ) : !members?.length ? (
          <EmptyState icon={<Users />} title="Sin usuarios" />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Usuario</TH>
                  <TH>Rol</TH>
                  <TH>Estado</TH>
                  <TH>Último acceso</TH>
                  <TH className="w-12" />
                </tr>
              </THead>
              <TBody>
                {members.map((member) => {
                  const isSelf = member.uid === currentUid;
                  const isOwner = member.role === 'owner';
                  // El propietario y uno mismo no se editan. Restablecer la
                  // contrasena si esta permitido: es ayuda, no un cambio de poder.
                  const locked = isSelf || isOwner;

                  return (
                    <TR key={member.uid}>
                      <TD>
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            name={member.displayName || member.email}
                            src={member.photoURL}
                            size="sm"
                          />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[13px] font-medium text-ink">
                                {member.displayName || '—'}
                              </span>
                              {isSelf ? (
                                <span className="shrink-0 text-[11px] text-ink-faint">(tú)</span>
                              ) : null}
                            </span>
                            <span className="block truncate text-[11px] text-ink-muted">
                              {member.email}
                            </span>
                          </span>
                        </div>
                      </TD>
                      <TD>
                        <Badge tone={isOwner ? 'brand' : 'neutral'}>
                          {ROLE_LABEL[member.role]}
                        </Badge>
                      </TD>
                      <TD>
                        <Badge tone={member.status === 'active' ? 'positive' : 'critical'} dot>
                          {member.status === 'active' ? 'Activo' : 'Bloqueado'}
                        </Badge>
                      </TD>
                      <TD className="text-[13px] whitespace-nowrap text-ink-muted">
                        {formatDateTime(member.lastLoginAt)}
                      </TD>
                      <TD>
                        <Dropdown>
                          <DropdownTrigger asChild>
                            <Button variant="ghost" size="iconSm" aria-label="Acciones del usuario">
                              <MoreHorizontal />
                            </Button>
                          </DropdownTrigger>
                          <DropdownContent>
                            <DropdownItem onSelect={() => void generateLink(member)}>
                              <KeyRound />
                              Restablecer contraseña
                            </DropdownItem>

                            {locked ? null : (
                              <>
                                <DropdownSeparator />
                                <DropdownLabel>Cambiar rol</DropdownLabel>
                                {ASSIGNABLE.map((role) => (
                                  <DropdownItem
                                    key={role}
                                    onSelect={() => void changeRole(member, role)}
                                  >
                                    <ShieldCheck />
                                    {ROLE_LABEL[role]}
                                    {member.role === role ? (
                                      <span
                                        className="ml-auto size-1.5 rounded-full bg-brand"
                                        aria-hidden
                                      />
                                    ) : null}
                                  </DropdownItem>
                                ))}

                                <DropdownSeparator />
                                <DropdownItem onSelect={() => void toggleStatus(member)}>
                                  {member.status === 'active' ? <UserX /> : <UserCheck />}
                                  {member.status === 'active' ? 'Bloquear acceso' : 'Desbloquear'}
                                </DropdownItem>
                                <DropdownItem danger onSelect={() => setRemoving(member)}>
                                  <Trash2 />
                                  Eliminar usuario
                                </DropdownItem>
                              </>
                            )}
                          </DropdownContent>
                        </Dropdown>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <AddMemberDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        tenantId={tenantId}
        onCreated={setLink}
      />

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        tone="danger"
        title="Eliminar usuario"
        description={
          <>
            <span className="font-medium text-ink">{removing?.email}</span> perderá el acceso y su
            cuenta se dará de baja. Los movimientos que registró se conservan.
          </>
        }
        confirmLabel="Eliminar"
        loading={removeMember.isPending}
        onConfirm={() => void confirmRemove()}
      />

      <Dialog open={Boolean(link)} onOpenChange={() => setLink(null)}>
        <DialogContent
          title="Enlace de contraseña"
          description="Entrégaselo a la persona. Es de un solo uso."
          footer={
            <Button variant="primary" size="sm" onClick={() => setLink(null)}>
              Entendido
            </Button>
          }
        >
          {link ? <PasswordLinkNotice link={link.link} email={link.email} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
