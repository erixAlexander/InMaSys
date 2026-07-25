/**
 * Modulo Inventario — modelo de datos.
 *
 * Dos decisiones estructurales que atraviesan todo el archivo:
 *
 *  1. COSTEO PROMEDIO PONDERADO. Cada entrada recalcula el costo del articulo.
 *     Cada movimiento guarda el costo con el que se registro y el promedio
 *     resultante, para que el kardex sea auditable sin recalcular nada.
 *
 *  2. LOTES DESDE EL PRINCIPIO. Las existencias no son "cantidad por almacen",
 *     son "cantidad por lote dentro de un almacen". Los articulos sin lote usan
 *     la misma estructura con lote nulo, asi que no hay dos caminos que
 *     mantener ni migracion pendiente el dia que se activen.
 */

// ---------------------------------------------------------------- unidades

/**
 * Unidad base de un articulo. `precision` son los decimales admitidos:
 * las piezas no se parten, los kilos si.
 */
export interface UnitDefinition {
  code: string;
  name: string;
  plural: string;
  precision: number;
}

export const UNITS: UnitDefinition[] = [
  { code: 'pza', name: 'Pieza', plural: 'Piezas', precision: 0 },
  { code: 'kg', name: 'Kilogramo', plural: 'Kilogramos', precision: 3 },
  { code: 'g', name: 'Gramo', plural: 'Gramos', precision: 0 },
  { code: 'l', name: 'Litro', plural: 'Litros', precision: 3 },
  { code: 'ml', name: 'Mililitro', plural: 'Mililitros', precision: 0 },
  { code: 'm', name: 'Metro', plural: 'Metros', precision: 2 },
  { code: 'cm', name: 'Centímetro', plural: 'Centímetros', precision: 1 },
  { code: 'm2', name: 'Metro cuadrado', plural: 'Metros cuadrados', precision: 2 },
  { code: 'm3', name: 'Metro cúbico', plural: 'Metros cúbicos', precision: 3 },
  { code: 'servicio', name: 'Servicio', plural: 'Servicios', precision: 0 },
];

export const UNIT_CODES = UNITS.map((unit) => unit.code);

export function findUnit(code: string): UnitDefinition | undefined {
  return UNITS.find((unit) => unit.code === code);
}

export function unitPrecision(code: string): number {
  return findUnit(code)?.precision ?? 0;
}

/** Redondea a la precision de la unidad. Evita 0.30000000000000004 en el stock. */
export function roundToUnit(value: number, unitCode: string): number {
  const factor = 10 ** unitPrecision(unitCode);
  return Math.round(value * factor) / factor;
}

/**
 * Presentacion de compra o venta: "caja" que equivale a 12 unidades base.
 *
 * Existe porque el almacen compra en caja y despacha en pieza. Sin esto la
 * gente teclea el numero que le cuadra y el inventario deja de reflejar
 * la realidad.
 */
export interface ItemPack {
  code: string;
  label: string;
  /** Cuantas unidades base contiene. Siempre > 0. */
  factor: number;
  barcode: string | null;
}

// ---------------------------------------------------------------- articulos

export const TRACKING_MODES = ['none', 'lot', 'serial'] as const;
export type TrackingMode = (typeof TRACKING_MODES)[number];

export const TRACKING_LABEL: Record<TrackingMode, string> = {
  none: 'Sin trazabilidad',
  lot: 'Por lote y caducidad',
  serial: 'Por número de serie',
};

export const TRACKING_DESCRIPTION: Record<TrackingMode, string> = {
  none: 'Solo cantidades. Suficiente para ferreteria, papeleria o refacciones.',
  lot: 'Cada entrada exige lote y fecha de caducidad. Alimentos, farmacia, química.',
  serial: 'Cada unidad se identifica una a una. Electrónica, equipos, herramienta.',
};

/** /tenants/{tid}/items/{itemId} */
export interface Item<TDate = unknown> {
  id: string;
  sku: string;
  name: string;
  description: string;
  categoryId: string | null;
  categoryName: string | null;
  supplierId: string | null;

