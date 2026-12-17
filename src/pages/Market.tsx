import { Photo } from '../Photo'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  MapPin,
  ShoppingBag,
  Search,
  Store,
  Truck,
  Plus,
  Minus,
} from 'lucide-react'
import { api, Remote, useAction, useData, useSelection, useViewer } from '../api'
import { type Product, type Activity, type Shop, money, slotTime } from '../../shared/model'
import { Page, Notice, Badge, Forward, ProductCard, Button, Quantity, Empty, ActivityCard } from '../ui'

export function Home() {
  const products = useData<Product[]>('/products'),
    events = useData<Activity[]>('/events')
  const fair = events.data?.find((e) => e.kind === 'feria')
  const upcoming = events.data?.filter((e) => e.slot !== fair?.slot).slice(0, 3)
  const selected = products.data?.find((p) => p.id === 'wayra')
  const categories = useSelection().data?.categories.filter((c) => c.scope === 'product')
  const collection = products.data?.slice(4, 16)
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-left">
          <Badge>
            <MapPin /> Ayacucho, Perú · Tienda de autor
          </Badge>
          <h1>
            Lo hecho a mano,
            <br />
            fuera de lo común.
          </h1>
          <p>
            Piezas únicas de fibras trenzadas, cerámica de Quinua y retablos creados por talleres
            ayacuchanos, junto a la agenda viva de ferias y oficios.
          </p>
          <div className="actions">
            <Link className="btn large" to="/artesanias">
              Explorar artesanías <ArrowRight />
            </Link>
            <Link className="btn large outline" to={fair ? '/eventos/' + fair.id : '/agenda'}>
              {fair ? 'Ver feria' : 'Ver agenda'}
            </Link>
          </div>
        </div>
        <figure className="hero-art">
          <Photo
            src="/piezas/portada.jpg"
            alt="Bolso de fibra trenzada junto a una vasija de arcilla sobre fondo índigo"
            fetchPriority="high"
          />
          <figcaption>
            <div>
              <small>Edición de temporada</small>
              <h3>Fibra vegetal y arcilla de Quinua</h3>
            </div>
            <Link to={selected ? '/piezas/' + selected.id : '/artesanias'} className="btn paper">
              {selected ? 'Ver Bolso Wayra' : 'Ver catálogo'}
            </Link>
          </figcaption>
        </figure>
      </section>
      <section>
        <div className="section-head">
          <div>
            <h2>Selección de piezas</h2>
            <p className="muted">Obras listas para recoger en feria o enviar desde Ayacucho.</p>
          </div>
          <Forward to="/artesanias">Ver todo el catálogo</Forward>
        </div>
        {categories && categories.length > 0 && (
          <nav className="craft-links" aria-label="Explorar por categoría">
            {categories.map((c) => (
              <Link key={c.id} to={'/artesanias?category=' + c.id}>
                {c.name}
              </Link>
            ))}
          </nav>
        )}
        <Remote query={products}>
          {(list) =>
            list.length ? (
              <div className={list.length >= 4 ? 'feature-grid' : 'catalog-grid'}>
                {list.slice(0, 4).map((p, i) => (
                  <ProductCard key={p.id} p={p} featured={i === 0 && list.length >= 4} />
                ))}
              </div>
            ) : (
              <Empty title="Pronto habrá nuevas piezas" />
            )
          }
        </Remote>
      </section>
      {fair && (
        <section className="fair-band">
          <div className="stack">
            <div className="row">
              <CalendarDays /> Próximo encuentro · {fair.price ? money(fair.price) : 'Ingreso libre'}
            </div>
            <h2>{fair.name}</h2>
            <p className="capitalize">
              {slotTime(fair.starts, fair.ends)} · {fair.place}.
            </p>
            <p>{fair.description}</p>
            <div className="actions">
              <Link className="btn" to={'/eventos/' + fair.id}>
                Ver feria y talleres <ArrowRight />
              </Link>
              <Link className="textlink" to="/agenda">
                Ver agenda completa
              </Link>
            </div>
          </div>
          <Photo loading="lazy" src={fair.photo} alt={fair.place} />
        </section>
      )}
      {upcoming && upcoming.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Próximas actividades</h2>
            <Forward to="/agenda?vista=calendario">Abrir calendario</Forward>
          </div>
          <div className="cards agenda-grid">
            {upcoming.map((activity) => (
              <ActivityCard key={activity.slot} a={activity} />
            ))}
          </div>
        </section>
      )}
      {collection && collection.length > 0 && (
        <section>
          <div className="section-head">
            <div>
              <h2>De los talleres de Ayacucho</h2>
              <p className="muted">Conoce las piezas, sus materiales y a quienes las elaboran.</p>
            </div>
            <Forward to="/artesanias">Explorar todas las piezas</Forward>
          </div>
          <div className="catalog-grid">
            {collection.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export function Catalog() {
  const selection = useSelection()
  const [filter, set] = useSearchParams()
  const get = (key: string) => filter.get(key) ?? ''
  const update = (key: string, v: string) => {
    const params = new URLSearchParams(filter)
    if (key !== 'page') params.delete('page')
    if (v) params.set(key, v)
    else params.delete(key)
    set(params, { replace: true })
    if (key === 'page') window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const search = new URLSearchParams(filter)
  for (const price of ['min', 'max'])
    if (search.has(price)) search.set(price, String(Math.round(Number(search.get(price)) * 100)))
  const requested = Number(get('page'))
  const page = Number.isInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1
  search.set('page', String(page))
  const products = useData<{ items: Product[]; hasNext: boolean }>('/products?' + search)
  return (
    <Page
      title="Catálogo de artesanías"
      info="Piezas elaboradas en Ayacucho con fibras vegetales, arcilla de Quinua, madera tallada y lana de alpaca."
    >
      <div className="filters catalog-filters">
        <label>
          Buscar artesanía o taller
          <span className="search">
            <Search />
            <input
              placeholder="Bolso Wayra, Taller Killa…"
              value={get('q')}
              onChange={(e) => update('q', e.target.value)}
            />
          </span>
        </label>
        <label>
          Categoría
          <select value={get('category')} onChange={(e) => update('category', e.target.value)}>
            <option value="">Todas</option>
            {selection.data?.categories
              .filter((g) => g.scope === 'product')
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Artesano
          <select value={get('seller')} onChange={(e) => update('seller', e.target.value)}>
            <option value="">Todos los talleres</option>
            {selection.data?.shops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shop}
              </option>
            ))}
          </select>
        </label>
        <label>
          Desde (S/)
          <input
            type="number"
            min="0"
            placeholder="0"
            value={get('min')}
            onChange={(e) => update('min', e.target.value)}
          />
        </label>
        <label>
          Hasta (S/)
          <input
            type="number"
            min="0"
            placeholder="Sin límite"
            value={get('max')}
            onChange={(e) => update('max', e.target.value)}
          />
        </label>
      </div>
      <Remote query={products}>
        {({ items: rows, hasNext }) => (
          <>
            <div className="row apart toolbar">
              <strong>
                {(hasNext || page > 1) && `Página ${page} · `}
                {rows.length} {rows.length === 1 ? 'pieza' : 'piezas'}
                {(hasNext || page > 1) && ' en esta página'}
              </strong>
              <button className="textlink" onClick={() => set({})}>
                Limpiar filtros
              </button>
            </div>
            {rows.length ? (
              <div className="catalog-grid">
                {rows.map((p) => (
                  <article key={p.id} className="card catalog-card">
                    <Link to={'/piezas/' + p.id} className="crop">
                      <Photo loading="lazy" src={p.photo} alt={p.name} />
                    </Link>
                    <div className="stack smallgap">
                      <div className="row apart">
                        <small>{p.category_name}</small>
                        <strong className="price">{money(p.price)}</strong>
                      </div>
                      <h3>
                        <Link to={'/piezas/' + p.id}>{p.name}</Link>
                      </h3>
                      <p className="muted">{p.description}</p>
                      <div className="row apart wrap">
                        <Link to={'/tiendas/' + p.seller} className="inline">
                          <Store />
                          {p.shop}
                        </Link>
                        <Badge tone={p.stock ? 'mint' : 'sand'}>
                          {p.stock ? p.stock + ' disponibles' : 'Agotado'}
                        </Badge>
                      </div>
                    </div>
                    <Forward to={'/piezas/' + p.id}>Ver detalle</Forward>
                  </article>
                ))}
              </div>
            ) : (
              <Empty title="No encontramos piezas con esos filtros">
                <Button className="outline" onClick={() => set({})}>
                  Ver todas
                </Button>
              </Empty>
            )}
            {(page > 1 || hasNext) && (
              <nav className="actions" aria-label="Páginas de artesanías">
                {page > 1 && (
                  <Button className="outline" onClick={() => update('page', String(page - 1))}>
                    Anterior
                  </Button>
                )}
                {hasNext && <Button onClick={() => update('page', String(page + 1))}>Siguiente</Button>}
              </nav>
            )}
          </>
        )}
      </Remote>
    </Page>
  )
}
export function Storefront() {
  const { id } = useParams(),
    points = useSelection().data?.points.filter((p) => p.artisan === id)
  const query = useData<{ shop: Shop; products: Product[] }>('/shops/' + id)
  return (
    <Remote query={query}>
      {({ shop, products }) => (
        <section className="page stack biggap">
          <Forward to={points?.length ? '/eventos/' + points[0].event : '/artesanias'}>
            {points?.length ? 'Volver a ' + points[0].fair : 'Ver el catálogo'}
          </Forward>
          <div className="storefront">
            <Photo
              className="rounded"
              src={id === 'killa' ? '/piezas/elena.jpg' : products[0]?.photo || '/piezas/feria.jpg'}
              alt={shop.shop}
            />
            <div className="stack">
              <Badge>
                <MapPin />
                Huamanga, Ayacucho
              </Badge>
              <h1>{shop.shop}</h1>
              <h3>
                {shop.name}
                {id === 'killa' ? ' · Maestra tejedora de fibras naturales y telar' : ''}
              </h3>
              <p>{shop.bio}</p>
              {points?.map((point) => (
                <div key={point.id} className="callout stack smallgap">
                  <strong>Encuéntranos en la feria · Puesto {point.code}</strong>
                  <p className="capitalize">
                    {slotTime(point.starts, point.ends)} · {point.place}
                  </p>
                  <Forward to={'/eventos/' + point.event + '/mapa?puesto=' + point.id}>
                    Ubicar puesto
                  </Forward>
                </div>
              ))}
            </div>
          </div>
          <h2>Artesanías disponibles</h2>
          {products.length ? (
            <div className="catalog-grid">
              {products.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <Empty title="Este taller aún no tiene piezas publicadas">
              <Forward to="/artesanias">Ver otras piezas</Forward>
            </Empty>
          )}
        </section>
      )}
    </Remote>
  )
}
import { Questions } from '../Assistance'
export function Detail() {
  const { id } = useParams()
  const query = useData<Product>('/products/' + id)
  return <Remote query={query}>{(p) => <ProductDetail p={p} key={p.id} />}</Remote>
}
function ProductDetail({ p }: { p: Product }) {
  const user = useViewer().data?.user,
    nav = useNavigate(),
    action = useAction()
  const [qty, setQty] = useState(1),
    [active, setActive] = useState(p.photo)
  const photos = [p.photo, ...(JSON.parse(p.extra) as string[])]
  const points = useSelection().data?.points.filter((x) => x.artisan === p.seller && x.pickup)
  const related = useData<Product[]>('/products?category=' + p.category)
    .data?.filter((item) => item.id !== p.id && item.stock > 0)
    .slice(0, 3)
  function buy() {
    if (!user) {
      nav('/iniciar-sesion?seguir=/piezas/' + p.id)
      return
    }
    void action.run(
      () => api('/cart/' + p.id, 'PUT', { qty, price: p.price, add: true }),
      () => nav('/bolsa?seller=' + p.seller)
    )
  }
  return (
    <section className="page">
      <nav className="crumb">
        <Link to="/artesanias">Catálogo</Link>
        <ChevronRight />
        <Link to={'/tiendas/' + p.seller}>{p.shop}</Link>
        <ChevronRight />
        {p.name}
      </nav>
      <div className="split product-detail">
        <div className="stack">
          <div className="crop">
            <Photo src={active} alt={p.name} />
          </div>
          {photos.length > 1 && (
            <div className="photos wide">
              {photos.map((url, i) => (
                <button
                  key={url}
                  aria-label={'Ver foto ' + (i + 1)}
                  aria-pressed={active === url}
                  onClick={() => setActive(url)}
                >
                  <Photo src={url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="stack">
          <Link className="textlink" to={'/tiendas/' + p.seller}>
            <Store />
            {p.shop}
            {points?.length ? ' · Puesto ' + points[0].code : ''}
          </Link>
          <h1>{p.name}</h1>
          <div className="row">
            <strong className="big-price">{money(p.price)}</strong>
            <Badge tone={p.stock ? 'mint' : 'sand'}>
              {p.stock ? p.stock + ' disponibles' : 'Agotado'}
            </Badge>
          </div>
          <p>{p.description}</p>
          {p.details && (
            <details open>
              <summary>
                Materiales y medidas <Plus />
                <Minus />
              </summary>
              <p>{p.details}</p>
            </details>
          )}
          <div className="row apart">
            <strong>Cantidad</strong>
            <Quantity value={qty} onChange={setQty} max={p.stock} />
          </div>
          <Notice text={action.error} />
          {user?.id === p.seller ? (
            <Link className="btn" to={'/artesano/productos/' + p.id}>
              Editar mi pieza
            </Link>
          ) : (
            <Button
              busy={action.pending}
              className="large full"
              disabled={!p.stock || qty > p.stock}
              onClick={buy}
            >
              <ShoppingBag />
              {p.stock ? 'Agregar a la bolsa' : 'Agotado'}
            </Button>
          )}
          <Questions id={p.id} />
          {points?.length ? (
            <Link
              className="callout inline"
              to={'/eventos/' + points[0].event + '/mapa?puesto=' + points[0].id}
            >
              <MapPin />
              Recojo gratuito en {points[0].fair}, puesto {points[0].code}.
            </Link>
          ) : (
            <div className="callout inline">
              <Truck />
              Consulta la cobertura de entrega en la bolsa.
            </div>
          )}
        </div>
      </div>
      {related && related.length > 0 && (
        <section className="related">
          <div className="section-head">
            <h2>También te puede gustar</h2>
            <Forward to={'/artesanias?category=' + p.category}>Ver {p.category_name}</Forward>
          </div>
          <div className="catalog-grid">
            {related.map((item) => (
              <ProductCard key={item.id} p={item} />
            ))}
          </div>
        </section>
      )}
    </section>
  )
}
