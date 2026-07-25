import { createContext } from 'react';
import type { User } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';
import type { PlatformClaims, Role } from '@shared/roles';
import type { UserProfile } from '@shared/tenant';

export type SessionStatus = 'loading' | 'anonymous' | 'authenticated';

export interface SessionValue {
  status: SessionStatus;
  user: User | null;
  claims: PlatformClaims;
  /** Documento /users/{uid}. Null mientras carga o si el usuario no está dado de alta. */
  profile: UserProfile<Timestamp> | null;
  profileLoaded: boolean;
  isSuperAdmin: boolean;
  tenantId: string | null;
  role: Role | null;
  /** Acceso vigente: el tenant no está suspendido y el miembro está habilitado. */
  active: boolean;
  refreshClaims: () => Promise<void>;
  signOut: () => Promise<void>;
}

/** Vive en su propio archivo para no romper el fast refresh del provider. */
export const SessionContext = createContext<SessionValue | null>(null);
