/**
 * Contratos de las Cloud Functions callable.
 *
 * El MISMO esquema zod valida en el formulario del navegador y en el servidor.
 * El cliente nunca es la fuente de verdad: la function revalida siempre.
 */

import { z } from 'zod';
import { ROLES } from './roles';
import { MEMBER_STATUSES, PLANS, TENANT_STATUSES, MODULES } from './tenant';
import { MOVEMENT_TYPES, TRACKING_MODES, UNIT_CODES } from './inventory';

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Minimo 3 caracteres')
  .max(32, 'Maximo 32 caracteres')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Solo minusculas, numeros y guiones (sin guion al inicio o al final)',
  );

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, 'Correo requerido')
  .max(254)
  .email('Correo no valido');

export const moduleFlagsSchema = z.object(
  Object.fromEntries(MODULES.map((m) => [m, z.boolean()])) as Record<
    (typeof MODULES)[number],
    z.ZodBoolean
  >,
);

export const tenantSettingsSchema = z.object({
  currency: trimmed(3, 3).toUpperCase(),
  timezone: trimmed(3, 64),
  locale: trimmed(2, 10),
});

export const tenantContactSchema = z.object({
  name: z.string().trim().max(120).default(''),
  email: z.union([emailSchema, z.literal('')]).default(''),
  phone: z.string().trim().max(32).default(''),
});

// ---------------------------------------------------------------- tenants

export const createTenantSchema = z.object({
  name: trimmed(2, 120),
  slug: slugSchema,
  planId: z.enum(PLANS),
  status: z.enum(TENANT_STATUSES).exclude(['archived']).default('trial'),
  modules: moduleFlagsSchema,
  contact: tenantContactSchema,
  settings: tenantSettingsSchema,
  notes: z.string().trim().max(2000).default(''),
  /** Correo del propietario. Se crea o vincula su cuenta de Auth. */
  ownerEmail: emailSchema,
  ownerName: z.string().trim().max(120).default(''),
  /** Dias de prueba cuando status = 'trial'. */
  trialDays: z.number().int().min(0).max(365).default(14),
});
export type CreateTenantInput = z.infer<typeof createTenantSchema>;

export interface CreateTenantResult {
  tenantId: string;
  ownerUid: string;
  /** Enlace para que el propietario defina su contrasena. Null si la cuenta ya existia. */
  passwordSetupLink: string | null;
}

export const updateTenantSchema = z.object({
  tenantId: trimmed(1, 64),
  name: trimmed(2, 120),
  planId: z.enum(PLANS),
  modules: moduleFlagsSchema,
  contact: tenantContactSchema,
  settings: tenantSettingsSchema,
  notes: z.string().trim().max(2000).default(''),
});
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;

export const setTenantStatusSchema = z.object({
  tenantId: trimmed(1, 64),
  status: z.enum(TENANT_STATUSES),
});
export type SetTenantStatusInput = z.infer<typeof setTenantStatusSchema>;

export const deleteTenantSchema = z.object({
  tenantId: trimmed(1, 64),
  /** Debe coincidir con el slug del tenant: confirmacion explicita de borrado. */
  confirmSlug: trimmed(1, 64),
});
export type DeleteTenantInput = z.infer<typeof deleteTenantSchema>;

// ---------------------------------------------------------------- miembros

export const createMemberSchema = z.object({
  tenantId: trimmed(1, 64),
  email: emailSchema,
  displayName: z.string().trim().max(120).default(''),
  role: z.enum(ROLES).exclude(['owner']),
});
export type CreateMemberInput = z.infer<typeof createMemberSchema>;

export interface CreateMemberResult {
  uid: string;
  passwordSetupLink: string | null;
}

export const updateMemberSchema = z.object({
  tenantId: trimmed(1, 64),
  uid: trimmed(1, 128),
  // `nullish` y no `optional`: el SDK de callables convierte los undefined en
  // null al serializar, asi que un opcional estricto revienta desde el navegador.
  role: z.enum(ROLES).nullish(),
  status: z.enum(MEMBER_STATUSES).nullish(),
});
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

