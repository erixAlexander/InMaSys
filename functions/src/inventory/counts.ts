/**
 * Conteos fisicos.
 *
 * Un conteo es una hoja de trabajo, no un movimiento. Al abrirlo se toma una
 * foto de las existencias del almacen; capturar cantidades no mueve nada. Solo
 * al aplicarlo se generan los ajustes, uno por linea con diferencia, cada uno
 * con su folio y su linea de kardex.
 *
 * La aplicacion va por lotes: un conteo de quinientas lineas son quinientas
 * transacciones con su propio folio, y eso no cabe en una sola invocacion.
 */

import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { db, FieldValue, Timestamp } from '../lib/firebase';
import { parseInput, requireTenantRole } from '../lib/guards';
import { paths } from '../shared/paths';
import {
  applyCountSchema,
  cancelCountSchema,
  openCountSchema,
  type ApplyCountResult,
  type OpenCountResult,
} from '../shared/callables';
import {
  COUNT_FOLIO_PREFIX,
  formatFolio,
  MOVEMENT_FOLIO_PREFIX,
  round2,
  roundToUnit,
  type Item,
  type StockCountLine,
  type StockLevel,
} from '../shared/inventory';

type StockDoc = StockLevel<Timestamp>;
type LineDoc = StockCountLine<Timestamp>;
type ItemDoc = Item<Timestamp>;

/** Firestore admite 500 escrituras por lote. Se deja margen para la cabecera. */
const BATCH_LIMIT = 450;

