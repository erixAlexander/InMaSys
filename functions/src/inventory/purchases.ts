/**
 * Ordenes de compra y recepciones.
 *
 * La OC no toca el inventario: es un compromiso, no mercancia. Lo unico que
 * mueve es `item.onOrder`, el pendiente de recibir, para que nadie vuelva a
 * pedir lo que ya viene en camino.
 *
 * Recibir si mueve inventario, y lo hace por el mismo camino que todo lo demas:
 * una transaccion por linea que escribe existencia, lote, totales del articulo
 * y su linea de kardex. La diferencia es que el costo lleva incorporada su
 * parte de flete y aduana.
 */

import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { db, FieldValue, Timestamp } from '../lib/firebase';
import { parseInput, requireTenantRole } from '../lib/guards';
import { paths } from '../shared/paths';
import {
  cancelPurchaseOrderSchema,
  receivePurchaseSchema,
  savePurchaseOrderSchema,
  sendPurchaseOrderSchema,
  type ReceivePurchaseResult,
  type SavePurchaseOrderResult,
} from '../shared/callables';
import {
  applyAverageCost,
  buildLotId,
  buildStockId,
  extraCostRate,
  formatFolio,
  landedUnitCost,
  MOVEMENT_FOLIO_PREFIX,
  normalizeLotCode,
  PURCHASE_FOLIO_PREFIX,
  round2,
  roundToUnit,
  type Item,
  type PurchaseOrderLine,
  type PurchaseStatus,
} from '../shared/inventory';

type ItemDoc = Item<Timestamp>;
type LineDoc = PurchaseOrderLine<Timestamp>;

