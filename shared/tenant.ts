/** Modelo de la cuenta cliente (tenant) y del perfil global de usuario. */

import type { Role } from './roles';

export const TENANT_STATUSES = ['trial', 'active', 'suspended', 'archived'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const TENANT_STATUS_LABEL: Record<TenantStatus, string> = {
  trial: 'Prueba',
  active: 'Activo',
  suspended: 'Suspendido',
  archived: 'Archivado',
};

/** Solo estos estados conceden acceso a la aplicacion. */
export const ACTIVE_TENANT_STATUSES: readonly TenantStatus[] = ['trial', 'active'];

export function isTenantUsable(status: TenantStatus): boolean {
  return ACTIVE_TENANT_STATUSES.includes(status);
}

/** Modulos del SaaS. Anadir uno nuevo es anadir una clave aqui. */
export const MODULES = ['inventory'] as const;
export type ModuleKey = (typeof MODULES)[number];

export const MODULE_LABEL: Record<ModuleKey, string> = {
  inventory: 'Inventario',
};

export type ModuleFlags = Record<ModuleKey, boolean>;

export const DEFAULT_MODULES: ModuleFlags = {
  inventory: true,
};

/** Planes comerciales. Definen los limites duros que aplican las functions. */
export const PLANS = ['starter', 'pro', 'business'] as const;
export type PlanId = (typeof PLANS)[number];

export interface PlanLimits {
  members: number;
  items: number;
  locations: number;
}

export interface PlanDefinition {
  id: PlanId;
  label: string;
  limits: PlanLimits;
}

export const PLAN_CATALOG: Record<PlanId, PlanDefinition> = {
  starter: { id: 'starter', label: 'Starter', limits: { members: 3, items: 500, locations: 1 } },
  pro: { id: 'pro', label: 'Pro', limits: { members: 15, items: 10_000, locations: 5 } },
  business: {
    id: 'business',
    label: 'Business',
    limits: { members: 100, items: 200_000, locations: 50 },
  },
};

export interface TenantSettings {
  currency: string;
  timezone: string;
  locale: string;
}

export const DEFAULT_TENANT_SETTINGS: TenantSettings = {
  currency: 'MXN',
  timezone: 'America/Mexico_City',
  locale: 'es-MX',
};

export interface TenantContact {
  name: string;
  email: string;
  phone: string;
}

/**
 * Documento /tenants/{tenantId}
 *
 * `TDate` permite reutilizar la interfaz en cliente (Timestamp de firebase/firestore)
 * y en servidor (Timestamp de firebase-admin) sin duplicar el modelo.
 */
export interface Tenant<TDate = unknown> {
  id: string;
  name: string;
  /** Identificador legible y unico. Reservado en /slugs/{slug}. */
  slug: string;
  status: TenantStatus;
  planId: PlanId;
  modules: ModuleFlags;
  limits: PlanLimits;
  contact: TenantContact;
  settings: TenantSettings;
  /** uid del propietario. Null si la cuenta se creo sin propietario todavia. */
  ownerUid: string | null;
  ownerEmail: string | null;
  /** Contadores denormalizados: evitan queries de agregacion en cada carga. */
  counters: { members: number; items: number };
  notes: string;
  trialEndsAt: TDate | null;
  createdAt: TDate;
  updatedAt: TDate;
  createdBy: string;
  deletedAt: TDate | null;
}

export const MEMBER_STATUSES = ['active', 'disabled'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

/** Documento /tenants/{tenantId}/members/{uid} */
export interface Member<TDate = unknown> {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  role: Role;
  status: MemberStatus;
  createdAt: TDate;
  updatedAt: TDate;
  createdBy: string;
  lastLoginAt: TDate | null;
}

/**
 * Documento /users/{uid} — indice global uid -> tenant.
 *
 * Existe para que el login pueda resolver a donde va el usuario con UNA lectura,
 * sin recorrer una collection group sobre members.
 */
export interface UserProfile<TDate = unknown> {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  tenantId: string | null;
  role: Role | null;
  superAdmin: boolean;
  disabled: boolean;
  /** Marca de tiempo del ultimo cambio de claims: dispara refresco de token en el cliente. */
  claimsUpdatedAt: TDate | null;
  createdAt: TDate;
  lastLoginAt: TDate | null;
}

/** Documento /tenants/{tenantId}/auditLogs/{logId} */
export interface AuditLog<TDate = unknown> {
  action: string;
  actorUid: string;
  actorEmail: string;
  target: string | null;
  meta: Record<string, unknown>;
  createdAt: TDate;
}
