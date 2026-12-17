import { Forecast, DescriptionHelp } from '../Assistance'
import { Photo } from '../Photo'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  BarChart3,
  Store,
  ShoppingBag,
  Plus,
  Search,
  Pencil,
  Package,
  MapPin,
  ChevronRight,
} from 'lucide-react'
import {
  type Product,
  type Publication,
  type Summary,
  type Booth,
  type BoothRequest,
  money,
  statusNames,
  requestNames,
} from '../../shared/model'
import { Page, Button, Forward, Modal, Badge, Notice, Empty, PhotoPicker } from '../ui'
import { api, cents, form, Remote, useAction, useData, useSelection, useViewer } from '../api'
import { Listing } from './Orders'

export type Exhibits = { booths: Booth[]; requests: BoothRequest[] }
export function Seller() {
  const u = useViewer().data!.user!,
    q = useData<Product[]>('/seller/products'),
    orders = useData<Summary[]>('/sales'),
    selection = useSelection()
  const point = selection.data?.points.find((p) => p.artisan === u.id)
  return (
    <Page
      title={u.shop}
      kicker="Panel del artesano"
      back={['/cuenta', 'Mi cuenta']}
      info={u.name}
      actions={
        <Forward to={'/tiendas/' + u.id} soft>
          Ver mi tienda
        </Forward>
      }
    >
      <div className="stack biggap">
        <div className="account-nav">
          <Link to="/artesano/productos">
            <Package />
            Mis productos
          </Link>
          <Link to="/artesano/productos/nuevo">
            <Plus />
            Crear pieza
          </Link>
          <Link to="/gestion/pedidos">
            <ShoppingBag />
            Pedidos
          </Link>
          <Link to="/artesano/puestos">
            <Store />
            Solicitar puesto
          </Link>
          <Link to="/reportes">
            <BarChart3 />
            Reportes
          </Link>
        </div>
        <Forecast />
        {point && (
          <div className="callout row apart wrap">
            <div>
              <h3 className="inline">
                <MapPin />
                {point.fair} · Puesto {point.code}
              </h3>
              <p>
                {point.place} · {point.pickup ? 'Recojo habilitado' : 'Exhibición'}
              </p>
            </div>
            <Forward to={'/eventos/' + point.event + '/mapa?puesto=' + point.id}>Ver plano</Forward>
          </div>
        )}
        <section className="stack">
          <div className="row apart wrap">
            <h2>Pedidos por atender</h2>
            <Forward to="/gestion/pedidos">Todos los pedidos</Forward>
          </div>
          <Remote query={orders}>
            {(rows) => {
              const list = rows.filter((o) => o.state === 'paid' && o.delivery !== 'delivered')
              return list.length ? (
                list.slice(0, 3).map((o) => <Listing merchant o={o} key={o.id} />)
              ) : (
                <p className="muted">No tienes pedidos pendientes.</p>
              )
            }}
          </Remote>
        </section>
        <section className="stack">
          <div className="row apart wrap">
            <h2>Productos y stock</h2>
            <Forward to="/artesano/productos">Gestionar catálogo</Forward>
          </div>
          <Remote query={q}>
            {(rows) => (
              <div className="cards two">
                {rows.slice(0, 4).map((p) => (
                  <Link key={p.id} className="card pad row" to={'/artesano/productos/' + p.id}>
                    <Photo className="thumb" src={p.photo} alt="" />
                    <div className="grow">
                      <strong>{p.name}</strong>
                      <p>
                        {money(p.price)} · {p.stock} disponibles
                      </p>
                    </div>
                    <ChevronRight />
                  </Link>
                ))}
              </div>
            )}
          </Remote>
        </section>
      </div>
    </Page>
  )
}
export function PublicationBadge({ status }: { status: Publication }) {
  return (
    <Badge
      tone={
        status === 'published'
          ? 'mint'
          : status === 'suspended' || status === 'cancelled'
            ? 'rose'
            : status === 'pending'
              ? 'sand'
              : 'neutral'
      }
    >
      {statusNames[status]}
    </Badge>
  )
}
export function Products() {
  const q = useData<Product[]>('/seller/products'),
    action = useAction()
  const [state, filter] = useState(''),
    [needle, search] = useState(''),
    [target, select] = useState<Product>()
  return (
    <Page
      title="Mis productos"
      back={['/artesano', 'Panel del artesano']}
      info="Gestiona el catálogo, los precios y las unidades disponibles."
      actions={
        <Link className="btn" to="/artesano/productos/nuevo">
          <Plus />
          Crear producto
        </Link>
      }
    >
      <div className="toolbar row apart wrap">
        <div className="tabs">
          <button className={state === '' ? 'selected' : ''} onClick={() => filter('')}>
            Todos
          </button>
          {Object.entries(statusNames)
            .filter(([k]) => k !== 'cancelled')
            .map(([k, v]) => (
              <button className={state === k ? 'selected' : ''} key={k} onClick={() => filter(k)}>
                {v}
              </button>
            ))}
        </div>
        <span className="search inline-search">
          <Search />
          <input
            value={needle}
            aria-label="Buscar pieza"
            placeholder="Buscar pieza"
            onChange={(e) => search(e.target.value)}
          />
        </span>
      </div>
      <Remote query={q}>
        {(rows) => {
          const list = rows.filter(
            (p) =>
              (!state || p.status === state) &&
              p.name.toLowerCase().includes(needle.toLowerCase().trim())
          )
          return list.length ? (
            <div className="stack">
              {list.map((p) => (
                <article className="card pad item-row" key={p.id}>
                  <Photo src={p.photo} alt="" />
                  <div className="stack smallgap grow">
                    <div className="row wrap">
                      <PublicationBadge status={p.status} />
                      <small>{p.category_name}</small>
                    </div>
                    <h3>{p.name}</h3>
                    <p>
                      {money(p.price)} · Stock {p.stock}
                    </p>
                    {p.feedback && <small>{p.feedback}</small>}
                  </div>
                  <div className="actions">
                    <Link className="btn outline" to={'/artesano/productos/' + p.id}>
                      <Pencil />
                      Editar
                    </Link>
                    {p.status !== 'inactive' && (
                      <button
                        className="subtle-link danger"
                        onClick={() => {
                          action.clear()
                          select(p)
                        }}
                      >
                        Desactivar
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="No se encontraron piezas" icon={<Package />}>
              <Forward to="/artesano/productos/nuevo">Registrar una pieza</Forward>
            </Empty>
          )
        }}
      </Remote>
      {target && (
        <Modal title="Desactivar producto" onClose={() => select(undefined)}>
          <p>«{target.name}» dejará de estar disponible. Los pedidos anteriores se conservarán.</p>
          <Notice text={action.error} />
          <Button
            className="destructive"
            busy={action.pending}
            onClick={() =>
              action.run(
                () => api('/seller/products/' + target.id + '/deactivate', 'POST'),
                () => select(undefined)
              )
            }
          >
            Confirmar desactivación
          </Button>
        </Modal>
      )}
    </Page>
  )
}
export function EditProduct() {
  const { id } = useParams(),
    q = useData<Product[]>('/seller/products')
  return (
    <Remote query={q}>
      {(rows) => {
        const product = rows.find((p) => p.id === id)
        return id !== 'nuevo' && !product ? (
          <Empty title="La pieza no pertenece a tu tienda" />
        ) : (
          <ProductForm key={id} p={product} />
        )
      }}
    </Remote>
  )
}
function ProductForm({ p }: { p?: Product }) {
  const action = useAction(),
    nav = useNavigate(),
    selection = useSelection()
  const [photo, setPhoto] = useState(p?.photo || '/piezas/wayra.jpg'),
    [extra, extras] = useState<string[]>(p ? JSON.parse(p.extra) : [])
  const [description, setDescription] = useState(p?.description || '')
  const [revision] = useState(p?.revision)
  const [saving, setSaving] = useState(false),
    [coverBusy, setCoverBusy] = useState(false)
  const submit = (e: FormEvent<HTMLFormElement>) => {
    if (saving || coverBusy) {
      e.preventDefault()
      return
    }
    const status = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') || 'draft',
      f = form(e)
    const data = {
      name: f('name'),
      description: f('description'),
      details: f('details'),
      category: f('category'),
      price: cents(f('price')),
      stock: Number(f('stock')),
      photo,
      extra: extra.filter((v) => v !== photo),
      revision,
      status,
    }
    void action.run(
      () => api('/seller/products' + (p ? '/' + p.id : ''), p ? 'PUT' : 'POST', data),
      () => nav('/artesano/productos')
    )
  }
  return (
    <Page
      title={p ? 'Editar producto' : 'Crear producto'}
      back={['/artesano/productos', 'Mis productos']}
      info="Las piezas nuevas o modificadas pasan por revisión antes de aparecer en el catálogo."
    >
      <form className="columns reverse" onSubmit={submit}>
        <div className="card stack pad">
          <h3>Ficha de la pieza</h3>
          {p?.feedback && <Notice text={p.feedback} />}
          <label>
            Nombre
            <input name="name" defaultValue={p?.name} maxLength={120} required />
          </label>
          <label>
            Categoría
            <select
              key={selection.data?.categories.length}
              name="category"
              defaultValue={p?.category || ''}
              required
            >
              <option value="">Elige una categoría</option>
              {selection.data?.categories
                .filter((c) => c.scope === 'product')
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Descripción
            <textarea
              name="description"
              minLength={8}
              maxLength={1400}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <DescriptionHelp draft={description} apply={setDescription} />
          <label>
            Materiales y medidas
            <textarea name="details" maxLength={1100} defaultValue={p?.details} />
          </label>
          <div className="fields">
            <label>
              Precio en soles
              <input
                type="number"
                name="price"
                step="0.01"
                min="0.01"
                max="1000000"
                required
                defaultValue={p ? p.price / 100 : undefined}
              />
            </label>
            <label>
              Stock disponible
              <input
                type="number"
                name="stock"
                min="0"
                max="99999"
                defaultValue={p?.stock ?? 1}
                required
              />
            </label>
          </div>
          <Notice text={action.error} />
          <div className="actions">
            <Button type="submit" value="pending" disabled={saving || coverBusy} busy={action.pending}>
              Enviar a revisión
            </Button>
            <Button
              type="submit"
              value="draft"
              className="outline"
              disabled={action.pending || saving || coverBusy}
            >
              Guardar borrador
            </Button>
          </div>
        </div>
        <div className="card stack pad">
          <h3>Foto de portada</h3>
          <PhotoPicker
            enhance
            value={photo}
            onChange={setPhoto}
            busy={coverBusy}
            setBusy={setCoverBusy}
            disabled={action.pending || saving}
          />
          <div className="photos">
            {extra.map((url) => (
              <button
                type="button"
                aria-label="Quitar imagen adicional"
                key={url}
                onClick={() => extras(extra.filter((v) => v !== url))}
              >
                <Photo src={url} alt="" />
                <span className="discard-photo">×</span>
              </button>
            ))}
          </div>
          {extra.length < 4 && (
            <label className="btn outline file">
              {saving ? 'Subiendo…' : 'Agregar otro ángulo'}
              <input
                type="file"
                disabled={saving || coverBusy || action.pending}
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  e.target.value = ''
                  action.clear()
                  const d = new FormData()
                  d.set('file', f)
                  setSaving(true)
                  try {
                    const data = await api<{ url: string }>('/media', 'POST', d)
                    extras((x) => [...x, data.url])
                  } catch (error) {
                    action.setError((error as Error).message)
                  } finally {
                    setSaving(false)
                  }
                }}
              />
            </label>
          )}
        </div>
      </form>
    </Page>
  )
}
export function RequestBooth() {
  const q = useData<Exhibits>('/booths', 15000),
    action = useAction()
  const [selected, set] = useState(''),
    [sent, done] = useState(false)
  return (
    <Page
      title="Solicitar puesto"
      back={['/artesano', 'Panel del artesano']}
      info="Elige un espacio disponible. Si tiene tarifa, tendrás diez minutos para pagarlo desde la aprobación."
    >
      <Remote query={q}>
        {({ booths, requests }) => {
          const available = booths.filter(
              (b) => !requests.some((r) => r.booth === b.id && r.status === 'pending')
            ),
            choice = available.find((b) => b.id === selected) || available[0]
          return (
            <div className="columns">
              <section className="stack">
                <h2>Mis solicitudes</h2>
                <Notice success text={sent ? 'Solicitud enviada al organizador.' : ''} />
                {requests.map((r) => (
                  <article key={r.id} className="card pad stack smallgap">
                    <div className="row apart">
                      <h3>Puesto {r.code}</h3>
                      <Badge tone={r.status === 'assigned' ? 'mint' : 'sand'}>
                        {requestNames[r.status]}
                      </Badge>
                    </div>
                    <p>
                      {r.fair} · {money(r.price)}
                    </p>
                    <small>{r.location}</small>
                    <p>{r.note}</p>
                    {r.status === 'held' && r.purchase && (
                      <Link className="btn" to={'/pago/' + r.purchase}>
                        Confirmar pago
                      </Link>
                    )}
                    {r.status === 'assigned' && (
                      <Forward to={'/eventos/' + r.event + '/mapa?puesto=' + r.booth}>
                        Ver en el plano
                      </Forward>
                    )}
                  </article>
                ))}
                {!requests.length && <p>Aún no has solicitado un puesto.</p>}
              </section>
              {choice ? (
                <form
                  className="card stack pad"
                  onSubmit={(e) => {
                    const f = form(e)
                    void action.run(
                      () =>
                        api('/requests', 'POST', {
                          booth: choice.id,
                          price: choice.price,
                          reason: f('reason'),
                        }),
                      () => done(true)
                    )
                  }}
                >
                  <h3>Espacios disponibles</h3>
                  <label>
                    Feria y puesto
                    <select value={choice.id} onChange={(e) => set(e.target.value)}>
                      {available.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.fair} · {b.code}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    {choice.location} · {choice.price ? money(choice.price) : 'Gratuito'}
                  </p>
                  <label>
                    ¿Qué llevarás a la feria?
                    <textarea name="reason" required minLength={3} maxLength={700} />
                  </label>
                  <Notice text={action.error} />
                  <Button type="submit" busy={action.pending}>
                    Solicitar puesto {choice.code}
                  </Button>
                </form>
              ) : (
                <Empty title="No hay otros puestos disponibles" icon={<Store />} />
              )}
            </div>
          )
        }}
      </Remote>
    </Page>
  )
}