export const savePurchaseOrder = onCall<unknown, Promise<SavePurchaseOrderResult>>(
  async (request) => {
    const input = parseInput(savePurchaseOrderSchema, request.data);
    const { tenantId } = input;
    const caller = requireTenantRole(request, tenantId, 'manager');

    const [supplierSnap, locationSnap] = await Promise.all([
      db.doc(paths.supplier(tenantId, input.supplierId)).get(),
      db.doc(paths.location(tenantId, input.locationId)).get(),
    ]);
    if (!supplierSnap.exists) throw new HttpsError('not-found', 'El proveedor no existe.');
    if (!locationSnap.exists) throw new HttpsError('not-found', 'El almacén no existe.');

    // Los datos del artículo se copian en la línea: la OC tiene que poder
    // leerse aunque el artículo se renombre o se dé de baja después.
    const itemIds = [...new Set(input.lines.map((line) => line.itemId))];
    const items = new Map<string, ItemDoc>();
    for (let i = 0; i < itemIds.length; i += 30) {
      const chunk = itemIds.slice(i, i + 30);
      const snapshot = await db
        .collection(paths.items(tenantId))
        .where('__name__', 'in', chunk)
        .get();
      for (const doc of snapshot.docs) items.set(doc.id, doc.data() as ItemDoc);
    }
    for (const line of input.lines) {
      if (!items.has(line.itemId)) {
        throw new HttpsError('not-found', `Un artículo de la orden ya no existe.`);
      }
    }

    const subtotal = round2(
      input.lines.reduce((sum, line) => sum + line.orderedQty * line.unitCost, 0),
    );
    const expectedAt = input.expectedAt ? Timestamp.fromDate(new Date(input.expectedAt)) : null;

    const isNew = !input.poId;
    const poRef = isNew
      ? db.collection(paths.purchaseOrders(tenantId)).doc()
      : db.doc(paths.purchaseOrder(tenantId, input.poId as string));
    const counterRef = db.doc(paths.counter(tenantId, 'purchase'));

    const folio = await db.runTransaction(async (tx) => {
      const existing = isNew ? null : await tx.get(poRef);
      if (!isNew && !existing?.exists) {
        throw new HttpsError('not-found', 'La orden no existe.');
      }
      if (!isNew && existing?.get('status') !== 'draft') {
        throw new HttpsError(
          'failed-precondition',
          'Solo se puede editar una orden en borrador. Cancélala y crea otra.',
        );
      }

      // Las líneas anteriores se leen para poder borrarlas: reemplazar es más
      // simple de razonar que sincronizar altas, bajas y cambios.
      const previousLines = isNew
        ? null
        : await tx.get(db.collection(paths.purchaseLines(tenantId, poRef.id)));

      let generated = isNew ? '' : ((existing?.get('folio') as string) ?? '');
      if (isNew) {
        const counterSnap = await tx.get(counterRef);
        const next = ((counterSnap.data()?.['value'] as number | undefined) ?? 0) + 1;
        generated = formatFolio(PURCHASE_FOLIO_PREFIX, next);
        tx.set(counterRef, { value: next, updatedAt: FieldValue.serverTimestamp() });
      }

      previousLines?.docs.forEach((doc) => tx.delete(doc.ref));

      tx.set(
        poRef,
        {
          id: poRef.id,
          folio: generated,
          supplierId: input.supplierId,
          supplierName: (supplierSnap.get('name') as string) ?? '',
          locationId: input.locationId,
          locationName: (locationSnap.get('name') as string) ?? '',
          status: 'draft',
          reference: input.reference,
          notes: input.notes,
          expectedAt,
          subtotal,
          extraCosts: round2(input.extraCosts),
          total: round2(subtotal + input.extraCosts),
          lineCount: input.lines.length,
          receivedLines: 0,
          updatedAt: FieldValue.serverTimestamp(),
          sentAt: null,
          closedAt: null,
          ...(isNew
            ? {
                createdAt: FieldValue.serverTimestamp(),
                createdBy: caller.uid,
                createdByEmail: caller.email,
              }
            : {}),
        },
        { merge: true },
      );

      for (const line of input.lines) {
        const item = items.get(line.itemId) as ItemDoc;
        const lineRef = db.collection(paths.purchaseLines(tenantId, poRef.id)).doc();
        tx.set(lineRef, {
          id: lineRef.id,
          itemId: line.itemId,
          itemSku: item.sku,
          itemName: item.name,
          baseUnit: item.baseUnit,
          orderedQty: line.orderedQty,
          receivedQty: 0,
          unitCost: round2(line.unitCost),
          notes: line.notes,
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      return generated;
    });

    logger.info('purchase.saved', { tenantId, poId: poRef.id, folio, by: caller.uid });
    return { poId: poRef.id, folio, created: isNew };
  },
);

/**
 * Envia la orden al proveedor.
 *
 * Es el momento en el que la compra pasa a contar como pendiente de recibir:
 * hasta aqui era un borrador que nadie ha comprometido.
 */
export const sendPurchaseOrder = onCall(async (request) => {
  const input = parseInput(sendPurchaseOrderSchema, request.data);
  const { tenantId, poId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  const poRef = db.doc(paths.purchaseOrder(tenantId, poId));
  const linesSnap = await db.collection(paths.purchaseLines(tenantId, poId)).get();

  await db.runTransaction(async (tx) => {
    const po = await tx.get(poRef);
    if (!po.exists) throw new HttpsError('not-found', 'La orden no existe.');
    if (po.get('status') !== 'draft') {
      throw new HttpsError('failed-precondition', 'Esta orden ya fue enviada.');
    }

    for (const line of linesSnap.docs) {
      const data = line.data() as LineDoc;
      const pending = data.orderedQty - (data.receivedQty ?? 0);
      if (pending > 0) {
        tx.update(db.doc(paths.item(tenantId, data.itemId)), {
          onOrder: FieldValue.increment(pending),
        });
      }
    }

    tx.update(poRef, {
      status: 'sent',
      sentAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  logger.info('purchase.sent', { tenantId, poId, by: caller.uid });
  return { ok: true };
});

export const receivePurchase = onCall<unknown, Promise<ReceivePurchaseResult>>(async (request) => {
  const input = parseInput(receivePurchaseSchema, request.data);
  const { tenantId, poId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  const poRef = db.doc(paths.purchaseOrder(tenantId, poId));
  const poSnap = await poRef.get();
  if (!poSnap.exists) throw new HttpsError('not-found', 'La orden no existe.');

  const status = poSnap.get('status') as PurchaseStatus;
  if (status !== 'sent' && status !== 'partial') {
    throw new HttpsError(
      'failed-precondition',
      status === 'draft'
        ? 'Envía la orden antes de recibirla.'
        : 'Esta orden ya no admite recepciones.',
    );
  }

  const locationId = poSnap.get('locationId') as string;
  const locationName = (poSnap.get('locationName') as string) ?? '';
  const folio = poSnap.get('folio') as string;

  // El flete y la aduana se reparten en proporcion al valor de cada linea, y
  // se incorporan al costo unitario con el que entra la mercancia. Sin esto, el
  // costo promedio se queda corto y el margen es una ilusion.
  const rate = extraCostRate(
    (poSnap.get('subtotal') as number) ?? 0,
    (poSnap.get('extraCosts') as number) ?? 0,
  );

  let received = 0;

  for (const request_ of input.lines) {
    const lineRef = db.doc(paths.purchaseLine(tenantId, poId, request_.lineId));
    const counterRef = db.doc(paths.counter(tenantId, 'movement_in'));
    const movementRef = db.collection(paths.movements(tenantId)).doc();

    await db.runTransaction(async (tx) => {
      const lineSnap = await tx.get(lineRef);
      if (!lineSnap.exists) throw new HttpsError('not-found', 'Una línea de la orden no existe.');
      const line = lineSnap.data() as LineDoc;

      const pending = line.orderedQty - (line.receivedQty ?? 0);
      if (request_.qty > pending + 0.0001) {
        throw new HttpsError(
          'failed-precondition',
          `De ${line.itemName} quedan ${pending} por recibir y estás capturando ${request_.qty}.`,
        );
      }

      const itemRef = db.doc(paths.item(tenantId, line.itemId));
      const itemSnap = await tx.get(itemRef);
      if (!itemSnap.exists) throw new HttpsError('not-found', 'El artículo ya no existe.');
      const item = itemSnap.data() as ItemDoc;

      let lotCode: string | null = null;
      let lotId: string | null = null;
      let expiresAt: Timestamp | null = null;

      if (item.tracking === 'lot') {
        if (!request_.lotCode) {
          throw new HttpsError(
            'invalid-argument',
            `${line.itemName} exige indicar el lote al recibirlo.`,
          );
        }
        lotCode = normalizeLotCode(request_.lotCode);
        lotId = buildLotId(line.itemId, lotCode);
        if (request_.expiresAt) expiresAt = Timestamp.fromDate(new Date(request_.expiresAt));
      }

      const stockId = buildStockId(line.itemId, locationId, lotCode);
      const stockRef = db.doc(paths.stockDoc(tenantId, stockId));
      const lotRef = lotId ? db.doc(paths.lot(tenantId, lotId)) : null;

      const [stockSnap, lotSnap, counterSnap] = await Promise.all([
        tx.get(stockRef),
        lotRef ? tx.get(lotRef) : Promise.resolve(null),
        tx.get(counterRef),
      ]);

      // Recibir mas de un lote ya existente sin repetir la fecha no debe
      // borrar la caducidad que ya tenia.
      const effectiveExpiry =
        expiresAt ??
        ((lotSnap?.data()?.['expiresAt'] as Timestamp | undefined) ??
          (stockSnap.data()?.['expiresAt'] as Timestamp | undefined) ??
          null);

      const qty = roundToUnit(request_.qty, item.baseUnit);
      const unitCost = landedUnitCost(line.unitCost, rate);
      const applied = applyAverageCost(item.totalStock ?? 0, item.cost ?? 0, qty, unitCost);
      const nextQty = roundToUnit(applied.qty, item.baseUnit);
      const minStock = item.minStock ?? 0;

      const nextFolio = ((counterSnap.data()?.['value'] as number | undefined) ?? 0) + 1;
      const movementFolio = formatFolio(MOVEMENT_FOLIO_PREFIX.in, nextFolio);

      tx.set(counterRef, { value: nextFolio, updatedAt: FieldValue.serverTimestamp() });

      tx.set(
        stockRef,
        {
          id: stockId,
          itemId: line.itemId,
          itemSku: line.itemSku,
          itemName: line.itemName,
          locationId,
          locationName,
          lotId,
          lotCode,
          expiresAt: effectiveExpiry,
          qty: roundToUnit(((stockSnap.data()?.['qty'] as number | undefined) ?? 0) + qty, item.baseUnit),
          reserved: (stockSnap.data()?.['reserved'] as number | undefined) ?? 0,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      if (lotRef && lotCode) {
        tx.set(
          lotRef,
          {
            id: lotId,
            itemId: line.itemId,
            itemSku: line.itemSku,
            code: lotCode,
            expiresAt: effectiveExpiry,
            qty: roundToUnit(((lotSnap?.data()?.['qty'] as number | undefined) ?? 0) + qty, item.baseUnit),
            notes: '',
            createdAt: lotSnap?.exists
              ? lotSnap.data()?.['createdAt']
              : FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      tx.update(itemRef, {
        totalStock: nextQty,
        cost: applied.cost,
        lastCost: unitCost,
        stockValue: round2(nextQty * applied.cost),
        lowStock: minStock > 0 && nextQty <= minStock,
        // Lo recibido deja de estar pendiente.
        onOrder: FieldValue.increment(-qty),
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.update(lineRef, { receivedQty: FieldValue.increment(qty) });

      tx.set(movementRef, {
        id: movementRef.id,
        folio: movementFolio,
        type: 'in',
        sign: 1,
        itemId: line.itemId,
        itemSku: line.itemSku,
        itemName: line.itemName,
        baseUnit: item.baseUnit,
        locationId,
        locationName,
        toLocationId: null,
        toLocationName: null,
        lotId,
        lotCode,
        expiresAt: effectiveExpiry,
        qty,
        packCode: null,
        packQty: null,
        unitCost,
        totalCost: round2(unitCost * qty),
        balanceQty: nextQty,
        balanceCost: applied.cost,
        reasonId: null,
        reasonLabel: 'Compra a proveedor',
        reference: input.reference || folio,
        note: rate > 0 ? `Incluye ${(rate * 100).toFixed(2)}% de costos indirectos` : '',
        userId: caller.uid,
        userEmail: caller.email,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    received += 1;
  }

  // Estado resultante: recibida del todo o solo en parte.
  const linesAfter = await db.collection(paths.purchaseLines(tenantId, poId)).get();
  const complete = linesAfter.docs.filter((doc) => {
    const data = doc.data() as LineDoc;
    return (data.receivedQty ?? 0) >= data.orderedQty - 0.0001;
  }).length;
  const nextStatus: PurchaseStatus = complete === linesAfter.size ? 'received' : 'partial';

  await poRef.update({
    status: nextStatus,
    receivedLines: complete,
    updatedAt: FieldValue.serverTimestamp(),
    ...(nextStatus === 'received' ? { closedAt: FieldValue.serverTimestamp() } : {}),
  });

  logger.info('purchase.received', { tenantId, poId, lines: received, status: nextStatus });
  return { received, extraCostRate: rate, status: nextStatus };
});

export const cancelPurchaseOrder = onCall(async (request) => {
  const input = parseInput(cancelPurchaseOrderSchema, request.data);
  const { tenantId, poId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  const poRef = db.doc(paths.purchaseOrder(tenantId, poId));
  const linesSnap = await db.collection(paths.purchaseLines(tenantId, poId)).get();

  await db.runTransaction(async (tx) => {
    const po = await tx.get(poRef);
    if (!po.exists) throw new HttpsError('not-found', 'La orden no existe.');
    const status = po.get('status') as PurchaseStatus;
    if (status === 'received' || status === 'cancelled') {
      throw new HttpsError('failed-precondition', 'Esta orden ya está cerrada.');
    }

    // Lo que ya se recibió se queda: solo deja de esperarse el resto.
    if (status === 'sent' || status === 'partial') {
      for (const line of linesSnap.docs) {
        const data = line.data() as LineDoc;
        const pending = data.orderedQty - (data.receivedQty ?? 0);
        if (pending > 0) {
          tx.update(db.doc(paths.item(tenantId, data.itemId)), {
            onOrder: FieldValue.increment(-pending),
          });
        }
      }
    }

    tx.update(poRef, {
      status: 'cancelled',
      closedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  logger.info('purchase.cancelled', { tenantId, poId, by: caller.uid });
  return { ok: true };
});
