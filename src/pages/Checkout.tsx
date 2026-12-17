import { Photo } from '../Photo'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Clock3, CircleX, MapPin, Truck, Trash2, Store } from 'lucide-react'
import { api, Remote, useAction, useData, useOperation, useSelection, useViewer } from '../api'
import {
  type Address,
  type CartItem,
  type Purchase,
  type FairPoint,
  stateNames,
  money,
  slotTime,
} from '../../shared/model'
import { Button, Badge, Quantity, Page, Forward, Totals, Empty, Notice, OrderBadge } from '../ui'

function BasketRow({ p, disabled }: { p: CartItem; disabled: boolean }) {
  const action = useAction(),
    blocked = !p.available || !p.stock,
    changed = p.previous !== p.price
  const update = (qty: number) =>
    action.run(() => api('/cart/' + p.id, 'PUT', { qty, price: p.price, add: false }))
  return (
    <div className="stack smallgap basket-line">
      <div className="basket-body">
        <Photo src={p.photo} alt="" />
        <div className="stack smallgap grow">
          {p.available ? (
            <Link to={'/piezas/' + p.id}>
              <strong>{p.name}</strong>
            </Link>
          ) : (
            <strong>{p.name}</strong>
          )}
          <small>{money(p.price)} por unidad</small>
          <div className="row wrap">
            {!blocked && (
              <Quantity
                value={p.qty}
                max={p.stock}
                onChange={(v) => update(Math.min(p.stock, v))}
                disabled={disabled || action.pending || changed}
              />
            )}
            <button
              className="subtle-link inline"
              disabled={disabled || action.pending}
              onClick={() => action.run(() => api('/cart/' + p.id, 'DELETE'))}
            >
              <Trash2 />
              Quitar
            </button>
          </div>
        </div>
        <strong>{money(p.price * p.qty)}</strong>
      </div>
      {blocked ? (
        <Notice text="Esta pieza ya no está disponible. Retírala para continuar." />
      ) : changed ? (
        <div className="callout stack smallgap">
          <p>
            El precio cambió de {money(p.previous)} a {money(p.price)}.
          </p>
          <Button
            className="outline"
            busy={action.pending}
            onClick={() => update(Math.min(p.stock, p.qty))}
          >
            Aceptar precio actual
          </Button>
        </div>
      ) : p.stock < p.qty ? (
        <Notice text={'Solo quedan ' + p.stock + ' unidades. Reduce la cantidad.'} />
      ) : null}
      <Notice text={action.error} />
    </div>
  )
}
export function Basket({ shipping = false }: { shipping?: boolean }) {
  const q = useData<CartItem[]>('/cart'),
    selection = useSelection(),
    addresses = useData<Address[]>('/addresses')
  const [params] = useSearchParams()
  const currentSeller = encodeURIComponent(params.get('seller') || '')
  return (
    <Page
      title={shipping ? 'Envío a domicilio' : 'Bolsa y pago'}
      back={
        shipping
          ? ['/bolsa?seller=' + currentSeller, 'Volver a la bolsa']
          : ['/artesanias', 'Seguir explorando']
      }
      info={
        shipping
          ? 'Elige una dirección para consultar la cobertura y el total.'
          : 'Cada taller prepara y cobra su propio pedido. Las demás piezas se quedan en tu bolsa.'
      }
      actions={
        shipping && (
          <Link className="btn outline" to={'/direcciones?seller=' + currentSeller}>
            Mis direcciones
          </Link>
        )
      }
    >
      <Remote query={q}>
        {(rows) => {
          if (!rows.length)
            return (
              <Empty title="Tu bolsa está vacía">
                <p>Elige una pieza del catálogo para empezar.</p>
                <Forward to="/artesanias">Explorar artesanías</Forward>
              </Empty>
            )
          const sellers = Array.from(new Set(rows.map((p) => p.seller)))
          const selected = sellers.includes(params.get('seller') ?? '')
            ? params.get('seller')!
            : sellers[0]
          return (
            <Remote query={selection}>
              {(s) => (
                <Remote query={addresses}>
                  {(a) => (
                    <div className="stack biggap">
                      {sellers.length > 1 && (
                        <div className="tabs">
                          {sellers.map((seller) => (
                            <Link
                              key={seller}
                              to={(shipping ? '/envio' : '/bolsa') + '?seller=' + seller}
                              className={selected === seller ? 'selected' : ''}
                            >
                              {rows.find((r) => r.seller === seller)?.shop} ·{' '}
                              {rows.filter((r) => r.seller === seller).reduce((n, x) => n + x.qty, 0)}
                            </Link>
                          ))}
                        </div>
                      )}
                      <VendorBag
                        key={selected + String(shipping)}
                        rows={rows.filter((p) => p.seller === selected)}
                        points={s.points.filter((p) => p.artisan === selected && p.pickup)}
                        addresses={a}
                        shipping={shipping}
                      />
                      {sellers
                        .filter((seller) => seller !== selected)
                        .map((seller) => (
                          <div key={seller} className="card pad">
                            <div className="row apart wrap">
                              <h3>{rows.find((r) => r.seller === seller)?.shop}</h3>
                              <Forward to={'/bolsa?seller=' + seller}>Revisar este taller</Forward>
                            </div>
                            {rows
                              .filter((p) => p.seller === seller)
                              .map((p) => (
                                <BasketRow key={p.id} p={p} disabled={false} />
                              ))}
                          </div>
                        ))}
                    </div>
                  )}
                </Remote>
              )}
            </Remote>
          )
        }}
      </Remote>
    </Page>
  )
}

