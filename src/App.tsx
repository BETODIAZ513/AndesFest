import { Component, lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation, Link } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { ShieldAlert } from 'lucide-react'
import type { Role } from '../shared/model'
import { queryClient, Remote, useViewer } from './api'
import { Shell } from './Shell'
import { Empty, Forward } from './ui'
import { Home, Catalog, Storefront, Detail } from './pages/Market'
import { Access, Profiles } from './pages/Access'
import { Account, Addresses, EditProfile, Inbox } from './pages/Account'
import { Basket, Confirmation, Payment } from './pages/Checkout'
import { Orders, OrderDetail, Receipts, Tracking, Cancellation } from './pages/Orders'
import { Agenda, EventDetail, Enrol, MapPage, TicketPage } from './pages/Agenda'

const Seller = lazy(() => import('./pages/Seller').then((m) => ({ default: m.Seller })))
const Products = lazy(() => import('./pages/Seller').then((m) => ({ default: m.Products })))
const EditProduct = lazy(() => import('./pages/Seller').then((m) => ({ default: m.EditProduct })))
const RequestBooth = lazy(() => import('./pages/Seller').then((m) => ({ default: m.RequestBooth })))
const Organizer = lazy(() => import('./pages/Organizer').then((m) => ({ default: m.Organizer })))
const ManageBooths = lazy(() => import('./pages/Organizer').then((m) => ({ default: m.ManageBooths })))
const EditEvent = lazy(() => import('./pages/Organizer').then((m) => ({ default: m.EditEvent })))
const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })))
const UsersPage = lazy(() => import('./pages/Admin').then((m) => ({ default: m.UsersPage })))
const CatalogAdmin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.CatalogAdmin })))
const HistoryPage = lazy(() => import('./pages/Reports').then((m) => ({ default: m.HistoryPage })))
const Reports = lazy(() => import('./pages/Reports').then((m) => ({ default: m.Reports })))
const Gate = lazy(() => import('./pages/Gate').then((m) => ({ default: m.Gate })))

function Protect({ roles }: { roles?: Role[] }) {
  const me = useViewer(),
    loc = useLocation()
  return (
    <Remote query={me}>
      {({ user }) => {
        if (!user)
          return (
            <Navigate
              replace
              to={'/iniciar-sesion?seguir=' + encodeURIComponent(loc.pathname + loc.search)}
            />
          )
        if (roles && !roles.includes(user.role))
          return (
            <Empty icon={<ShieldAlert />} title="Este perfil no tiene permiso">
              <Forward to="/cuenta">Mi cuenta</Forward>
              {!import.meta.env.ANDESFEST_WEB && <Forward to="/perfiles">Cambiar perfil local</Forward>}
            </Empty>
          )
        return <Outlet key={user.id + user.role} />
      }}
    </Remote>
  )
}
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <div className="empty">
        <h2>No pudimos mostrar la página</h2>
        <a href="/" className="btn">
          Regresar a Andesfest
        </a>
      </div>
    ) : (
      this.props.children
    )
  }
}
function RoutesAndesfest() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        <Route path="artesanias" element={<Catalog />} />
        <Route path="tiendas/:id" element={<Storefront />} />
        <Route path="piezas/:id" element={<Detail />} />
        <Route path="agenda" element={<Agenda />} />
        <Route path="eventos/:id" element={<EventDetail />} />
        <Route path="eventos/:id/mapa" element={<MapPage />} />
        <Route path="iniciar-sesion" element={<Access key="login" mode="login" />} />
        {import.meta.env.ANDESFEST_WEB ? (
          <Route path=":authPage" element={<Navigate to="/iniciar-sesion" replace />} />
        ) : <>
        <Route path="crear-cuenta" element={<Access key="register" mode="register" />} />
        <Route path="verificar-correo" element={<Access key="verify" mode="verify" />} />
        <Route path="recuperar-acceso" element={<Access key="recover" mode="recover" />} />
        <Route path="nueva-contrasena" element={<Access key="reset" mode="reset" />} />
        <Route path="perfiles" element={<Profiles />} />
        </>}
        <Route element={<Protect />}>
          <Route path="cuenta" element={<Account />} />
          <Route path="cuenta/editar" element={<EditProfile />} />
          <Route path="cuenta/avisos" element={<Inbox />} />
          <Route path="direcciones" element={<Addresses />} />
          <Route path="bolsa" element={<Basket />} />
          <Route path="envio" element={<Basket shipping />} />
          <Route path="pago/:id" element={<Payment />} />
          <Route path="confirmacion/:id" element={<Confirmation />} />
          <Route path="pedidos" element={<Orders />} />
          <Route path="pedidos/:id" element={<OrderDetail />} />
          <Route path="pedidos/:id/envio" element={<Tracking />} />
          <Route path="pedidos/:id/cancelar" element={<Cancellation />} />
          <Route path="comprobantes" element={<Receipts />} />
          <Route path="inscripcion/:id" element={<Enrol />} />
          <Route path="entradas/:id" element={<TicketPage />} />
        </Route>
        <Route element={<Protect roles={['artisan']} />}>
          <Route path="artesano" element={<Seller />} />
          <Route path="artesano/productos" element={<Products />} />
          <Route path="artesano/productos/:id" element={<EditProduct />} />
          <Route path="artesano/puestos" element={<RequestBooth />} />
        </Route>
        <Route element={<Protect roles={['organizer']} />}>
          <Route path="organizador" element={<Organizer />} />
          <Route path="organizador/eventos/:id" element={<EditEvent />} />
          <Route path="organizador/puestos" element={<ManageBooths />} />
        </Route>
        <Route element={<Protect roles={['organizer', 'gate']} />}>
          <Route path="ingreso" element={<Gate />} />
        </Route>
        <Route element={<Protect roles={['organizer', 'artisan']} />}>
          <Route path="gestion/pedidos" element={<Orders merchant />} />
        </Route>
        <Route element={<Protect roles={['organizer', 'artisan', 'admin']} />}>
          <Route path="reportes" element={<Reports />} />
        </Route>
        <Route element={<Protect roles={['admin']} />}>
          <Route path="administracion" element={<Admin />} />
          <Route path="administracion/usuarios" element={<UsersPage />} />
          <Route path="administracion/publicaciones" element={<CatalogAdmin />} />
          <Route path="administracion/historial" element={<HistoryPage />} />
        </Route>
        <Route
          path="*"
          element={
            <Empty title="No encontramos esta página">
              <Link className="btn" to="/">
                Volver al inicio
              </Link>
            </Empty>
          }
        />
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <Boundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Suspense
            fallback={
              <div className="loading">
                <i />
                Cargando…
              </div>
            }
          >
            <RoutesAndesfest />
          </Suspense>
        </BrowserRouter>
      </QueryClientProvider>
    </Boundary>
  )
}
