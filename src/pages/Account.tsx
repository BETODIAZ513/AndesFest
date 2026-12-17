import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Bell,
  LogOut,
  MapPin,
  Pencil,
  ReceiptText,
  ShoppingBag,
  Trash2,
  Plus,
  Ticket,
  ArrowRight,
} from 'lucide-react'
import {
  type Address,
  type Summary,
  type Notice as InboxItem,
  roleNames,
  money,
  dateTime,
} from '../../shared/model'
import { api, form, Remote, useAction, useData, useViewer } from '../api'
import { Button, Page, Badge, Notice, Forward, Empty, OrderBadge, Modal } from '../ui'

const panels = {
  artisan: '/artesano',
  organizer: '/organizador',
  admin: '/administracion',
  gate: '/ingreso',
  buyer: '/cuenta',
}
export function Account() {
  const user = useViewer().data!.user!,
    nav = useNavigate(),
    action = useAction(),
    query = useData<Summary[]>('/orders')
  return (
    <section className="page stack biggap">
      <header className="profile-head">
        <div className="avatar">
          {user.name
            .split(' ')
            .slice(0, 2)
            .map((n) => n[0])
            .join('')}
        </div>
        <div className="grow">
          <Badge>
            {roleNames[user.role]}
            {user.demo ? ' · Ejemplo' : ''}
          </Badge>
          <h1>{user.name}</h1>
          <p>{user.email}</p>
        </div>
        <Button
          className="outline"
          busy={action.pending}
          onClick={() =>
            action.run(
              () => api('/auth/logout', 'POST'),
              () => nav('/'),
              true
            )
          }
        >
          <LogOut />
          Cerrar sesión
        </Button>
      </header>
      <Notice text={action.error} />
      {user.requested && (
        <div className="callout">
          Tu correo está verificado. Administración aún debe revisar tu solicitud de{' '}
          {roleNames[user.requested].toLowerCase()}.
        </div>
      )}
      <div className="account-nav">
        <Link to="/pedidos">
          <ShoppingBag />
          Mis pedidos
        </Link>
        <Link to="/comprobantes">
          <ReceiptText />
          Mis comprobantes
        </Link>
        <Link to="/cuenta/editar">
          <Pencil />
          Editar perfil
        </Link>
        <Link to="/direcciones">
          <MapPin />
          Mis direcciones
        </Link>
        <Link to="/cuenta/avisos">
          <Bell />
          Avisos
        </Link>
      </div>
      {user.role !== 'buyer' && (
        <Link className="panel-banner row apart" to={panels[user.role]}>
          <strong>Abrir panel · {roleNames[user.role]}</strong>
          <ArrowRight />
        </Link>
      )}
      <div>
        <div className="section-head">
          <h2>Tus compras e inscripciones</h2>
          <Forward to="/pedidos">Ver todos mis pedidos</Forward>
        </div>
        <Remote query={query}>
          {(rows) =>
            rows.length ? (
              <div className="cards two">
                {rows.slice(0, 4).map((o) => (
                  <Link
                    key={o.id}
                    className="card action-card"
                    to={
                      o.kind === 'ticket' && o.state === 'paid'
                        ? '/entradas/' + o.id
                        : '/pedidos/' + o.id
                    }
                  >
                    <div className="row apart">
                      {o.kind === 'ticket' ? <Ticket /> : <ShoppingBag />}
                      <OrderBadge o={o} />
                    </div>
                    <small>{o.id}</small>
                    <h3>{o.label}</h3>
                    <p className="muted">
                      {o.issuer} · {o.amount ? money(o.amount) : 'Gratuito'}
                    </p>
                    <span className="textlink">
                      {o.kind === 'ticket' && o.state === 'paid' ? 'Ver entrada QR' : 'Ver detalle'}
                      <ArrowRight />
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <Empty title="Todavía no tienes pedidos ni entradas">
                <Forward to="/artesanias">Explorar artesanías</Forward>
              </Empty>
            )
          }
        </Remote>
      </div>
      {!import.meta.env.ANDESFEST_WEB && <div className="callout row apart wrap">
        <div>
          <h3>Explorar como otro perfil</h3>
          <p>Consulta la vista del artesano, la organización o el equipo de ingreso.</p>
        </div>
        <Forward to="/perfiles" soft>
          Cambiar perfil
        </Forward>
      </div>}
    </section>
  )
}
export function EditProfile() {
  const u = useViewer().data!.user!,
    action = useAction(),
    nav = useNavigate()
  function submit(e: FormEvent<HTMLFormElement>) {
    const f = form(e)
    void action.run(
      () =>
        api('/me', 'PUT', {
          name: f('name'),
          phone: f('phone'),
          shop: f('shop') || u.shop,
          bio: f('bio'),
        }),
      () => nav('/cuenta')
    )
  }
  return (
    <Page
      title="Editar perfil"
      narrow
      back={['/cuenta', 'Mi cuenta']}
      info="Tus pedidos anteriores conservarán los datos con los que se confirmaron."
    >
      <form className="card stack pad" onSubmit={submit}>
        <label>
          Nombre completo
          <input name="name" defaultValue={u.name} required maxLength={120} />
        </label>
        <label>
          Correo verificado
          <input readOnly value={u.email} />
        </label>
        <label>
          Teléfono
          <input type="tel" name="phone" defaultValue={u.phone} maxLength={25} />
        </label>
        {(u.role === 'artisan' || u.requested === 'artisan' || u.shop) && (
          <label>
            Nombre de tu taller
            <input name="shop" defaultValue={u.shop} maxLength={90} required />
          </label>
        )}
        <label>
          {u.role === 'artisan' ? 'Descripción pública del taller' : 'Sobre mí'}
          <textarea name="bio" defaultValue={u.bio} maxLength={700} />
        </label>
        <Notice text={action.error} />
        <Button type="submit" busy={action.pending}>
          Guardar cambios
        </Button>
      </form>
    </Page>
  )
}
export function Addresses() {
  const query = useData<Address[]>('/addresses'),
    action = useAction()
  const [params] = useSearchParams()
  const seller = params.get('seller')
  const back = seller ? '/envio?seller=' + encodeURIComponent(seller) : '/bolsa'
  const [editable, setEdit] = useState<Partial<Address> | null>(null),
    [remove, setRemove] = useState<Address>()
  function submit(e: FormEvent<HTMLFormElement>) {
    const f = form(e),
      key = editable?.id
    void action.run(
      () =>
        api(key ? '/addresses/' + key : '/addresses', key ? 'PUT' : 'POST', {
          label: f('label'),
          line: f('line'),
          recipient: f('recipient'),
          phone: f('phone'),
          district: f('district'),
          note: f('note'),
        }),
      () => setEdit(null)
    )
  }
  return (
    <Page
      title="Mis direcciones"
      back={['/cuenta', 'Mi cuenta']}
      actions={
        <>
          <Link className="btn outline" to={back}>
            {seller ? 'Volver al envío' : 'Volver a la bolsa'}
          </Link>
          <Button
            onClick={() => {
              action.clear()
              setEdit({})
            }}
          >
            <Plus />
            Nueva dirección
          </Button>
        </>
      }
    >
      <Remote query={query}>
        {(rows) =>
          rows.length ? (
            <div className="cards two">
              {rows.map((a) => (
                <article className="card stack pad" key={a.id}>
                  <div className="row apart">
                    <h3>{a.label}</h3>
                    <Badge tone={a.fee == null ? 'sand' : 'mint'}>
                      {a.quoteUnavailable
                        ? 'Tarifa pendiente'
                        : a.fee === null
                          ? 'Sin cobertura'
                          : money(a.fee)}
                    </Badge>
                  </div>
                  <p>
                    {a.line}, {a.district}
                    <br />
                    {a.recipient} · {a.phone}
                  </p>
                  <small>{a.note}</small>
                  <div className="actions">
                    <Button
                      className="outline"
                      onClick={() => {
                        action.clear()
                        setEdit(a)
                      }}
                    >
                      <Pencil />
                      Editar
                    </Button>
                    <button
                      className="textlink danger"
                      onClick={() => {
                        action.clear()
                        setRemove(a)
                      }}
                    >
                      <Trash2 />
                      Eliminar
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="Guarda una dirección de entrega" icon={<MapPin />}>
              <Button onClick={() => setEdit({})}>Agregar dirección</Button>
            </Empty>
          )
        }
      </Remote>
      {editable && (
        <Modal
          title={editable.id ? 'Editar dirección' : 'Agregar dirección'}
          onClose={() => setEdit(null)}
        >
          <form className="stack" onSubmit={submit}>
            <label>
              Alias
              <input name="label" required placeholder="Casa, trabajo…" defaultValue={editable.label} />
            </label>
            <label>
              Nombre de quien recibe
              <input name="recipient" required defaultValue={editable.recipient} />
            </label>
            <label>
              Calle y número
              <input name="line" minLength={3} maxLength={220} required defaultValue={editable.line} />
            </label>
            <div className="fields">
              <label>
                Distrito
                <input name="district" required defaultValue={editable.district || 'Ayacucho'} />
              </label>
              <label>
                Teléfono
                <input
                  name="phone"
                  type="tel"
                  minLength={7}
                  maxLength={18}
                  required
                  defaultValue={editable.phone}
                />
              </label>
            </div>
            <label>
              Referencia opcional
              <input name="note" maxLength={180} defaultValue={editable.note} />
            </label>
            <small>El envío local cubre los distritos urbanos de Huamanga.</small>
            <Notice text={action.error} />
            <Button type="submit" busy={action.pending}>
              Guardar dirección
            </Button>
          </form>
        </Modal>
      )}
      {remove && (
        <Modal title="Eliminar dirección" onClose={() => setRemove(undefined)}>
          <p>¿Eliminar «{remove.label}»? Tus compras confirmadas conservarán la dirección acordada.</p>
          <Notice text={action.error} />
          <Button
            className="destructive"
            busy={action.pending}
            onClick={() =>
              action.run(
                () => api('/addresses/' + remove.id, 'DELETE'),
                () => setRemove(undefined)
              )
            }
          >
            Eliminar
          </Button>
        </Modal>
      )}
    </Page>
  )
}
export function Inbox() {
  const q = useData<InboxItem[]>('/notices', 15000),
    action = useAction()
  return (
    <Page
      title="Avisos"
      back={['/cuenta', 'Mi cuenta']}
      info="Consulta las novedades de tus pedidos y reservas."
      actions={
        <Button
          className="outline"
          busy={action.pending}
          onClick={() => action.run(() => api('/notices/seen', 'POST'))}
        >
          Marcar como leídos
        </Button>
      }
    >
      <Notice text={action.error} />
      <Remote query={q}>
        {(rows) =>
          rows.length ? (
            <div className="stack">
              {rows.map((n) => (
                <article className="card pad stack smallgap" key={n.id}>
                  <div className="row apart">
                    <strong>{n.subject}</strong>
                    {!n.seen && <Badge>Nuevo</Badge>}
                  </div>
                  <p>{n.message}</p>
                  <small>{dateTime(n.created)}</small>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="No tienes avisos" icon={<Bell />} />
          )
        }
      </Remote>
    </Page>
  )
}
