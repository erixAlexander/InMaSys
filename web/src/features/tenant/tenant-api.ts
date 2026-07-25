import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { doc, getDoc, serverTimestamp, updateDoc, type Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { qk } from '@/lib/query';
import { callable } from '@/lib/callable';
import { paths } from '@shared/paths';
import type { Tenant, TenantContact, TenantSettings } from '@shared/tenant';
import { CALLABLE, type UpdateProfileInput } from '@shared/callables';
import { useSession } from '@/features/auth/use-session';

export type MyTenant = Tenant<Timestamp>;

/** Datos de la cuenta a la que pertenece el usuario que ha iniciado sesión. */
export function useMyTenant() {
  const { tenantId } = useSession();

  return useQuery({
    queryKey: qk.tenant(tenantId ?? ''),
    enabled: Boolean(tenantId),
    queryFn: async (): Promise<MyTenant | null> => {
      const snapshot = await getDoc(doc(db, paths.tenant(tenantId as string)));
      if (!snapshot.exists()) return null;
      return { ...(snapshot.data() as MyTenant), id: snapshot.id };
    },
  });
}

/**
 * Ajustes de la cuenta.
 *
 * Escribe directo en Firestore, sin pasar por una Cloud Function: las reglas
 * limitan la edición a `settings` y `contact` para roles admin o superior, así
 * que no hay nada que un servidor tenga que verificar aparte. Una invocación
 * menos por cada guardado.
 */
export function useUpdateTenantSettings() {
  const { tenantId } = useSession();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (input: { settings: TenantSettings; contact: TenantContact }) => {
      if (!tenantId) throw new Error('Sin cuenta asignada.');
      await updateDoc(doc(db, paths.tenant(tenantId)), {
        settings: input.settings,
        contact: input.contact,
        updatedAt: serverTimestamp(),
      });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.tenant(tenantId ?? '') }),
  });
}

const updateProfile = callable<UpdateProfileInput>(CALLABLE.updateProfile);

/** El nombre vive en Auth, en /users y en el documento de miembro: lo sincroniza el servidor. */
export function useUpdateProfile() {
  const { tenantId } = useSession();
  const client = useQueryClient();

  return useMutation({
    mutationFn: updateProfile,
    onSuccess: () => {
      if (tenantId) void client.invalidateQueries({ queryKey: qk.members(tenantId) });
    },
  });
}
