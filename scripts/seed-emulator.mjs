#!/usr/bin/env node
/**
 * Prepara los emuladores con un super admin listo para entrar.
 *
 * Sin esto, arrancar los emuladores deja una base vacia sin forma de acceder a
 * la consola de plataforma: el rol de super admin solo se concede desde el
 * Admin SDK, y en local no hay a quien pedirselo.
 *
 * Uso (con los emuladores ya levantados):
 *   npm run seed:emulator
 *   npm run seed:emulator -- otro@correo.com
 *
 * Se niega a ejecutarse si no detecta las variables de emulador: este script
 * jamas debe tocar el proyecto real.
 */

import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const FIRESTORE_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';

// Se fuerzan para que el Admin SDK no pueda salir a produccion por descuido.
process.env.FIRESTORE_EMULATOR_HOST = FIRESTORE_HOST;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_HOST;

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? 'inmasys-1806d';
const EMAIL = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'admin@inmasys.test';
const PASSWORD = 'Emulador123!';
const DISPLAY_NAME = 'Super Admin';

// Comprobacion de que hay emuladores escuchando de verdad.
try {
  const probe = await fetch(`http://${AUTH_HOST}/`);
  if (!probe.ok && probe.status !== 404) throw new Error(`estado ${probe.status}`);
} catch (error) {
  console.error(
    `\nNo hay un emulador de Auth en ${AUTH_HOST}.\n` +
      'Levanta primero: npm run emulators\n' +
      `Detalle: ${error.message}\n`,
  );
  process.exit(1);
}

initializeApp({ projectId: PROJECT_ID });
const auth = getAuth();
const db = getFirestore();

let user;
try {
  user = await auth.getUserByEmail(EMAIL);
} catch {
  user = await auth.createUser({
    email: EMAIL,
    password: PASSWORD,
    displayName: DISPLAY_NAME,
    emailVerified: true,
  });
}

await auth.setCustomUserClaims(user.uid, { sa: true });

await db.doc(`users/${user.uid}`).set(
  {
    uid: user.uid,
    email: EMAIL,
    displayName: user.displayName ?? DISPLAY_NAME,
    photoURL: null,
    tenantId: null,
    role: null,
    superAdmin: true,
    disabled: false,
    claimsUpdatedAt: FieldValue.serverTimestamp(),
    createdAt: FieldValue.serverTimestamp(),
    lastLoginAt: null,
  },
  { merge: true },
);

// Cuando lo llama `npm run dev:local`, ese script ya imprime el resumen y ya
// ha puesto VITE_USE_EMULATORS: repetirlo solo confunde.
if (process.env.INMASYS_INNER) {
  console.log(`  Super admin sembrado: ${EMAIL}`);
} else {
  console.log(
    `\nSuper admin listo en los emuladores:\n` +
      `  correo     ${EMAIL}\n` +
      `  contrasena ${PASSWORD}\n` +
      `  uid        ${user.uid}\n\n` +
      'Pon VITE_USE_EMULATORS=true en web/.env.local y entra en http://localhost:5173/entrar\n',
  );
}
