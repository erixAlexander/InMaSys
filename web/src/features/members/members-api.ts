import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { collection, getDocs, orderBy, query, type Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { callable } from '@/lib/callable';
import { qk } from '@/lib/query';
import { paths } from '@shared/paths';
import type { Member } from '@shared/tenant';
import {
  CALLABLE,
  type CreateMemberInput,
  type CreateMemberResult,
  type RemoveMemberInput,
  type UpdateMemberInput,
} from '@shared/callables';

export type MemberDoc = Member<Timestamp>;

/**
 * Acceso al equipo de una cuenta.
 *
 * Vive fuera de `features/platform` a proposito: lo usan tanto la consola de
 * super admin como el area de cliente. Tenerlo bajo "platform" sugeria que era
 * codigo interno y no lo es.
 */
async function fetchMembers(tenantId: string): Promise<MemberDoc[]> {
  const snapshot = await getDocs(
    query(collection(db, paths.members(tenantId)), orderBy('createdAt', 'asc')),
  );
  return snapshot.docs.map((document) => ({
    ...(document.data() as MemberDoc),
    uid: document.id,
  }));
}

export function useMembers(tenantId: string | undefined) {
  return useQuery({
    queryKey: qk.members(tenantId ?? ''),
    queryFn: () => fetchMembers(tenantId as string),
    enabled: Boolean(tenantId),
  });
}

const api = {
  createMember: callable<CreateMemberInput, CreateMemberResult>(CALLABLE.createMember),
  updateMember: callable<UpdateMemberInput>(CALLABLE.updateMember),
  removeMember: callable<RemoveMemberInput>(CALLABLE.removeMember),
  createPasswordResetLink: callable<{ uid: string }, { link: string }>(
    CALLABLE.createPasswordResetLink,
  ),
};

/** Invalida el equipo y los contadores de la cuenta, que cambian a la vez. */
function useMemberInvalidation() {
  const client = useQueryClient();
  return (tenantId: string) => {
    void client.invalidateQueries({ queryKey: qk.members(tenantId) });
    void client.invalidateQueries({ queryKey: qk.tenant(tenantId) });
    void client.invalidateQueries({ queryKey: qk.tenants() });
  };
}

export function useCreateMember() {
  const invalidate = useMemberInvalidation();
  return useMutation({
    mutationFn: api.createMember,
    onSuccess: (_result, variables) => invalidate(variables.tenantId),
  });
}

export function useUpdateMember() {
  const invalidate = useMemberInvalidation();
  return useMutation({
    mutationFn: api.updateMember,
    onSuccess: (_result, variables) => invalidate(variables.tenantId),
  });
}

export function useRemoveMember() {
  const invalidate = useMemberInvalidation();
  return useMutation({
    mutationFn: api.removeMember,
    onSuccess: (_result, variables) => invalidate(variables.tenantId),
  });
}

/**
 * Genera un enlace de un solo uso para que un usuario fije su contrasena.
 *
 * No devuelve ni revela la contrasena actual: nadie, ni el super admin, puede
 * verla. Solo se entrega la puerta para que la cambie la propia persona.
 */
export function usePasswordResetLink() {
  return useMutation({ mutationFn: api.createPasswordResetLink });
}
