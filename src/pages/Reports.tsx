import { useState } from 'react'
import { type Sales, type Log, localISO, money, dateTime } from '../../shared/model'
import { Remote, useData, useViewer } from '../api'
import { Page, Button, Empty } from '../ui'
import { BarChart3, History } from 'lucide-react'

export function Reports() {
  const user = useViewer().data!.user!,
    shop = user.role === 'artisan',
    admin = user.role === 'admin'
  const month = localISO(Date.now() / 1000).slice(0, 7)
  const [period, set] = useState(user.demo ? '2027-04' : month)
  const start = new Date(period + '-01T00:00:00-05:00'),
    end = new Date(start)
  end.setUTCMonth(start.getUTCMonth() + 1)
  const q = useData<Sales>('/reports?from=' + start.getTime() / 1000 + '&to=' + end.getTime() / 1000)
  return (
    <Page
      title="Reportes"
      back={
        admin
          ? ['/administracion', 'Administración']
          : shop
            ? ['/artesano', 'Panel del artesano']
            : ['/organizador', 'Panel del organizador']
      }
      kicker={admin ? 'Consolidado de Andesfest' : shop ? user.shop : 'Actividades a mi cargo'}
      actions={
        <div className="actions">
          <label>
            Periodo
            <input
              type="month"
              value={period}
              onChange={(e) => {
                if (e.target.value) set(e.target.value)
              }}
            />
          </label>
          <Button className="outline" onClick={() => set(month)}>
            Mes actual
          </Button>
        </div>
      }
    >
      <Remote query={q}>
        {(r) => (
          <div className="stack biggap">
            <div className="metrics">
              <article>
                <small>Total cobrado</small>
                <strong>{money(r.gross)}</strong>
              </article>
              <article>
                <small>Operaciones confirmadas</small>
                <strong>{r.orders}</strong>
              </article>
              {shop ? (
                <>
                  <article>
                    <small>Productos</small>
                    <strong>{money(r.gross - r.fees)}</strong>
                  </article>
                  <article>
                    <small>Envíos</small>
                    <strong>{money(r.fees)}</strong>
                  </article>
                </>
              ) : (
                <>
                  <article>
                    <small>Asistencia / Inscritos</small>
                    <strong>
                      {r.attendance} / {r.participants}
                    </strong>
                  </article>
                  <article>
                    <small>Puestos ocupados</small>
                    <strong>
                      {r.occupied} / {r.booths}
                    </strong>
                  </article>
                </>
              )}
            </div>
            {r.requests > 0 && (
              <div className="callout">
                Cancelaciones en evaluación · {r.requests}. Se descuentan del total cuando se verifica el
                reembolso.
              </div>
            )}
            {(shop || admin) && (
              <section className="stack">
                <h2>Ventas por pieza</h2>
                {r.items.length ? (
                  <div className="card pad stack">
                    {r.items.map((p, i) => (
                      <div className="stack smallgap" key={i}>
                        <div className="row apart">
                          <span>
                            {p.name} · {p.units} unid.
                          </span>
                          <strong>{money(p.total)}</strong>
                        </div>
                        <progress value={p.total} max={Math.max(1, r.gross)} aria-label={p.name} />
                      </div>
                    ))}
                    <div className="row apart divider">
                      <span>Total en piezas</span>
                      <strong>{money(r.items.reduce((n, p) => n + p.total, 0))}</strong>
                    </div>
                    <div className="row apart">
                      <span>Envíos</span>
                      <strong>{money(r.fees)}</strong>
                    </div>
                    {admin && (
                      <div className="row apart">
                        <span>Entradas y puestos</span>
                        <strong>
                          {money(r.gross - r.fees - r.items.reduce((n, p) => n + p.total, 0))}
                        </strong>
                      </div>
                    )}
                    <div className="row apart total">
                      <strong>Total cobrado</strong>
                      <strong>{money(r.gross)}</strong>
                    </div>
                  </div>
                ) : (
                  <Empty title="Sin piezas vendidas en el periodo" icon={<BarChart3 />} />
                )}
              </section>
            )}
            {!shop && (
              <section className="stack">
                <h2>Actividades del periodo</h2>
                {r.events.length ? (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Actividad</th>
                          <th>Sesión</th>
                          <th>Aforo</th>
                          <th>Inscritos</th>
                          <th>Asistentes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.events.map((e, i) => (
                          <tr key={i}>
                            <td>{e.name}</td>
                            <td>{dateTime(e.starts)}</td>
                            <td>{e.capacity}</td>
                            <td>{e.confirmed}</td>
                            <td>{e.attended}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>No hay actividades para este mes.</p>
                )}
              </section>
            )}
            <small>
              Los cobros se agrupan por fecha de operación. La asistencia y los puestos se agrupan por
              fecha de la actividad. Horario de Perú.
            </small>
          </div>
        )}
      </Remote>
    </Page>
  )
}
export function HistoryPage() {
  const [q, find] = useState(''),
    [action, set] = useState(''),
    [day, date] = useState('')
  const data = useData<Log[]>('/admin/log?' + new URLSearchParams({ q, action, day }))
  return (
    <Page
      title="Historial de actividad"
      kicker="Administración"
      back={['/administracion', 'Administración']}
      info="Consulta los últimos 300 registros que coinciden con los filtros, en orden cronológico."
    >
      <div className="filters log-filters">
        <label>
          Referencia o responsable
          <input placeholder="AF-1042" value={q} onChange={(e) => find(e.target.value)} />
        </label>
        <label>
          Acción
          <input
            placeholder="Reserva, ingreso, pago…"
            value={action}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Fecha
          <input type="date" value={day} onChange={(e) => date(e.target.value)} />
        </label>
        <button
          className="textlink"
          onClick={() => {
            find('')
            set('')
            date('')
          }}
        >
          Limpiar filtros
        </button>
      </div>
      <h2 className="toolbar">Actividad reciente</h2>
      <Remote query={data}>
        {(rows) =>
          rows.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Responsable</th>
                    <th>Referencia</th>
                    <th>Acción</th>
                    <th>Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.seq}>
                      <td>{dateTime(r.created)}</td>
                      <td>{r.name || r.actor}</td>
                      <td>
                        <button className="textlink ref" onClick={() => find(r.reference)}>
                          {r.reference}
                        </button>
                      </td>
                      <td>{r.action}</td>
                      <td>{r.result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No hay actividad para esos filtros" icon={<History />} />
          )
        }
      </Remote>
    </Page>
  )
}
