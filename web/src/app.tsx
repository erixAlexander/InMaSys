import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/query';
import { SessionProvider } from '@/features/auth/session';
import {
  PublicOnly,
  RequireAuth,
  RequireSuperAdmin,
  RequireTenant,
  RootRedirect,
  SplashScreen,
} from '@/features/auth/guards';
import { RequireRole } from '@/features/auth/require-role';
import { Toaster } from '@/components/ui/toast';
import { ErrorBoundary } from '@/components/error-boundary';

/**
 * Cada área se carga bajo demanda.
 *
 * Un operador de almacén nunca descarga la consola de plataforma, y al revés.
 * En una app que se abre a diario desde el móvil eso se nota en el arranque.
 */
const LoginPage = lazy(() => import('@/features/auth/login-page'));
const NoAccessPage = lazy(() => import('@/features/auth/no-access-page'));
const NotFoundPage = lazy(() => import('@/features/misc/not-found-page'));
const ProfilePage = lazy(() => import('@/features/account/profile-page'));

const PlatformLayout = lazy(() => import('@/features/platform/platform-layout'));
const TenantsPage = lazy(() => import('@/features/platform/tenants-page'));
const TenantDetailPage = lazy(() => import('@/features/platform/tenant-detail-page'));
const DocsPage = lazy(() => import('@/features/platform/docs/docs-page'));

const TenantLayout = lazy(() => import('@/features/tenant/tenant-layout'));
const DashboardPage = lazy(() => import('@/features/tenant/dashboard-page'));
const TeamPage = lazy(() => import('@/features/tenant/team-page'));
const SettingsPage = lazy(() => import('@/features/tenant/settings-page'));

// --- modulo inventario ---
const ItemsPage = lazy(() => import('@/features/inventory/items-page'));
const CatalogPages = lazy(() => import('@/features/inventory/catalog-routes'));

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <SessionProvider>
            <Suspense fallback={<SplashScreen />}>
              <Routes>
                <Route
                  path="/entrar"
                  element={
                    <PublicOnly>
                      <LoginPage />
                    </PublicOnly>
                  }
                />

                <Route
                  path="/sin-acceso"
                  element={
                    <RequireAuth>
                      <NoAccessPage />
                    </RequireAuth>
                  }
                />

                {/* Consola de plataforma */}
                <Route
                  path="/plataforma"
                  element={
                    <RequireSuperAdmin>
                      <PlatformLayout />
                    </RequireSuperAdmin>
                  }
                >
                  <Route index element={<Navigate to="clientes" replace />} />
                  <Route path="clientes" element={<TenantsPage />} />
                  <Route path="clientes/:tenantId" element={<TenantDetailPage />} />
                  <Route path="documentacion" element={<DocsPage />} />
                  <Route path="documentacion/:slug" element={<DocsPage />} />
                  <Route path="perfil" element={<ProfilePage />} />
                </Route>

                {/* Area de cliente */}
                <Route
                  path="/app"
                  element={
                    <RequireTenant>
                      <TenantLayout />
                    </RequireTenant>
                  }
                >
                  <Route index element={<DashboardPage />} />

                  {/* Modulo inventario */}
                  <Route path="inventario" element={<Navigate to="articulos" replace />} />
                  <Route path="inventario/articulos" element={<ItemsPage />} />
                  <Route path="inventario/*" element={<CatalogPages />} />

                  {/* Modulo administracion */}
                  <Route
                    path="administracion"
                    element={<Navigate to="/app/administracion/equipo" replace />}
                  />
                  <Route
                    path="administracion/equipo"
                    element={
                      <RequireRole min="admin">
                        <TeamPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="administracion/configuracion"
                    element={
                      <RequireRole min="admin">
                        <SettingsPage />
                      </RequireRole>
                    }
                  />

                  {/* Rutas antiguas, por si alguien tiene el enlace guardado */}
                  <Route path="equipo" element={<Navigate to="/app/administracion/equipo" replace />} />
                  <Route
                    path="configuracion"
                    element={<Navigate to="/app/administracion/configuracion" replace />}
                  />

                  <Route path="perfil" element={<ProfilePage />} />
                </Route>

                <Route path="/" element={<RootRedirect />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
            <Toaster />
          </SessionProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
