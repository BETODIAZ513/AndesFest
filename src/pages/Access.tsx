import { Photo } from '../Photo'
import { GoogleAccess } from '../GoogleAccess'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  ShoppingBag,
  Store,
  UserRound,
  CalendarDays,
  ScanLine,
  ShieldCheck,
  Eye,
  EyeOff,
  Mail,
  KeyRound,
  BadgeCheck,
} from 'lucide-react'
import { api, useAction } from '../api'
import { Badge, Button, Forward, Notice, Page, useNext } from '../ui'

const demos = [
  {
    id: 'camila',
    role: 'Compradora',
    name: 'Camila Quispe',
    info: 'Pedido AF-1042, entrada AF-T018 y direcciones de entrega.',
    to: '/cuenta',
    Icon: ShoppingBag,
  },
  {
    id: 'visitante',
    role: 'Comprador',
    name: 'Mateo Paredes',
    info: 'Inscripciones nuevas y cancelación de la manta Churcampa.',
    to: '/cuenta',
    Icon: UserRound,
  },
  {
    id: 'killa',
    role: 'Artesana',
    name: 'Taller Killa',
    info: 'Elena Huamán · Catálogo, pedidos y recojo en A12.',
    to: '/artesano',
    Icon: Store,
  },
  {
    id: 'urpi',
    role: 'Artesana',
    name: 'Taller Urpi',
    info: 'Solicitud de puesto A13 y pago de la reserva.',
    to: '/artesano/puestos',
    Icon: Store,
  },
  {
    id: 'lucia',
    role: 'Organizadora',
    name: 'Lucía Vargas',
    info: 'Ferias, talleres, inscripciones y distribución de puestos.',
    to: '/organizador',
    Icon: CalendarDays,
  },
  {
    id: 'ingreso',
    role: 'Control de ingreso',
    name: 'Julia Prado',
    info: 'Validación de entradas para el taller de cerámica.',
    to: '/ingreso',
    Icon: ScanLine,
  },
  {
    id: 'admin',
    role: 'Administración',
    name: 'Equipo Andesfest',
    info: 'Usuarios, permisos, moderación y reportes.',
    to: '/administracion',
    Icon: ShieldCheck,
  },
]
export function Profiles() {
  const action = useAction(),
    nav = useNavigate(),
    next = useNext()
  return (
    <Page
      title="Perfiles de ejemplo"
      kicker={import.meta.env.ANDESFEST_CLOUD ? 'Cloudflare · Desarrollo' : 'Solo en este equipo'}
      back={['/', 'Volver al inicio']}
      info="Elige un perfil de ejemplo. Al cambiar de perfil se cierra la sesión anterior. Las operaciones se conservan dentro de este entorno."
    >
      <Notice text={action.error} />
      <div className="cards">
        {demos.map(({ id, name, role, info, to, Icon }) => (
          <button
            key={id}
            disabled={action.pending}
            className="card profile-choice"
            onClick={() =>
              action.run(
                () => api('/auth/demo', 'POST', { account: id }),
                () => nav(next.path === '/cuenta' ? to : next.path, { replace: true }),
                true
              )
            }
          >
            <span className="row apart">
              <span className="icon-tile">
                <Icon />
              </span>
              <ArrowRight />
            </span>
            <span className="kicker">{role}</span>
            <strong>{name}</strong>
            <span className="muted">{info}</span>
          </button>
        ))}
      </div>
      <div className="toolbar">
        <Forward to="/iniciar-sesion">Usar mi propia cuenta de desarrollo</Forward>
      </div>
    </Page>
  )
}
const pages = {
  login: ['Iniciar sesión', 'Accede a tus pedidos, entradas y direcciones.'],
  register: ['Crear cuenta', 'Compra piezas y participa en los talleres de Ayacucho.'],
  verify: ['Verificar correo', 'Abre el enlace de confirmación para activar tu cuenta.'],
  recover: ['Recuperar acceso', 'Escribe el correo con el que creaste tu cuenta.'],
  reset: ['Nueva contraseña', 'Elige una contraseña que no uses en otros servicios.'],
}
type Mode = keyof typeof pages
function Password({ label, name, login }: { label: string; name: string; login?: boolean }) {
  const [visible, set] = useState(false)
  return (
    <label>
      {label}
      <span className="input-action">
        <input
          name={name}
          required
          minLength={10}
          type={visible ? 'text' : 'password'}
          autoComplete={login ? 'current-password' : 'new-password'}
          placeholder={login ? 'Tu contraseña' : 'Mínimo 10 caracteres'}
        />
        <button
          type="button"
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  )
}

