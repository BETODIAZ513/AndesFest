import { Photo } from '../Photo'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BarChart3, CalendarDays, LayoutGrid, ScanLine, ReceiptText, Plus, Pencil } from 'lucide-react'
import {
  type Activity,
  type Summary,
  type Booth,
  type BoothRequest,
  kindNames,
  slotTime,
  money,
  localISO,
  requestNames,
} from '../../shared/model'
import { Page, Badge, Notice, Empty, Button, Forward, PhotoPicker, Modal } from '../ui'
import { Remote, api, form, cents, useAction, useData, useSelection } from '../api'
import { PublicationBadge, type Exhibits } from './Seller'

export function Organizer() {
  const events = useData<Activity[]>('/organizer/events'),
    exhibits = useData<Exhibits>('/booths'),
    sales = useData<Summary[]>('/sales')
  const [slot, setSlot] = useState('')
  const booths = exhibits.data?.booths ?? []
  const held = booths.filter((b) => b.state === 'assigned').length
  return (
    <Page
      title="Panel del organizador"
      back={['/cuenta', 'Mi cuenta']}
      actions={
        <Link className="btn" to="/organizador/eventos/nuevo">
          <Plus />
          Crear evento
        </Link>
      }
    >
      <div className="stack biggap">
        <div className="account-nav">
          <Link to="/organizador/puestos">
            <LayoutGrid />
            Gestión de puestos
          </Link>
          <Link to="/ingreso">
            <ScanLine />
            Control de ingreso
          </Link>
          <Link to="/gestion/pedidos">
            <ReceiptText />
            Operaciones
          </Link>
          <Link to="/gestion/pedidos?estado=cancel">
            <CalendarDays />
            Cancelaciones
          </Link>
          <Link to="/reportes">
            <BarChart3 />
            Reportes
          </Link>
        </div>
        <Remote query={events}>
          {(rows) => (
            <>
              <div className="metrics">
                <article>
                  <small>Actividades programadas</small>
                  <strong>{rows.filter((a) => a.status === 'published').length}</strong>
                </article>
                <article>
                  <small>Puestos asignados</small>
                  <strong>
                    {held} / {booths.length}
                  </strong>
                </article>
                <article>
                  <small>Solicitudes pendientes</small>
                  <strong>
                    {exhibits.data?.requests.filter((r) => r.status === 'pending').length || 0}
                  </strong>
                </article>
                <article>
                  <small>Inscripciones confirmadas</small>
                  <strong>{rows.reduce((v, a) => v + a.confirmed, 0)}</strong>
                </article>
              </div>
              <section className="stack">
                <h2>Mis eventos</h2>
                {rows.map((e) => (
                  <article key={e.slot} className="card pad item-row">
                    <Photo src={e.photo} alt="" />
                    <div className="stack smallgap grow">
                      <div className="row wrap">
                        <PublicationBadge status={e.status} />
                        <small>{kindNames[e.kind]}</small>
                      </div>
                      <h3>{e.name}</h3>
                      <p className="capitalize">{slotTime(e.starts, e.ends)}</p>
                      <small>
                        {e.place} · Aforo ocupado {e.occupied} / {e.capacity}
                      </small>
                      {e.feedback && <p>{e.feedback}</p>}
                    </div>
                    <div className="actions">
                      {e.status === 'published' && (
                        <Link className="textlink" to={'/eventos/' + e.id}>
                          Ver evento
                        </Link>
                      )}
                      {e.status !== 'cancelled' && (
                        <Link className="btn outline" to={'/organizador/eventos/' + e.id}>
                          <Pencil />
                          Gestionar
                        </Link>
                      )}
                    </div>
                  </article>
                ))}
                {!rows.length && <Empty icon={<CalendarDays />} title="Crea tu primera actividad" />}
              </section>
              <section className="stack">
                <div className="row apart wrap">
                  <h2>Inscripciones</h2>
                  <Forward to="/ingreso">Control de ingreso</Forward>
                </div>
                <label>
                  Sesión
                  <select value={slot} onChange={(e) => setSlot(e.target.value)}>
                    <option value="">Todas</option>
                    {rows.map((e) => (
                      <option key={e.slot} value={e.slot}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Remote query={sales}>
                  {(orders) => (
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Entrada</th>
                            <th>Participante</th>
                            <th>Actividad</th>
                            <th>Acceso</th>
                          </tr>
                        </thead>
                        <tbody>
                          {orders
                            .filter(
                              (o) =>
                                o.kind === 'ticket' && o.state === 'paid' && (!slot || o.slot === slot)
                            )
                            .map((o) => (
                              <tr key={o.id}>
                                <td>
                                  <Link className="textlink" to={'/pedidos/' + o.id}>
                                    {o.id}
                                  </Link>
                                </td>
                                <td>{o.customer}</td>
                                <td>{o.label}</td>
                                <td>
                                  <Badge tone={o.admitted_at ? 'mint' : 'neutral'}>
                                    {o.admitted_at ? 'Ingresó' : 'Confirmada'}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Remote>
              </section>
            </>
          )}
        </Remote>
      </div>
    </Page>
  )
}
export function EditEvent() {
  const { id } = useParams(),
    q = useData<Activity[]>('/organizer/events')
  return (
    <Remote query={q}>
      {(rows) => {
        const e = rows.find((x) => x.id === id)
        return id !== 'nuevo' && !e ? (
          <Empty title="Este evento no está en tu panel" />
        ) : (
          <EventForm key={id} item={e} />
        )
      }}
    </Remote>
  )
}
function EventForm({ item: e }: { item?: Activity }) {
  const selection = useSelection(),
    action = useAction(),
    nav = useNavigate()
  const [photo, choose] = useState(e?.photo || '/piezas/feria.jpg'),
    [cancelling, cancel] = useState(false)
  const [revision] = useState(e?.revision),
    [uploading, setUploading] = useState(false)
  const send = (event: FormEvent<HTMLFormElement>) => {
    if (uploading) {
      event.preventDefault()
      return
    }
    const f = form(event),
      status = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'draft'
    const epoch = (key: string) => new Date(f(key) + ':00-05:00').getTime() / 1000
    const data = {
      name: f('name'),
      description: f('description'),
      photo,
      kind: e?.kind ?? f('kind'),
      category: f('category'),
      place: f('place'),
      directions: f('directions'),
      starts: epoch('starts'),
      ends: epoch('ends'),
      price: cents(f('price')),
      capacity: Number(f('capacity')),
      revision,
      status,
    }
    if (data.ends <= data.starts) {
      action.setError('El fin del evento debe ser posterior al inicio.')
      return
    }
    void action.run(
      () => api('/organizer/events' + (e ? '/' + e.id : ''), e ? 'PUT' : 'POST', data),
      () => nav('/organizador')
    )
  }
  return (
    <Page
      title={e ? 'Gestionar evento' : 'Crear evento'}
      back={['/organizador', 'Panel del organizador']}
      info="Una actividad por sesión. Las fechas y horas corresponden a Perú."
    >
      <form className="columns reverse" onSubmit={send}>
        <div className="card pad stack">
          <h3>Datos de la actividad</h3>
          <label>
            Nombre
            <input required name="name" maxLength={140} defaultValue={e?.name} />
          </label>
          <div className="fields">
            <label>
              Tipo
              <select disabled={!!e} name="kind" defaultValue={e?.kind ?? 'taller'}>
                {Object.entries(kindNames).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Categoría
              <select
                name="category"
                required
                key={selection.data?.categories.length}
                defaultValue={e?.category ?? ''}
              >
                <option value="">Elige una</option>
                {selection.data?.categories
                  .filter((c) => c.scope === 'event')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <label>
            Descripción
            <textarea
              name="description"
              required
              minLength={8}
              maxLength={1400}
              defaultValue={e?.description}
            />
          </label>
          <div className="fields">
            <label>
              Inicio
              <input
                type="datetime-local"
                name="starts"
                required
                defaultValue={e && localISO(e.starts)}
              />
            </label>
            <label>
              Fin
              <input type="datetime-local" name="ends" required defaultValue={e && localISO(e.ends)} />
            </label>
          </div>
          <label>
            Ubicación
            <input name="place" required maxLength={140} defaultValue={e?.place} />
          </label>
          <label>
            Indicaciones
            <input name="directions" maxLength={450} defaultValue={e?.directions} />
          </label>
          <div className="fields">
            <label>
              Aforo
              <input
                name="capacity"
                type="number"
                min={Math.max(1, e?.occupied || 0)}
                max={50000}
                defaultValue={e?.capacity ?? 20}
                required
              />
            </label>
            <label>
              Precio (S/)
              <input
                name="price"
                type="number"
                step="0.01"
                min="0"
                max="1000000"
                defaultValue={(e?.price || 0) / 100}
                required
              />
            </label>
          </div>
          <small>
            Usa 0 para ingreso libre. Los cupos comprometidos se conservan. Los cambios en la publicación
            deben ser revisados.
          </small>
          <Notice text={action.error} />
          <div className="actions">
            <Button type="submit" busy={action.pending} disabled={uploading} value="pending">
              Enviar a revisión
            </Button>
            <Button
              type="submit"
              value="draft"
              className="outline"
              disabled={action.pending || uploading}
            >
              Guardar borrador
            </Button>
          </div>
        </div>
        <aside className="card pad stack">
          <h3>Imagen de la actividad</h3>
          <PhotoPicker
            value={photo}
            onChange={choose}
            busy={uploading}
            setBusy={setUploading}
            disabled={action.pending}
          />
          {e && e.status !== 'cancelled' && (
            <Button
              className="outline danger"
              onClick={() => {
                action.clear()
                cancel(true)
              }}
            >
              Cancelar evento
            </Button>
          )}
        </aside>
      </form>
      {e && cancelling && (
        <Modal title="Cancelar evento" onClose={() => cancel(false)}>
          <p>
            Se cerrarán las inscripciones, se invalidarán las entradas pendientes de uso y se avisará a
            los afectados. Los cobros confirmados sin uso pasarán a devolución.
          </p>
          <form
            className="stack"
            onSubmit={(event) => {
              const f = form(event)
              void action.run(
                () => api('/organizer/events/' + e.id + '/cancel', 'POST', { reason: f('reason') }),
                () => nav('/organizador')
              )
            }}
          >
            <label>
              Motivo
              <textarea required minLength={3} name="reason" maxLength={600} />
            </label>
            <Notice text={action.error} />
            <Button className="destructive" type="submit" busy={action.pending}>
              Confirmar cancelación
            </Button>
          </form>
        </Modal>
      )}
    </Page>
  )
}
export function ManageBooths() {
  const q = useData<Exhibits>('/booths', 15000),
    events = useData<Activity[]>('/organizer/events'),
    action = useAction()
  const [selection, set] = useState(''),
    [edit, open] = useState<Partial<Booth> | null>(null),
    [decision, pick] = useState<{ r: BoothRequest; action: 'approve' | 'reject' | 'remove' }>()
  const fairs = events.data?.filter((e) => e.kind === 'feria' && e.status !== 'cancelled') ?? []
  const event = fairs.find((x) => x.id === selection) ?? fairs[0]
  const resolve = (e: FormEvent<HTMLFormElement>) => {
    const f = form(e)
    if (!decision) return
    void action.run(
      () =>
        api('/requests/' + decision.r.id + '/resolve', 'POST', {
          action: decision.action,
          reason: f('reason'),
        }),
      () => pick(undefined)
    )
  }
  return (
    <Page
      title="Gestión de puestos"
      back={['/organizador', 'Panel del organizador']}
      actions={
        <Button
          disabled={!event}
          onClick={() => {
            action.clear()
            open({})
          }}
        >
          <Plus />
          Crear puesto
        </Button>
      }
    >
      <Remote query={q}>
        {({ booths, requests }) => {
          if (!event)
            return (
              <Empty title="Primero crea una feria">
                <Forward to="/organizador/eventos/nuevo">Nueva feria</Forward>
              </Empty>
            )
          const spaces = booths.filter((b) => b.event === event.id)
          const rows = requests.filter((r) => r.event === event.id)
          return (
            <div className="stack biggap">
              <label>
                Feria
                <select value={event.id} onChange={(e) => set(e.target.value)}>
                  {fairs.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <section className="stack">
                <h2>Solicitudes y reservas</h2>
                {rows
                  .filter((r) => ['pending', 'held'].includes(r.status))
                  .map((r) => (
                    <article className="card pad stack" key={r.id}>
                      <div className="row apart wrap">
                        <h3>
                          {r.code} · {r.shop}
                        </h3>
                        <Badge tone="sand">{requestNames[r.status]}</Badge>
                      </div>
                      <p>
                        {r.location} · {money(r.price)}
                      </p>
                      <p>{r.reason}</p>
                      {r.status === 'pending' ? (
                        <div className="actions">
                          <Button
                            onClick={() => {
                              action.clear()
                              pick({ r, action: 'approve' })
                            }}
                          >
                            {r.price ? 'Aprobar y reservar' : 'Aprobar y asignar'}
                          </Button>
                          <Button
                            className="outline"
                            onClick={() => {
                              action.clear()
                              pick({ r, action: 'reject' })
                            }}
                          >
                            Rechazar
                          </Button>
                        </div>
                      ) : (
                        <p className="callout">
                          El artesano debe completar el pago desde su cuenta.{' '}
                          <Link className="textlink" to={'/pedidos/' + r.purchase}>
                            Consultar operación
                          </Link>
                        </p>
                      )}
                    </article>
                  ))}
                {!rows.some((r) => ['pending', 'held'].includes(r.status)) && (
                  <p className="muted">No hay solicitudes pendientes.</p>
                )}
              </section>
              <section className="stack">
                <h2>Puestos de la feria</h2>
                <div className="cards">
                  {spaces.map((b) => {
                    const r = rows.find((r) => r.id === b.request_id)
                    return (
                      <article className="card pad stack smallgap" key={b.id}>
                        <div className="row apart">
                          <h3>{b.code}</h3>
                          <Badge tone={b.state === 'assigned' ? 'mint' : 'sand'}>
                            {!b.enabled ? 'Inactivo' : b.state ? requestNames[b.state] : 'Disponible'}
                          </Badge>
                        </div>
                        <strong>{b.shop || money(b.price)}</strong>
                        <small>
                          {b.location} · {b.pickup ? 'Con recojo' : 'Exhibición'}
                        </small>
                        {r?.status === 'assigned' ? (
                          <button
                            className="subtle-link"
                            onClick={() => {
                              action.clear()
                              pick({ r, action: 'remove' })
                            }}
                          >
                            Retirar expositor
                          </button>
                        ) : (
                          !b.state && (
                            <button
                              className="textlink"
                              onClick={() => {
                                action.clear()
                                open(b)
                              }}
                            >
                              <Pencil />
                              Editar
                            </button>
                          )
                        )}
                      </article>
                    )
                  })}
                </div>
              </section>
              {decision && (
                <Modal title={decision.r.code + ' · ' + decision.r.shop} onClose={() => pick(undefined)}>
                  <form className="stack" onSubmit={resolve}>
                    <p>
                      {decision.action === 'approve'
                        ? decision.r.price
                          ? 'La reserva será exclusiva durante diez minutos. El artesano pagará desde su cuenta.'
                          : 'El puesto gratuito quedará asignado.'
                        : decision.action === 'remove'
                          ? 'Se cerrará este punto de recojo y se notificará a los afectados.'
                          : 'El artesano podrá consultar el motivo del rechazo.'}
                    </p>
                    {decision.action !== 'approve' && (
                      <label>
                        Motivo
                        <textarea name="reason" required minLength={3} maxLength={450} />
                      </label>
                    )}
                    <Notice text={action.error} />
                    <Button
                      className={decision.action !== 'approve' ? 'destructive' : ''}
                      type="submit"
                      busy={action.pending}
                    >
                      Confirmar{' '}
                      {decision.action === 'approve'
                        ? 'aprobación'
                        : decision.action === 'remove'
                          ? 'retiro'
                          : 'rechazo'}
                    </Button>
                  </form>
                </Modal>
              )}
              {edit && (
                <Modal title={edit.id ? 'Editar puesto' : 'Crear puesto'} onClose={() => open(null)}>
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      const f = form(e)
                      void action.run(
                        () =>
                          api('/booths', 'POST', {
                            id: edit.id,
                            event: event.id,
                            code: f('code'),
                            location: f('location'),
                            price: cents(f('price')),
                            pickup: !!f('pickup'),
                            enabled: !!f('enabled'),
                          }),
                        () => open(null)
                      )
                    }}
                  >
                    <label>
                      Código de puesto
                      <input
                        name="code"
                        placeholder="A14"
                        required
                        maxLength={12}
                        defaultValue={edit.code}
                      />
                    </label>
                    <label>
                      Pasillo, ubicación y medidas
                      <input name="location" required defaultValue={edit.location} />
                    </label>
                    <label>
                      Tarifa (S/)
                      <input
                        name="price"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        defaultValue={(edit.price ?? 0) / 100}
                      />
                    </label>
                    <label className="check">
                      <input type="checkbox" name="pickup" defaultChecked={edit.pickup !== 0} />
                      Permite recojo
                    </label>
                    <label className="check">
                      <input type="checkbox" name="enabled" defaultChecked={edit.enabled !== 0} />
                      Disponible para solicitudes
                    </label>
                    <Notice text={action.error} />
                    <Button busy={action.pending} type="submit">
                      Guardar puesto
                    </Button>
                  </form>
                </Modal>
              )}
            </div>
          )
        }}
      </Remote>
    </Page>
  )
}
