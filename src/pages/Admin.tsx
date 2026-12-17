import { Photo } from '../Photo'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  History,
  Users,
  Tags,
  Plus,
  Pencil,
  UserRoundCheck,
  BookOpenCheck,
} from 'lucide-react'
import {
  type Activity,
  type Product,
  type User,
  type Role,
  type Category,
  roleNames,
  money,
  slotTime,
  dateTime,
} from '../../shared/model'
import { Remote, api, form, useAction, useData } from '../api'
import { Page, Modal, Notice, Badge, Button, Empty, Forward } from '../ui'
import { PublicationBadge } from './Seller'

type UsersData = { users: User[]; slots: Activity[]; assignments: { slot: string; user: string }[] }
type Listings = { categories: Category[]; products: Product[]; events: Activity[] }
export function Admin() {
  const q = useData<UsersData>('/admin/users'),
    list = useData<Listings>('/admin/listings')
  return (
    <Page
      title="Administración"
      back={['/cuenta', 'Mi cuenta']}
      info="Revisión de talleres, actividades y publicaciones de Andesfest."
    >
      <div className="stack biggap">
        <nav className="account-nav">
          <Link to="/administracion/usuarios">
            <Users />
            Usuarios y permisos
          </Link>
          <Link to="/administracion/publicaciones">
            <Tags />
            Categorías y publicaciones
          </Link>
          <Link to="/reportes">
            <BarChart3 />
            Reportes
          </Link>
          <Link to="/administracion/historial">
            <History />
            Historial de actividad
          </Link>
        </nav>
        <Remote query={q}>
          {(u) => (
            <Remote query={list}>
              {(data) => {
                const pending = u.users.filter((v) => v.requested)
                const items = [...data.products, ...data.events].filter((p) => p.status === 'pending')
                return (
                  <>
                    <div className="metrics">
                      <article>
                        <small>Talleres habilitados</small>
                        <strong>
                          {u.users.filter((x) => x.enabled && x.role === 'artisan').length}
                        </strong>
                      </article>
                      <article>
                        <small>Por revisar</small>
                        <strong>{pending.length + items.length}</strong>
                      </article>
                      <article>
                        <small>Piezas aprobadas</small>
                        <strong>{data.products.filter((p) => p.status === 'published').length}</strong>
                      </article>
                      <article>
                        <small>Ferias aprobadas</small>
                        <strong>
                          {
                            data.events.filter((p) => p.kind === 'feria' && p.status === 'published')
                              .length
                          }
                        </strong>
                      </article>
                    </div>
                    <section className="stack">
                      <h2>Solicitudes de acceso</h2>
                      {pending.map((v) => (
                        <article key={v.id} className="card pad item-row">
                          <span className="icon-tile">
                            <UserRoundCheck />
                          </span>
                          <div className="stack smallgap grow">
                            <Badge tone="sand">Solicitud de {roleNames[v.requested!]}</Badge>
                            <h3>{v.shop || v.name}</h3>
                            <p>{v.bio || v.name}</p>
                          </div>
                          <Forward to="/administracion/usuarios" soft>
                            Revisar usuarios
                          </Forward>
                        </article>
                      ))}
                      {!pending.length && <p className="muted">Sin solicitudes pendientes.</p>}
                    </section>
                    <section className="stack">
                      <div className="row apart wrap">
                        <h2>Publicaciones por revisar</h2>
                        <Forward to="/administracion/publicaciones">Gestionar todas</Forward>
                      </div>
                      <Moderation rows={items} />
                    </section>
                  </>
                )
              }}
            </Remote>
          )}
        </Remote>
      </div>
    </Page>
  )
}
export function UsersPage() {
  const q = useData<UsersData>('/admin/users'),
    [needle, set] = useState(''),
    [role, filter] = useState('')
  const [target, open] = useState<User>()
  return (
    <Page
      title="Usuarios y permisos"
      back={['/administracion', 'Administración']}
      info="Verificar el correo activa la cuenta. Los permisos para publicar se asignan por separado."
    >
      <div className="filters log-filters">
        <label>
          Buscar
          <input
            value={needle}
            placeholder="Nombre, tienda o correo"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Rol
          <select value={role} onChange={(e) => filter(e.target.value)}>
            <option value="">Todos</option>
            <option value="pending">Por habilitar</option>
            {Object.entries(roleNames).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Remote query={q}>
        {(data) => {
          const rows = data.users.filter(
            (u) =>
              (!role || u.role === role || (role === 'pending' && u.requested)) &&
              [u.name, u.email, u.shop].join(' ').toLowerCase().includes(needle.toLowerCase())
          )
          return (
            <div className="toolbar">
              {rows.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Cuenta</th>
                        <th>Rol actual</th>
                        <th>Estado</th>
                        <th>Gestionar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((v) => (
                        <tr key={v.id}>
                          <td>
                            <strong>
                              {v.name}
                              {v.shop ? ' · ' + v.shop : ''}
                            </strong>
                            <br />
                            <small>{v.email}</small>
                          </td>
                          <td>{roleNames[v.role]}</td>
                          <td>
                            <Badge
                              tone={!v.enabled ? 'rose' : v.requested || !v.verified ? 'sand' : 'mint'}
                            >
                              {!v.enabled
                                ? 'Suspendido'
                                : !v.verified
                                  ? 'Falta verificar'
                                  : v.requested
                                    ? 'Solicita ' + roleNames[v.requested]
                                    : 'Habilitado'}
                            </Badge>
                          </td>
                          <td>
                            <button className="textlink" onClick={() => open(v)}>
                              Revisar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty title="Sin coincidencias" icon={<Users />} />
              )}
              {target && <AccessForm target={target} data={data} close={() => open(undefined)} />}
            </div>
          )
        }}
      </Remote>
    </Page>
  )
}
function AccessForm({ data, target: u, close }: { data: UsersData; target: User; close: () => void }) {
  const [role, setRole] = useState<Role>(u.requested ?? u.role),
    action = useAction()
  return (
    <Modal title={u.name} onClose={close}>
      <p>
        {u.email} · {u.verified ? 'Correo verificado' : 'Pendiente de verificación'}
      </p>
      {u.requested && (
        <div className="callout">
          <strong>Solicita el rol de {roleNames[u.requested]}</strong>
          <p>
            {u.shop} · {u.bio}
          </p>
        </div>
      )}
      <form
        className="stack"
        onSubmit={(e) => {
          const values = new FormData(e.currentTarget),
            f = form(e)
          void action.run(
            () =>
              api('/admin/users/' + u.id, 'PUT', {
                role,
                enabled: f('enabled') === 'active',
                reason: f('reason'),
                slots: values.getAll('slots'),
              }),
            close
          )
        }}
      >
        <label>
          Rol
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {Object.entries(roleNames).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {role === 'gate' && (
          <fieldset className="stack smallgap">
            <legend>Sesiones autorizadas</legend>
            {data.slots.map((s) => (
              <label className="check" key={s.slot}>
                <input
                  type="checkbox"
                  name="slots"
                  value={s.slot}
                  defaultChecked={data.assignments.some((a) => a.user === u.id && a.slot === s.slot)}
                />
                {s.name} · {dateTime(s.starts)}
              </label>
            ))}
          </fieldset>
        )}
        <label>
          Acceso
          <select name="enabled" defaultValue={u.enabled ? 'active' : 'off'}>
            <option value="active">Habilitado</option>
            <option value="off">Suspendido</option>
          </select>
        </label>
        <label>
          Motivo del cambio
          <textarea required name="reason" minLength={3} maxLength={400} />
        </label>
        <label className="check">
          <input required type="checkbox" />
          Confirmo el cambio de permisos de esta cuenta.
        </label>
        <Notice text={action.error} />
        <Button type="submit" busy={action.pending}>
          Guardar permisos
        </Button>
      </form>
    </Modal>
  )
}
function Moderation({ rows }: { rows: (Activity | Product)[] }) {
  const [target, open] = useState<Activity | Product>(),
    action = useAction()
  return (
    <>
      {rows.map((p) => (
        <article className="card pad item-row" key={p.id}>
          <Photo src={p.photo} alt="" />
          <div className="stack smallgap grow">
            <PublicationBadge status={p.status} />
            <h3>{p.name}</h3>
            <strong>
              {p.price ? money(p.price) : 'Gratuito'} · {'shop' in p ? p.shop : p.organizer}
            </strong>
            <p>
              {'stock' in p
                ? p.stock + ' disponibles'
                : slotTime(p.starts, p.ends) +
                  ' · Aforo ' +
                  p.capacity +
                  ' · ' +
                  (p.capacity - p.occupied) +
                  ' cupos'}
            </p>
            {p.feedback && <small>{p.feedback}</small>}
          </div>
          {!['inactive', 'cancelled'].includes(p.status) && (
            <Button
              className="outline"
              onClick={() => {
                action.clear()
                open(p)
              }}
            >
              Revisar
            </Button>
          )}
        </article>
      ))}
      {!rows.length && <Empty title="No hay publicaciones en esta selección" icon={<BookOpenCheck />} />}
      {target && (
        <Modal title={target.name} onClose={() => open(undefined)}>
          <p>{target.description}</p>
          <small>{'details' in target ? target.details : target.place}</small>
          <form
            className="stack"
            onSubmit={(e) => {
              const f = form(e)
              void action.run(
                () =>
                  api('/admin/review', 'POST', {
                    id: target.id,
                    scope: 'stock' in target ? 'product' : 'event',
                    status: f('status'),
                    reason: f('reason'),
                    revision: target.revision,
                  }),
                () => open(undefined)
              )
            }}
          >
            <label>
              Decisión
              <select name="status" defaultValue="">
                <option value="" disabled>
                  Seleccionar
                </option>
                <option value="published">Aprobar y publicar</option>
                <option value="suspended">Suspender y solicitar corrección</option>
              </select>
            </label>
            <label>
              Motivo si se suspende
              <textarea name="reason" maxLength={600} />
            </label>
            <Notice text={action.error} />
            <Button type="submit" busy={action.pending}>
              Confirmar revisión
            </Button>
          </form>
        </Modal>
      )}
    </>
  )
}
export function CatalogAdmin() {
  const q = useData<Listings>('/admin/listings'),
    action = useAction(),
    [category, edit] = useState<Partial<Category>>()
  const [filter, set] = useState('all'),
    [qtext, search] = useState('')
  return (
    <Page
      title="Categorías y publicaciones"
      back={['/administracion', 'Administración']}
      actions={
        <Button
          onClick={() => {
            action.clear()
            edit({})
          }}
        >
          <Plus />
          Crear categoría
        </Button>
      }
    >
      <Remote query={q}>
        {(data) => (
          <div className="stack biggap">
            <div className="cards two">
              {(['product', 'event'] as const).map((scope) => (
                <section key={scope} className="card pad stack">
                  <h3>{scope === 'event' ? 'Eventos' : 'Artesanías'}</h3>
                  {data.categories
                    .filter((g) => g.scope === scope)
                    .map((g) => (
                      <div className="row apart" key={g.id}>
                        <span>
                          {g.name} {!g.enabled ? ' · Inactiva' : ''}
                        </span>
                        <button
                          className="iconbtn"
                          aria-label={'Editar ' + g.name}
                          onClick={() => {
                            action.clear()
                            edit(g)
                          }}
                        >
                          <Pencil />
                        </button>
                      </div>
                    ))}
                </section>
              ))}
            </div>
            <section className="stack">
              <h2>Publicaciones</h2>
              <div className="row apart wrap">
                <div className="tabs">
                  {[
                    ['all', 'Todas'],
                    ['pending', 'En revisión'],
                    ['product', 'Artesanías'],
                    ['event', 'Actividades'],
                  ].map(([k, v]) => (
                    <button key={k} className={filter === k ? 'selected' : ''} onClick={() => set(k)}>
                      {v}
                    </button>
                  ))}
                </div>
                <input
                  aria-label="Buscar publicación"
                  className="inline-search"
                  value={qtext}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Buscar publicación"
                />
              </div>
              <Moderation
                rows={[...data.products, ...data.events].filter(
                  (p) =>
                    (filter === 'all' ||
                      p.status === filter ||
                      filter === ('stock' in p ? 'product' : 'event')) &&
                    p.name.toLowerCase().includes(qtext.toLowerCase())
                )}
              />
            </section>
          </div>
        )}
      </Remote>
      {category && (
        <Modal
          title={category.id ? 'Editar categoría' : 'Nueva categoría'}
          onClose={() => edit(undefined)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              const f = form(e)
              void action.run(
                () =>
                  api('/admin/categories', 'POST', {
                    id: category.id,
                    scope: category.scope ?? f('scope'),
                    name: f('name'),
                    enabled: !!f('enabled'),
                  }),
                () => edit(undefined)
              )
            }}
          >
            <label>
              Sección
              <select name="scope" disabled={!!category.id} defaultValue={category.scope || 'product'}>
                <option value="product">Artesanías</option>
                <option value="event">Actividades</option>
              </select>
            </label>
            <label>
              Nombre
              <input required name="name" defaultValue={category.name} />
            </label>
            <label className="check">
              <input name="enabled" type="checkbox" defaultChecked={category.enabled !== 0} />
              Categoría visible
            </label>
            <small>
              Al ocultar una categoría, sus publicaciones dejan de aparecer en la oferta pública.
            </small>
            <Notice text={action.error} />
            <Button type="submit" busy={action.pending}>
              Guardar categoría
            </Button>
          </form>
        </Modal>
      )}
    </Page>
  )
}
