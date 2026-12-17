import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Menu, X, UserRound, ShoppingBag, Bell, MapPin, ArrowUpRight } from 'lucide-react'
import { useViewer } from './api'

const entries = [
  ['/', 'Inicio'],
  ['/artesanias', 'Artesanías'],
  ['/agenda', 'Ferias y talleres'],
]
export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Andesfest, inicio">
      andesfest
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 2v20M2 12h20M5 5l14 14M5 19 19 5" />
      </svg>
    </Link>
  )
}
export function Shell() {
  const { data } = useViewer(),
    [open, show] = useState(false),
    loc = useLocation()
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') show(false)
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open])
  const active =
    loc.pathname.startsWith('/eventos') || loc.pathname.startsWith('/inscripcion')
      ? '/agenda'
      : loc.pathname.startsWith('/piezas') || loc.pathname.startsWith('/tiendas')
        ? '/artesanias'
        : ''
  useEffect(() => {
    show(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
    const frame = requestAnimationFrame(() => {
      document.title =
        (document.querySelector('main h1')?.textContent || 'Artesanías y ferias de Ayacucho') +
        ' · Andesfest'
    })
    return () => cancelAnimationFrame(frame)
  }, [loc.pathname])
  return (
    <>
      <a href="#contenido" className="skip">
        Saltar al contenido
      </a>
      <header className="sitehead">
        <div className="wrap head-inner">
          <Logo />
          <nav
            aria-label="Navegación principal"
            id="site-nav"
            className={open ? 'topnav shown' : 'topnav'}
          >
            {entries.map(([url, label]) => (
              <NavLink
                key={url}
                end={url === '/'}
                className={({ isActive }) => (isActive || active === url ? 'active' : '')}
                to={url}
                onClick={() => show(false)}
              >
                {label}
              </NavLink>
            ))}
            {!data?.user && (
              <Link className="only-mobile" to="/iniciar-sesion">
                Iniciar sesión
              </Link>
            )}
          </nav>
          <div className="row head-tools">
            {!data?.user && (
              <Link className="btn outline login-link" to="/iniciar-sesion">
                Iniciar sesión
              </Link>
            )}
            {data?.user && (
              <Link
                className="iconbtn bell"
                to="/cuenta/avisos"
                aria-label={'Avisos sin leer ' + data.unread}
              >
                <Bell />
                {data.unread > 0 && <i />}
              </Link>
            )}
            <Link to="/cuenta" className="account-link" aria-label="Mi cuenta">
              <UserRound />
              <span>{data?.user?.name.split(' ')[0] || 'Mi cuenta'}</span>
            </Link>
            <Link
              to="/bolsa"
              className="bag-link"
              aria-label={'Bolsa, ' + (data?.count ?? 0) + ' piezas'}
            >
              <ShoppingBag />
              <span>Bolsa</span>
              <b>{data?.count ?? 0}</b>
            </Link>
            <button
              className="iconbtn hamburger"
              aria-label="Menú"
              aria-expanded={open}
              aria-controls="site-nav"
              onClick={() => show(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main
        className="wrap"
        id="contenido"
        tabIndex={-1}
        onClick={() => {
          if (open) show(false)
        }}
      >
        <Outlet />
      </main>
      <footer className="sitefoot">
        <div className="wrap">
          <div className="footer-main">
            <div>
              <Logo />
              <p>Artesanías y agenda cultural de Ayacucho, Perú.</p>
            </div>
            <nav aria-label="Enlaces al pie">
              {entries.map(([url, label]) => (
                <Link key={url} to={url}>
                  {label}
                </Link>
              ))}
              <Link to="/cuenta">Mi cuenta</Link>
            </nav>
          </div>
          <div className="footer-note row apart wrap">
            <span>
              <MapPin />
              Ayacucho, Perú
            </span>
            {!import.meta.env.ANDESFEST_WEB && <Link to="/perfiles">
              {data?.cloud ? 'Cloudflare' : 'Entorno local'} · Perfiles de ejemplo <ArrowUpRight />
            </Link>}
          </div>
        </div>
      </footer>
    </>
  )
}
