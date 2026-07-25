import { useQuery } from '@tanstack/react-query';
import {
  collection,
  count,
  getAggregateFromServer,
  getDocs,
  limit as fsLimit,
  orderBy,
  query,
  sum,
  where,
  type QueryConstraint,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useSession } from '@/features/auth/use-session';
import { paths } from '@shared/paths';
import type { Item, Lot, Movement, MovementType, StockLevel } from '@shared/inventory';

export type StockDoc = StockLevel<Timestamp>;
export type LotDoc = Lot<Timestamp>;
export type MovementDoc = Movement<Timestamp>;
export type ItemDoc = Item<Timestamp>;

const PAGE = 200;

function useTenantId(): string {
  const { tenantId } = useSession();
  return tenantId ?? '';
}

function mapDocs<T>(snapshot: { docs: { id: string; data: () => unknown }[] }): T[] {
  return snapshot.docs.map((document) => ({ ...(document.data() as T), id: document.id }));
}

// ---------------------------------------------------------------- existencias

/** Existencias de un artículo, desglosadas por ubicación y lote. */
export function useStockByItem(itemId: string | null) {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: ['inv', 'stock', 'item', tenantId, itemId],
    enabled: Boolean(tenantId && itemId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(
          collection(db, paths.stock(tenantId)),
          where('itemId', '==', itemId),
          orderBy('locationId', 'asc'),
        ),
      );
      return mapDocs<StockDoc>(snapshot);
    },
  });
}

/**
 * Existencias de un almacén, de mayor a menor cantidad.
 *
 * Se piden solo las líneas con cantidad distinta de cero: una existencia
 * agotada deja el documento en cero y no aporta nada a la vista de almacén.
 */
export function useStockByLocation(locationId: string) {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: ['inv', 'stock', 'location', tenantId, locationId],
    enabled: Boolean(tenantId && locationId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(
          collection(db, paths.stock(tenantId)),
          where('locationId', '==', locationId),
          orderBy('qty', 'desc'),
          fsLimit(PAGE),
        ),
      );
      return mapDocs<StockDoc>(snapshot).filter((row) => row.qty !== 0);
    },
  });
}

/** Lotes vivos de un artículo, primero el que caduca antes. */
export function useLotsForItem(itemId: string | null) {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: ['inv', 'lots', tenantId, itemId],
    enabled: Boolean(tenantId && itemId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(
          collection(db, paths.lots(tenantId)),
          where('itemId', '==', itemId),
          orderBy('expiresAt', 'asc'),
        ),
      );
      return mapDocs<LotDoc>(snapshot);
    },
  });
}

// ---------------------------------------------------------------- kardex

export interface MovementFilters {
  type: MovementType | '';
  locationId: string;
  itemId: string;
}

/**
 * Movimientos del kardex.
 *
 * Los filtros se traducen a condiciones de la consulta, no se aplican en
 * memoria: filtrar una página ya traída mostraría tres resultados cuando hay
 * cincuenta. Cada combinación que ofrece la interfaz tiene su índice declarado
 * en `firestore.indexes.json`; añadir un filtro nuevo obliga a añadir el suyo.
 */
export function useMovements(filters: MovementFilters) {
  const tenantId = useTenantId();

  return useQuery({
    queryKey: ['inv', 'movements', tenantId, filters],
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const constraints: QueryConstraint[] = [];
      if (filters.itemId) constraints.push(where('itemId', '==', filters.itemId));
      if (filters.type) constraints.push(where('type', '==', filters.type));
      if (filters.locationId) constraints.push(where('locationId', '==', filters.locationId));

      const snapshot = await getDocs(
        query(
          collection(db, paths.movements(tenantId)),
          ...constraints,
          orderBy('createdAt', 'desc'),
          fsLimit(PAGE),
        ),
      );
      return mapDocs<MovementDoc>(snapshot);
    },
  });
}

// ---------------------------------------------------------------- busqueda

/**
 * Localiza un artículo por cualquiera de sus códigos de barras.
 *
 * Un lector USB se comporta como un teclado: teclea el código y pulsa Enter.
 * Por eso basta con una consulta exacta y no hace falta ninguna librería de
 * cámara para cubrir el caso más común en una bodega.
 */
export async function findItemByBarcode(
  tenantId: string,
  code: string,
): Promise<ItemDoc | null> {
  const clean = code.trim();
  if (!clean) return null;

  const snapshot = await getDocs(
    query(
      collection(db, paths.items(tenantId)),
      where('barcodes', 'array-contains', clean),
      orderBy('name', 'asc'),
      fsLimit(1),
    ),
  );
  const found = snapshot.docs[0];
  return found ? { ...(found.data() as ItemDoc), id: found.id } : null;
}

/** Búsqueda por prefijo para el selector de artículos. */
export function useItemSearch(term: string) {
  const tenantId = useTenantId();
  const clean = term.trim().toLowerCase();

  return useQuery({
    queryKey: ['inv', 'itemSearch', tenantId, clean],
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const constraints: QueryConstraint[] = [where('active', '==', true)];
      if (clean.length >= 2) {
        constraints.push(where('searchTokens', 'array-contains', clean));
      }
      const snapshot = await getDocs(
        query(
          collection(db, paths.items(tenantId)),
          ...constraints,
          orderBy('name', 'asc'),
          fsLimit(20),
        ),
      );
      return mapDocs<ItemDoc>(snapshot);
    },
  });
}

/**
 * Valorización del inventario.
 *
 * El total sale de una consulta de agregación en el servidor, no de sumar la
 * página que se muestra. Es la diferencia entre un dato contable y una cifra
 * que resulta ser correcta solo mientras el catálogo tenga menos de cien
 * artículos. Además cuesta una fracción de lo que costaría leerlos todos.
 */
export function useValuation() {
  const tenantId = useTenantId();

  const totals = useQuery({
    queryKey: ['inv', 'valuationTotals', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const snapshot = await getAggregateFromServer(collection(db, paths.items(tenantId)), {
        value: sum('stockValue'),
        units: sum('totalStock'),
        items: count(),
      });
      const data = snapshot.data();
      return { value: data.value ?? 0, units: data.units ?? 0, items: data.items ?? 0 };
    },
  });

  const top = useQuery({
    queryKey: ['inv', 'valuationTop', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(
          collection(db, paths.items(tenantId)),
          orderBy('stockValue', 'desc'),
          fsLimit(PAGE),
        ),
      );
      return mapDocs<ItemDoc>(snapshot);
    },
  });

  return { totals, top };
}

/** Artículos por debajo del mínimo. */
export function useLowStockItems() {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: ['inv', 'lowStock', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(
          collection(db, paths.items(tenantId)),
          where('active', '==', true),
          where('lowStock', '==', true),
          orderBy('name', 'asc'),
          fsLimit(PAGE),
        ),
      );
      return mapDocs<ItemDoc>(snapshot);
    },
  });
}
