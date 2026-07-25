import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { callable } from '@/lib/callable';
import { qk } from '@/lib/query';
import { paths } from '@shared/paths';
import type { Tenant } from '@shared/tenant';
import {
  CALLABLE,
  type CreateTenantInput,
  type CreateTenantResult,
  type DeleteTenantInput,
  type SetTenantStatusInput,
  type UpdateTenantInput,
} from '@shared/callables';

export type TenantDoc = Tenant<Timestamp>;

/**
 * Se traen todos los clientes de una vez y se filtra en memoria.
 *
 * Con el volumen de una consola de plataforma (cientos, no millones) una sola
 * consulta cacheada sale más barata y más rápida que una consulta por cada
 * combinación de filtro y búsqueda.
 */
async function fetchTenants(): Promise<TenantDoc[]> {
  const snapshot = await getDocs(
    query(collection(db, paths.tenants()), orderBy('createdAt', 'desc'), limit(300)),
  );
  return snapshot.docs.map((document) => ({
    ...(document.data() as TenantDoc),
    id: document.id,
  }));
}

async function fetchTenant(tenantId: string): Promise<TenantDoc | null> {
  const snapshot = await getDoc(doc(db, paths.tenant(tenantId)));
  if (!snapshot.exists()) return null;
  return { ...(snapshot.data() as TenantDoc), id: snapshot.id };
}

export function useTenants() {
  return useQuery({ queryKey: qk.tenants(), queryFn: fetchTenants });
}

export function useTenant(tenantId: string | undefined) {
  return useQuery({
    queryKey: qk.tenant(tenantId ?? ''),
    queryFn: () => fetchTenant(tenantId as string),
    enabled: Boolean(tenantId),
  });
}

// ---------------------------------------------------------------- mutaciones

const api = {
  createTenant: callable<CreateTenantInput, CreateTenantResult>(CALLABLE.createTenant),
  updateTenant: callable<UpdateTenantInput>(CALLABLE.updateTenant),
  setTenantStatus: callable<SetTenantStatusInput, { ok: true; membersAffected: number }>(
    CALLABLE.setTenantStatus,
  ),
  deleteTenant: callable<DeleteTenantInput, { ok: true; membersRemoved: number }>(
    CALLABLE.deleteTenant,
  ),
};

export function useCreateTenant() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.createTenant,
    onSuccess: () => client.invalidateQueries({ queryKey: qk.tenants() }),
  });
}

export function useUpdateTenant() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.updateTenant,
    onSuccess: (_result, variables) => {
      void client.invalidateQueries({ queryKey: qk.tenants() });
      void client.invalidateQueries({ queryKey: qk.tenant(variables.tenantId) });
    },
  });
}

export function useSetTenantStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.setTenantStatus,
    onSuccess: (_result, variables) => {
      void client.invalidateQueries({ queryKey: qk.tenants() });
      void client.invalidateQueries({ queryKey: qk.tenant(variables.tenantId) });
      // El estado de la cuenta cambia el acceso de todo el equipo.
      void client.invalidateQueries({ queryKey: qk.members(variables.tenantId) });
    },
  });
}

export function useDeleteTenant() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.deleteTenant,
    onSuccess: () => client.invalidateQueries({ queryKey: qk.tenants() }),
  });
}
