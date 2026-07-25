#!/usr/bin/env node
/**
 * Concede o retira el rol de super administrador de plataforma.
 *
 * Es la unica via para crear el primer super admin. A proposito NO existe una
 * Cloud Function equivalente: una callable capaz de repartir super admin es una
 * puerta trasera permanente en produccion, por muy protegida que este. Esto se
 * ejecuta desde una maquina con credenciales de administrador del proyecto.
 *
 * Uso:
 *   node scripts/grant-superadmin.mjs tu@correo.com
 *   node scripts/grant-superadmin.mjs tu@correo.com --revoke
 *
 * Credenciales (una de las dos):
 *   1) gcloud auth application-default login   (recomendado)
 *   2) set GOOGLE_APPLICATION_CREDENTIALS=C:\ruta\serviceAccount.json
 */

import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? 'inmasys-1806d';

const args = process.argv.slice(2);
const email = args.find((arg) => !arg.startsWith('--'));
const revoke = args.includes('--revoke');

if (!email) {
  console.error('Uso: node scripts/grant-superadmin.mjs <correo> [--revoke]');
  process.exit(1);
}

initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });

const auth = getAuth();
const db = getFirestore();

let user;
try {
  user = await auth.getUserByEmail(email);
} catch (error) {
  if (error.code === 'auth/user-not-found') {
    console.error(
      `\nNo existe una cuenta con ${email}.\n` +
        'Entra primero a la app e inicia sesion con Google (o crea la cuenta en\n' +
        'Firebase Console > Authentication) y vuelve a ejecutar este script.\n',
    );
    process.exit(1);
  }
  throw error;
}

const current = user.customClaims ?? {};
const claims = { ...current };

if (revoke) {
  delete claims.sa;
} else {
  claims.sa = true;
}

await auth.setCustomUserClaims(user.uid, claims);
// Invalida los tokens vigentes para que el cambio surta efecto de inmediato.
await auth.revokeRefreshTokens(user.uid);

await db.doc(`users/${user.uid}`).set(
  {
    uid: user.uid,
    email: user.email ?? email,
    displayName: user.displayName ?? '',
    photoURL: user.photoURL ?? null,
    tenantId: claims.tid ?? null,
    role: claims.role ?? null,
    superAdmin: !revoke,
    disabled: false,
    claimsUpdatedAt: FieldValue.serverTimestamp(),
    createdAt: FieldValue.serverTimestamp(),
    lastLoginAt: null,
  },
  { merge: true },
);

console.log(
  revoke
    ? `\nSuper admin RETIRADO de ${email} (uid ${user.uid}).\n`
    : `\nSuper admin CONCEDIDO a ${email} (uid ${user.uid}).\n` +
        'Cierra sesion y vuelve a entrar para recibir el token nuevo.\n',
);
process.exit(0);
