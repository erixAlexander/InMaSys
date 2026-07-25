import { Boxes, ArrowLeftRight, Warehouse, Tags, Truck } from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Panel, PanelBody } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';

const PIECES = [
  {
    icon: Boxes,
    title: 'Catálogo de artículos',
    description: 'SKU, código de barras, costo, precio y mínimos por artículo.',
  },
  {
    icon: Warehouse,
    title: 'Existencias por almacén',
    description: 'Cantidad real en cada bodega o sucursal, no un total difuso.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Kardex de movimientos',
    description: 'Entradas, salidas, ajustes y traspasos con historial inmutable.',
  },
  {
    icon: Tags,
    title: 'Categorías',
    description: 'Organización jerárquica para filtrar y reportar.',
  },
  {
    icon: Truck,
    title: 'Proveedores',
    description: 'A quién le compras cada artículo y a qué costo.',
  },
];

/**
 * Marcador del módulo de inventario.
 *
 * El esquema, las reglas y los índices de estas colecciones ya están
 * desplegados; lo que falta es la interfaz. Se enseña lo que viene en vez de
 * una pantalla vacía para que la cuenta no parezca rota.
 */
export default function InventoryPage() {
  return (
    <>
      <PageHeader
        title="Inventario"
        description="El módulo está habilitado en tu cuenta y la interfaz llega en la próxima entrega."
        actions={<Badge tone="brand">En desarrollo</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PIECES.map((piece) => {
          const Icon = piece.icon;
          return (
            <Panel key={piece.title}>
              <PanelBody>
                <span
                  className="flex size-9 items-center justify-center rounded-md bg-subtle text-ink-muted"
                  aria-hidden
                >
                  <Icon className="size-4.5" />
                </span>
                <h3 className="mt-3.5 text-[13px] font-semibold text-ink">{piece.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
                  {piece.description}
                </p>
              </PanelBody>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
