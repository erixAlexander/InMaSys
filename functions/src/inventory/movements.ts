/**
 * Motor de movimientos de inventario.
 *
 * Es el UNICO camino por el que cambia una existencia. Las reglas de Firestore
 * prohiben escribir `stock`, `lots` y `movements` desde el cliente, asi que no
 * hay forma de mover inventario sin pasar por aqui, ni manipulando la app.
 *
 * Todo ocurre dentro de una transaccion: folio, costo promedio, existencia por
 * ubicacion, lote, totales del articulo y linea de kardex. O se escribe todo, o
 * no se escribe nada. Un kardex que no cuadra con el stock es peor que un error
 * visible.
 */

import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { db, FieldValue, Timestamp } from '../lib/firebase';
import { parseInput, requireTenantRole } from '../lib/guards';
import { paths } from '../shared/paths';
import { postMovementSchema, type PostMovementResult } from '../shared/callables';
import {
  applyAverageCost,
  buildLotId,
  buildStockId,
  formatFolio,
  MOVEMENT_FOLIO_PREFIX,
  normalizeLotCode,
  round2,
  roundToUnit,
  type Item,
  type ItemPack,
  type Location,
  type MovementType,
  type StockLevel,
} from '../shared/inventory';

type ItemDoc = Item<Timestamp>;
type LocationDoc = Location<Timestamp>;
type StockDoc = StockLevel<Timestamp>;

/** Cuanto suma o resta cada tipo al total del articulo. */
function signFor(type: MovementType, direction: 'increase' | 'decrease'): 1 | -1 | 0 {
  if (type === 'in') return 1;
  if (type === 'out') return -1;
  if (type === 'transfer') return 0;
  return direction === 'increase' ? 1 : -1;
}

/** Convierte la cantidad capturada a unidad base segun la presentacion usada. */
function toBaseQty(item: ItemDoc, qty: number, packCode: string | null): number {
  if (!packCode) return qty;
  const pack = (item.packs ?? []).find((p: ItemPack) => p.code === packCode);
  if (!pack) {
    throw new HttpsError('invalid-argument', `El artículo no tiene la presentación "${packCode}".`);
  }
  return qty * pack.factor;
}

