import { Photo } from '../Photo'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  MapPin,
  ReceiptText,
  Truck,
  Download,
  Check,
  ShoppingBag,
  Store,
  Ticket,
  RefreshCw,
  ArrowRight,
} from 'lucide-react'
import { api, base, form, Remote, useAction, useData, useSelection, useViewer } from '../api'
import { Page, OrderBadge, Notice, Empty, Forward, Badge, Button, Totals, Modal } from '../ui'
import {
  type Summary,
  type Purchase,
  type Receipt,
  billNames,
  money,
  dateTime,
  stateNames,
  ticketPlace,
} from '../../shared/model'
import { Timer } from './Checkout'

export function Listing({ o, merchant = false }: { o: Summary; merchant?: boolean }) {
  const Icon = o.kind === 'ticket' ? Ticket : o.kind === 'goods' ? ShoppingBag : Store
  return (
    <article className="card order-list">
      <span className="icon-tile">
        <Icon />
      </span>
      <div className="stack smallgap grow">
        <div className="row wrap">
          <strong className="ref">{o.id}</strong>
          <OrderBadge o={o} />
        </div>
        <h3>{o.label}</h3>
        <p className="muted">
          {merchant ? o.customer : o.issuer} · {o.amount ? money(o.amount) : 'Gratuito'}
        </p>
        <small>
          {dateTime(o.created)}
          {o.code ? ' · Puesto ' + o.code : ''}
        </small>
      </div>
      <div className="stack smallgap">
        {!merchant && ['pending', 'review'].includes(o.state) && (
          <Link className="btn" to={'/pago/' + o.id}>
            {o.state === 'review' ? 'Consultar pago' : 'Pagar'}
          </Link>
        )}
        {!merchant && o.kind === 'ticket' && o.state === 'paid' && (
          <Link className="btn" to={'/entradas/' + o.id}>
            Ver entrada
          </Link>
        )}
        {o.tracking && (
          <Link className="textlink" to={'/pedidos/' + o.id + '/envio'}>
            Seguir envío <Truck />
          </Link>
        )}
        <Forward to={'/pedidos/' + o.id}>
          {merchant && o.cancellation === 'requested' ? 'Resolver solicitud' : 'Ver detalle'}
        </Forward>
      </div>
    </article>
  )
}
export function Orders({ merchant = false }: { merchant?: boolean }) {
  const user = useViewer().data!.user!
  const [params, set] = useSearchParams(),
    filter = params.get('estado') || 'all',
    [search, find] = useState('')
  const q = useData<Summary[]>(merchant ? '/sales' : '/orders', 15000)
  const filters = [
    ['all', 'Todos'],
    ['goods', 'Artesanías'],
    ['ticket', 'Entradas'],
    ['booth', 'Puestos'],
    ['open', 'Por pagar'],
    ['cancel', 'Cancelaciones'],
  ]
  const back: [string, string] = !merchant
    ? ['/cuenta', 'Mi cuenta']
    : user.role === 'organizer'
      ? ['/organizador', 'Panel del organizador']
      : ['/artesano', 'Panel del artesano']
  return (
    <Page
      title={merchant ? 'Gestión de pedidos' : 'Mis pedidos'}
      back={back}
      info={
        merchant
          ? 'Revisa las operaciones a tu cargo y resuelve solicitudes.'
          : 'Consulta tus compras, inscripciones y puestos en un solo lugar.'
      }
      actions={
        !merchant ? (
          <Link className="btn outline" to="/comprobantes">
            <ReceiptText />
            Mis comprobantes
          </Link>
        ) : (
          <Link className="btn outline" to="/reportes">
            Ver reportes
          </Link>
        )
      }
    >
      <div className="toolbar row apart wrap">
        <div className="tabs">
          {filters
            .filter(
              ([v]) =>
                !merchant ||
                !['goods', 'booth', 'ticket'].includes(v) ||
                (user.role === 'organizer' ? v !== 'goods' : v === 'goods')
            )
            .map(([v, name]) => (
              <button
                key={v}
                className={v === filter ? 'selected' : ''}
                onClick={() => set({ estado: v })}
              >
                {name}
              </button>
            ))}
        </div>
        <input
          className="inline-search"
          value={search}
          onChange={(e) => find(e.target.value)}
          aria-label="Buscar pedido"
          placeholder="Nombre o referencia"
        />
      </div>
      <Remote query={q}>
        {(list) => {
          const rows = list.filter(
            (o) =>
              (filter === 'all' ||
                o.kind === filter ||
                (filter === 'open' && ['pending', 'review'].includes(o.state)) ||
                (filter === 'cancel' && o.cancellation !== 'none')) &&
              [o.label, o.customer, o.id, o.issuer]
                .join(' ')
                .toLowerCase()
                .includes(search.toLowerCase().trim())
          )
          return rows.length ? (
            <div className="stack">
              {rows.map((o) => (
                <Listing key={o.id} o={o} merchant={merchant} />
              ))}
            </div>
          ) : (
            <Empty title="No hay pedidos para esta selección">
              {!merchant && <Forward to="/artesanias">Explorar artesanías</Forward>}
            </Empty>
          )
        }}
      </Remote>
    </Page>
  )
}
export function OrderDetail() {
  const { id } = useParams(),
    user = useViewer().data!.user!
  const q = useData<Purchase>('/orders/' + id, 12000)
  return (
    <Remote query={q}>
      {(o) => {
        const merchant = user.id === o.merchant
        const holder = !merchant && user.id === o.buyer
        const isOpen = ['pending', 'review'].includes(o.state)
        const canCancel =
          o.state === 'paid' &&
          o.cancellation === 'none' &&
          !o.admitted_at &&
          !['delivered', 'shipped'].includes(o.delivery)
        return (
          <Page
            title={
              o.kind === 'goods'
                ? 'Detalle del pedido'
                : o.kind === 'ticket'
                  ? 'Detalle de inscripción'
                  : 'Reserva de puesto'
            }
            back={merchant ? ['/gestion/pedidos', 'Gestión de pedidos'] : ['/pedidos', 'Mis pedidos']}
            kicker={o.id}
            actions={<OrderBadge o={o} />}
          >
            <div className="columns">
              <div className="stack">
                <section className="card pad stack">
                  <div className="row apart wrap">
                    <h3>{merchant ? o.customer : o.issuer}</h3>
                    <small>{dateTime(o.created)}</small>
                  </div>
                  {o.items.length ? (
                    o.items.map((line) => (
                      <div key={line.product} className="basket-body divider">
                        <Photo src={line.photo} alt="" />
                        <div className="grow">
                          <strong>{line.name}</strong>
                          <p>
                            {line.qty} × {money(line.price)}
                          </p>
                        </div>
                        <strong>{money(line.price * line.qty)}</strong>
                      </div>
                    ))
                  ) : (
                    <h2>{o.label}</h2>
                  )}
                  <div className="callout stack smallgap">
                    <strong className="inline">
                      {o.method === 'delivery' ? <Truck /> : <MapPin />}
                      {o.method === 'delivery'
                        ? 'Envío a domicilio'
                        : o.method === 'pickup'
                          ? 'Recojo en feria'
                          : 'Ubicación'}
                    </strong>
                    <p>{o.kind === 'ticket' ? ticketPlace(o) : o.destination}</p>
                    {o.delivery === 'reschedule' ? (
                      <Notice text="El punto o el horario de recojo cambió. Es necesario acordar un nuevo recojo." />
                    ) : (
                      o.method === 'pickup' &&
                      o.event && (
                        <Forward to={'/eventos/' + o.event + '/mapa?puesto=' + o.booth}>
                          Mapa y recojo
                        </Forward>
                      )
                    )}
                    {o.tracking && (
                      <Forward to={'/pedidos/' + o.id + '/envio'}>Seguir envío · {o.tracking}</Forward>
                    )}
                  </div>
                  {holder && o.kind === 'ticket' && o.state === 'paid' && (
                    <Link className="btn" to={'/entradas/' + o.id}>
                      <Ticket />
                      Ver entrada QR
                    </Link>
                  )}
                  {merchant &&
                    o.kind === 'goods' &&
                    o.state === 'paid' &&
                    o.cancellation !== 'requested' && <DeliveryActions o={o} />}
                </section>
                {o.late_refund && (
                  <Notice
                    success={o.late_refund === 'refunded'}
                    text={
                      o.late_refund === 'pending'
                        ? 'Se solicitó la devolución del pago recibido después del vencimiento.'
                        : 'El importe del pago tardío ya se devolvió.'
                    }
                  />
                )}
                {o.cancellation !== 'none' && (
                  <section className="card stack pad">
                    <h3>Cancelación y reembolso</h3>
                    <p>{o.reason || 'Cancelación iniciada por el responsable.'}</p>
                    <Badge tone="sand">
                      {o.cancellation === 'requested'
                        ? 'En evaluación'
                        : o.cancellation === 'approved'
                          ? 'Aprobada'
                          : 'Rechazada'}
                    </Badge>
                    {o.resolution && <p>{o.resolution}</p>}
                    {merchant && o.cancellation === 'requested' && <Resolve o={o} />}
                  </section>
                )}
                {o.documents.length > 0 && (
                  <>
                    <h3>Comprobantes</h3>
                    {o.documents.map((doc) => (
                      <ReceiptCard key={doc.id} item={doc} />
                    ))}
                  </>
                )}
              </div>
              <aside className="card pad stack sticky">
                <div className="row apart">
                  <h3>Pago</h3>
                  <Badge tone={o.state === 'paid' ? 'mint' : 'sand'}>
                    {o.amount ? stateNames[o.state] : 'Gratuito'}
                  </Badge>
                </div>
                {o.kind === 'goods' ? (
                  <Totals subtotal={o.amount - o.fee} fee={o.fee} />
                ) : (
                  <strong className="big-price">{money(o.amount)}</strong>
                )}
                {o.expires && o.state === 'pending' && <Timer until={o.expires} />}
                {holder && isOpen && (
                  <Link className="btn" to={'/pago/' + o.id}>
                    Ir al pago <ArrowRight />
                  </Link>
                )}
                {holder && canCancel && (
                  <Link className="btn outline" to={'/pedidos/' + o.id + '/cancelar'}>
                    Solicitar cancelación
                  </Link>
                )}
                {holder && o.amount > 0 && <Forward to={'/pago/' + o.id}>Estado del pago</Forward>}
                <small>Actualizado el {dateTime(o.updated)}.</small>
              </aside>
            </div>
          </Page>
        )
      }}
    </Remote>
  )
}
function DeliveryActions({ o }: { o: Purchase }) {
  const action = useAction(),
    points = useSelection().data?.points.filter((p) => p.artisan === o.merchant && p.pickup),
    [booth, set] = useState('')
  const [confirm, show] = useState(false)
  const next =
    o.delivery === 'reschedule'
      ? 'reschedule'
      : o.delivery === 'preparing'
        ? o.method === 'pickup'
          ? 'ready'
          : 'shipped'
        : 'delivered'
  if (o.delivery === 'delivered') return <Notice success text="Entrega registrada." />
  const label =
    next === 'reschedule'
      ? 'Actualizar recojo acordado'
      : next === 'ready'
        ? 'Marcar listo para recojo'
        : next === 'shipped'
          ? 'Registrar despacho'
          : o.method === 'delivery'
            ? 'Registrar entrega'
            : 'Registrar recojo'
  return (
    <>
      {next === 'reschedule' && points?.length === 0 && (
        <Notice text="No hay otros puntos habilitados. Solicita un puesto o coordina la cancelación con el comprador." />
      )}
      {next === 'reschedule' && (
        <label>
          Punto acordado
          <select value={booth} onChange={(e) => set(e.target.value)}>
            <option value="">Selecciona un puesto</option>
            {points?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.place} · {p.code}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button disabled={next === 'reschedule' && !booth} onClick={() => show(true)}>
        {label}
      </Button>
      {confirm && (
        <Modal title={label} onClose={() => show(false)}>
          <p>
            ¿Actualizar el pedido {o.id} de {o.customer}? El cambio será visible en su cuenta.
          </p>
          <Notice text={action.error} />
          <Button
            busy={action.pending}
            onClick={() =>
              action.run(
                () =>
                  api('/sales/' + o.id + '/delivery', 'POST', {
                    action: next,
                    booth: booth || undefined,
                  }),
                () => show(false)
              )
            }
          >
            Confirmar
          </Button>
        </Modal>
      )}
    </>
  )
}
function Resolve({ o }: { o: Purchase }) {
  const action = useAction()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        const f = form(e)
        void action.run(() =>
          api('/sales/' + o.id + '/resolve', 'POST', {
            approve: f('choice') === 'yes',
            reason: f('reason'),
          })
        )
      }}
    >
      <label>
        Decisión
        <select name="choice" required defaultValue="">
          <option disabled value="">
            Seleccionar
          </option>
          <option value="yes">Aprobar {o.amount ? 'y solicitar reembolso' : ''}</option>
          <option value="no">Rechazar</option>
        </select>
      </label>
      <label>
        Explicación
        <textarea name="reason" minLength={3} maxLength={700} required />
      </label>
      <Notice text={action.error} />
      <Button type="submit" busy={action.pending}>
        Confirmar decisión
      </Button>
    </form>
  )
}
export function Cancellation() {
  const { id } = useParams(),
    q = useData<Purchase>('/orders/' + id),
    action = useAction(),
    nav = useNavigate()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    const f = form(e)
    void action.run(
      () => api('/orders/' + id + '/cancel', 'POST', { reason: f('reason') }),
      () => nav('/pedidos/' + id, { replace: true })
    )
  }
  return (
    <Remote query={q}>
      {(o) => (
        <Page
          narrow
          back={['/pedidos/' + id, 'Detalle de la operación']}
          title="Cancelación y reembolso"
        >
          <form className="card stack pad" onSubmit={submit}>
            <div className="row apart">
              <strong>{o.id}</strong>
              <OrderBadge o={o} />
            </div>
            <h3>
              {o.label} · {money(o.amount)}
            </h3>
            {o.cancellation === 'none' &&
            o.state === 'paid' &&
            !o.admitted_at &&
            !['shipped', 'delivered'].includes(o.delivery) ? (
              <>
                <p>
                  {o.issuer} revisará tu solicitud.{' '}
                  {o.amount > 0
                    ? 'Si se aprueba, se solicitará el reembolso y podrás seguir su estado desde tu pedido.'
                    : 'Si se aprueba, tu entrada dejará de ser válida.'}
                </p>
                <label>
                  Motivo
                  <textarea name="reason" required minLength={3} maxLength={700} />
                </label>
                <Notice text={action.error} />
                <Button busy={action.pending} type="submit">
                  Enviar solicitud
                </Button>
              </>
            ) : (
              <p>La operación ya no admite solicitudes. {o.resolution}</p>
            )}
            <Forward to={'/pedidos/' + id}>Volver sin cambios</Forward>
          </form>
        </Page>
      )}
    </Remote>
  )
}
export function Tracking() {
  const { id } = useParams(),
    q = useData<Purchase>('/orders/' + id, 10000)
  return (
    <Remote query={q}>
      {(o) => (
        <Page narrow title="Seguimiento del envío" back={['/pedidos/' + id, 'Detalle del pedido']}>
          <section className="card stack pad">
            <div className="row apart">
              <strong>{o.id}</strong>
              <OrderBadge o={o} />
            </div>
            <h3>{o.label}</h3>
            <p>{o.kind === 'ticket' ? ticketPlace(o) : o.destination}</p>
            {o.tracking ? (
              <>
                <div className="callout">
                  <strong>Guía · {o.tracking}</strong>
                  
                </div>
                <ol className="timeline">
                  {['En preparación', 'En tránsito', 'Entregado'].map((step, i) => (
                    <li key={step} className={i < 2 || o.delivery === 'delivered' ? 'done' : ''}>
                      <span>
                        <Check />
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
                {o.trackingUnavailable && (
                  <Notice text="El operador no responde. Se muestra el último estado guardado." />
                )}
                <small>Última actualización · {dateTime(o.updated)}</small>
              </>
            ) : (
              <p>El pedido aún no tiene guía de envío.</p>
            )}
            <Button busy={q.isFetching} className="outline" onClick={() => q.refetch()}>
              <RefreshCw />
              Actualizar estado
            </Button>
          </section>
        </Page>
      )}
    </Remote>
  )
}
export function Receipts() {
  const q = useData<Receipt[]>('/receipts', 12000)
  return (
    <Page
      back={['/cuenta', 'Mi cuenta']}
      title="Mis comprobantes"
      info="Consulta y descarga los documentos de tus pedidos."
      actions={<Forward to="/pedidos">Mis pedidos</Forward>}
    >
      <Remote query={q}>
        {(items) =>
          items.length ? (
            <div className="cards two">
              {items.map((r) => (
                <ReceiptCard key={r.id} item={r} />
              ))}
            </div>
          ) : (
            <Empty title="Aún no tienes comprobantes" icon={<ReceiptText />} />
          )
        }
      </Remote>
    </Page>
  )
}
function ReceiptCard({ item: r }: { item: Receipt }) {
  const [open, set] = useState(false),
    action = useAction()
  const issued = r.status === 'issued'
  return (
    <article className="card pad stack">
      <div className="row apart wrap">
        <strong className="inline">
          <ReceiptText />
          {r.number || billNames[r.kind]}
        </strong>
        <Badge tone={issued ? 'mint' : 'sand'}>{issued ? 'Disponible' : 'Pendiente'}</Badge>
      </div>
      <div>
        <h3>
          {billNames[r.kind]} · {money(r.amount)}
        </h3>
        <p>
          {r.issuer} · {r.label}
        </p>
        <Link className="subtle-link" to={'/pedidos/' + r.purchase}>
          {r.purchase}
        </Link>
      </div>
      {issued ? (
        <div className="actions">
          <Button className="outline" onClick={() => set(true)}>
            Vista previa
          </Button>
          <a className="textlink" download href={base + '/receipts/' + r.id + '/file'}>
            <Download />
            Descargar
          </a>
        </div>
      ) : (
        <Button
          className="outline"
          busy={action.pending}
          onClick={() => action.run(() => api('/receipts/' + r.id + '/refresh', 'POST'))}
        >
          Consultar estado
        </Button>
      )}
      <Notice text={action.error} />
      {open && (
        <Modal title={billNames[r.kind]} onClose={() => set(false)}>
          <Badge tone="sand">Sin validez tributaria</Badge>
          <h3>{r.number}</h3>
          <p>
            {r.issuer} · {r.label}
          </p>
          {r.original && <p>Documento de origen · {r.original}</p>}
          <p>
            {r.purchase} · {dateTime(r.created)}
          </p>
          <strong className="big-price">{money(r.amount)}</strong>
          <a className="btn" href={base + '/receipts/' + r.id + '/file'} download>
            Descargar documento (.txt)
          </a>
        </Modal>
      )}
    </article>
  )
}
