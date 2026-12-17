import { Photo } from '../Photo'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  CalendarDays,
  MapPin,
  List,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Clock3,
  Ticket,
  Store,
  MapPinned,
  Printer,
  ShieldCheck,
  CheckCircle2,
  Milestone,
  Compass,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Remote, useAction, useData, useOperation, useSelection, useViewer } from '../api'
import {
  type Activity,
  type FairPoint,
  type Summary,
  type Purchase,
  fullDate,
  hour,
  kindNames,
  money,
  localISO,
  stamp,
  slotTime,
  ticketPlace,
} from '../../shared/model'
import { Page, Badge, Empty, Notice, Button, Forward, ActivityCard, OrderBadge } from '../ui'

type EventInfo = {
  event: Activity
  points: FairPoint[]
  map: { place: string; directions: string; link: string | null }
}
export function Agenda() {
  const events = useData<Activity[]>('/events')
  const [params, set] = useSearchParams()
  const value = (key: string) => params.get(key) ?? ''
  const calendar = value('vista') === 'calendario'
  const day = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value('dia')) ? value('dia') : ''
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(value('mes')) ? value('mes') : ''
  function goToMonth(ym: string) {
    const x = new URLSearchParams(params)
    if (ym) x.set('mes', ym)
    else x.delete('mes')
    x.delete('dia')
    set(x, { replace: true })
  }
  function update(key: string, v: string) {
    const x = new URLSearchParams(params)
    if (v) x.set(key, v)
    else x.delete(key)
    if (key === 'dia' && v) x.set('mes', v.slice(0, 7))
    set(x, { replace: true })
  }
  const cats = useSelection().data?.categories.filter((c) => c.scope === 'event') ?? []
  const match = (e: Activity) =>
    (!value('tipo') || e.kind === value('tipo')) &&
    (!value('cat') || e.category === value('cat')) &&
    (!value('lugar') ||
      e.place.toLocaleLowerCase().includes(value('lugar').toLocaleLowerCase().trim())) &&
    (!value('precio') || (e.price === 0 ? 'gratis' : 'pago') === value('precio')) &&
    (!value('q') || e.name.toLocaleLowerCase().includes(value('q').toLocaleLowerCase().trim()))
  return (
    <Page
      title="Agenda de ferias y talleres"
      info="Explora ferias, talleres y exposiciones en Ayacucho. Elige una fecha para conocer los horarios y reservar tu lugar."
      actions={
        <div className="tabs">
          <button className={!calendar ? 'selected' : ''} onClick={() => update('vista', '')}>
            <List />
            Lista
          </button>
          <button className={calendar ? 'selected' : ''} onClick={() => update('vista', 'calendario')}>
            <CalendarDays />
            Calendario
          </button>
        </div>
      }
    >
      <div className="filters event-filters">
        <label>
          Buscar
          <input
            value={value('q')}
            onChange={(e) => update('q', e.target.value)}
            placeholder="Quinua…"
          />
        </label>
        <label>
          Tipo
          <select value={value('tipo')} onChange={(e) => update('tipo', e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(kindNames).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Categoría
          <select value={value('cat')} onChange={(e) => update('cat', e.target.value)}>
            <option value="">Todas</option>
            {cats.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fecha
          <input type="date" value={value('dia')} onChange={(e) => update('dia', e.target.value)} />
        </label>
        <label>
          Lugar
          <input
            value={value('lugar')}
            onChange={(e) => update('lugar', e.target.value)}
            placeholder="Ayacucho"
          />
        </label>
        <label>
          Acceso
          <select value={value('precio')} onChange={(e) => update('precio', e.target.value)}>
            <option value="">Todos</option>
            <option value="gratis">Gratuito</option>
            <option value="pago">De pago</option>
          </select>
        </label>
      </div>
      <Remote query={events}>
        {(rows) => {
          const list = rows.filter(match)
          const months = Array.from(new Set(rows.map((a) => localISO(a.starts).slice(0, 7))))
          const visibleMonth =
            day.slice(0, 7) || month || localISO(list[0]?.starts || Date.now() / 1000).slice(0, 7)
          const shown = list.filter((a) => {
            const from = localISO(a.starts).slice(0, 10),
              to = localISO(a.ends - 1).slice(0, 10)
            if (day) return from <= day && to >= day
            return (
              (!calendar && !month) ||
              (from.slice(0, 7) <= visibleMonth && to.slice(0, 7) >= visibleMonth)
            )
          })
          return (
            <div className={calendar ? 'calendar-layout' : ''}>
              {calendar && (
                <Calendar
                  list={list}
                  monthKey={visibleMonth}
                  onMonth={goToMonth}
                  selected={day}
                  onSelect={(date) => update('dia', date)}
                />
              )}
              <div>
                {!calendar && (months.length > 1 || month) && (
                  <div className="agenda-months" role="group" aria-label="Filtrar por mes">
                    <button aria-pressed={!month && !day} onClick={() => goToMonth('')}>
                      Todos los meses
                    </button>
                    {months.map((ym) => (
                      <button key={ym} aria-pressed={month === ym} onClick={() => goToMonth(ym)}>
                        {stamp(Date.parse(ym + '-01T12:00:00Z') / 1000, {
                          month: 'long',
                          year: 'numeric',
                        })}
                      </button>
                    ))}
                  </div>
                )}
                <div className="row apart toolbar">
                  <strong>
                    {shown.length} {shown.length === 1 ? 'actividad' : 'actividades'}
                  </strong>
                  <button className="textlink" onClick={() => set({})}>
                    Limpiar filtros
                  </button>
                </div>
                {shown.length ? (
                  <div className={calendar ? 'stack' : 'cards agenda-grid'}>
                    {shown.map((e) => (
                      <ActivityCard key={e.slot} a={e} />
                    ))}
                  </div>
                ) : (
                  <Empty title="No hay actividades con estos filtros" icon={<CalendarDays />}>
                    <Button onClick={() => set({})}>Ver agenda completa</Button>
                  </Empty>
                )}
              </div>
            </div>
          )
        }}
      </Remote>
    </Page>
  )
}
function Calendar({
  list,
  selected,
  onSelect,
  monthKey,
  onMonth,
}: {
  list: Activity[]
  selected: string
  onSelect: (date: string) => void
  monthKey: string
  onMonth: (ym: string) => void
}) {
  const month = new Date(monthKey + '-01T12:00:00Z')
  const days = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate()
  const spans = list.map((e) => [localISO(e.starts).slice(0, 10), localISO(e.ends - 1).slice(0, 10)])
  const shift = (delta: number) => {
    const d = new Date(month)
    d.setUTCMonth(d.getUTCMonth() + delta)
    onMonth(d.toISOString().slice(0, 7))
  }
  return (
    <aside className="calendar card pad stack">
      <div className="row apart">
        <button className="iconbtn" aria-label="Mes anterior" onClick={() => shift(-1)}>
          <ChevronLeft />
        </button>
        <strong className="capitalize">
          {stamp(month.getTime() / 1000, { month: 'long', year: 'numeric' })}
        </strong>
        <button className="iconbtn" aria-label="Mes siguiente" onClick={() => shift(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="days">
        {'LMXJVSD'.split('').map((d) => (
          <small key={d}>{d}</small>
        ))}
        {Array.from({ length: (month.getUTCDay() + 6) % 7 }, (_, i) => (
          <span key={'pad' + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = month.toISOString().slice(0, 8) + String(i + 1).padStart(2, '0')
          const count = spans.filter(([from, to]) => from <= key && to >= key).length
          return (
            <button
              key={key}
              aria-pressed={key === selected}
              aria-label={key + ' · ' + count + ' actividades'}
              className={key === selected ? 'selected' : count ? 'available' : ''}
              onClick={() => onSelect(key === selected ? '' : key)}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <small>Los días en violeta tienen actividades.</small>
      <button className="textlink" onClick={() => onSelect('')}>
        Ver todo el mes
      </button>
    </aside>
  )
}
export function EventDetail() {
  const { id } = useParams(),
    q = useData<EventInfo>('/events/' + id),
    agenda = useData<Activity[]>('/events')
  const user = useViewer().data?.user
  return (
    <Remote query={q}>
      {({ event: e, points }) => {
        const related =
          agenda.data?.filter(
            (s) =>
              s.id !== e.id &&
              s.kind !== 'feria' &&
              localISO(s.starts).slice(0, 10) === localISO(e.starts).slice(0, 10)
          ) || []
        const onsite = e.kind === 'feria'
        return (
          <section className="page stack biggap">
            <Link className="back" to="/agenda">
              <ChevronLeft />
              Agenda de ferias y talleres
            </Link>
            <div className="event-hero split">
              <div className="stack">
                <div className="row wrap">
                  <Badge>
                    <Ticket />
                    {e.price ? money(e.price) : 'Ingreso libre'}
                  </Badge>
                  <Badge tone="lavender">{kindNames[e.kind]}</Badge>
                </div>
                <h1>{e.name}</h1>
                <div className="facts">
                  <span className="capitalize">
                    <CalendarDays />
                    {fullDate(e.starts)}
                    {localISO(e.starts).slice(0, 10) !== localISO(e.ends).slice(0, 10) &&
                      ' al ' + fullDate(e.ends)}
                  </span>
                  <span>
                    <Clock3 />
                    {hour(e.starts)} – {hour(e.ends)} h
                  </span>
                  <span>
                    <MapPin />
                    {e.place}
                  </span>
                </div>
                <p>{e.description}</p>
                <div className="actions">
                  <Link
                    to={'/inscripcion/' + e.id}
                    className={'btn ' + (onsite && !e.price ? 'outline' : '')}
                  >
                    {e.capacity <= e.occupied
                      ? 'Ver aforo'
                      : e.price
                        ? 'Reservar · ' + money(e.price)
                        : 'Inscribirme gratis'}
                    <ArrowRight />
                  </Link>
                  <Link className={onsite ? 'btn' : 'btn outline'} to={'/eventos/' + e.id + '/mapa'}>
                    <MapPinned />
                    {onsite ? 'Ver mapa y recojo' : 'Cómo llegar'}
                  </Link>
                </div>
              </div>
              <Photo className="rounded" src={e.photo} alt={e.name} />
            </div>
            {onsite && related.length > 0 && (
              <section className="stack">
                <h2>Talleres del día</h2>
                {related.map((a) => (
                  <ActivityCard key={a.id} a={a} />
                ))}
              </section>
            )}
            {onsite && (
              <div>
                <div className="section-head">
                  <div>
                    <h2>Zona de expositores</h2>
                    <p className="muted">
                      {points.length} talleres en la feria. Elige un puesto para conocer sus piezas.
                    </p>
                  </div>
                  {user?.role === 'artisan' && (
                    <Forward to="/artesano/puestos" soft>
                      Solicitar puesto
                    </Forward>
                  )}
                </div>
                <div className="cards">
                  {[...points]
                    .sort(
                      (a, b) =>
                        Number(['A12', 'B04', 'C02'].includes(b.code)) -
                        Number(['A12', 'B04', 'C02'].includes(a.code))
                    )
                    .map((p) => (
                      <article className="card pad stack smallgap" key={p.id}>
                        <div className="row apart">
                          <Badge tone="lavender">Puesto {p.code}</Badge>
                          {!!p.pickup && <small>Recojo</small>}
                        </div>
                        <h3>{p.shop}</h3>
                        <p className="clamp">{p.bio}</p>
                        <Forward to={'/tiendas/' + p.artisan}>Ver tienda</Forward>
                      </article>
                    ))}
                </div>
              </div>
            )}
          </section>
        )
      }}
    </Remote>
  )
}
export function MapPage() {
  const { id } = useParams(),
    [params, set] = useSearchParams(),
    q = useData<EventInfo>('/events/' + id)
  return (
    <Remote query={q}>
      {({ event: e, points, map }) => {
        const p =
          points.find((p) => p.id === params.get('puesto')) ||
          points.find((p) => p.code === 'A12') ||
          points[0]
        return (
          <Page
            title={p ? 'Mapa y recojo' : 'Cómo llegar'}
            back={['/eventos/' + id, e.name]}
            info={map.place}
          >
            <div className="columns">
              <section className="card fair-map">
                <div className="row apart">
                  <Badge tone="paper">
                    <Compass />
                    Norte
                  </Badge>
                  <small>Plano orientativo · Sin escala</small>
                </div>
                {p ? (
                  <div className="map-stalls">
                    {['A', 'B', 'C', 'Otros'].map((zone) => {
                      const local = points.filter((point) =>
                        zone === 'Otros' ? !'ABC'.includes(point.code[0]) : point.code.startsWith(zone)
                      )
                      if (!local.length) return null
                      return (
                        <div key={zone} className="stack smallgap">
                          <strong>{zone === 'Otros' ? zone : 'Pasillo ' + zone}</strong>
                          <div className="row wrap">
                            {local.map((b) => (
                              <button
                                aria-pressed={p.id === b.id}
                                title={b.shop}
                                key={b.id}
                                onClick={() => set({ puesto: b.id }, { replace: true })}
                              >
                                {b.code}
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="map-center">
                    <MapPin />
                    <h2>{e.place}</h2>
                  </div>
                )}
                <div className="inline">
                  <Milestone /> Acceso a {e.name}
                </div>
              </section>
              <aside className="card pad stack">
                <Badge>
                  <MapPin />
                  {p ? 'Puesto ' + p.code : 'Punto de encuentro'}
                </Badge>
                <h2>{p?.shop || e.name}</h2>
                <p>{map.place}</p>
                <p>{p?.location}</p>
                <p className="capitalize">{slotTime(e.starts, e.ends)}</p>
                <p>{map.directions}</p>
                {p && (
                  <>
                    <strong>{p.pickup ? 'Recojo gratuito habilitado' : 'Solo exhibición'}</strong>
                    <Link to={'/tiendas/' + p.artisan} className="btn">
                      <Store />
                      Ver tienda
                    </Link>
                  </>
                )}
                {map.link && (
                  <a className="textlink" href={map.link} target="_blank" rel="noreferrer">
                    Abrir indicaciones
                  </a>
                )}
                <small>Plano de referencia. Las indicaciones no usan tu ubicación.</small>
              </aside>
            </div>
          </Page>
        )
      }}
    </Remote>
  )
}
export function Enrol() {
  const { id } = useParams(),
    q = useData<EventInfo>('/events/' + id, 20000),
    purchases = useData<Summary[]>('/orders')
  const viewer = useViewer().data!.user!,
    nav = useNavigate(),
    action = useAction(),
    op = useOperation()
  return (
    <Remote query={q}>
      {({ event: e }) => {
        const free = !e.price,
          available = Math.max(0, e.capacity - e.occupied)
        const current = purchases.data?.find(
          (o) => o.slot === e.slot && ['paid', 'pending', 'review', 'refunding'].includes(o.state)
        )
        const reserve = () =>
          action.run(
            () => op('/enrolments', { slot: e.slot, price: e.price, revision: e.revision }),
            (r) => nav((free ? '/entradas/' : '/pago/') + r.id)
          )
        return (
          <Page
            title={
              free
                ? 'Inscripción ' +
                  { feria: 'a la feria', taller: 'al taller', exposicion: 'a la exposición' }[e.kind]
                : 'Reserva de actividad'
            }
            back={['/agenda', 'Ver agenda']}
          >
            <div className="columns">
              <article className="card pad stack">
                <div className="row wrap">
                  <Badge tone="lavender">{kindNames[e.kind]}</Badge>
                  <Badge tone={available ? 'mint' : 'sand'}>
                    {available ? available + ' cupos disponibles' : 'Sin cupos'}
                  </Badge>
                </div>
                <h2>{e.name}</h2>
                <p className="capitalize">{slotTime(e.starts, e.ends)}</p>
                <p className="inline">
                  <MapPin />
                  {e.place}
                </p>
                <Photo src={e.photo} className="event-photo" alt={e.name} />
                <p>{e.description}</p>
                <Forward to={'/eventos/' + id + '/mapa'}>Ver ubicación</Forward>
              </article>
              <aside className="card pad stack sticky">
                <h3>Participante</h3>
                <p>
                  {viewer.name}
                  <br />
                  {viewer.email}
                </p>
                <div className="row apart total">
                  <strong>Una entrada</strong>
                  <strong>{free ? 'Gratuita' : money(e.price)}</strong>
                </div>
                <p className="callout">
                  {free
                    ? 'La inscripción se confirma de inmediato. Presenta tu entrada QR al llegar.'
                    : 'Tienes 10 minutos para completar el pago. La entrada se emite con el pago confirmado.'}
                </p>
                <Notice text={action.error} />
                {current ? (
                  <Link
                    className="btn"
                    to={(current.state === 'paid' ? '/entradas/' : '/pedidos/') + current.id}
                  >
                    Ver mi inscripción
                  </Link>
                ) : (
                  <Button
                    busy={action.pending}
                    disabled={!available || purchases.isPending || viewer.id === e.owner}
                    onClick={reserve}
                  >
                    {!available
                      ? 'Sin cupos'
                      : free
                        ? 'Confirmar inscripción'
                        : 'Reservar y pasar al pago'}
                  </Button>
                )}
                {viewer.id === e.owner && (
                  <small>
                    Estás en el perfil organizador. Cambia al perfil de un participante para inscribirte.
                  </small>
                )}
              </aside>
            </div>
          </Page>
        )
      }}
    </Remote>
  )
}
export function TicketPage() {
  const { id } = useParams(),
    q = useData<Purchase>('/orders/' + id, 15000)
  return (
    <Remote query={q}>
      {(o) => {
        const live = o.kind === 'ticket' && o.state === 'paid' && !!o.token
        return (
          <Page
            narrow
            title={live ? 'Entrada confirmada' : 'Estado de la entrada'}
            back={['/cuenta', 'Mi cuenta']}
          >
            <div className="ticket card pad stack">
              <div className="row apart wrap">
                <span className="ref">{o.id}</span>
                <OrderBadge o={o} />
              </div>
              <h2>{o.label}</h2>
              <p>{ticketPlace(o)}</p>
              {live ? (
                <>
                  <div className="ticket-code">
                    {o.admitted_at ? (
                      <CheckCircle2 />
                    ) : (
                      <QRCodeSVG
                        title={'Entrada ' + o.id}
                        value={'andesfest:' + o.token}
                        size={210}
                        level="M"
                        marginSize={3}
                        fgColor="#202033"
                      />
                    )}
                    <strong>{o.customer}</strong>
                    <span className="inline">
                      <ShieldCheck />
                      {o.admitted_at ? 'Ingreso registrado' : 'Entrada de un solo uso'}
                    </span>
                  </div>
                  <div className="actions no-print">
                    <Button className="outline" onClick={() => window.print()}>
                      <Printer />
                      Imprimir o guardar PDF
                    </Button>
                    <Link className="textlink" to={'/eventos/' + o.event + '/mapa'}>
                      Cómo llegar
                    </Link>
                  </div>
                </>
              ) : (
                <p>La entrada QR solo está disponible para el titular de una inscripción confirmada.</p>
              )}
              <Forward to={'/pedidos/' + id}>Ver inscripción</Forward>
            </div>
          </Page>
        )
      }}
    </Remote>
  )
}
