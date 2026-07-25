import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onIdTokenChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, updateDoc, type Timestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { paths } from '@shared/paths';
import type { PlatformClaims } from '@shared/roles';
import type { UserProfile } from '@shared/tenant';
import { SessionContext, type SessionStatus, type SessionValue } from './session-context';

const EMPTY_CLAIMS: PlatformClaims = {};

/**
 * Estado de sesión de la aplicación.
 *
 * Dos suscripciones que trabajan juntas:
 *
 *  · `onIdTokenChanged` entrega el token y con él los claims, que son la
 *    autorización real. Leerlos del token y no de Firestore evita una lectura
 *    en cada arranque.
 *  · El documento /users/{uid} avisa cuando el servidor reescribió esos claims
 *    (cambio de rol, cuenta suspendida). Sin ese aviso el token viejo seguiría
 *    vigente hasta una hora, que es justo lo que no queremos al retirar acceso.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [claims, setClaims] = useState<PlatformClaims>(EMPTY_CLAIMS);
  const [tokenIssuedAt, setTokenIssuedAt] = useState(0);
  const [profile, setProfile] = useState<UserProfile<Timestamp> | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  // Evita reentrar en el refresco de token y sellar el acceso más de una vez.
  const refreshingRef = useRef(false);
  const loginStampedRef = useRef<string | null>(null);

  useEffect(() => {
    return onIdTokenChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setClaims(EMPTY_CLAIMS);
        setProfile(null);
        setProfileLoaded(false);
        setTokenIssuedAt(0);
        loginStampedRef.current = null;
        setStatus('anonymous');
        return;
      }

      const result = await nextUser.getIdTokenResult();
      setUser(nextUser);
      setClaims(result.claims as PlatformClaims);
      setTokenIssuedAt(new Date(result.issuedAtTime).getTime());
      setStatus('authenticated');
    });
  }, []);

  useEffect(() => {
    if (!user) return;

    const ref = doc(db, paths.user(user.uid));
    return onSnapshot(
      ref,
      (snapshot) => {
        setProfileLoaded(true);

        if (!snapshot.exists()) {
          setProfile(null);
          return;
        }

        const data = snapshot.data() as UserProfile<Timestamp>;
        setProfile(data);

        // El servidor reescribió los claims después de emitirse este token.
        const claimsAt = data.claimsUpdatedAt?.toMillis?.() ?? 0;
        if (claimsAt > tokenIssuedAt && !refreshingRef.current) {
          refreshingRef.current = true;
          user
            .getIdToken(true)
            .catch(() => undefined)
            .finally(() => {
              refreshingRef.current = false;
            });
        }

        // Una sola marca de acceso por sesión: es la única escritura que el
        // cliente hace sobre su propio perfil y no debe repetirse en cada snapshot.
        if (loginStampedRef.current !== user.uid) {
          loginStampedRef.current = user.uid;
          void updateDoc(ref, { lastLoginAt: serverTimestamp() }).catch(() => undefined);
        }
      },
      () => {
        // Sin permisos o sin conexión: se resuelve como "sin perfil" y la app
        // enseña la pantalla de acceso no autorizado en vez de quedarse colgada.
        setProfileLoaded(true);
        setProfile(null);
      },
    );
  }, [user, tokenIssuedAt]);

  const refreshClaims = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.getIdToken(true);
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const value = useMemo<SessionValue>(() => {
    const isSuperAdmin = claims.sa === true;
    return {
      status,
      user,
      claims,
      profile,
      profileLoaded,
      isSuperAdmin,
      tenantId: claims.tid ?? null,
      role: claims.role ?? null,
      active: claims.act === true,
      refreshClaims,
      signOut,
    };
  }, [status, user, claims, profile, profileLoaded, refreshClaims, signOut]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