export const removeMemberSchema = z.object({
  tenantId: trimmed(1, 64),
  uid: trimmed(1, 128),
});
export type RemoveMemberInput = z.infer<typeof removeMemberSchema>;

// ---------------------------------------------------------------- perfil

export const updateProfileSchema = z.object({
  displayName: trimmed(2, 120),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export interface PasswordResetLinkResult {
  link: string;
}

export const passwordResetLinkSchema = z.object({
  uid: trimmed(1, 128),
});

// ---------------------------------------------------------------- inventario

/** Presentacion de compra o venta: "caja" de 12 unidades base. */
export const itemPackSchema = z.object({
  code: z.string().trim().min(1).max(24),
  label: z.string().trim().min(1).max(48),
  factor: z.number().positive().max(100_000),
  barcode: z.union([z.string().trim().max(64), z.literal('')]).nullable().default(null),
});

export const upsertItemSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  /**
   * Vacio = alta. Con id = edicion.
   *
   * Acepta null ademas de undefined porque el SDK de callables serializa los
   * `undefined` como `null`: un campo opcional que solo admita undefined falla
   * en cuanto se llama desde el navegador.
   */
  itemId: z.string().trim().max(64).nullish(),
  sku: z.string().trim().min(1, 'El SKU es obligatorio').max(64),
  name: z.string().trim().min(2, 'Escribe el nombre').max(160),
  description: z.string().trim().max(2000).default(''),
  categoryId: z.string().trim().max(64).nullable().default(null),
  supplierId: z.string().trim().max(64).nullable().default(null),
  baseUnit: z.enum(UNIT_CODES as [string, ...string[]]),
  packs: z.array(itemPackSchema).max(8).default([]),
  barcode: z.union([z.string().trim().max(64), z.literal('')]).nullable().default(null),
  tracking: z.enum(TRACKING_MODES),
  shelfLifeDays: z.number().int().min(0).max(36_500).nullable().default(null),
  price: z.number().min(0).max(1_000_000_000),
  /** Solo se usa en el alta: despues lo gobierna el motor de movimientos. */
  initialCost: z.number().min(0).max(1_000_000_000).default(0),
  trackStock: z.boolean().default(true),
  minStock: z.number().min(0).default(0),
  reorderPoint: z.number().min(0).default(0),
  maxStock: z.number().min(0).nullable().default(null),
  imagePath: z.string().trim().max(400).nullable().default(null),
  active: z.boolean().default(true),
  notes: z.string().trim().max(2000).default(''),
});
export type UpsertItemInput = z.infer<typeof upsertItemSchema>;

export interface UpsertItemResult {
  itemId: string;
  created: boolean;
}

/**
 * Alta de un movimiento de inventario.
 *
 * Es el UNICO camino por el que cambia el stock. Las reglas de Firestore
 * prohiben escribir existencias desde el cliente, asi que no hay puerta trasera
 * ni siquiera manipulando la aplicacion.
 */