  /** Unidad en la que se lleva el stock. Todo se guarda en esta unidad. */
  baseUnit: string;
  packs: ItemPack[];
  /** Codigo principal. Los de las presentaciones viven en cada pack. */
  barcode: string | null;
  /** Todos los codigos del articulo, para buscar por escaneo con una consulta. */
  barcodes: string[];

  tracking: TrackingMode;
  /** Dias de vida util. Sirve para proponer la caducidad al recibir. */
  shelfLifeDays: number | null;

  /** Costo promedio ponderado actual. Lo mantiene el motor de movimientos. */
  cost: number;
  /** Costo de la ultima entrada. Util para detectar variaciones de precio. */
  lastCost: number;
  price: number;

  trackStock: boolean;
  minStock: number;
  /** Cantidad a la que conviene volver a pedir. Va por delante del minimo. */
  reorderPoint: number;
  maxStock: number | null;

  /** Denormalizados: suma de todas las ubicaciones y lotes. */
  totalStock: number;
  totalReserved: number;
  /**
   * Pedido a proveedor y todavia sin recibir.
   *
   * Sirve para no volver a comprar lo que ya viene en camino: es la pregunta
   * que se hace cualquiera al ver un articulo bajo minimo.
   */
  onOrder: number;
  stockValue: number;
  lowStock: boolean;

  imagePath: string | null;
  active: boolean;
  searchTokens: string[];
  notes: string;

  createdAt: TDate;
  updatedAt: TDate;
  createdBy: string;
}

// ---------------------------------------------------------------- catalogos

/** /tenants/{tid}/categories/{categoryId} */
export interface Category<TDate = unknown> {
  id: string;
  name: string;
  parentId: string | null;
  color: string | null;
  itemCount: number;
  createdAt: TDate;
  updatedAt: TDate;
}

export const LOCATION_TYPES = ['warehouse', 'store', 'transit'] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export const LOCATION_TYPE_LABEL: Record<LocationType, string> = {
  warehouse: 'Almacén',
  store: 'Sucursal',
  transit: 'En tránsito',
};

/**
 * /tenants/{tid}/locations/{locationId}
 *
 * El tipo `transit` es una ubicacion virtual: la mercancia que salio de un
 * almacen y todavia no llego al otro tiene que estar contabilizada en algun
 * sitio, o el inventario total deja de cuadrar durante el traslado.
 */
export interface Location<TDate = unknown> {
  id: string;
  name: string;
  code: string;
  address: string;
  type: LocationType;
  isDefault: boolean;
  active: boolean;
  createdAt: TDate;
  updatedAt: TDate;
}

/** /tenants/{tid}/suppliers/{supplierId} */
export interface Supplier<TDate = unknown> {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  taxId: string;
  address: string;
  notes: string;
  active: boolean;
  searchTokens: string[];
  createdAt: TDate;
  updatedAt: TDate;
}

// ---------------------------------------------------------------- lotes

/**
 * /tenants/{tid}/lots/{lotId}
 *
 * El id es determinista: `${itemId}__${codigo normalizado}`. Asi el motor de
 * movimientos puede leerlo directo dentro de una transaccion, sin consultas.
 */
export interface Lot<TDate = unknown> {
  id: string;
  itemId: string;
  itemSku: string;
  code: string;
  expiresAt: TDate | null;
  /** Cantidad viva sumando todas las ubicaciones. Denormalizada. */
  qty: number;
  notes: string;
  createdAt: TDate;
  updatedAt: TDate;
}

/** Normaliza un codigo de lote para poder usarlo dentro de un id de documento. */
export function normalizeLotCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^A-Z0-9._-]/g, '-')
    .slice(0, 48);
}

export function buildLotId(itemId: string, code: string): string {
  return `${itemId}__${normalizeLotCode(code)}`;
}

// ---------------------------------------------------------------- existencias

