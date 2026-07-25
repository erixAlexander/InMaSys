/** Tareas programadas de plataforma. */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { db, FieldValue, Timestamp } from './lib/firebase';
import { syncTenantAccess } from './lib/claims';
import { COL } from './shared/paths';

/**
 * Suspende las pruebas vencidas, una vez al día.
 *
 * Se procesa un lote acotado por ejecución: si algún día hay más vencimientos
 * de los que caben, se terminan en la ejecución siguiente. Preferimos eso a una
 * función que se alargue sin techo y dispare la factura.
 */
export const expireTrials = onSchedule(
  {
    schedule: 'every day 04:00',
    timeZone: 'America/Mexico_City',
    retryCount: 1,
  },
  async () => {
    const now = Timestamp.now();
    const expired = await db
      .collection(COL.tenants)
      .where('status', '==', 'trial')
      .where('trialEndsAt', '<=', now)
      .limit(100)
      .get();

    if (expired.empty) {
      logger.info('expireTrials.none');
      return;
    }

    for (const doc of expired.docs) {
      await doc.ref.update({
        status: 'suspended',
        updatedAt: FieldValue.serverTimestamp(),
      });
      await syncTenantAccess(doc.id, false);
      logger.info('expireTrials.suspended', { tenantId: doc.id, slug: doc.get('slug') });
    }

    logger.info('expireTrials.done', { count: expired.size });
  },
);
