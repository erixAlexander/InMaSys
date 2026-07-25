/**
 * Carga masiva de articulos desde CSV.
 *
 * Es la funcion que decide si un cliente adopta el producto o no: todos vienen
 * de una hoja de calculo, y si migrar cuesta una tarde de captura manual, no
 * migran.
 *
 * El cliente parsea y valida el archivo, y manda lotes de como mucho 200 filas.
 * Cada fila se procesa de forma independiente: una mala no tumba el resto, se
 * devuelve en la lista de errores con su numero de linea.
 */

import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { db, FieldValue } from '../lib/firebase';
import { parseInput, requireTenantRole } from '../lib/guards';
import { paths } from '../shared/paths';
import { importItemsSchema, type ImportItemsResult } from '../shared/callables';
import {
  buildSearchTokens,
  buildStockId,
  findUnit,
  formatFolio,
  round2,
  roundToUnit,
} from '../shared/inventory';

export const importItems = onCall<unknown, Promise<ImportItemsResult>>(async (request) => {
  const input = parseInput(importItemsSchema, request.data);
  const { tenantId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  // Se cargan una sola vez los catalogos que las filas referencian por nombre.
  const [categoriesSnap, locationsSnap, tenantSnap] = await Promise.all([
    db.collection(paths.categories(tenantId)).get(),
    db.collection(paths.locations(tenantId)).get(),
    db.doc(paths.tenant(tenantId)).get(),
  ]);

  if (!tenantSnap.exists) throw new HttpsError('not-found', 'La cuenta no existe.');

  const categoryByName = new Map<string, { id: string; name: string }>();
  for (const doc of categoriesSnap.docs) {
    const name = (doc.get('name') as string) ?? '';
    if (name) categoryByName.set(name.trim().toLowerCase(), { id: doc.id, name });
  }

  const locationByCode = new Map<string, { id: string; name: string }>();
  let defaultLocation: { id: string; name: string } | null = null;
  for (const doc of locationsSnap.docs) {
    const code = ((doc.get('code') as string) ?? '').trim().toUpperCase();
    const entry = { id: doc.id, name: (doc.get('name') as string) ?? '' };
    if (code) locationByCode.set(code, entry);
    if (doc.get('isDefault') === true) defaultLocation = entry;
  }

  const existing = await db.collection(paths.items(tenantId)).select('sku').get();
  const itemIdBySku = new Map<string, string>();
  for (const doc of existing.docs) {
    const sku = ((doc.get('sku') as string) ?? '').toUpperCase();
    if (sku) itemIdBySku.set(sku, doc.id);
  }

  const cap = (tenantSnap.get('limits.items') as number | undefined) ?? 0;
  let used = (tenantSnap.get('counters.items') as number | undefined) ?? 0;

  const result: ImportItemsResult = { created: 0, updated: 0, errors: [] };

  // Secuencial y no en paralelo: cada fila puede crear categorias o mover
  // existencias, y el orden importa para que el kardex quede legible.
  for (const [index, row] of input.rows.entries()) {
    const line = index + 1;
    const sku = row.sku.trim().toUpperCase();

    try {
      if (!findUnit(row.baseUnit)) {
        throw new Error(`La unidad "${row.baseUnit}" no existe`);
      }

      // Categoria por nombre: si no existe, se crea sobre la marcha.
      let category: { id: string; name: string } | null = null;
      if (row.categoryName) {
        const key = row.categoryName.trim().toLowerCase();
        const found = categoryByName.get(key);
        if (found) {
          category = found;
        } else {
          const ref = db.collection(paths.categories(tenantId)).doc();
          await ref.set({
            id: ref.id,
            name: row.categoryName.trim(),
            parentId: null,
            color: null,
            itemCount: 0,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
          category = { id: ref.id, name: row.categoryName.trim() };
          categoryByName.set(key, category);
        }
      }

      const barcodes = row.barcode ? [row.barcode.trim()] : [];
      const existingId = itemIdBySku.get(sku);

      if (!existingId && cap > 0 && used >= cap) {
        throw new Error(`Se alcanzó el límite de ${cap} artículos del plan`);
      }

      const itemRef = existingId
        ? db.doc(paths.item(tenantId, existingId))
        : db.collection(paths.items(tenantId)).doc();

      const payload = {
        id: itemRef.id,
        sku,
        name: row.name.trim(),
        categoryId: category?.id ?? null,
        categoryName: category?.name ?? null,
        baseUnit: row.baseUnit,
        barcode: row.barcode || null,
        barcodes,
        price: round2(row.price),
        minStock: row.minStock,
        reorderPoint: row.reorderPoint,
        searchTokens: buildSearchTokens(row.name, sku, category?.name, ...barcodes),
        updatedAt: FieldValue.serverTimestamp(),
      };

      if (existingId) {
        await itemRef.update(payload);
        result.updated += 1;
      } else {
        await itemRef.set({
          ...payload,
          description: '',
          supplierId: null,
          packs: [],
          tracking: 'none',
          shelfLifeDays: null,
          cost: round2(row.cost),
          lastCost: round2(row.cost),
          trackStock: true,
          maxStock: null,
          totalStock: 0,
          totalReserved: 0,
          onOrder: 0,
          stockValue: 0,
          // Nace en cero: si tiene mínimo, está por debajo de él. La entrada de
          // saldo inicial que viene después lo recalcula.
          lowStock: row.minStock > 0,
          imagePath: null,
          active: true,
          notes: '',
          createdAt: FieldValue.serverTimestamp(),
          createdBy: caller.uid,
        });
        itemIdBySku.set(sku, itemRef.id);
        used += 1;
        result.created += 1;
      }

      // Existencia inicial: se carga como un movimiento de entrada real, no
      // escribiendo el stock a mano. Asi el kardex explica de donde salio cada
      // unidad desde el primer dia.
      if (row.initialQty > 0) {
        const location = row.locationCode
          ? locationByCode.get(row.locationCode.trim().toUpperCase())
          : defaultLocation;

        if (!location) {
          throw new Error(
            row.locationCode
              ? `No existe el almacén con código "${row.locationCode}"`
              : 'No hay un almacén por defecto para la existencia inicial',
          );
        }

        await postOpeningBalance({
          tenantId,
          itemId: itemRef.id,
          sku,
          name: row.name.trim(),
          baseUnit: row.baseUnit,
          location,
          qty: row.initialQty,
          unitCost: round2(row.cost),
          caller: { uid: caller.uid, email: caller.email },
        });
      }
    } catch (error) {
      result.errors.push({
        row: line,
        sku,
        message: error instanceof Error ? error.message : 'Error desconocido',
      });
    }
  }

  if (result.created > 0) {
    await db.doc(paths.tenant(tenantId)).update({
      'counters.items': FieldValue.increment(result.created),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  logger.info('items.imported', { tenantId, ...result, errors: result.errors.length });
  return result;
});

/**
 * Entrada por saldo inicial.
 *
 * Version reducida del motor de movimientos: la importacion solo crea articulos
 * nuevos sin trazabilidad y sin existencia previa, asi que no hay promedio que
 * recalcular ni lote que resolver.
 */
async function postOpeningBalance(params: {
  tenantId: string;
  itemId: string;
  sku: string;
  name: string;
  baseUnit: string;
  location: { id: string; name: string };
  qty: number;
  unitCost: number;
  caller: { uid: string; email: string };
}): Promise<void> {
  const { tenantId, itemId, location } = params;
  const qty = roundToUnit(params.qty, params.baseUnit);

  const counterRef = db.doc(paths.counter(tenantId, 'movement_in'));
  const stockRef = db.doc(paths.stockDoc(tenantId, buildStockId(itemId, location.id, null)));
  const itemRef = db.doc(paths.item(tenantId, itemId));
  const movementRef = db.collection(paths.movements(tenantId)).doc();

  await db.runTransaction(async (tx) => {
    const [counterSnap, stockSnap, itemSnap] = await Promise.all([
      tx.get(counterRef),
      tx.get(stockRef),
      tx.get(itemRef),
    ]);

    const previousQty = (stockSnap.data()?.['qty'] as number | undefined) ?? 0;
    const totalStock = (itemSnap.data()?.['totalStock'] as number | undefined) ?? 0;
    const cost = (itemSnap.data()?.['cost'] as number | undefined) ?? params.unitCost;
    const minStock = (itemSnap.data()?.['minStock'] as number | undefined) ?? 0;

    const nextTotal = roundToUnit(totalStock + qty, params.baseUnit);
    const nextFolio = ((counterSnap.data()?.['value'] as number | undefined) ?? 0) + 1;
    const folio = formatFolio('ENT', nextFolio);

    tx.set(counterRef, { value: nextFolio, updatedAt: FieldValue.serverTimestamp() });

    tx.set(
      stockRef,
      {
        id: stockRef.id,
        itemId,
        itemSku: params.sku,
        itemName: params.name,
        locationId: location.id,
        locationName: location.name,
        lotId: null,
        lotCode: null,
        expiresAt: null,
        qty: roundToUnit(previousQty + qty, params.baseUnit),
        reserved: 0,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    tx.update(itemRef, {
      totalStock: nextTotal,
      stockValue: round2(nextTotal * cost),
      lowStock: minStock > 0 && nextTotal <= minStock,
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.set(movementRef, {
      id: movementRef.id,
      folio,
      type: 'in',
      sign: 1,
      itemId,
      itemSku: params.sku,
      itemName: params.name,
      baseUnit: params.baseUnit,
      locationId: location.id,
      locationName: location.name,
      toLocationId: null,
      toLocationName: null,
      lotId: null,
      lotCode: null,
      expiresAt: null,
      qty,
      packCode: null,
      packQty: null,
      unitCost: params.unitCost,
      totalCost: round2(params.unitCost * qty),
      balanceQty: nextTotal,
      balanceCost: cost,
      reasonId: null,
      reasonLabel: 'Saldo inicial (importación)',
      reference: 'IMPORTACION',
      note: '',
      userId: params.caller.uid,
      userEmail: params.caller.email,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
}
