import { Photo } from './Photo'
import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  X,
  Plus,
  Minus,
  ImagePlus,
  LoaderCircle,
  ShoppingBag,
  ChevronRight,
  Check,
} from 'lucide-react'
import { api } from './api'
import {
  type Order,
  type Product,
  type Activity,
  money,
  pictures,
  stateLabel,
  slotTime,
  kindNames,
} from '../shared/model'
export function Page({
  title,
  kicker,
  info,
  back,
  actions,
  children,
  narrow = false,
}: {
  title: string
  kicker?: ReactNode
  info?: ReactNode
  back?: [string, string]
  actions?: ReactNode
  children: ReactNode
  narrow?: boolean
}) {
  useEffect(() => {
    document.title = title + ' · Andesfest'
  }, [title])
  return (
    <section className={narrow ? 'page narrow' : 'page'}>
      {back && (
        <Link className="back" to={back[0]}>
          <ArrowLeft />
          {back[1]}
        </Link>
      )}
      <header className="titlebar">
        <div>
          {kicker && <div className="kicker">{kicker}</div>}
          <h1>{title}</h1>
          {info && <div className="muted intro">{info}</div>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </header>
      {children}
    </section>
  )
}
export function Button({
  children,
  busy = false,
  disabled,
  className = '',
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button {...rest} disabled={busy || disabled} type={type} className={'btn ' + className}>
      {busy && <LoaderCircle className="spin" />}
      {children}
    </button>
  )
}
export function Forward({
  to,
  children,
  soft = false,
}: {
  to: string
  children: ReactNode
  soft?: boolean
}) {
  return (
    <Link className={soft ? 'btn outline' : 'textlink'} to={to}>
      {children}
      <ArrowRight />
    </Link>
  )
}
export function Notice({ text, success = false }: { text?: ReactNode; success?: boolean }) {
  return text ? (
    <div className={success ? 'notice good' : 'notice bad'} role={success ? 'status' : 'alert'}>
      {success ? <CheckCircle2 /> : <AlertCircle />}
      <div>{text}</div>
    </div>
  ) : null
}
export function Empty({
  title,
  children,
  icon,
}: {
  title: string
  children?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="empty">
      {icon ?? <ShoppingBag />}
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function Badge({ children, tone = 'mint' }: { children: ReactNode; tone?: string }) {
  return <span className={'badge ' + tone}>{children}</span>
}
export function OrderBadge({ o }: { o: Order }) {
  return (
    <Badge
      tone={
        ['declined', 'expired', 'cancelled'].includes(o.state)
          ? 'rose'
          : o.state === 'paid' && o.cancellation !== 'requested'
            ? 'mint'
            : 'sand'
      }
    >
      {stateLabel(o)}
    </Badge>
  )
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="stack pad">
        <div className="row apart">
          <h2>{title}</h2>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Cerrar">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Quantity({
  value,
  max,
  onChange,
  disabled,
}: {
  value: number
  max: number
  onChange: (qty: number) => void
  disabled?: boolean
}) {
  return (
    <div className="qty">
      <button
        aria-label="Disminuir cantidad"
        type="button"
        disabled={disabled || value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus />
      </button>
      <strong>{value}</strong>
      <button
        aria-label="Aumentar cantidad"
        type="button"
        disabled={disabled || value >= Math.min(50, max)}
        onClick={() => onChange(value + 1)}
      >
        <Plus />
      </button>
    </div>
  )
}
export function Totals({
  subtotal,
  fee = 0,
  children,
}: {
  subtotal: number
  fee?: number | null
  children?: ReactNode
}) {
  return (
    <div className="totals stack smallgap">
      <div className="row apart">
        <span>Subtotal</span>
        <span>{money(subtotal)}</span>
      </div>
      <div className="row apart">
        <span>Entrega</span>
        <span>{fee === null ? 'Por definir' : fee ? money(fee) : 'Gratis'}</span>
      </div>
      <div className="row apart total">
        <strong>Total</strong>
        <strong>{fee === null ? '—' : money(subtotal + fee)}</strong>
      </div>
      {children}
    </div>
  )
}
export function ProductCard({ p, featured = false }: { p: Product; featured?: boolean }) {
  return (
    <Link className={'product-card ' + (featured ? 'featured' : '')} to={'/piezas/' + p.id}>
      <div className="crop">
        <Photo loading="lazy" src={p.photo} alt={p.name} />
        {!p.stock && <Badge tone="sand">Agotado</Badge>}
      </div>
      <div className="product-text">
        <div className="row apart">
          <h3>{p.name}</h3>
          <strong className="price">{money(p.price)}</strong>
        </div>
        <p className="muted">
          {p.shop} · {p.category_name}
        </p>
      </div>
    </Link>
  )
}
export function ActivityCard({ a }: { a: Activity }) {
  const free = a.price === 0,
    places = a.capacity - a.occupied
  return (
    <article className="card eventrow">
      <Photo loading="lazy" src={a.photo} alt="" />
      <div className="stack smallgap">
        <div className="row wrap">
          <Badge tone="lavender">{kindNames[a.kind]}</Badge>
          <Badge tone={places ? 'mint' : 'sand'}>
            {places ? (free ? 'Gratuito' : money(a.price)) : 'Sin cupos'}
          </Badge>
          {a.kind !== 'feria' && places > 0 && <small>{places} cupos</small>}
        </div>
        <h3>
          <Link to={'/eventos/' + a.id}>{a.name}</Link>
        </h3>
        <p className="capitalize">{slotTime(a.starts, a.ends)}</p>
        <small>{a.place}</small>
      </div>
      <Link to={'/eventos/' + a.id} className="btn outline">
        {a.kind === 'feria' ? 'Ver feria' : 'Ver actividad'}
        <ChevronRight />
      </Link>
    </article>
  )
}
import { PhotoHelp } from './Assistance'
export function PhotoPicker({
  enhance,
  value,
  onChange,
  busy,
  setBusy,
  disabled,
}: {
  value: string
  enhance?: boolean
  onChange: (p: string) => void
  busy: boolean
  setBusy: (on: boolean) => void
  disabled: boolean
}) {
  const [error, setError] = useState('')
  const upload = async (file: File) => {
    setError('')
    if (file.size > 4 * 1024 * 1024) {
      setError('La foto debe pesar 4 MB como máximo.')
      return
    }
    const data = new FormData()
    data.set('file', file)
    setBusy(true)
    try {
      onChange((await api<{ url: string }>('/media', 'POST', data)).url)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="stack smallgap">
      <div className="crop">
        <Photo src={value} alt="Foto seleccionada" />
      </div>
      {enhance && <PhotoHelp key={value} src={value} disabled={busy || disabled} save={upload} />}
      <div className="photos">
        {pictures.slice(0, 7).map((url, i) => (
          <button
            type="button"
            disabled={busy || disabled}
            aria-pressed={value === url}
            aria-label={'Elegir foto ' + (i + 1)}
            key={url}
            onClick={() => {
              setError('')
              onChange(url)
            }}
          >
            <Photo src={url} alt="" />
            {value === url && <Check />}
          </button>
        ))}
      </div>
      <label className="btn outline file">
        <ImagePlus />
        {busy ? 'Subiendo…' : 'Subir foto'}
        <input
          disabled={busy || disabled}
          accept="image/jpeg,image/png,image/webp"
          type="file"
          onChange={(e) => {
            if (e.target.files?.[0]) void upload(e.target.files[0])
            e.target.value = ''
          }}
        />
      </label>
      <small>JPEG, PNG o WebP de hasta 4 MB.</small>
      <Notice text={error} />
    </section>
  )
}
export function useNext() {
  const location = useLocation(),
    navigate = useNavigate()
  const next = new URLSearchParams(location.search).get('seguir')
  const path = next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/cuenta'
  return {
    path,
    go: () => navigate(path, { replace: true }),
    suffix: '?seguir=' + encodeURIComponent(path),
  }
}