function VendorBag({
  rows,
  points,
  addresses,
  shipping,
}: {
  rows: CartItem[]
  points: FairPoint[]
  addresses: Address[]
  shipping: boolean
}) {
  const [address, setAddress] = useState(''),
    [booth, setBooth] = useState(''),
    [invoice, setInvoice] = useState(false),
    [fiscal, setFiscal] = useState('')
  const point = points.find((p) => p.id === booth) ?? points[0],
    home = addresses.find((a) => a.id === address) ?? addresses[0]
  const fee = shipping ? (home?.fee ?? null) : point ? 0 : null
  const seller = rows[0].seller,
    op = useOperation(),
    action = useAction(),
    nav = useNavigate()
  const subtotal = rows.reduce((n, x) => n + x.price * x.qty, 0)
  const ready =
    rows.every((p) => p.available && p.stock >= p.qty && p.price === p.previous) &&
    fee !== null &&
    (!invoice || /^\d{11}$/.test(fiscal))
  const pay = () =>
    action.run(
      () =>
        op('/checkout', {
          seller,
          method: shipping ? 'delivery' : 'pickup',
          destination: shipping ? home?.id : point?.id,
          fee,
          bill: invoice ? 'factura' : 'boleta',
          fiscal,
          lines: rows.map(({ id, price, qty }) => ({ id, price, qty })),
        }),
      (r) => nav('/pago/' + r.id)
    )
  return (
    <div className="columns">
      <div className="stack">
        <article className="card pad">
          <div className="row apart">
            <h3 className="inline">
              <Store />
              {rows[0].shop}
            </h3>
            <Badge tone="lavender">{rows.reduce((n, p) => n + p.qty, 0)} en la bolsa</Badge>
          </div>
          {rows.map((p) => (
            <BasketRow key={p.id} p={p} disabled={action.pending} />
          ))}
        </article>
        <section className="card pad stack">
          <h3>Forma de entrega</h3>
          <div className="choice-grid">
            <Link className={'choice ' + (!shipping ? 'selected' : '')} to={'/bolsa?seller=' + seller}>
              <MapPin />
              <strong>Recojo en feria</strong>
              <small>{points.length ? 'Gratis' : 'Sin puntos habilitados'}</small>
            </Link>
            <Link className={'choice ' + (shipping ? 'selected' : '')} to={'/envio?seller=' + seller}>
              <Truck />
              <strong>Envío a domicilio</strong>
              <small>Cotizar por dirección</small>
            </Link>
          </div>
          {shipping ? (
            <>
              {addresses.map((a) => (
                <label key={a.id} className={'radio-card ' + (a.id === home?.id ? 'selected' : '')}>
                  <input
                    type="radio"
                    checked={a.id === home?.id}
                    name="address"
                    onChange={() => setAddress(a.id)}
                  />
                  <span className="stack smallgap grow">
                    <strong>{a.label}</strong>
                    <span>
                      {a.line}, {a.district}
                    </span>
                    <small>
                      {a.recipient} · {a.phone}
                    </small>
                  </span>
                  <Badge tone={a.fee === null ? 'sand' : 'mint'}>
                    {a.quoteUnavailable
                      ? 'Tarifa pendiente'
                      : a.fee === null
                        ? 'Sin cobertura'
                        : money(a.fee)}
                  </Badge>
                </label>
              ))}
              {fee === null && (
                <Notice
                  text={
                    home?.quoteUnavailable
                      ? 'No se pudo consultar la tarifa. Elige otro destino, actualiza la página o selecciona recojo.'
                      : addresses.length
                        ? 'Sin cobertura para este destino. Elige otra dirección o recojo en feria.'
                        : 'Guarda una dirección para cotizar tu envío.'
                  }
                />
              )}
              <Forward to={'/direcciones?seller=' + seller}>Agregar o editar dirección</Forward>
            </>
          ) : (
            <>
              {points.map((p) => (
                <label key={p.id} className={'radio-card ' + (point?.id === p.id ? 'selected' : '')}>
                  <input
                    name="point"
                    type="radio"
                    checked={point?.id === p.id}
                    onChange={() => setBooth(p.id)}
                  />
                  <span className="stack smallgap">
                    <strong>
                      {p.place} · Puesto {p.code}
                    </strong>
                    <span className="capitalize">{slotTime(p.starts, p.ends)}</span>
                    <small>{p.location}</small>
                  </span>
                </label>
              ))}
              {!point ? (
                <Notice text="El taller aún no tiene punto de recojo. Consulta la opción de envío." />
              ) : (
                <Forward to={'/eventos/' + point.event + '/mapa?puesto=' + point.id}>
                  Ver en el mapa
                </Forward>
              )}
            </>
          )}
        </section>
      </div>
      <aside className="card pad stack sticky">
        <h2>Resumen</h2>
        <Totals subtotal={subtotal} fee={fee} />
        <label>
          Comprobante
          <select
            value={invoice ? 'factura' : 'boleta'}
            onChange={(e) => setInvoice(e.target.value === 'factura')}
          >
            <option value="boleta">Boleta</option>
            <option value="factura">Factura</option>
          </select>
        </label>
        {invoice && (
          <label>
            RUC
            <input
              inputMode="numeric"
              maxLength={11}
              placeholder="11 dígitos"
              value={fiscal}
              onChange={(e) => setFiscal(e.target.value.replace(/\D/g, ''))}
            />
          </label>
        )}
        <div className="callout inline">
          <Clock3 />
          Al iniciar el pago reservaremos tus piezas durante 10 minutos.
        </div>
        <Notice text={action.error} />
        <Button className="large full" disabled={!ready} busy={action.pending} onClick={pay}>
          Iniciar pago <ArrowRight />
        </Button>
      </aside>
    </div>
  )
}