export const NO_LOT = 'SINLOTE';

/**
 * /tenants/{tid}/stock/{stockId}
 *
 * Coleccion propia y no subcoleccion del articulo: las consultas que de verdad
 * importan cruzan articulos ("que hay en este almacen", "que vence este mes") y
 * desde una subcoleccion cada una necesitaria un indice de grupo.
 *
 * El id es determinista para que la transaccion lo lea sin buscar.
 */
export interface StockLevel<TDate = unknown> {
  id: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  locationId: string;
  locationName: string;
  lotId: string | null;
  lotCode: string | null;
  expiresAt: TDate | null;
  qty: number;
  /** Apartado por pedidos u ordenes. Disponible = qty - reserved. */
  reserved: number;
  updatedAt: TDate;
}

export function buildStockId(
  itemId: string,
  locationId: string,
  lotCode: string | null,
): string {
  const lotPart = lotCode ? normalizeLotCode(lotCode) : NO_LOT;
  return `${itemId}__${locationId}__${lotPart}`;
}

// ---------------------------------------------------------------- movimientos

export const MOVEMENT_TYPES = ['in', 'out', 'adjust', 'transfer'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const MOVEMENT_TYPE_LABEL: Record<MovementType, string> = {
  in: 'Entrada',
  out: 'Salida',
  adjust: 'Ajuste',
  transfer: 'Traspaso',
};

/** Prefijo del folio consecutivo por tipo. */
export const MOVEMENT_FOLIO_PREFIX: Record<MovementType, string> = {
  in: 'ENT',
  out: 'SAL',
  adjust: 'AJU',
  transfer: 'TRA',
};

/**
 * /tenants/{tid}/movements/{movementId} — el kardex.
 *
 * Documento inmutable: las reglas prohiben modificarlo y borrarlo. Un error se
 * corrige con un movimiento inverso, nunca reescribiendo el historial.
 *
 * Guarda nombres ademas de ids a proposito: el kardex debe poder leerse dentro
 * de cinco anos aunque el articulo se haya renombrado o borrado.
 */
export interface Movement<TDate = unknown> {
  id: string;
  folio: string;
  type: MovementType;

  itemId: string;
  itemSku: string;
  itemName: string;
  baseUnit: string;

  locationId: string;
  locationName: string;
  toLocationId: string | null;
  toLocationName: string | null;

  lotId: string | null;
  lotCode: string | null;
  expiresAt: TDate | null;

  /** Siempre positiva, en unidad base. El sentido lo da `sign`. */
  qty: number;
  /**
   * +1 suma, -1 resta, 0 no altera el total.
   *
   * Existe porque `type` no basta: un ajuste puede ir en los dos sentidos, y un
   * traspaso mueve cantidad entre ubicaciones sin cambiar el total del
   * articulo. Con este campo, recalcular el saldo es una multiplicacion.
   */
  sign: 1 | -1 | 0;
  /** Presentacion usada al capturar, si no fue la unidad base. */
  packCode: string | null;
  packQty: number | null;

  unitCost: number;
  totalCost: number;

  /** Existencia y costo promedio del articulo DESPUES del movimiento. */
  balanceQty: number;
  balanceCost: number;

  reasonId: string | null;
  reasonLabel: string | null;
  reference: string;
  note: string;

  userId: string;
  userEmail: string;
  createdAt: TDate;
}

// ---------------------------------------------------------------- motivos

/**
 * /tenants/{tid}/reasons/{reasonId}
 *
 * Un ajuste sin motivo es un agujero contable, y es lo primero que pregunta un
 * auditor. Por eso los motivos son un catalogo y no texto libre.
 */
export interface MovementReason<TDate = unknown> {
  id: string;
  label: string;
  type: MovementType;
  active: boolean;
  createdAt: TDate;
}

/** Motivos que se crean con la cuenta, para que nadie arranque en blanco. */
export const DEFAULT_REASONS: { label: string; type: MovementType }[] = [
  { label: 'Compra a proveedor', type: 'in' },
  { label: 'Devolución de cliente', type: 'in' },
  { label: 'Producción terminada', type: 'in' },
  { label: 'Venta', type: 'out' },
  { label: 'Consumo interno', type: 'out' },
  { label: 'Devolución a proveedor', type: 'out' },
  { label: 'Merma o caducidad', type: 'out' },
  { label: 'Robo o extravío', type: 'out' },
  { label: 'Conteo físico', type: 'adjust' },
  { label: 'Corrección de captura', type: 'adjust' },
  { label: 'Traspaso entre almacenes', type: 'transfer' },
];

// ---------------------------------------------------------------- conteos

export const COUNT_STATUSES = ['open', 'applied', 'cancelled'] as const;
export type CountStatus = (typeof COUNT_STATUSES)[number];

export const COUNT_STATUS_LABEL: Record<CountStatus, string> = {
  open: 'En captura',
  applied: 'Aplicado',
  cancelled: 'Cancelado',
};

/**
 * /tenants/{tid}/counts/{countId} — conteo fisico.
 *
 * Al abrirlo se toma una foto de las existencias del almacen. Esa foto es la
 * hoja de trabajo, no el inventario: capturar cantidades no mueve nada. Solo al
 * aplicar el conteo se generan los ajustes, cada uno con su linea de kardex.
 */
export interface StockCount<TDate = unknown> {
  id: string;
  folio: string;
  locationId: string;
  locationName: string;
  /** Null = todo el almacen. */
  categoryId: string | null;
  categoryName: string | null;
  status: CountStatus;
  /** Cuantas lineas tenia la foto inicial. */
  lineCount: number;
  /** Lineas ya aplicadas. Sirve para reanudar si el proceso se corta. */
  appliedLines: number;
  /** Ajustes generados al aplicar. */
  adjustments: number;
  notes: string;
  createdAt: TDate;
  createdBy: string;
  createdByEmail: string;
  appliedAt: TDate | null;
  appliedBy: string | null;
}

/**
 * /tenants/{tid}/counts/{countId}/lines/{lineId}
 *
 * El id de la linea es el mismo que el de la existencia, para que aplicar el
 * conteo sea una lectura directa y no una busqueda.
 */
export interface StockCountLine<TDate = unknown> {
  id: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  baseUnit: string;
  lotId: string | null;
  lotCode: string | null;
  expiresAt: TDate | null;
  /** Existencia en el momento de abrir el conteo. */
  expectedQty: number;
  /** Null mientras nadie la haya contado. */
  countedQty: number | null;
  countedAt: TDate | null;
  countedBy: string | null;
  /** Se marca al generar su ajuste, para poder reanudar por lotes. */
  applied: boolean;
}

export const COUNT_FOLIO_PREFIX = 'CON';

// ---------------------------------------------------------------- compras

export const PURCHASE_STATUSES = ['draft', 'sent', 'partial', 'received', 'cancelled'] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

export const PURCHASE_STATUS_LABEL: Record<PurchaseStatus, string> = {
  draft: 'Borrador',
  sent: 'Enviada',
  partial: 'Recibida en parte',
  received: 'Recibida',
  cancelled: 'Cancelada',
};

export const PURCHASE_FOLIO_PREFIX = 'OC';

/**
 * /tenants/{tid}/purchaseOrders/{poId}
 *
 * `extraCosts` son los costos indirectos de la compra: flete, aduana, maniobras.
 * No son mercancia, pero forman parte de lo que cuesta tenerla en el almacen.
 * Al recibir se reparten entre las lineas, asi que el costo promedio refleja lo
 * que de verdad se pago. Ignorarlos es la forma mas comun de vender por debajo
 * del costo sin darse cuenta.
 */
export interface PurchaseOrder<TDate = unknown> {
  id: string;
  folio: string;
  supplierId: string;
  supplierName: string;
  /** Almacen donde se espera la mercancia. */
  locationId: string;
  locationName: string;
  status: PurchaseStatus;
  /** Numero de pedido o cotizacion del proveedor. */
  reference: string;
  notes: string;
  expectedAt: TDate | null;

  /** Suma de las lineas, sin costos indirectos. */
  subtotal: number;
  extraCosts: number;
  total: number;

  lineCount: number;
  /** Lineas completamente recibidas. */
  receivedLines: number;

  createdAt: TDate;
  createdBy: string;
  createdByEmail: string;
  updatedAt: TDate;
  sentAt: TDate | null;
  closedAt: TDate | null;
}

/** /tenants/{tid}/purchaseOrders/{poId}/lines/{lineId} */
export interface PurchaseOrderLine<TDate = unknown> {
  id: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  baseUnit: string;
  /** En unidad base. La presentacion se resuelve al capturar. */
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  notes: string;
  createdAt: TDate;
}

/**
 * Reparte los costos indirectos entre las lineas, en proporcion a su valor.
 *
 * Una linea que representa el 30 % del importe carga con el 30 % del flete. Es
 * el criterio estandar y el unico que no exige datos que nadie captura, como el
 * peso o el volumen de cada articulo.
 */
export function extraCostRate(subtotal: number, extraCosts: number): number {
  if (subtotal <= 0 || extraCosts <= 0) return 0;
  return extraCosts / subtotal;
}

/** Costo unitario con su parte de flete y aduana ya incorporada. */
export function landedUnitCost(unitCost: number, rate: number): number {
  return round2(unitCost * (1 + rate));
}

// ---------------------------------------------------------------- contadores

/** /tenants/{tid}/counters/{counterId} — folios consecutivos. */
export interface Counter<TDate = unknown> {
  value: number;
  updatedAt: TDate;
}

export function formatFolio(prefix: string, value: number): string {
  return `${prefix}-${String(value).padStart(6, '0')}`;
}

// ---------------------------------------------------------------- costeo

export interface AverageCostResult {
  qty: number;
  cost: number;
}

/**
 * Promedio ponderado tras una entrada.
 *
 *   (existencia * costo actual + entrada * costo de entrada) / total
 *
 * Casos que hay que tratar aparte, y que son los que rompen las
 * implementaciones ingenuas:
 *  - Existencia previa negativa o cero: el promedio pasa a ser el costo de
 *    entrada, porque no hay nada valorizado con que promediar.
 *  - Costo de entrada cero (donacion, muestra): se respeta y diluye el
 *    promedio. Es el comportamiento contable correcto.
 */
export function applyAverageCost(
  currentQty: number,
  currentCost: number,
  incomingQty: number,
  incomingCost: number,
): AverageCostResult {
  const nextQty = currentQty + incomingQty;
  if (nextQty <= 0) return { qty: nextQty, cost: incomingCost };
  if (currentQty <= 0) return { qty: nextQty, cost: incomingCost };

  const value = currentQty * currentCost + incomingQty * incomingCost;
  return { qty: nextQty, cost: round2(value / nextQty) };
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// ---------------------------------------------------------------- busqueda

/**
 * Genera prefijos para buscar dentro de Firestore sin servicio externo.
 *
 * Funciona bien hasta unos 10 000 articulos por cuenta. Mas alla, el limite no
 * es el numero de tokens sino el coste de las consultas: tocaria un buscador
 * dedicado.
 */
export function buildSearchTokens(...sources: (string | null | undefined)[]): string[] {
  const tokens = new Set<string>();

  for (const source of sources) {
    if (!source) continue;
    const normalized = source
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[^a-z0-9\s-]/g, ' ');

    for (const word of normalized.split(/[\s-]+/)) {
      if (word.length < 2) continue;
      for (let end = 2; end <= Math.min(word.length, 12); end++) {
        tokens.add(word.slice(0, end));
      }
    }
  }

  // Tope duro: el documento no debe crecer sin control.
  return Array.from(tokens).slice(0, 80);
}
