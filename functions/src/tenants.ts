/** Ciclo de vida de las cuentas cliente. Solo el super admin opera aquí. */

import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { db, adminAuth, FieldValue, Timestamp } from './lib/firebase';
import { parseInput, requireSuperAdmin } from './lib/guards';
import { applyClaims, clearTenantClaims, syncTenantAccess } from './lib/claims';
import { assertAccountIsFree, buildPasswordSetupLink, resolveOrCreateAccount } from './lib/accounts';
import { audit } from './lib/audit';
import { COL, paths } from './shared/paths';
import {
  createTenantSchema,
  updateTenantSchema,
  setTenantStatusSchema,
  deleteTenantSchema,
  type CreateTenantResult,
} from './shared/callables';
import { PLAN_CATALOG, isTenantUsable } from './shared/tenant';
import { DEFAULT_REASONS } from './shared/inventory';

/**
 * Alta de cliente.
 *
 * Crea el tenant, su propietario y la ubicación por defecto del inventario en
 * una sola transacción. Si algo falla después de haber creado la cuenta de
 * Auth, se deshace: no queremos usuarios huérfanos sin tenant.
 */
export const createTenant = onCall<unknown, Promise<CreateTenantResult>>(async (request) => {
  const caller = requireSuperAdmin(request);
  const input = parseInput(createTenantSchema, request.data);

  const plan = PLAN_CATALOG[input.planId];
  const tenantRef = db.collection(COL.tenants).doc();
  const slugRef = db.doc(paths.slug(input.slug));

  const owner = await resolveOrCreateAccount(input.ownerEmail, input.ownerName);
  await assertAccountIsFree(owner.uid, tenantRef.id);

  const trialEndsAt =
    input.status === 'trial'
      ? Timestamp.fromMillis(Date.now() + input.trialDays * 24 * 60 * 60 * 1000)
      : null;

  try {
    await db.runTransaction(async (tx) => {
      const [slugSnap, userSnap] = await Promise.all([
        tx.get(slugRef),
        tx.get(db.doc(paths.user(owner.uid))),
      ]);

      if (slugSnap.exists) {
        throw new HttpsError('already-exists', 'Ese identificador ya está en uso.');
      }
      if (userSnap.exists && userSnap.get('tenantId')) {
        throw new HttpsError(
          'already-exists',
          'Ese correo ya pertenece a otra cuenta de la plataforma.',
        );
      }

      tx.set(slugRef, {
        tenantId: tenantRef.id,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.set(tenantRef, {
        id: tenantRef.id,
        name: input.name,
        slug: input.slug,
        status: input.status,
        planId: input.planId,
        modules: input.modules,
        limits: plan.limits,
        contact: input.contact,
        settings: input.settings,
        ownerUid: owner.uid,
        ownerEmail: owner.email,
        counters: { members: 1, items: 0 },
        notes: input.notes,
        trialEndsAt,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: caller.uid,
        deletedAt: null,
      });

      tx.set(db.doc(paths.member(tenantRef.id, owner.uid)), {
        uid: owner.uid,
        email: owner.email,
        displayName: owner.displayName,
        photoURL: null,
        role: 'owner',
        status: 'active',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: caller.uid,
        lastLoginAt: null,
      });

      tx.set(
        db.doc(paths.user(owner.uid)),
        {
          uid: owner.uid,
          email: owner.email,
          displayName: owner.displayName,
          photoURL: null,
          tenantId: tenantRef.id,
          role: 'owner',
          superAdmin: false,
          disabled: false,
          createdAt: FieldValue.serverTimestamp(),
          lastLoginAt: null,
        },
        { merge: true },
      );

      // El módulo de inventario necesita al menos una ubicación para operar.
      const mainLocation = db.collection(paths.locations(tenantRef.id)).doc();
      tx.set(mainLocation, {
        id: mainLocation.id,
        name: 'Almacén principal',
        code: 'PRINCIPAL',
        address: '',
        type: 'warehouse',
        isDefault: true,
        active: true,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      // Ubicación virtual para traspasos: la mercancía que salió de un almacén
      // y aún no llegó al otro tiene que estar contabilizada en algún sitio.
      const transit = db.collection(paths.locations(tenantRef.id)).doc();
      tx.set(transit, {
        id: transit.id,
        name: 'En tránsito',
        code: 'TRANSITO',
        address: '',
        type: 'transit',
        isDefault: false,
        active: true,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      // Motivos de movimiento. Un ajuste sin motivo es un agujero contable, así
      // que la cuenta arranca con un catálogo utilizable en vez de en blanco.
      for (const reason of DEFAULT_REASONS) {
        const reasonRef = db.collection(paths.reasons(tenantRef.id)).doc();
        tx.set(reasonRef, {
          id: reasonRef.id,
          label: reason.label,
          type: reason.type,
          active: true,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (owner.created) {
      await adminAuth.deleteUser(owner.uid).catch((cleanupError) => {
        logger.error('createTenant.cleanupFailed', { uid: owner.uid, cleanupError });
      });
    }
    throw error;
  }

  await applyClaims({
    uid: owner.uid,
    tenantId: tenantRef.id,
    role: 'owner',
    active: isTenantUsable(input.status),
  });

  const passwordSetupLink = owner.created ? await buildPasswordSetupLink(owner.email) : null;

  await audit(tenantRef.id, caller, 'tenant.created', tenantRef.id, {
    name: input.name,
    planId: input.planId,
    ownerEmail: owner.email,
  });

  logger.info('tenant.created', { tenantId: tenantRef.id, slug: input.slug, by: caller.uid });

  return { tenantId: tenantRef.id, ownerUid: owner.uid, passwordSetupLink };
});

/**
 * Edita los datos comerciales de un cliente.
 * El slug no se toca: es la clave de reserva y romperla dejaría huérfano el índice.
 */
export const updateTenant = onCall(async (request) => {
  const caller = requireSuperAdmin(request);
  const input = parseInput(updateTenantSchema, request.data);

  const tenantRef = db.doc(paths.tenant(input.tenantId));
  const snapshot = await tenantRef.get();
  if (!snapshot.exists) {
    throw new HttpsError('not-found', 'La cuenta no existe.');
  }

  await tenantRef.update({
    name: input.name,
    planId: input.planId,
    limits: PLAN_CATALOG[input.planId].limits,
    modules: input.modules,
    contact: input.contact,
    settings: input.settings,
    notes: input.notes,
    updatedAt: FieldValue.serverTimestamp(),
  });

  await audit(input.tenantId, caller, 'tenant.updated', input.tenantId, { planId: input.planId });
  return { ok: true };
});

/**
 * Suspende, reactiva o archiva una cuenta.
 *
 * Propaga el flag `act` a los claims de todos los miembros y revoca sus
 * sesiones al retirar el acceso: sin eso el token vigente seguiría abriendo
 * puertas hasta una hora después.
 */
export const setTenantStatus = onCall(async (request) => {
  const caller = requireSuperAdmin(request);
  const input = parseInput(setTenantStatusSchema, request.data);

  const tenantRef = db.doc(paths.tenant(input.tenantId));
  const snapshot = await tenantRef.get();
  if (!snapshot.exists) {
    throw new HttpsError('not-found', 'La cuenta no existe.');
  }

  await tenantRef.update({
    status: input.status,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const affected = await syncTenantAccess(input.tenantId, isTenantUsable(input.status));

  await audit(input.tenantId, caller, 'tenant.statusChanged', input.tenantId, {
    status: input.status,
    membersAffected: affected,
  });

  return { ok: true, membersAffected: affected };
});

/**
 * Borrado definitivo.
 *
 * Elimina el árbol completo del tenant, libera el slug y borra las cuentas de
 * Auth de sus miembros: en un modelo de un tenant por usuario, esas cuentas no
 * tienen sentido sin la cuenta cliente. Operación irreversible; por eso exige
 * que el super admin escriba el slug como confirmación.
 */
export const deleteTenant = onCall(async (request) => {
  const caller = requireSuperAdmin(request);
  const input = parseInput(deleteTenantSchema, request.data);

  const tenantRef = db.doc(paths.tenant(input.tenantId));
  const snapshot = await tenantRef.get();
  if (!snapshot.exists) {
    throw new HttpsError('not-found', 'La cuenta no existe.');
  }

  const slug = snapshot.get('slug') as string;
  if (slug !== input.confirmSlug) {
    throw new HttpsError('failed-precondition', 'La confirmación no coincide con el identificador.');
  }

  const members = await db.collection(paths.members(input.tenantId)).get();
  const memberUids = members.docs.map((doc) => doc.id);

  // Primero se corta el acceso; el borrado de datos viene después.
  for (const uid of memberUids) {
    await clearTenantClaims(uid).catch((error) => {
      logger.error('deleteTenant.clearClaimsFailed', { uid, error });
    });
    await db.doc(paths.user(uid)).delete().catch(() => undefined);
  }

  await db.recursiveDelete(tenantRef);
  await db.doc(paths.slug(slug)).delete().catch(() => undefined);

  if (memberUids.length > 0) {
    await adminAuth.deleteUsers(memberUids).catch((error) => {
      logger.error('deleteTenant.deleteUsersFailed', { error });
    });
  }

  logger.warn('tenant.deleted', {
    tenantId: input.tenantId,
    slug,
    members: memberUids.length,
    by: caller.uid,
  });

  return { ok: true, membersRemoved: memberUids.length };
});
