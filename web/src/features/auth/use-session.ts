import { useContext } from 'react';
import { SessionContext, type SessionValue } from './session-context';
import { ROLE_RANK, type Role } from '@shared/roles';

export function useSession(): SessionValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession debe usarse dentro de <SessionProvider>.');
  }
  return context;
}

/**
 * Comprobación de rol para la interfaz.
 *
 * Sirve para ocultar botones, no para proteger datos: la autorización de verdad
 * la aplican las reglas de Firestore y las Cloud Functions.
 */
export function useCan(minRole: Role): boolean {
  const { role, active, isSuperAdmin } = useSession();
  if (isSuperAdmin) return true;
  if (!active || !role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}