export function Timer({ until }: { until: number }) {
  const [time, setTime] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const timer = setInterval(() => setTime(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, until - time)
  return (
    <Badge tone="sand">
      <Clock3 />
      {seconds
        ? 'Reserva · ' +
          Math.floor(seconds / 60)
            .toString()
            .padStart(2, '0') +
          ':' +
          String(seconds % 60).padStart(2, '0')
        : 'Reserva vencida'}
    </Badge>
  )
}
export function Payment() {
  const { id } = useParams(),
    q = useData<Purchase>('/orders/' + id, 8000)
  const action = useAction(),
    nav = useNavigate(),
    user = useViewer().data?.user
  function outcome(value: string) {
    void action.run(
      () => api<Purchase>('/orders/' + id + '/payment', 'POST', { outcome: value }),
      (o) => {
        if (o.state === 'paid')
          nav((o.kind === 'ticket' ? '/entradas/' : '/confirmacion/') + id, { replace: true })
      }
    )
  }
  return (
    <Remote query={q}>
      {(o) => {
        const review = o.state === 'review',
          pending = o.state === 'pending'
        return (
          <Page title="Estado del pago" narrow back={['/pedidos', 'Mis pedidos']}>
            <div className="card pad stack">
              <div className="row apart">
                <span className="kicker">{o.id}</span>
                {pending && o.expires ? <Timer until={o.expires} /> : <OrderBadge o={o} />}
              </div>
              <h2>{o.label}</h2>
              <p>
                {o.issuer} · {o.destination}
              </p>
              <div className="row apart total">
                <strong>Importe</strong>
                <strong>{money(o.amount)}</strong>
              </div>
              {o.late_refund && (
                <Notice
                  success={o.late_refund === 'refunded'}
                  text={
                    o.late_refund === 'pending'
                      ? 'El pago llegó fuera de plazo. Solicitamos su devolución y conservamos la asignación actual.'
                      : 'El pago tardío fue devuelto. Esta reserva ya terminó.'
                  }
                />
              )}
              {(review || pending) && user?.id === o.buyer ? (
                <>
                  {review && <Notice text="Tu reserva sigue activa mientras revisamos el pago. No vuelvas a pagar." />}
                  {review && (
                    <Button busy={action.pending} onClick={() => outcome('check')}>
                      Consultar estado
                    </Button>
                  )}
                  {(!review || !import.meta.env.ANDESFEST_WEB) && (
                    <Button busy={action.pending} onClick={() => outcome('approved')}>
                      {import.meta.env.ANDESFEST_WEB ? 'Confirmar reserva' : review ? 'Resolver como aprobado' : 'Simular pago de ' + money(o.amount)}
                    </Button>
                  )}
                  {!import.meta.env.ANDESFEST_WEB && (<div className="actions">
                    <Button
                      className="outline"
                      disabled={action.pending}
                      onClick={() => outcome('declined')}
                    >
                      Simular rechazo
                    </Button>
                    {!review && (
                      <Button
                        className="outline"
                        disabled={action.pending}
                        onClick={() => outcome('review')}
                      >
                        Dejar en revisión
                      </Button>
                    )}
                  </div>)}
                  {!review && (
                    <button
                      className="subtle-link"
                      disabled={action.pending}
                      onClick={() => outcome('void')}
                    >
                      Cancelar y liberar reserva
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="inline">
                    {o.state === 'paid' ? <CheckCircle2 /> : <CircleX />}
                    {stateNames[o.state]}
                  </div>
                  {o.kind === 'goods' && ['cancelled', 'expired', 'declined'].includes(o.state) && (
                    <Button
                      className="outline"
                      busy={action.pending}
                      onClick={() =>
                        action.run(
                          () => api('/orders/' + o.id + '/repeat', 'POST'),
                          () => nav('/bolsa?seller=' + o.merchant)
                        )
                      }
                    >
                      Volver a agregar a la bolsa
                    </Button>
                  )}
                  {o.kind === 'ticket' && o.event && o.state !== 'paid' && (
                    <Forward to={'/eventos/' + o.event}>Volver a la actividad</Forward>
                  )}
                </>
              )}
              <Notice text={action.error} />
              <Forward to={'/pedidos/' + o.id}>Detalle de la operación</Forward>
            </div>
          </Page>
        )
      }}
    </Remote>
  )
}
export function Confirmation() {
  const { id } = useParams(),
    q = useData<Purchase>('/orders/' + id)
  return (
    <Remote query={q}>
      {(o) => (
        <Page
          narrow
          title={
            o.state === 'paid'
              ? o.kind === 'booth'
                ? 'Puesto confirmado'
                : 'Pedido confirmado'
              : stateNames[o.state]
          }
        >
          <div className="success-panel">
            <CheckCircle2 />
            <div>
              <h2>{o.label}</h2>
              <p>
                {o.id} · {o.issuer}
              </p>
            </div>
            <OrderBadge o={o} />
          </div>
          <section className="card pad stack">
            <h3>
              {o.method === 'pickup'
                ? 'Recojo en feria'
                : o.method === 'delivery'
                  ? 'Envío a domicilio'
                  : 'Ubicación'}
            </h3>
            <p>{o.destination}</p>
            <div className="row apart">
              <strong>Total</strong>
              <strong>{money(o.amount)}</strong>
            </div>
            <Link className="btn" to={'/pedidos/' + o.id}>
              Ver detalle del pedido
            </Link>
            <Forward to="/cuenta">Mi cuenta</Forward>
          </section>
        </Page>
      )}
    </Remote>
  )
}