export const openCount = onCall<unknown, Promise<OpenCountResult>>(async (request) => {
  const input = parseInput(openCountSchema, request.data);
  const { tenantId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  const locationSnap = await db.doc(paths.location(tenantId, input.locationId)).get();
  if (!locationSnap.exists) throw new HttpsError('not-found', 'El almacén no existe.');
  const locationName = (locationSnap.get('name') as string) ?? '';

  // Un almacén con un conteo abierto no admite otro: dos hojas de trabajo sobre
  // el mismo stock se pisarían al aplicarse.
  const openHere = await db
    .collection(paths.counts(tenantId))
    .where('locationId', '==', input.locationId)
    .where('status', '==', 'open')
    .limit(1)
    .get();
  if (!openHere.empty) {
    throw new HttpsError(
      'failed-precondition',
      `Ya hay un conteo abierto en ${locationName}. Aplícalo o cancélalo antes de abrir otro.`,
    );
  }

  let categoryName: string | null = null;
  if (input.categoryId) {
    const category = await db.doc(paths.category(tenantId, input.categoryId)).get();
    categoryName = category.exists ? ((category.get('name') as string) ?? null) : null;
  }

  // Foto de las existencias del almacén.
  const stockSnap = await db
    .collection(paths.stock(tenantId))
    .where('locationId', '==', input.locationId)
    .get();

  let rows = stockSnap.docs.map((doc) => ({ ...(doc.data() as StockDoc), id: doc.id }));

  // Se leen los artículos implicados por dos motivos: la unidad base, que la
  // línea necesita para mostrarse, y la categoría, que la existencia no guarda.
  // Denormalizar la categoría en el stock obligaría a reescribir todas sus
  // líneas cada vez que un artículo cambia de familia.
  const itemIds = [...new Set(rows.map((row) => row.itemId))];
  const itemsById = new Map<string, { baseUnit: string; categoryId: string | null }>();
  for (let i = 0; i < itemIds.length; i += 30) {
    const chunk = itemIds.slice(i, i + 30);
    if (chunk.length === 0) continue;
    const items = await db.collection(paths.items(tenantId)).where('__name__', 'in', chunk).get();
    for (const item of items.docs) {
      itemsById.set(item.id, {
        baseUnit: (item.get('baseUnit') as string) ?? 'pza',
        categoryId: (item.get('categoryId') as string | null) ?? null,
      });
    }
  }

  if (input.categoryId) {
    rows = rows.filter((row) => itemsById.get(row.itemId)?.categoryId === input.categoryId);
  }

  if (rows.length > BATCH_LIMIT) {
    throw new HttpsError(
      'resource-exhausted',
      `Este almacén tiene ${rows.length} líneas de existencia. Filtra por categoría para contar por partes.`,
    );
  }

  const countRef = db.collection(paths.counts(tenantId)).doc();
  const counterRef = db.doc(paths.counter(tenantId, 'count'));

  const folio = await db.runTransaction(async (tx) => {
    const counterSnap = await tx.get(counterRef);
    const next = ((counterSnap.data()?.['value'] as number | undefined) ?? 0) + 1;
    const generated = formatFolio(COUNT_FOLIO_PREFIX, next);

    tx.set(counterRef, { value: next, updatedAt: FieldValue.serverTimestamp() });
    tx.set(countRef, {
      id: countRef.id,
      folio: generated,
      locationId: input.locationId,
      locationName,
      categoryId: input.categoryId ?? null,
      categoryName,
      status: 'open',
      lineCount: rows.length,
      appliedLines: 0,
      adjustments: 0,
      notes: input.notes,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: caller.uid,
      createdByEmail: caller.email,
      appliedAt: null,
      appliedBy: null,
    });

    for (const row of rows) {
      tx.set(db.doc(paths.countLine(tenantId, countRef.id, row.id)), {
        id: row.id,
        itemId: row.itemId,
        itemSku: row.itemSku,
        itemName: row.itemName,
        baseUnit: itemsById.get(row.itemId)?.baseUnit ?? 'pza',
        lotId: row.lotId,
        lotCode: row.lotCode,
        expiresAt: row.expiresAt,
        expectedQty: row.qty,
        countedQty: null,
        countedAt: null,
        countedBy: null,
        applied: false,
      });
    }

    return generated;
  });

  logger.info('count.opened', { tenantId, countId: countRef.id, folio, lines: rows.length });
  return { countId: countRef.id, folio, lineCount: rows.length };
});

export const applyCount = onCall<unknown, Promise<ApplyCountResult>>(async (request) => {
  const input = parseInput(applyCountSchema, request.data);
  const { tenantId, countId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  const countRef = db.doc(paths.count(tenantId, countId));
  const countSnap = await countRef.get();
  if (!countSnap.exists) throw new HttpsError('not-found', 'El conteo no existe.');
  if (countSnap.get('status') !== 'open') {
    throw new HttpsError('failed-precondition', 'Este conteo ya no está en captura.');
  }

  const locationId = countSnap.get('locationId') as string;
  const locationName = (countSnap.get('locationName') as string) ?? '';
  const folio = countSnap.get('folio') as string;

  let reasonLabel: string | null = 'Conteo físico';
  if (input.reasonId) {
    const reason = await db.doc(`${paths.reasons(tenantId)}/${input.reasonId}`).get();
    if (reason.exists) reasonLabel = (reason.get('label') as string) ?? reasonLabel;
  }

  // Solo las líneas contadas y todavía sin aplicar. Una línea que nadie contó
  // no se toca: "no la conté" no es lo mismo que "hay cero".
  const pending = await db
    .collection(paths.countLines(tenantId, countId))
    .where('applied', '==', false)
    .limit(input.limit * 3)
    .get();

  const toProcess = pending.docs
    .map((doc) => ({ ref: doc.ref, data: doc.data() as LineDoc }))
    .filter((line) => line.data.countedQty !== null && line.data.countedQty !== undefined)
    .slice(0, input.limit);

  let adjustments = 0;
  let drifted = 0;

  for (const line of toProcess) {
    const counted = line.data.countedQty as number;
    const itemRef = db.doc(paths.item(tenantId, line.data.itemId));
    const stockRef = db.doc(paths.stockDoc(tenantId, line.data.id));
    const counterRef = db.doc(paths.counter(tenantId, 'movement_adjust'));
    const movementRef = db.collection(paths.movements(tenantId)).doc();

    const result = await db.runTransaction(async (tx) => {
      const [itemSnap, stockSnap, counterSnap] = await Promise.all([
        tx.get(itemRef),
        tx.get(stockRef),
        tx.get(counterRef),
      ]);

      if (!itemSnap.exists) {
        tx.update(line.ref, { applied: true });
        return { adjusted: false, drift: false };
      }

      const item = itemSnap.data() as ItemDoc;
      const currentQty = (stockSnap.data()?.['qty'] as number | undefined) ?? 0;

      // La diferencia se calcula contra la existencia ACTUAL, no contra la foto
      // inicial: el conteo físico es la verdad en el momento de contar, y si
      // hubo movimientos entre medias hay que llegar igualmente a lo contado.
      const delta = roundToUnit(counted - currentQty, item.baseUnit);
      const drift = currentQty !== line.data.expectedQty;

      if (delta === 0) {
        tx.update(line.ref, { applied: true });
        return { adjusted: false, drift };
      }

      const sign = delta > 0 ? 1 : -1;
      const qty = Math.abs(delta);
      const cost = round2(item.cost ?? 0);
      const nextTotal = roundToUnit((item.totalStock ?? 0) + delta, item.baseUnit);
      const minStock = item.minStock ?? 0;

      const nextFolio = ((counterSnap.data()?.['value'] as number | undefined) ?? 0) + 1;
      const movementFolio = formatFolio(MOVEMENT_FOLIO_PREFIX.adjust, nextFolio);

      tx.set(counterRef, { value: nextFolio, updatedAt: FieldValue.serverTimestamp() });

      tx.set(
        stockRef,
        {
          id: line.data.id,
          itemId: line.data.itemId,
          itemSku: line.data.itemSku,
          itemName: line.data.itemName,
          locationId,
          locationName,
          lotId: line.data.lotId,
          lotCode: line.data.lotCode,
          expiresAt: line.data.expiresAt,
          qty: roundToUnit(counted, item.baseUnit),
          reserved: (stockSnap.data()?.['reserved'] as number | undefined) ?? 0,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      if (line.data.lotId) {
        tx.set(
          db.doc(paths.lot(tenantId, line.data.lotId)),
          {
            qty: FieldValue.increment(delta),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      tx.update(itemRef, {
        totalStock: nextTotal,
        stockValue: round2(nextTotal * cost),
        lowStock: minStock > 0 && nextTotal <= minStock,
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.set(movementRef, {
        id: movementRef.id,
        folio: movementFolio,
        type: 'adjust',
        sign,
        itemId: line.data.itemId,
        itemSku: line.data.itemSku,
        itemName: line.data.itemName,
        baseUnit: item.baseUnit,
        locationId,
        locationName,
        toLocationId: null,
        toLocationName: null,
        lotId: line.data.lotId,
        lotCode: line.data.lotCode,
        expiresAt: line.data.expiresAt,
        qty,
        packCode: null,
        packQty: null,
        unitCost: cost,
        totalCost: round2(cost * qty),
        balanceQty: nextTotal,
        balanceCost: cost,
        reasonId: input.reasonId ?? null,
        reasonLabel,
        reference: folio,
        note: `Conteo físico ${folio}`,
        userId: caller.uid,
        userEmail: caller.email,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.update(line.ref, { applied: true });
      return { adjusted: true, drift };
    });

    if (result.adjusted) adjustments += 1;
    if (result.drift) drifted += 1;
  }

  // Quedan pendientes solo las líneas contadas que aún no se procesaron.
  const stillPending = await db
    .collection(paths.countLines(tenantId, countId))
    .where('applied', '==', false)
    .get();
  const remaining = stillPending.docs.filter((doc) => {
    const counted = doc.get('countedQty') as number | null;
    return counted !== null && counted !== undefined;
  }).length;

  const done = remaining === 0;

  await countRef.update({
    appliedLines: FieldValue.increment(toProcess.length),
    adjustments: FieldValue.increment(adjustments),
    ...(done
      ? {
          status: 'applied',
          appliedAt: FieldValue.serverTimestamp(),
          appliedBy: caller.uid,
        }
      : {}),
  });

  logger.info('count.applied', { tenantId, countId, adjustments, remaining, done });
  return { processed: toProcess.length, adjustments, remaining, drifted, done };
});

export const cancelCount = onCall(async (request) => {
  const input = parseInput(cancelCountSchema, request.data);
  const { tenantId, countId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  const countRef = db.doc(paths.count(tenantId, countId));
  const snapshot = await countRef.get();
  if (!snapshot.exists) throw new HttpsError('not-found', 'El conteo no existe.');
  if (snapshot.get('status') !== 'open') {
    throw new HttpsError('failed-precondition', 'Solo se puede cancelar un conteo en captura.');
  }

  await countRef.update({
    status: 'cancelled',
    appliedAt: FieldValue.serverTimestamp(),
    appliedBy: caller.uid,
  });

  logger.info('count.cancelled', { tenantId, countId, by: caller.uid });
  return { ok: true };
});
