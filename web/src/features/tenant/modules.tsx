import {
  ArrowLeftRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarClock,
  ClipboardList,
  Coins,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Package,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Tags,
  TrendingDown,
  Truck,
  Users,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@shared/roles';
import type { ModuleKey } from '@shared/tenant';

export interface SubModule {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Rol minimo para verlo. Higiene de interfaz; la seguridad esta en las reglas. */
  minRole?: Role;
  /** Todavia no construido. Se muestra apagado en vez de esconderse. */
  soon?: boolean;
}

export interface SubModuleGroup {
  title: string;
  items: SubModule[];
}

export interface ModuleDefinition {
  key: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** A donde lleva el modulo al entrar. */
  to: string;
  /** Prefijo de ruta que lo marca como activo. */
  match: string;
  /** Modulo del plan que debe estar habilitado en la cuenta. */
  requires?: ModuleKey;
  minRole?: Role;
  /** Sin grupos, el modulo es un enlace directo y no abre mega menu. */
  groups?: SubModuleGroup[];
}

/**
 * Mapa de modulos del producto.
 *
 * Es la fuente unica de la navegacion: el mega menu, el resaltado del modulo
 * activo y el filtrado por rol salen todos de aqui. Anadir un submodulo es
 * anadir una entrada, no tocar tres componentes.
 */
export const MODULE_MAP: ModuleDefinition[] = [
  {
    key: 'home',
    label: 'Inicio',
    description: 'Resumen de la actividad de tu cuenta.',
    icon: LayoutDashboard,
    to: '/app',
    match: '/app',
  },
  {
    key: 'inventory',
    label: 'Inventario',
    description: 'Artículos, existencias, movimientos y almacenes.',
    icon: Boxes,
    to: '/app/inventario/articulos',
    match: '/app/inventario',
    requires: 'inventory',
    groups: [
      {
        title: 'Catálogo',
        items: [
          {
            to: '/app/inventario/articulos',
            label: 'Artículos',
            description: 'SKU, códigos, costos y mínimos',
            icon: Package,
          },
          {
            to: '/app/inventario/categorias',
            label: 'Categorías',
            description: 'Organización del catálogo',
            icon: Tags,
          },
          {
            to: '/app/inventario/almacenes',
            label: 'Almacenes',
            description: 'Bodegas, sucursales y tránsito',
            icon: Warehouse,
            minRole: 'admin',
          },
          {
            to: '/app/inventario/proveedores',
            label: 'Proveedores',
            description: 'A quién le compras',
            icon: Truck,
          },
        ],
      },
      {
        title: 'Operación',
        items: [
          {
            to: '/app/inventario/entradas',
            label: 'Entradas',
            description: 'Recepción de mercancía',
            icon: ArrowDownToLine,
          },
          {
            to: '/app/inventario/salidas',
            label: 'Salidas',
            description: 'Ventas y consumos',
            icon: ArrowUpFromLine,
          },
          {
            to: '/app/inventario/ajustes',
            label: 'Ajustes',
            description: 'Correcciones con motivo',
            icon: SlidersHorizontal,
          },
          {
            to: '/app/inventario/traspasos',
            label: 'Traspasos',
            description: 'Movimiento entre almacenes',
            icon: ArrowLeftRight,
          },
          {
            to: '/app/inventario/conteos',
            label: 'Conteos físicos',
            description: 'Inventario cíclico',
            icon: ClipboardList,
          },
          {
            to: '/app/inventario/compras',
            label: 'Órdenes de compra',
            description: 'Qué pediste y qué falta llegar',
            icon: ShoppingCart,
          },
        ],
      },
      {
        title: 'Análisis',
        items: [
          {
            to: '/app/inventario/existencias',
            label: 'Existencias',
            description: 'Qué hay y dónde está',
            icon: ListChecks,
          },
          {
            to: '/app/inventario/kardex',
            label: 'Kardex',
            description: 'Historial de movimientos',
            icon: ScrollText,
          },
          {
            to: '/app/inventario/bajo-minimo',
            label: 'Bajo mínimo',
            description: 'Qué hay que reponer',
            icon: TrendingDown,
          },
          {
            to: '/app/inventario/caducidades',
            label: 'Caducidades',
            description: 'Vencido y por vencer',
            icon: CalendarClock,
          },
          {
            to: '/app/inventario/valorizacion',
            label: 'Valorización',
            description: 'Cuánto vale tu inventario',
            icon: Coins,
          },
        ],
      },
    ],
  },
  {
    key: 'admin',
    label: 'Administración',
    description: 'Personas, permisos y configuración de la cuenta.',
    icon: Settings,
    to: '/app/administracion/equipo',
    match: '/app/administracion',
    minRole: 'admin',
    groups: [
      {
        title: 'Personas',
        items: [
          {
            to: '/app/administracion/equipo',
            label: 'Equipo',
            description: 'Usuarios, roles y accesos',
            icon: Users,
            minRole: 'admin',
          },
          {
            to: '/app/administracion/roles',
            label: 'Roles y permisos',
            description: 'Permisos a la medida',
            icon: ShieldCheck,
            minRole: 'admin',
            soon: true,
          },
          {
            to: '/app/administracion/horarios',
            label: 'Horarios',
            description: 'Cuándo puede entrar cada quien',
            icon: MapPin,
            minRole: 'admin',
            soon: true,
          },
        ],
      },
      {
        title: 'Cuenta',
        items: [
          {
            to: '/app/administracion/configuracion',
            label: 'Configuración',
            description: 'Moneda, zona horaria y contacto',
            icon: Settings,
            minRole: 'admin',
          },
          {
            to: '/app/administracion/automatizaciones',
            label: 'Automatizaciones',
            description: 'Alertas y tareas programadas',
            icon: SlidersHorizontal,
            minRole: 'admin',
            soon: true,
          },
        ],
      },
    ],
  },
];