export const postMovement = onCall<unknown, Promise<PostMovementResult>>(async (request) => {
  const input = parseInput(postMovementSchema, request.data);
  const { tenantId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  const itemRef = db.doc(paths.item(tenantId, input.itemId));
  const fromRef = db.doc(paths.location(tenantId, input.locationId));
  const toRef = input.toLocationId ? db.doc(paths.location(tenantId, input.toLocationId)) : null;
  const counterRef = db.doc(paths.counter(tenantId, `movement_${input.type}`));
  const movementRef = db.collection(paths.movements(tenantId)).doc();

  // La etiqueta del motivo se guarda junto al movimiento, no solo su id: el
  // kardex tiene que poder leerse dentro de cinco años aunque alguien renombre
  // o borre el catálogo de motivos.
  let reasonLabel: string | null = null;
  if (input.reasonId) {
    const reason = await db.doc(`${paths.reasons(tenantId)}/${input.reasonId}`).get();
    reasonLabel = reason.exists ? ((reason.get('label') as string) ?? null) : null;
  }

  const result = await db.runTransaction(async (tx) => {
    // ---------------------------------------------------------- lecturas
    const [itemSnap, fromSnap, toSnap, counterSnap] = await Promise.all([
      tx.get(itemRef),
      tx.get(fromRef),
      toRef ? tx.get(toRef) : Promise.resolve(null),
      tx.get(counterRef),
    ]);

    if (!itemSnap.exists) throw new HttpsError('not-found', 'El artículo no existe.');
    if (!fromSnap.exists) throw new HttpsError('not-found', 'El almacén no existe.');
    if (toRef && !toSnap?.exists) throw new HttpsError('not-found', 'El almacén destino no existe.');

    const item = itemSnap.data() as ItemDoc;
    const from = fromSnap.data() as LocationDoc;
    const to = toSnap ? (toSnap.data() as LocationDoc) : null;

    if (!item.trackStock) {
      throw new HttpsError(
        'failed-precondition',
        'Este artículo no lleva control de existencias.',
      );
    }
    if (!item.active) {
      throw new HttpsError('failed-precondition', 'El artículo está inactivo.');
    }

    // ---------------------------------------------------------- lote
    // Con trazabilidad por lote, el lote es parte de la identidad de la
    // existencia: sin el no se sabe que se esta moviendo.
    let lotCode: string | null = null;
    let lotId: string | null = null;
    let expiresAt: Timestamp | null = null;

    if (item.tracking === 'lot') {
      if (!input.lotCode) {
        throw new HttpsError('invalid-argument', 'Este artículo exige indicar el lote.');
      }
      lotCode = normalizeLotCode(input.lotCode);
      lotId = buildLotId(input.itemId, lotCode);
      if (input.expiresAt) {
        const parsed = new Date(input.expiresAt);
        if (Number.isNaN(parsed.getTime())) {
          throw new HttpsError('invalid-argument', 'La fecha de caducidad no es válida.');
        }
        expiresAt = Timestamp.fromDate(parsed);
      }
    }

    // ---------------------------------------------------------- cantidades
    const baseQty = roundToUnit(toBaseQty(item, input.qty, input.packCode), item.baseUnit);
    if (baseQty <= 0) {
      throw new HttpsError('invalid-argument', 'La cantidad debe ser mayor que cero.');
    }

    const sign = signFor(input.type, input.direction);
    const isTransfer = input.type === 'transfer';

    const fromStockId = buildStockId(input.itemId, input.locationId, lotCode);
    const fromStockRef = db.doc(paths.stockDoc(tenantId, fromStockId));
    const toStockRef =
      isTransfer && input.toLocationId
        ? db.doc(paths.stockDoc(tenantId, buildStockId(input.itemId, input.toLocationId, lotCode)))
        : null;
    const lotRef = lotId ? db.doc(paths.lot(tenantId, lotId)) : null;

    const [fromStockSnap, toStockSnap, lotSnap] = await Promise.all([
      tx.get(fromStockRef),
      toStockRef ? tx.get(toStockRef) : Promise.resolve(null),
      lotRef ? tx.get(lotRef) : Promise.resolve(null),
    ]);

    const fromQty = (fromStockSnap.data() as StockDoc | undefined)?.qty ?? 0;
    const toQty = (toStockSnap?.data() as StockDoc | undefined)?.qty ?? 0;

    // No se permite dejar una ubicacion en negativo: un stock negativo es
    // siempre un error de captura disfrazado de dato.
    const removesFromOrigin = sign === -1 || isTransfer;
    if (removesFromOrigin && fromQty - baseQty < 0) {
      const detail = lotCode ? ` del lote ${lotCode}` : '';
      throw new HttpsError(
        'failed-precondition',
        `No hay existencia suficiente en ${from.name}${detail}. ` +
          `Disponible: ${fromQty}, solicitado: ${baseQty}.`,
      );
    }

    // ---------------------------------------------------------- costeo
    const currentQty = item.totalStock ?? 0;
    const currentCost = item.cost ?? 0;

    let unitCost: number;
    let nextCost = currentCost;
    let nextQty = currentQty;

    if (sign === 1) {
      // Una entrada trae su propio costo y recalcula el promedio.
      unitCost = round2(input.unitCost ?? currentCost);
      const applied = applyAverageCost(currentQty, currentCost, baseQty, unitCost);
      nextQty = applied.qty;
      nextCost = applied.cost;
    } else if (sign === -1) {
      // Una salida se valora al promedio vigente y no lo altera.
      unitCost = round2(currentCost);
      nextQty = currentQty - baseQty;
    } else {
      // Un traspaso no cambia ni la cantidad total ni el costo.
      unitCost = round2(currentCost);
    }

    nextQty = roundToUnit(nextQty, item.baseUnit);

    // ---------------------------------------------------------- folio
    const nextFolio = ((counterSnap.data()?.['value'] as number | undefined) ?? 0) + 1;
    const folio = formatFolio(MOVEMENT_FOLIO_PREFIX[input.type], nextFolio);

    // ---------------------------------------------------------- escrituras
    tx.set(counterRef, { value: nextFolio, updatedAt: FieldValue.serverTimestamp() });

    /**
     * Caducidad efectiva de la linea de existencia.
     *
     * Solo las entradas capturan fecha. En una salida, un ajuste o un traspaso
     * llega vacia, y escribir ese vacio sobre la existencia borraria la
     * caducidad del lote: el articulo desaparece del reporte de vencimientos
     * sin que nadie se entere. Por eso se conserva la que ya existe.
     */
    const effectiveExpiry =
      expiresAt ??
      ((lotSnap?.data()?.['expiresAt'] as Timestamp | undefined) ??
        (fromStockSnap.data() as StockDoc | undefined)?.expiresAt ??
        null);

    const stockBase = {
      itemId: input.itemId,
      itemSku: item.sku,
      itemName: item.name,
      lotId,
      lotCode,
      expiresAt: effectiveExpiry,
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (isTransfer) {
      tx.set(
        fromStockRef,
        {
          ...stockBase,
          id: fromStockId,
          locationId: input.locationId,
          locationName: from.name,
          qty: roundToUnit(fromQty - baseQty, item.baseUnit),
          reserved: (fromStockSnap.data() as StockDoc | undefined)?.reserved ?? 0,
        },
        { merge: true },
      );
      if (toStockRef && to && input.toLocationId) {
        tx.set(
          toStockRef,
          {
            ...stockBase,
            id: toStockRef.id,
            locationId: input.toLocationId,
            locationName: to.name,
            qty: roundToUnit(toQty + baseQty, item.baseUnit),
            reserved: (toStockSnap?.data() as StockDoc | undefined)?.reserved ?? 0,
          },
          { merge: true },
        );
      }
    } else {
      tx.set(
        fromStockRef,
        {
          ...stockBase,
          id: fromStockId,
          locationId: input.locationId,
          locationName: from.name,
          qty: roundToUnit(fromQty + sign * baseQty, item.baseUnit),
          reserved: (fromStockSnap.data() as StockDoc | undefined)?.reserved ?? 0,
        },
        { merge: true },
      );
    }

    if (lotRef && lotCode) {
      const lotQty = (lotSnap?.data()?.['qty'] as number | undefined) ?? 0;
      tx.set(
        lotRef,
        {
          id: lotId,
          itemId: input.itemId,
          itemSku: item.sku,
          code: lotCode,
          expiresAt: expiresAt ?? (lotSnap?.data()?.['expiresAt'] ?? null),
          qty: roundToUnit(lotQty + sign * baseQty, item.baseUnit),
          notes: '',
          createdAt: lotSnap?.exists ? lotSnap.data()?.['createdAt'] : FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    const minStock = item.minStock ?? 0;
    tx.update(itemRef, {
      totalStock: nextQty,
      cost: nextCost,
      lastCost: sign === 1 ? unitCost : (item.lastCost ?? 0),
      stockValue: round2(nextQty * nextCost),
      lowStock: minStock > 0 && nextQty <= minStock,
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.set(movementRef, {
      id: movementRef.id,
      folio,
      type: input.type,
      sign,

      itemId: input.itemId,
      itemSku: item.sku,
      itemName: item.name,
      baseUnit: item.baseUnit,

      locationId: input.locationId,
      locationName: from.name,
      toLocationId: input.toLocationId,
      toLocationName: to?.name ?? null,

      lotId,
      lotCode,
      expiresAt: effectiveExpiry,

      qty: baseQty,
      packCode: input.packCode,
      packQty: input.packCode ? input.qty : null,

      unitCost,
      totalCost: round2(unitCost * baseQty),
      balanceQty: nextQty,
      balanceCost: nextCost,

      reasonId: input.reasonId,
      reasonLabel,
      reference: input.reference,
      note: input.note,

      userId: caller.uid,
      userEmail: caller.email,
      createdAt: FieldValue.serverTimestamp(),
    });

    return {
      movementId: movementRef.id,
      folio,
      balanceQty: nextQty,
      balanceCost: nextCost,
      locationQty: isTransfer
        ? roundToUnit(fromQty - baseQty, item.baseUnit)
        : roundToUnit(fromQty + sign * baseQty, item.baseUnit),
    };
  });

  logger.info('movement.posted', {
    tenantId,
    folio: result.folio,
    type: input.type,
    itemId: input.itemId,
    by: caller.uid,
  });

  return result;
});
