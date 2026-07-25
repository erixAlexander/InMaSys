#!/usr/bin/env node
/**
 * Comprueba que cada consulta de la aplicacion tenga su indice desplegado.
 *
 * Existe porque el emulador de Firestore NO exige indices compuestos: una
 * consulta que funciona en local puede fallar en produccion con
 * FAILED_PRECONDITION. Es una clase entera de errores que las pruebas
 * end-to-end contra emuladores no pueden detectar.
 *
 * Solo lee. No escribe nada. Firestore evalua el requisito de indice antes de
 * mirar los datos, asi que funciona igual con la base vacia.
 *
 * Uso:
 *   node scripts/audit-indexes.mjs
 */

import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? 'inmasys-1806d';
// Un tenant que no existe basta: el indice se evalua antes que los datos.
// Sin guiones bajos dobles: Firestore los reserva.
const T = 'auditoria-de-indices';

initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
const db = getFirestore();

const items = () => db.collection(`tenants/${T}/items`);
const stock = () => db.collection(`tenants/${T}/stock`);
const lots = () => db.collection(`tenants/${T}/lots`);
const movements = () => db.collection(`tenants/${T}/movements`);
const counts = () => db.collection(`tenants/${T}/counts`);
const purchaseOrders = () => db.collection(`tenants/${T}/purchaseOrders`);
const suppliers = () => db.collection(`tenants/${T}/suppliers`);

const now = Timestamp.now();

/** Cada entrada replica una consulta real de la aplicacion. */
const QUERIES = [
  ['catálogo: listado por nombre', () => items().orderBy('name').limit(1)],
  [
    'catálogo: búsqueda por prefijo',
    () => items().where('searchTokens', 'array-contains', 'tor').orderBy('name').limit(1),
  ],
  [
    'catálogo: filtro por categoría',
    () => items().where('categoryId', '==', 'x').orderBy('name').limit(1),
  ],
  [
    'catálogo: búsqueda + categoría',
    () =>
      items()
        .where('searchTokens', 'array-contains', 'tor')
        .where('categoryId', '==', 'x')
        .orderBy('name')
        .limit(1),
  ],
  ['selector: artículos activos', () => items().where('active', '==', true).orderBy('name').limit(1)],
  [
    'selector: activos + búsqueda (escaneo y captura)',
    () =>
      items()
        .where('active', '==', true)
        .where('searchTokens', 'array-contains', 'tor')
        .orderBy('name')
        .limit(1),
  ],
  [
    'bajo mínimo',
    () =>
      items().where('active', '==', true).where('lowStock', '==', true).orderBy('name').limit(1),
  ],
  [
    'escaneo por código de barras',
    () => items().where('barcodes', 'array-contains', '750').orderBy('name').limit(1),
  ],
  [
    'existencias de un artículo',
    () => stock().where('itemId', '==', 'x').orderBy('locationId').limit(1),
  ],
  [
    'existencias de un almacén',
    () => stock().where('locationId', '==', 'x').orderBy('qty', 'desc').limit(1),
  ],
  [
    'caducidades: vencido',
    () => stock().where('expiresAt', '<', now).orderBy('expiresAt', 'desc').limit(1),
  ],
  [
    'caducidades: por vencer',
    () =>
      stock()
        .where('expiresAt', '>=', now)
        .where('expiresAt', '<=', now)
        .orderBy('expiresAt')
        .limit(1),
  ],
  ['lotes de un artículo', () => lots().where('itemId', '==', 'x').orderBy('expiresAt').limit(1)],
  ['kardex completo', () => movements().orderBy('createdAt', 'desc').limit(1)],
  [
    'kardex por tipo',
    () => movements().where('type', '==', 'in').orderBy('createdAt', 'desc').limit(1),
  ],
  [
    'kardex por almacén',
    () => movements().where('locationId', '==', 'x').orderBy('createdAt', 'desc').limit(1),
  ],
  [
    'kardex por tipo y almacén',
    () =>
      movements()
        .where('type', '==', 'in')
        .where('locationId', '==', 'x')
        .orderBy('createdAt', 'desc')
        .limit(1),
  ],
  [
    'kardex de un artículo',
    () => movements().where('itemId', '==', 'x').orderBy('createdAt', 'desc').limit(1),
  ],
  ['conteos: listado', () => counts().orderBy('createdAt', 'desc').limit(1)],
  [
    'conteos: uno abierto por almacén',
    () => counts().where('locationId', '==', 'x').where('status', '==', 'open').limit(1),
  ],
  ['compras: listado', () => purchaseOrders().orderBy('createdAt', 'desc').limit(1)],
  ['proveedores: listado', () => suppliers().orderBy('name').limit(1)],
  [
    'plataforma: pruebas vencidas',
    () =>
      db
        .collection('tenants')
        .where('status', '==', 'trial')
        .where('trialEndsAt', '<=', now)
        .limit(1),
  ],
  ['plataforma: clientes', () => db.collection('tenants').orderBy('createdAt', 'desc').limit(1)],
];

let missing = 0;

for (const [label, build] of QUERIES) {
  try {
    await build().get();
    console.log(`  [OK]    ${label}`);
  } catch (error) {
    const message = String(error?.message ?? error);
    if (message.includes('index')) {
      missing += 1;
      const link = message.match(/https:\/\/\S+/)?.[0] ?? '';
      console.log(`  [FALTA] ${label}`);
      if (link) console.log(`          ${link}`);
    } else {
      // Un error inesperado invalida la comprobacion: si no sabemos si la
      // consulta corrio, no podemos decir que su indice existe.
      missing += 1;
      console.log(`  [ERROR] ${label}: ${message.slice(0, 160)}`);
    }
  }
}

console.log(
  missing
    ? `\n${missing} consulta(s) sin indice desplegado.`
    : '\nTodas las consultas tienen su indice.',
);
process.exit(missing ? 1 : 0);
