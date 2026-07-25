import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit as fsLimit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { callable } from '@/lib/callable';
import { useSession } from '@/features/auth/use-session';
import { paths } from '@shared/paths';
import {
  buildSearchTokens,
  type Category,
  type Item,
  type Location,
  type MovementReason,
  type Supplier,
} from '@shared/inventory';
import {
  CALLABLE,
  type ImportItemsInput,
  type ImportItemsResult,
  type PostMovementInput,
  type PostMovementResult,
  type UpsertItemInput,
  type UpsertItemResult,
} from '@shared/callables';

export type ItemDoc = Item<Timestamp>;
export type CategoryDoc = Category<Timestamp>;
export type LocationDoc = Location<Timestamp>;
export type SupplierDoc = Supplier<Timestamp>;
export type ReasonDoc = MovementReason<Timestamp>;

/** Tope de resultados por consulta. Evita traerse un catálogo entero sin querer. */
const PAGE = 100;

export const inventoryKeys = {
  items: (tenantId: string, search: string, categoryId: string) =>
    ['inv', 'items', tenantId, search, categoryId] as const,
  categories: (tenantId: string) => ['inv', 'categories', tenantId] as const,
  locations: (tenantId: string) => ['inv', 'locations', tenantId] as const,
  suppliers: (tenantId: string) => ['inv', 'suppliers', tenantId] as const,
  reasons: (tenantId: string) => ['inv', 'reasons', tenantId] as const,
};

/** El tenant sale del token, nunca de la URL: así no hay id que manipular. */
function useTenantId(): string {
  const { tenantId } = useSession();
  return tenantId ?? '';
}

// ---------------------------------------------------------------- articulos

/**
 * Listado de artículos.
 *
 * Con búsqueda se consulta por prefijo (`searchTokens`) en el servidor y no
 * filtrando en memoria: traerse el catálogo completo para descartarlo en el
 * navegador se paga en lecturas cada vez que alguien teclea.
 */
async function fetchItems(
  tenantId: string,
  search: string,
  categoryId: string,
): Promise<ItemDoc[]> {
  const base = collection(db, paths.items(tenantId));
  const term = search.trim().toLowerCase();

  const constraints = [];
  if (term.length >= 2) constraints.push(where('searchTokens', 'array-contains', term));
  if (categoryId) constraints.push(where('categoryId', '==', categoryId));

  const snapshot = await getDocs(
    query(base, ...constraints, orderBy('name', 'asc'), fsLimit(PAGE)),
  );
  return snapshot.docs.map((document) => ({ ...(document.data() as ItemDoc), id: document.id }));
}

export function useItems(search: string, categoryId: string) {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: inventoryKeys.items(tenantId, search, categoryId),
    queryFn: () => fetchItems(tenantId, search, categoryId),
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
  });
}

const api = {
  upsertItem: callable<UpsertItemInput, UpsertItemResult>(CALLABLE.upsertItem),
  postMovement: callable<PostMovementInput, PostMovementResult>(CALLABLE.postMovement),
  importItems: callable<ImportItemsInput, ImportItemsResult>(CALLABLE.importItems),
};

export function useUpsertItem() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.upsertItem,
    onSuccess: () => client.invalidateQueries({ queryKey: ['inv', 'items'] }),
  });
}

export function usePostMovement() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.postMovement,
    onSuccess: () => client.invalidateQueries({ queryKey: ['inv'] }),
  });
}

export function useImportItems() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.importItems,
    onSuccess: () => client.invalidateQueries({ queryKey: ['inv'] }),
  });
}

// ------------------------------------------------- catalogos simples
//
// Categorias, almacenes y proveedores se escriben directo a Firestore. Las
// reglas ya limitan quien puede hacerlo y validan el contenido, y ninguno de
// los tres tiene campos derivados que el servidor deba calcular. Pasar por una
// function solo anadiria latencia y una invocacion facturable por guardado.

async function fetchAll<T>(path: string, order: string): Promise<T[]> {
  const snapshot = await getDocs(query(collection(db, path), orderBy(order, 'asc')));
  return snapshot.docs.map((document) => ({ ...(document.data() as T), id: document.id }));
}

export function useCategories() {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: inventoryKeys.categories(tenantId),
    queryFn: () => fetchAll<CategoryDoc>(paths.categories(tenantId), 'name'),
    enabled: Boolean(tenantId),
  });
}

export function useLocations() {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: inventoryKeys.locations(tenantId),
    queryFn: () => fetchAll<LocationDoc>(paths.locations(tenantId), 'name'),
    enabled: Boolean(tenantId),
  });
}

export function useSuppliers() {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: inventoryKeys.suppliers(tenantId),
    queryFn: () => fetchAll<SupplierDoc>(paths.suppliers(tenantId), 'name'),
    enabled: Boolean(tenantId),
  });
}

export function useReasons() {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: inventoryKeys.reasons(tenantId),
    queryFn: () => fetchAll<ReasonDoc>(paths.reasons(tenantId), 'label'),
    enabled: Boolean(tenantId),
  });
}

type SaveArgs<T> = { id?: string; data: T };

function useCatalogMutations<T extends Record<string, unknown>>(
  collectionPath: (tenantId: string) => string,
  queryKey: (tenantId: string) => readonly unknown[],
  decorate?: (data: T) => Record<string, unknown>,
) {
  const tenantId = useTenantId();
  const client = useQueryClient();
  const invalidate = () => client.invalidateQueries({ queryKey: queryKey(tenantId) });

  const save = useMutation({
    mutationFn: async ({ id, data }: SaveArgs<T>) => {
      const payload = { ...data, ...(decorate?.(data) ?? {}), updatedAt: serverTimestamp() };
      if (id) {
        await updateDoc(doc(db, `${collectionPath(tenantId)}/${id}`), payload);
        return id;
      }
      const created = await addDoc(collection(db, collectionPath(tenantId)), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      // El id se guarda dentro del documento para no depender del id del snapshot.
      await updateDoc(created, { id: created.id });
      return created.id;
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await deleteDoc(doc(db, `${collectionPath(tenantId)}/${id}`));
    },
    onSuccess: invalidate,
  });

  return { save, remove };
}

export function useCategoryMutations() {
  return useCatalogMutations(paths.categories, inventoryKeys.categories);
}

export function useLocationMutations() {
  return useCatalogMutations(paths.locations, inventoryKeys.locations);
}

export function useSupplierMutations() {
  return useCatalogMutations<Record<string, unknown>>(
    paths.suppliers,
    inventoryKeys.suppliers,
    (data) => ({
      searchTokens: buildSearchTokens(
        String(data['name'] ?? ''),
        String(data['taxId'] ?? ''),
        String(data['email'] ?? ''),
      ),
    }),
  );
}
