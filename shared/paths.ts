/**
 * Rutas de Firestore en un solo lugar.
 *
 * Regla del proyecto: ningun string de coleccion se escribe a mano fuera de aqui.
 * Si manana el modulo cambia de sitio, se cambia en un archivo.
 */

export const COL = {
  /** Cuentas cliente. Raiz de todo el dato de negocio. */
  tenants: 'tenants',
  /** Indice global uid -> tenant, para resolver el destino tras el login. */
  users: 'users',
  /** Reserva de slugs unicos de tenant. */
  slugs: 'slugs',
  /** Configuracion y catalogos de plataforma (planes, feature flags). */
  platform: 'platform',
  /** Notas internas de la consola de plataforma. Solo super admin. */
  platformNotes: 'platformNotes',
} as const;

/** Subcolecciones bajo /tenants/{tenantId} */
export const SUB = {
  members: 'members',
  auditLogs: 'auditLogs',
  counters: 'counters',
  // --- modulo inventario ---
  items: 'items',
  categories: 'categories',
  locations: 'locations',
  suppliers: 'suppliers',
  movements: 'movements',
  /** Lotes con caducidad. Id determinista: `${itemId}__${codigo}`. */
  lots: 'lots',
  /**
   * Existencias. Coleccion propia y no subcoleccion del articulo: las consultas
   * que importan cruzan articulos (que hay en un almacen, que vence este mes).
   */
  stock: 'stock',
  /** Motivos de movimiento. Un ajuste sin motivo es un agujero contable. */
  reasons: 'reasons',
  /** Conteos fisicos. Su subcoleccion `lines` es la hoja de trabajo. */
  counts: 'counts',
  countLines: 'lines',
  /** Ordenes de compra y sus lineas. */
  purchaseOrders: 'purchaseOrders',
  purchaseLines: 'lines',
} as const;

export const paths = {
  tenants: () => COL.tenants,
  tenant: (tenantId: string) => `${COL.tenants}/${tenantId}`,

  users: () => COL.users,
  user: (uid: string) => `${COL.users}/${uid}`,

  slug: (slug: string) => `${COL.slugs}/${slug}`,

  platformNotes: () => COL.platformNotes,
  platformNote: (noteId: string) => `${COL.platformNotes}/${noteId}`,

  members: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.members}`,
  member: (tenantId: string, uid: string) => `${COL.tenants}/${tenantId}/${SUB.members}/${uid}`,

  auditLogs: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.auditLogs}`,
  counters: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.counters}`,

  items: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.items}`,
  item: (tenantId: string, itemId: string) => `${COL.tenants}/${tenantId}/${SUB.items}/${itemId}`,

  stock: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.stock}`,
  stockDoc: (tenantId: string, stockId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.stock}/${stockId}`,

  lots: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.lots}`,
  lot: (tenantId: string, lotId: string) => `${COL.tenants}/${tenantId}/${SUB.lots}/${lotId}`,

  categories: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.categories}`,
  category: (tenantId: string, categoryId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.categories}/${categoryId}`,

  locations: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.locations}`,
  location: (tenantId: string, locationId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.locations}/${locationId}`,

  suppliers: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.suppliers}`,
  supplier: (tenantId: string, supplierId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.suppliers}/${supplierId}`,

  reasons: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.reasons}`,

  counts: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.counts}`,
  count: (tenantId: string, countId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.counts}/${countId}`,
  countLines: (tenantId: string, countId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.counts}/${countId}/${SUB.countLines}`,
  countLine: (tenantId: string, countId: string, lineId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.counts}/${countId}/${SUB.countLines}/${lineId}`,

  purchaseOrders: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.purchaseOrders}`,
  purchaseOrder: (tenantId: string, poId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.purchaseOrders}/${poId}`,
  purchaseLines: (tenantId: string, poId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.purchaseOrders}/${poId}/${SUB.purchaseLines}`,
  purchaseLine: (tenantId: string, poId: string, lineId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.purchaseOrders}/${poId}/${SUB.purchaseLines}/${lineId}`,

  movements: (tenantId: string) => `${COL.tenants}/${tenantId}/${SUB.movements}`,
  counter: (tenantId: string, counterId: string) =>
    `${COL.tenants}/${tenantId}/${SUB.counters}/${counterId}`,
} as const;
