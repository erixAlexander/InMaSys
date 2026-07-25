/** Gestión del equipo de un tenant. Todo cambio de rol reescribe claims. */

import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { db, adminAuth, FieldValue } from './lib/firebase';
import { parseInput, requireTenantRole } from './lib/guards';
import { applyClaims, clearTenantClaims } from './lib/claims';
import { assertAccountIsFree, buildPasswordSetupLink, resolveOrCreateAccount } from './lib/accounts';
import { audit } from './lib/audit';
import { paths } from './shared/paths';
import {
  createMemberSchema,
  updateMemberSchema,
  removeMemberSchema,
  type CreateMemberResult,
} from './shared/callables';
import { isTenantUsable, type TenantStatus } from './shared/tenant';

/**
 * Alta de un miembro del equipo.
 *
 * Respeta el límite de asientos del plan leyendo el contador denormalizado
 * dentro de la transacción, no una agregación: el contador es la única fuente
 * que no puede quedar por detrás de una escritura concurrente.
 */
export const createMember = onCall<unknown, Promise<CreateMemberResult>>(async (request) => {
  const input = parseInput(createMemberSchema, request.data);
  const caller = requireTenantRole(request, input.tenantId, 'admin');

  const tenantRef = db.doc(paths.tenant(input.tenantId));
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    throw new HttpsError('not-found', 'La cuenta no existe.');
  }

  const status = tenantSnap.get('status') as TenantStatus;
  const account = await resolveOrCreateAccount(input.email, input.displayName);
  await assertAccountIsFree(account.uid, input.tenantId);

  const memberRef = db.doc(paths.member(input.tenantId, account.uid));

  await db.runTransaction(async (tx) => {
    const [tenant, member, user] = await Promise.all([
      tx.get(tenantRef),
      tx.get(memberRef),
      tx.get(db.doc(paths.user(account.uid))),
    ]);

    if (member.exists) {
      throw new HttpsError('already-exists', 'Ese usuario ya forma parte del equipo.');
    }
    if (user.exists && user.get('tenantId')) {
      throw new HttpsError('already-exists', 'Ese correo ya pertenece a otra cuenta.');
    }

    const used = (tenant.get('counters.members') as number | undefined) ?? 0;
    const seats = (tenant.get('limits.members') as number | undefined) ?? 0;
    if (used >= seats) {
      throw new HttpsError(
        'resource-exhausted',
        `El plan actual permite ${seats} usuarios. Amplía el plan para agregar más.`,
      );
    }

    tx.set(memberRef, {
      uid: account.uid,
      email: account.email,
      displayName: account.displayName,
      photoURL: null,
      role: input.role,
      status: 'active',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: caller.uid,
      lastLoginAt: null,
    });

    tx.set(
      db.doc(paths.user(account.uid)),
      {
        uid: account.uid,
        email: account.email,
        displayName: account.displayName,
        photoURL: null,
        tenantId: input.tenantId,
        role: input.role,
        superAdmin: false,
        disabled: false,
        createdAt: FieldValue.serverTimestamp(),
        lastLoginAt: null,
      },
      { merge: true },
    );

    tx.update(tenantRef, {
      'counters.members': FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  await applyClaims({
    uid: account.uid,
    tenantId: input.tenantId,
    role: input.role,
    active: isTenantUsable(status),
  });

  const passwordSetupLink = account.created ? await buildPasswordSetupLink(account.email) : null;

  await audit(input.tenantId, caller, 'member.created', account.uid, {
    email: account.email,
    role: input.role,
  });

  return { uid: account.uid, passwordSetupLink };
});

/**
 * Cambia el rol o habilita/deshabilita a un miembro.
 *
 * Dos candados deliberados: nadie edita su propio acceso (evita quedarse fuera
 * o auto-promocionarse) y el propietario no se toca desde aquí.
 */
export const updateMember = onCall(async (request) => {
  const input = parseInput(updateMemberSchema, request.data);
  const caller = requireTenantRole(request, input.tenantId, 'admin');

  if (input.uid === caller.uid) {
    throw new HttpsError('failed-precondition', 'No puedes modificar tu propio acceso.');
  }
  if (input.role === 'owner') {
    throw new HttpsError('invalid-argument', 'La transferencia de propiedad no se hace desde aquí.');
  }
  if (!input.role && !input.status) {
    throw new HttpsError('invalid-argument', 'No hay cambios que aplicar.');
  }

  const memberRef = db.doc(paths.member(input.tenantId, input.uid));
  const [memberSnap, tenantSnap] = await Promise.all([
    memberRef.get(),
    db.doc(paths.tenant(input.tenantId)).get(),
  ]);

  if (!memberSnap.exists) {
    throw new HttpsError('not-found', 'Ese usuario no forma parte del equipo.');
  }
  if (memberSnap.get('role') === 'owner') {
    throw new HttpsError('failed-precondition', 'El propietario de la cuenta no se puede modificar.');
  }

  const role = input.role ?? (memberSnap.get('role') as 'admin' | 'manager' | 'viewer');
  const status = input.status ?? (memberSnap.get('status') as 'active' | 'disabled');
  const tenantUsable = isTenantUsable(tenantSnap.get('status') as TenantStatus);

  await memberRef.update({ role, status, updatedAt: FieldValue.serverTimestamp() });

  const active = tenantUsable && status === 'active';
  await applyClaims({
    uid: input.uid,
    tenantId: input.tenantId,
    role,
    active,
    revokeSessions: !active,
  });

  await audit(input.tenantId, caller, 'member.updated', input.uid, { role, status });
  return { ok: true };
});

/**
 * Saca a un miembro del equipo.
 *
 * También borra su cuenta de Auth: con un tenant por usuario, una cuenta sin
 * tenant no puede entrar a ningún sitio y solo ensucia el directorio.
 */
export const removeMember = onCall(async (request) => {
  const input = parseInput(removeMemberSchema, request.data);
  const caller = requireTenantRole(request, input.tenantId, 'admin');

  if (input.uid === caller.uid) {
    throw new HttpsError('failed-precondition', 'No puedes eliminarte a ti mismo.');
  }

  const memberRef = db.doc(paths.member(input.tenantId, input.uid));
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) {
    throw new HttpsError('not-found', 'Ese usuario no forma parte del equipo.');
  }
  if (memberSnap.get('role') === 'owner') {
    throw new HttpsError('failed-precondition', 'El propietario de la cuenta no se puede eliminar.');
  }

  await clearTenantClaims(input.uid);

  const batch = db.batch();
  batch.delete(memberRef);
  batch.delete(db.doc(paths.user(input.uid)));
  batch.update(db.doc(paths.tenant(input.tenantId)), {
    'counters.members': FieldValue.increment(-1),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();

  await adminAuth.deleteUser(input.uid).catch((error) => {
    logger.error('member.deleteAuthFailed', { uid: input.uid, error });
  });

  await audit(input.tenantId, caller, 'member.removed', input.uid, {
    email: memberSnap.get('email'),
  });

  logger.info('member.removed', { tenantId: input.tenantId, uid: input.uid, by: caller.uid });
  return { ok: true };
});