export const postMovementSchema = z
  .object({
    tenantId: z.string().trim().min(1).max(64),
    type: z.enum(MOVEMENT_TYPES),
    itemId: z.string().trim().min(1).max(64),
    locationId: z.string().trim().min(1).max(64),
    /** Obligatorio en traspasos. */
    toLocationId: z.string().trim().max(64).nullable().default(null),
    /** Siempre positiva. El sentido lo dan `type` y `direction`. */
    qty: z.number().positive('La cantidad debe ser mayor que cero').max(1_000_000_000),
    /** Presentacion usada al capturar. Vacio = unidad base. */
    packCode: z.string().trim().max(24).nullable().default(null),
    /** Sentido del ajuste. Se ignora en el resto de tipos. */
    direction: z.enum(['increase', 'decrease']).default('increase'),
    lotCode: z.string().trim().max(48).nullable().default(null),
    /** Fecha ISO. El servidor la convierte a Timestamp. */
    expiresAt: z.string().trim().max(32).nullable().default(null),
    /** Obligatorio en entradas. En salidas se usa el promedio actual. */
    unitCost: z.number().min(0).max(1_000_000_000).nullable().default(null),
    reasonId: z.string().trim().max(64).nullable().default(null),
    reference: z.string().trim().max(120).default(''),
    note: z.string().trim().max(500).default(''),
  })
  .superRefine((value, ctx) => {
    if (value.type === 'transfer') {
      if (!value.toLocationId) {
        ctx.addIssue({
          code: 'custom',
          path: ['toLocationId'],
          message: 'Elige el almacen de destino',
        });
      } else if (value.toLocationId === value.locationId) {
        ctx.addIssue({
          code: 'custom',
          path: ['toLocationId'],
          message: 'El destino debe ser distinto del origen',
        });
      }
    }
    if (value.type === 'in' && value.unitCost === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['unitCost'],
        message: 'El costo unitario es obligatorio en una entrada',
      });
    }
  });
export type PostMovementInput = z.infer<typeof postMovementSchema>;

export interface PostMovementResult {
  movementId: string;
  folio: string;
  /** Existencia total del articulo tras el movimiento. */
  balanceQty: number;
  balanceCost: number;
  /** Existencia en la ubicacion afectada. */
  locationQty: number;
}

/** Carga masiva desde CSV. Se procesa por lotes para no exceder la transaccion. */
export const importItemsSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  rows: z
    .array(
      z.object({
        sku: z.string().trim().min(1).max(64),
        name: z.string().trim().min(1).max(160),
        categoryName: z.string().trim().max(80).default(''),
        baseUnit: z.string().trim().max(16).default('pza'),
        barcode: z.string().trim().max(64).default(''),
        cost: z.number().min(0).default(0),
        price: z.number().min(0).default(0),
        minStock: z.number().min(0).default(0),
        reorderPoint: z.number().min(0).default(0),
        /** Existencia inicial. Genera un movimiento de entrada si es > 0. */
        initialQty: z.number().min(0).default(0),
        locationCode: z.string().trim().max(32).default(''),
      }),
    )
    .min(1)
    .max(200, 'Maximo 200 filas por lote'),
});
export type ImportItemsInput = z.infer<typeof importItemsSchema>;

export interface ImportItemsResult {
  created: number;
  updated: number;
  errors: { row: number; sku: string; message: string }[];
}

// ---------------------------------------------------------------- conteos

export const openCountSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  locationId: z.string().trim().min(1).max(64),
  /** Null = contar todo el almacen. */
  categoryId: z.string().trim().max(64).nullish(),
  notes: z.string().trim().max(500).default(''),
});
export type OpenCountInput = z.infer<typeof openCountSchema>;

export interface OpenCountResult {
  countId: string;
  folio: string;
  lineCount: number;
}

/**
 * Aplica un conteo por lotes.
 *
 * Se procesa un numero acotado de lineas por llamada y el cliente repite hasta
 * que no quedan pendientes. Cada linea genera su ajuste con su folio, asi que
 * un conteo de quinientas lineas no cabe en una sola invocacion.
 */
export const applyCountSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  countId: z.string().trim().min(1).max(64),
  /** Motivo con el que se registran los ajustes. */
  reasonId: z.string().trim().max(64).nullish(),
  limit: z.number().int().min(1).max(50).default(25),
});
export type ApplyCountInput = z.infer<typeof applyCountSchema>;

export interface ApplyCountResult {
  processed: number;
  adjustments: number;
  remaining: number;
  /** Lineas cuya existencia cambio entre la foto inicial y la aplicacion. */
  drifted: number;
  done: boolean;
}

export const cancelCountSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  countId: z.string().trim().min(1).max(64),
});
export type CancelCountInput = z.infer<typeof cancelCountSchema>;

// ---------------------------------------------------------------- compras

