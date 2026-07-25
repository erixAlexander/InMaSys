import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  collection,
  getDocs,
  limit as fsLimit,
  orderBy,
  query,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { callable } from '@/lib/callable';
import { useSession } from '@/features/auth/use-session';
import { paths } from '@shared/paths';
import type { PurchaseOrder, PurchaseOrderLine } from '@shared/inventory';
import {
  CALLABLE,
  type CancelPurchaseOrderInput,
  type ReceivePurchaseInput,
  type ReceivePurchaseResult,
  type SavePurchaseOrderInput,
  type SavePurchaseOrderResult,
  type SendPurchaseOrderInput,
} from '@shared/callables';

export type PurchaseDoc = PurchaseOrder<Timestamp>;
export type PurchaseLineDoc = PurchaseOrderLine<Timestamp>;

function useTenantId(): string {
  const { tenantId } = useSession();
  return tenantId ?? '';
}

export const purchaseKeys = {
  list: (tenantId: string) => ['inv', 'purchases', tenantId] as const,
  lines: (tenantId: string, poId: string) => ['inv', 'purchaseLines', tenantId, poId] as const,
};

export function usePurchaseOrders() {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: purchaseKeys.list(tenantId),
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(
          collection(db, paths.purchaseOrders(tenantId)),
          orderBy('createdAt', 'desc'),
          fsLimit(100),
        ),
      );
      return snapshot.docs.map((d) => ({ ...(d.data() as PurchaseDoc), id: d.id }));
    },
  });
}

export function usePurchaseLines(poId: string | undefined) {
  const tenantId = useTenantId();
  return useQuery({
    queryKey: purchaseKeys.lines(tenantId, poId ?? ''),
    enabled: Boolean(tenantId && poId),
    queryFn: async () => {
      const snapshot = await getDocs(
        query(collection(db, paths.purchaseLines(tenantId, poId as string)), orderBy('itemName')),
      );
      return snapshot.docs.map((d) => ({ ...(d.data() as PurchaseLineDoc), id: d.id }));
    },
  });
}

const api = {
  save: callable<SavePurchaseOrderInput, SavePurchaseOrderResult>(CALLABLE.savePurchaseOrder),
  send: callable<SendPurchaseOrderInput>(CALLABLE.sendPurchaseOrder),
  receive: callable<ReceivePurchaseInput, ReceivePurchaseResult>(CALLABLE.receivePurchase),
  cancel: callable<CancelPurchaseOrderInput>(CALLABLE.cancelPurchaseOrder),
};

/** Todas las mutaciones invalidan el inventario: recibir mueve existencias. */
function useInvalidateAll() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['inv'] });
}

export function useSavePurchaseOrder() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: api.save, onSuccess: invalidate });
}

export function useSendPurchaseOrder() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: api.send, onSuccess: invalidate });
}

export function useReceivePurchase() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: api.receive, onSuccess: invalidate });
}

export function useCancelPurchaseOrder() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: api.cancel, onSuccess: invalidate });
}
