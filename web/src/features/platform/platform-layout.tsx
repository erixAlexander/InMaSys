import { BookText, Building2, CreditCard, LineChart } from 'lucide-react';
import { AppShell, FlatNav, type NavSection } from '@/components/layout/app-shell';

const SECTIONS: NavSection[] = [
  {
    items: [
      { to: '/plataforma/clientes', label: 'Clientes', icon: Building2 },
      // Solo existe en la consola de plataforma: el area de cliente no la ve.
      { to: '/plataforma/documentacion', label: 'Documentación', icon: BookText },
    ],
  },
  {
    title: 'Próximamente',
    items: [
      {
        to: '/plataforma/facturacion',
        label: 'Facturación',
        icon: CreditCard,
        disabled: true,
        badge: 'Pronto',
      },
      {
        to: '/plataforma/metricas',
        label: 'Métricas',
        icon: LineChart,
        disabled: true,
        badge: 'Pronto',
      },
    ],
  },
];

/**
 * Consola de plataforma.
 *
 * Navegación plana y no modular: son dos secciones, y un mega menú para dos
 * entradas sería ceremonia sin función. Identidad en negro para no confundirla
 * de un vistazo con la cuenta de un cliente.
 */
export default function PlatformLayout() {
  return (
    <AppShell
      homeTo="/plataforma/clientes"
      profileTo="/plataforma/perfil"
      workspace={{ name: 'Plataforma', caption: 'Consola interna', accent: 'ink' }}
      renderNav={({ onNavigate }) => <FlatNav sections={SECTIONS} onNavigate={onNavigate} />}
    />
  );
}