export const purchaseLineSchema = z.object({
  itemId: z.string().trim().min(1).max(64),
  /** En unidad base. */
  orderedQty: z.number().positive().max(1_000_000_000),
  unitCost: z.number().min(0).max(1_000_000_000),
  notes: z.string().trim().max(240).default(''),
});

/**
 * Guarda una orden de compra completa: cabecera y lineas de una vez.
 *
 * Sustituye las lineas en vez de parchearlas. Una OC son unas decenas de
 * renglones que se editan un par de veces, no un flujo de alta frecuencia:
 * reemplazar es mas simple de razonar que sincronizar altas, bajas y cambios.
 */
export const savePurchaseOrderSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  /** Vacio = nueva. Con id = edicion, solo mientras siga en borrador. */
  poId: z.string().trim().max(64).nullish(),
  supplierId: z.string().trim().min(1, 'Elige el proveedor').max(64),
  locationId: z.string().trim().min(1, 'Elige el almacén de recepción').max(64),
  reference: z.string().trim().max(120).default(''),
  notes: z.string().trim().max(2000).default(''),
  /** Fecha ISO. */
  expectedAt: z.string().trim().max(32).nullish(),
  /** Flete, aduana y maniobras. Se prorratean al recibir. */
  extraCosts: z.number().min(0).max(1_000_000_000).default(0),
  lines: z.array(purchaseLineSchema).min(1, 'Añade al menos un artículo').max(200),
});
export type SavePurchaseOrderInput = z.infer<typeof savePurchaseOrderSchema>;

export interface SavePurchaseOrderResult {
  poId: string;
  folio: string;
  created: boolean;
}

export const sendPurchaseOrderSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  poId: z.string().trim().min(1).max(64),
});
export type SendPurchaseOrderInput = z.infer<typeof sendPurchaseOrderSchema>;

/** Recepcion, total o parcial. Cada linea genera su entrada en el kardex. */
export const receivePurchaseSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  poId: z.string().trim().min(1).max(64),
  lines: z
    .array(
      z.object({
        lineId: z.string().trim().min(1).max(64),
        /** Cantidad que llega ahora, en unidad base. */
        qty: z.number().positive().max(1_000_000_000),
        lotCode: z.string().trim().max(48).nullish(),
        expiresAt: z.string().trim().max(32).nullish(),
      }),
    )
    .min(1, 'Indica qué llegó')
    .max(100),
  reference: z.string().trim().max(120).default(''),
});
export type ReceivePurchaseInput = z.infer<typeof receivePurchaseSchema>;

export interface ReceivePurchaseResult {
  received: number;
  /** Tasa de costos indirectos aplicada, en tanto por uno. */
  extraCostRate: number;
  status: string;
}

export const cancelPurchaseOrderSchema = z.object({
  tenantId: z.string().trim().min(1).max(64),
  poId: z.string().trim().min(1).max(64),
});
export type CancelPurchaseOrderInput = z.infer<typeof cancelPurchaseOrderSchema>;

/** Nombres de las callable. Se usan tal cual en `httpsCallable(fns, NAME)`. */
export const CALLABLE = {
  createTenant: 'createTenant',
  updateTenant: 'updateTenant',
  setTenantStatus: 'setTenantStatus',
  deleteTenant: 'deleteTenant',
  createMember: 'createMember',
  updateMember: 'updateMember',
  removeMember: 'removeMember',
  updateProfile: 'updateProfile',
  createPasswordResetLink: 'createPasswordResetLink',
  // --- inventario ---
  upsertItem: 'upsertItem',
  postMovement: 'postMovement',
  importItems: 'importItems',
  openCount: 'openCount',
  applyCount: 'applyCount',
  cancelCount: 'cancelCount',
  savePurchaseOrder: 'savePurchaseOrder',
  sendPurchaseOrder: 'sendPurchaseOrder',
  receivePurchase: 'receivePurchase',
  cancelPurchaseOrder: 'cancelPurchaseOrder',
} as const;
