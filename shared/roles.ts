/**
 * Roles y permisos.
 *
 * El rol vive en los custom claims del ID token, NO en Firestore.
 * Consecuencia: las reglas de seguridad resuelven autorizacion sin una sola
 * lectura de Firestore -> latencia menor y coste cero por autorizacion.
 */

export const ROLES = ['owner', 'admin', 'manager', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

/** Jerarquia. Un rol puede hacer todo lo de los rangos inferiores. */
export const ROLE_RANK: Record<Role, number> = {
  owner: 4,
  admin: 3,
  manager: 2,
  viewer: 1,
};

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Propietario',
  admin: 'Administrador',
  manager: 'Operador',
  viewer: 'Solo lectura',
};

export const ROLE_DESCRIPTION: Record<Role, string> = {
  owner: 'Control total, incluida la facturacion y la transferencia de la cuenta.',
  admin: 'Gestiona el equipo, los catalogos y la configuracion de la cuenta.',
  manager: 'Registra movimientos y edita el catalogo. No gestiona usuarios.',
  viewer: 'Consulta informacion y reportes. No puede modificar nada.',
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function roleAtLeast(role: Role | null | undefined, min: Role): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[min];
}

/**
 * Claims que la plataforma escribe en el ID token.
 * Se mantiene deliberadamente minimo: el limite duro de Firebase son 1000 bytes.
 */
export interface PlatformClaims {
  /** Super admin de la plataforma (nosotros). */
  sa?: true;
  /** Tenant al que pertenece el usuario. */
  tid?: string;
  /** Rol dentro de ese tenant. */
  role?: Role;
  /** Acceso activo: false si el tenant esta suspendido o el miembro deshabilitado. */
  act?: boolean;
}
