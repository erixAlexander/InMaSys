import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  collection,
  getDocs,
  limit as fsLimit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  doc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { callable } from '@/lib/callable';
import { useSession } from '@/features/auth/use-session';
import { paths } from '@shared/paths';
import type { StockCount, StockCountLine } from '@shared/inventory';
import {
  CALLABLE,
  type ApplyCountInput,
  type ApplyCountResult,
  type CancelCountInput,
  type OpenCountInput,
  type OpenCountResult,
} from '@shared/callables';

export type CountDoc = StockCount<Timestamp>;
export type CountLineDoc = StockCountLine<Timestamp>;

function useTenantId(): string {
  const { tenantId } = useSession();
  return tenantId ?? '';
}

export const countKeys = {
  list: (tenantId: string) => ['inv', 'counts', tenantId] as const,
  lines: (tenantId: string, countId: string) => ['inv', 'countLines', tenantId, countId] as const,
};

export function useCounts() {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: countKeys.list(tenantId),
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(collection(db, paths.counts(tenantId)), orderBy('createdAt', 'desc'), fsLimit(50)),
      );
      return snapshot.docs.map((d) => ({ ...(d.data() as CountDoc), id: d.id }));
    },
  });
}

export function useCountLines(countId: string | undefined) {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: countKeys.lines(tenantId, countId ?? ''),
    enabled: Boolean(tenantId && countId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(collection(db, paths.countLines(tenantId, countId as string)), orderBy('itemName')),
      );
      return snapshot.docs.map((d) => ({ ...(d.data() as CountLineDoc), id: d.id }));
    },
  });
}

/**
 * Guarda la cantidad contada de una línea.
 *
 * Escribe directo a Firestore, sin pasar por function: la hoja de conteo no es
 * el inventario, y en una bodega se teclean cientos de líneas seguidas. Una
 * invocación por artículo escaneado sería lenta y facturable sin ganar nada:
 * las reglas ya limitan qué campos se pueden tocar.
 */
export function useSaveCountLine(countId: string) {
  const tenantId = useTenantId();
  const { user } = useSession();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({ lineId, countedQty }: { lineId: string; countedQty: number | null }) => {
      await updateDoc(doc(db, paths.countLine(tenantId, countId, lineId)), {
        countedQty,
        countedAt: countedQty === null ? null : serverTimestamp(),
        countedBy: user?.uid ?? '',
      });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: countKeys.lines(tenantId, countId) }),
  });
}

/** Añade una línea para mercancía que apareció y el sistema no tenía. */
export function useAddCountLine(countId: string) {
  const tenantId = useTenantId();
  const { user } = useSession();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (line: {
      lineId: string;
      itemId: string;
      itemSku: string;
      itemName: string;
      baseUnit: string;
      lotId: string | null;
      lotCode: string | null;
      countedQty: number;
    }) => {
      await setDoc(doc(db, paths.countLine(tenantId, countId, line.lineId)), {
        id: line.lineId,
        itemId: line.itemId,
        itemSku: line.itemSku,
        itemName: line.itemName,
        baseUnit: line.baseUnit,
        lotId: line.lotId,
        lotCode: line.lotCode,
        expiresAt: null,
        expectedQty: 0,
        countedQty: line.countedQty,
        countedAt: serverTimestamp(),
        countedBy: user?.uid ?? '',
        applied: false,
      });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: countKeys.lines(tenantId, countId) }),
  });
}

const api = {
  openCount: callable<OpenCountInput, OpenCountResult>(CALLABLE.openCount),
  applyCount: callable<ApplyCountInput, ApplyCountResult>(CALLABLE.applyCount),
  cancelCount: callable<CancelCountInput>(CALLABLE.cancelCount),
};

export function useOpenCount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.openCount,
    onSuccess: () => client.invalidateQueries({ queryKey: ['inv', 'counts'] }),
  });
}

export function useCancelCount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.cancelCount,
    onSuccess: () => client.invalidateQueries({ queryKey: ['inv'] }),
  });
}

/**
 * Aplica el conteo completo, llamando por lotes hasta terminar.
 *
 * El servidor acota cuántas líneas procesa por invocación porque cada una es
 * una transacción con su propio folio. El bucle vive aquí para poder mostrar
 * el avance.
 */
export function useApplyCount(onProgress?: (done: number, total: number) => void) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (input: { tenantId: string; countId: string; reasonId: string | null }) => {
      const totals = { adjustments: 0, drifted: 0, processed: 0 };
      let guard = 0;

      for (;;) {
        const result = await api.applyCount({ ...input, limit: 25 });
        totals.adjustments += result.adjustments;
        totals.drifted += result.drifted;
        totals.processed += result.processed;
        onProgress?.(totals.processed, totals.processed + result.remaining);

        if (result.done) break;
        // Red de seguridad: si el servidor dejara de avanzar, no giramos para
        // siempre contra una función facturable.
        if (result.processed === 0) break;
        guard += 1;
        if (guard > 200) break;
      }

      return totals;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['inv'] }),
  });
}
