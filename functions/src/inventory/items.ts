/**
 * Alta y edicion de articulos.
 *
 * Pasa por function y no por escritura directa porque el documento tiene campos
 * derivados que ninguna pantalla deberia calcular por su cuenta: los tokens de
 * busqueda, la lista unificada de codigos de barras y el nombre de la categoria
 * denormalizado. Si cada formulario los generase, bastaria con que uno se
 * olvidase para que el articulo dejara de aparecer en las busquedas.
 *
 * Ademas se comprueba aqui que el SKU no se repita y que no se exceda el limite
 * de articulos del plan.
 */

import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { db, FieldValue, Timestamp } from '../lib/firebase';
import { parseInput, requireTenantRole } from '../lib/guards';
import { paths } from '../shared/paths';
import { upsertItemSchema, type UpsertItemInput, type UpsertItemResult } from '../shared/callables';
import { buildSearchTokens, round2, type Item, type ItemPack } from '../shared/inventory';

type ItemDoc = Item<Timestamp>;

/** Todos los codigos del articulo en una lista, para buscar por escaneo. */
function collectBarcodes(barcode: string | null, packs: ItemPack[]): string[] {
  const codes = new Set<string>();
  if (barcode) codes.add(barcode.trim());
  for (const pack of packs) {
    if (pack.barcode) codes.add(pack.barcode.trim());
  }
  return Array.from(codes).filter(Boolean).slice(0, 16);
}

/** El SKU identifica al articulo dentro de la cuenta: no puede repetirse. */
async function assertSkuIsFree(
  tenantId: string,
  sku: string,
  currentItemId: string | null | undefined,
): Promise<void> {
  const existing = await db
    .collection(paths.items(tenantId))
    .where('sku', '==', sku)
    .limit(2)
    .get();

  const clash = existing.docs.find((doc) => doc.id !== currentItemId);
  if (clash) {
    throw new HttpsError('already-exists', `Ya existe un artículo con el SKU "${sku}".`);
  }
}

async function resolveCategoryName(
  tenantId: string,
  categoryId: string | null,
): Promise<string | null> {
  if (!categoryId) return null;
  const snapshot = await db.doc(paths.category(tenantId, categoryId)).get();
  return snapshot.exists ? ((snapshot.get('name') as string) ?? null) : null;
}

export const upsertItem = onCall<unknown, Promise<UpsertItemResult>>(async (request) => {
  const input: UpsertItemInput = parseInput(upsertItemSchema, request.data);
  const { tenantId } = input;
  const caller = requireTenantRole(request, tenantId, 'manager');

  const sku = input.sku.toUpperCase();
  await assertSkuIsFree(tenantId, sku, input.itemId);

  const categoryName = await resolveCategoryName(tenantId, input.categoryId);
  const barcodes = collectBarcodes(input.barcode, input.packs);

  const searchTokens = buildSearchTokens(input.name, sku, categoryName, ...barcodes);

  const shared = {
    sku,
    name: input.name,
    description: input.description,
    categoryId: input.categoryId,
    categoryName,
    supplierId: input.supplierId,
    baseUnit: input.baseUnit,
    packs: input.packs,
    barcode: input.barcode || null,
    barcodes,
    tracking: input.tracking,
    shelfLifeDays: input.shelfLifeDays,
    price: round2(input.price),
    trackStock: input.trackStock,
    minStock: input.minStock,
    reorderPoint: input.reorderPoint,
    maxStock: input.maxStock,
    imagePath: input.imagePath,
    active: input.active,
    notes: input.notes,
    searchTokens,
    updatedAt: FieldValue.serverTimestamp(),
  };

  // ------------------------------------------------------------ edicion
  if (input.itemId) {
    const ref = db.doc(paths.item(tenantId, input.itemId));
    const snapshot = await ref.get();
    if (!snapshot.exists) throw new HttpsError('not-found', 'El artículo no existe.');

    const current = snapshot.data() as ItemDoc;

    // El costo lo gobierna el motor de movimientos. Cambiarlo desde el
    // formulario descuadraria la valorizacion contra el kardex.
    tryAssertTrackingChange(current, input.tracking);

    const minStock = input.minStock;
    await ref.update({
      ...shared,
      lowStock: minStock > 0 && (current.totalStock ?? 0) <= minStock,
      stockValue: round2((current.totalStock ?? 0) * (current.cost ?? 0)),
    });

    logger.info('item.updated', { tenantId, itemId: input.itemId, by: caller.uid });
    return { itemId: input.itemId, created: false };
  }

  // ------------------------------------------------------------ alta
  const tenantRef = db.doc(paths.tenant(tenantId));
  const itemRef = db.collection(paths.items(tenantId)).doc();

  await db.runTransaction(async (tx) => {
    const tenantSnap = await tx.get(tenantRef);
    if (!tenantSnap.exists) throw new HttpsError('not-found', 'La cuenta no existe.');

    const used = (tenantSnap.get('counters.items') as number | undefined) ?? 0;
    const cap = (tenantSnap.get('limits.items') as number | undefined) ?? 0;
    if (cap > 0 && used >= cap) {
      throw new HttpsError(
        'resource-exhausted',
        `El plan actual permite ${cap} artículos. Amplía el plan para agregar más.`,
      );
    }

    tx.set(itemRef, {
      ...shared,
      id: itemRef.id,
      // El stock nace en cero SIEMPRE. La existencia inicial se carga con un
      // movimiento de entrada, para que exista su linea en el kardex.
      cost: round2(input.initialCost),
      lastCost: round2(input.initialCost),
      totalStock: 0,
      totalReserved: 0,
      onOrder: 0,
      stockValue: 0,
      // Un artículo nuevo con mínimo definido nace por debajo de él: tiene cero.
      // Marcarlo como false lo dejaría fuera del reporte de reposición justo en
      // el caso más extremo, hasta que alguien le registrara un movimiento.
      lowStock: input.trackStock && input.minStock > 0,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: caller.uid,
    });

    tx.update(tenantRef, {
      'counters.items': FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  logger.info('item.created', { tenantId, itemId: itemRef.id, sku, by: caller.uid });
  return { itemId: itemRef.id, created: true };
});

/**
 * Cambiar el modo de trazabilidad con existencias vivas dejaria stock sin lote
 * imposible de casar con el nuevo modelo. Se permite solo con el articulo en
 * cero.
 */
function tryAssertTrackingChange(current: ItemDoc, nextTracking: string): void {
  if (current.tracking === nextTracking) return;
  if ((current.totalStock ?? 0) !== 0) {
    throw new HttpsError(
      'failed-precondition',
      'Para cambiar la trazabilidad, la existencia del artículo debe estar en cero.',
    );
  }
}
