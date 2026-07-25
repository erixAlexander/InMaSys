/** Operaciones sobre la propia cuenta de usuario. */

import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { db, adminAuth, FieldValue } from './lib/firebase';
import { parseInput, requireAuth } from './lib/guards';
import { paths } from './shared/paths';
import { updateProfileSchema, passwordResetLinkSchema } from './shared/callables';

/**
 * Cambia el nombre visible.
 *
 * Pasa por función en vez de escribir Firestore directo porque el nombre vive
 * en tres sitios (Auth, /users y el documento de miembro) y deben ir juntos.
 */
export const updateProfile = onCall(async (request) => {
  const caller = requireAuth(request);
  const input = parseInput(updateProfileSchema, request.data);

  await adminAuth.updateUser(caller.uid, { displayName: input.displayName });

  const batch = db.batch();
  batch.set(
    db.doc(paths.user(caller.uid)),
    { displayName: input.displayName },
    { merge: true },
  );
  if (caller.tenantId) {
    batch.set(
      db.doc(paths.member(caller.tenantId, caller.uid)),
      { displayName: input.displayName, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }
  await batch.commit();

  return { ok: true };
});

/**
 * Genera un enlace para restablecer la contraseña de otro usuario.
 *
 * Existe para que el administrador pueda desbloquear a alguien sin depender de
 * un proveedor de correo. El enlace se muestra una vez y se copia a mano.
 */
export const createPasswordResetLink = onCall(async (request) => {
  const caller = requireAuth(request);
  const input = parseInput(passwordResetLinkSchema, request.data);

  const target = await adminAuth.getUser(input.uid).catch(() => null);
  if (!target?.email) {
    throw new HttpsError('not-found', 'El usuario no existe o no tiene correo.');
  }

  if (!caller.isSuperAdmin) {
    const sameTenant =
      caller.tenantId !== null &&
      caller.active &&
      (caller.role === 'owner' || caller.role === 'admin') &&
      (await db.doc(paths.member(caller.tenantId, input.uid)).get()).exists;

    if (!sameTenant) {
      throw new HttpsError('permission-denied', 'No puedes generar enlaces para ese usuario.');
    }
  }

  const link = await adminAuth.generatePasswordResetLink(target.email);
  return { link };
});