export function Access({ mode }: { mode: Mode }) {
  const [params] = useSearchParams(),
    nav = useNavigate(),
    action = useAction(),
    next = useNext()
  const token = params.get('token') || ''
  const [email, setEmail] = useState(params.get('correo') ?? ''),
    [role, setRole] = useState('buyer')
  const [sent, setSent] = useState(false),
    [link, setLink] = useState(''),
    [complete, setComplete] = useState(false)
  const login = mode === 'login',
    register = mode === 'register',
    reset = mode === 'reset',
    verify = mode === 'verify'
  const linkPath = (value: string, confirm: boolean) =>
    (confirm ? '/verificar-correo' : '/nueva-contrasena') +
    next.suffix +
    '&token=' +
    encodeURIComponent(value)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget),
      read = (key: string) => String(d.get(key) ?? '')
    const password = read('password'),
      address = email.trim()
    if ((register || reset) && password !== read('confirm')) {
      action.setError('Las contraseñas no coinciden.')
      return
    }
    if (login) {
      void action.run(() => api('/auth/login', 'POST', { email: address, password }), next.go, true)
    } else if (register) {
      void action.run(
        () =>
          api<{ token?: string }>('/auth/register', 'POST', {
            name: read('name'),
            email: address,
            password,
            role,
            shop: read('shop'),
          }),
        (r) => (r.token ? nav(linkPath(r.token, true)) : setSent(true))
      )
    } else if ((verify && token) || reset) {
      void action.run(
        () => api('/auth/consume', 'POST', { token, password: reset ? password : undefined }),
        () => setComplete(true),
        true
      )
    } else {
      void action.run(
        () =>
          api<{ token?: string }>('/auth/link', 'POST', {
            email: address,
            purpose: verify ? 'verify' : 'reset',
          }),
        (r) => {
          setSent(true)
          setLink(r.token ?? '')
        }
      )
    }
  }
  return (
    <div className="auth-layout">
      <section className="stack">
        <Badge tone="lavender">
          {verify || mode === 'recover' ? <Mail /> : login ? <UserRound /> : <KeyRound />}Mi cuenta
        </Badge>
        <div className="stack smallgap">
          <h1>{pages[mode][0]}</h1>
          <p className="muted">{pages[mode][1]}</p>
        </div>
        {(login || (register && role === 'buyer' && !sent)) && <GoogleAccess />}
        {import.meta.env.ANDESFEST_WEB ? null : register && sent ? (
          <div className="stack">
            <Notice
              success
              text="Revisa tu correo y abre el enlace de verificación para activar tu cuenta."
            />
            <Forward to={'/iniciar-sesion' + next.suffix}>Iniciar sesión</Forward>
          </div>
        ) : complete ? (
          <div className="stack">
            <Notice
              success
              text={
                reset
                  ? 'Contraseña actualizada. Las sesiones anteriores se cerraron.'
                  : 'Verificaste tu correo. Ya puedes iniciar sesión. Los permisos de publicación se revisan por separado.'
              }
            />
            <Link className="btn" to={'/iniciar-sesion' + next.suffix}>
              Iniciar sesión
            </Link>
          </div>
        ) : (
          <form className="stack" onSubmit={submit}>
            {register && (
              <>
                <label>
                  Nombre completo
                  <input
                    name="name"
                    required
                    maxLength={100}
                    autoComplete="name"
                    placeholder="Nombres y apellidos"
                  />
                </label>
                <label>
                  Quiero usar Andesfest como
                  <select value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="buyer">Comprador o participante</option>
                    <option value="artisan">Artesano</option>
                    <option value="organizer">Organizador</option>
                  </select>
                </label>
                {role === 'artisan' && (
                  <label>
                    Nombre del taller
                    <input name="shop" maxLength={80} required />
                  </label>
                )}
                {role !== 'buyer' && (
                  <p className="callout inline">
                    <BadgeCheck />
                    La publicación requiere habilitación de Administración después de verificar el
                    correo.
                  </p>
                )}
              </>
            )}
            {!reset && !(verify && token) && (
              <label>
                Correo electrónico
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@ejemplo.pe"
                />
              </label>
            )}
            {(login || reset || register) && (
              <Password
                name="password"
                label={reset ? 'Nueva contraseña' : 'Contraseña'}
                login={login}
              />
            )}
            {(reset || register) && <Password name="confirm" label="Confirmar contraseña" />}
            {login && (
              <Link className="textlink sm" to={'/recuperar-acceso' + next.suffix}>
                Olvidé mi contraseña
              </Link>
            )}
            {verify && token && (
              <div className="callout">
                Este enlace de ejemplo se generó en tu equipo. Se puede usar una vez durante 30 minutos.
              </div>
            )}
            {sent && (
              <div className="stack smallgap">
                <Notice
                  success
                  text={
                    link
                      ? 'Enlace local disponible por 30 minutos.'
                      : 'Si hay una cuenta compatible con esta dirección, recibirá las indicaciones.'
                  }
                />
                {link && (
                  <Link className="btn" to={linkPath(link, verify)}>
                    {verify ? 'Abrir verificación local' : 'Abrir recuperación local'}
                    <ArrowRight />
                  </Link>
                )}
              </div>
            )}
            <Notice text={action.error} />
            <Button type="submit" busy={action.pending} className={sent ? 'outline' : 'large'}>
              {login
                ? 'Iniciar sesión'
                : register
                  ? 'Crear mi cuenta'
                  : reset
                    ? 'Guardar contraseña'
                    : verify && token
                      ? 'Confirmar mi correo'
                      : sent
                        ? 'Generar otro enlace'
                        : 'Generar enlace'}
              <ArrowRight />
            </Button>
            {login && (
              <Link className="btn outline" to={'/perfiles' + next.suffix}>
                Entrar con un perfil de ejemplo
              </Link>
            )}
            {login ? (
              <p>
                ¿Primera vez?{' '}
                <Link className="textlink" to={'/crear-cuenta' + next.suffix}>
                  Crear cuenta
                </Link>
              </p>
            ) : (
              <Link className="textlink sm" to={'/iniciar-sesion' + next.suffix}>
                Volver a iniciar sesión
              </Link>
            )}
            {(login || register || (verify && token)) && (
              <Link to={'/verificar-correo' + next.suffix} className="subtle-link">
                Solicitar otro enlace de verificación
              </Link>
            )}
            {!login && (
              <small>
                En este entorno local se muestra el enlace en pantalla. No se envían correos reales.
              </small>
            )}
          </form>
        )}
      </section>
      <aside className="auth-image">
        <Photo src="/piezas/trenzado.jpg" alt="Detalle del tejido de fibras naturales de Taller Killa" />
        <div>
          <strong>Taller Killa</strong>
          <span>Fibras trenzadas · Huamanga, Ayacucho</span>
        </div>
      </aside>
    </div>
  )
}
