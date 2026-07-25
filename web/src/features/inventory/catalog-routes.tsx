import { Route, Routes } from 'react-router-dom';
import { RequireRole } from '@/features/auth/require-role';
import { CategoriesPage, LocationsPage, SuppliersPage } from './catalog-pages';
import { AdjustPage, InboundPage, OutboundPage, TransferPage } from './movement-page';
import { KardexPage, LowStockPage, StockPage, ValuationPage } from './reports-pages';
import { CountDetailPage, CountsPage } from './counts-page';
import { ExpiryPage } from './expiry-page';
import { PurchaseDetailPage, PurchaseEditorPage, PurchasesPage } from './purchases-page';

/**
 * Rutas del modulo de inventario que no son el catalogo de articulos.
 *
 * Agrupadas en un solo trozo de codigo para que la app no descargue una docena
 * de paquetes minusculos: son pantallas que comparten componentes y datos.
 */
export default function CatalogRoutes() {
  return (
    <Routes>
      {/* Catalogo */}
      <Route path="categorias" element={<CategoriesPage />} />
      <Route
        path="almacenes"
        element={
          <RequireRole min="admin">
            <LocationsPage />
          </RequireRole>
        }
      />
      <Route path="proveedores" element={<SuppliersPage />} />

      {/* Operacion */}
      <Route path="entradas" element={<InboundPage />} />
      <Route path="salidas" element={<OutboundPage />} />
      <Route path="ajustes" element={<AdjustPage />} />
      <Route path="traspasos" element={<TransferPage />} />
      <Route path="conteos" element={<CountsPage />} />
      <Route path="conteos/:countId" element={<CountDetailPage />} />

      {/* Compras */}
      <Route path="compras" element={<PurchasesPage />} />
      <Route path="compras/nueva" element={<PurchaseEditorPage />} />
      <Route path="compras/:poId" element={<PurchaseDetailPage />} />

      {/* Analisis */}
      <Route path="existencias" element={<StockPage />} />
      <Route path="kardex" element={<KardexPage />} />
      <Route path="bajo-minimo" element={<LowStockPage />} />
      <Route path="caducidades" element={<ExpiryPage />} />
      <Route path="valorizacion" element={<ValuationPage />} />
    </Routes>
  );
}
