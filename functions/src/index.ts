/**
 * Punto de entrada de las Cloud Functions.
 *
 * `maxInstances` es un techo de gasto, no una optimización: sin él, un pico o
 * un bucle accidental puede escalar a cientos de instancias antes de que nadie
 * lo note. Se sube cuando el tráfico real lo justifique.
 */

import { setGlobalOptions } from 'firebase-functions/v2/options';

setGlobalOptions({
  region: 'us-central1',
  maxInstances: 10,
  memory: '256MiB',
  timeoutSeconds: 60,
  concurrency: 40,
});

export { createTenant, updateTenant, setTenantStatus, deleteTenant } from './tenants';
export { createMember, updateMember, removeMember } from './members';
export { updateProfile, createPasswordResetLink } from './users';
export { expireTrials } from './maintenance';

// --- modulo inventario ---
export { upsertItem } from './inventory/items';
export { postMovement } from './inventory/movements';
export { importItems } from './inventory/import';
export { openCount, applyCount, cancelCount } from './inventory/counts';
export {
  savePurchaseOrder,
  sendPurchaseOrder,
  receivePurchase,
  cancelPurchaseOrder,
} from './inventory/purchases';
