export type Role = 'buyer' | 'artisan' | 'organizer' | 'admin' | 'gate'
export const roleNames: Record<Role, string> = {
  buyer: 'Comprador',
  artisan: 'Artesano',
  organizer: 'Organizador',
  gate: 'Control de ingreso',
  admin: 'Administración',
}
export interface User {
  id: string
  name: string
  email: string
  phone: string
  role: Role
  shop: string
  bio: string
  requested: 'artisan' | 'organizer' | null
  enabled: number
  verified: number
  demo: number
}
export interface Viewer {
  user: User | null
  local: boolean
  cloud: boolean
  count: number
  unread: number
}
export interface Address {
  id: string
  label: string
  recipient: string
  line: string
  district: string
  phone: string
  note: string
  fee: number | null
  quoteUnavailable?: boolean
}
export interface Category {
  id: string
  name: string
  scope: 'product' | 'event'
  enabled: number
}
export interface Shop {
  id: string
  shop: string
  name: string
  bio: string
}
export type Publication = 'draft' | 'pending' | 'published' | 'suspended' | 'inactive' | 'cancelled'
export const statusNames: Record<Publication, string> = {
  draft: 'Borrador',
  pending: 'En revisión',
  published: 'Publicado',
  suspended: 'Suspendido',
  inactive: 'Desactivado',
  cancelled: 'Cancelado',
}
export interface Listing {
  id: string
  name: string
  description: string
  category: string
  category_name: string
  photo: string
  status: Publication
  feedback: string
  revision: number
  price: number
}
export interface Product extends Listing {
  stock: number
  details: string
  seller: string
  shop: string
  extra: string
}
export interface CartItem extends Product {
  qty: number
  previous: number
  available: number
}
export interface FairPoint {
  id: string
  code: string
  event: string
  location: string
  pickup: number
  artisan: string
  shop: string
  bio: string
  fair: string
  place: string
  directions: string
  starts: number
  ends: number
}
export interface Activity extends Listing {
  owner: string
  organizer: string
  kind: 'feria' | 'taller' | 'exposicion'
  place: string
  directions: string
  slot: string
  starts: number
  ends: number
  capacity: number
  occupied: number
  confirmed: number
  attended: number
}
export const kindNames = { feria: 'Feria', taller: 'Taller', exposicion: 'Exposición' }
export interface Booth {
  id: string
  code: string
  event: string
  location: string
  price: number
  enabled: number
  pickup: number
  shop: string | null
  state: 'assigned' | 'held' | null
  request_id?: string
  fair: string
  owner: string
}
export interface BoothRequest {
  id: string
  booth: string
  event: string
  artisan: string
  shop: string
  reason: string
  note: string
  code: string
  location: string
  price: number
  fair: string
  status: 'pending' | 'held' | 'assigned' | 'rejected' | 'expired' | 'removed'
  purchase?: string
  expires?: number
  created: number
}
export const requestNames = {
  pending: 'Por revisar',
  held: 'Reservado',
  assigned: 'Asignado',
  rejected: 'Rechazado',
  expired: 'Vencido',
  removed: 'Retirado',
}
export interface Selection {
  categories: Category[]
  shops: Shop[]
  points: FairPoint[]
}
export type State =
  'pending' | 'review' | 'paid' | 'declined' | 'expired' | 'cancelled' | 'refunding' | 'refunded'
export type Delivery = 'preparing' | 'ready' | 'shipped' | 'delivered' | 'reschedule'
export type Bill = 'boleta' | 'factura' | 'nota'
export const stateNames: Record<State, string> = {
  pending: 'Pendiente de pago',
  review: 'Pago en revisión',
  paid: 'Pagado',
  declined: 'Pago rechazado',
  expired: 'Reserva vencida',
  cancelled: 'Cancelado',
  refunding: 'Reembolso pendiente',
  refunded: 'Reembolsado',
}
export const deliveryNames: Record<Delivery, string> = {
  preparing: 'En preparación',
  ready: 'Listo para recojo',
  shipped: 'En tránsito',
  delivered: 'Entregado',
  reschedule: 'Coordinar otro recojo',
}
export const billNames = { boleta: 'Boleta de venta', factura: 'Factura', nota: 'Nota de crédito' }
export interface Order {
  id: string
  buyer: string
  merchant: string
  issuer: string
  label: string
  kind: 'goods' | 'ticket' | 'booth'
  slot: string | null
  booth: string | null
  request: string | null
  amount: number
  fee: number
  currency: 'PEN'
  state: State
  late_refund: 'pending' | 'refunded' | null
  expires: number | null
  method: 'pickup' | 'delivery' | 'ticket' | 'booth'
  destination: string
  delivery: Delivery
  tracking: string | null
  bill: 'boleta' | 'factura'
  fiscal: string
  token: string | null
  admitted_at: number | null
  cancellation: 'none' | 'requested' | 'approved' | 'rejected'
  reason: string
  resolution: string
  created: number
  updated: number
  paid_at: number | null
}
export interface Summary extends Order {
  customer: string
  event: string | null
  place: string | null
  starts: number | null
  ends: number | null
  code: string | null
}
export interface Line {
  product: string
  name: string
  photo: string
  qty: number
  price: number
}
export interface Receipt {
  id: string
  kind: Bill
  number: string | null
  status: 'issued' | 'pending'
  purchase: string
  created: number
  label: string
  issuer: string
  amount: number
  original: string | null
}
export interface Purchase extends Summary {
  trackingUnavailable?: boolean
  items: Line[]
  documents: Receipt[]
}
export interface Notice {
  id: string
  subject: string
  message: string
  created: number
  seen: number
}
export interface Log {
  seq: number
  actor: string
  name: string | null
  reference: string
  action: string
  result: string
  created: number
}
export interface Sales {
  orders: number
  gross: number
  fees: number
  requests: number
  participants: number
  attendance: number
  booths: number
  occupied: number
  items: { name: string; units: number; total: number }[]
  events: { name: string; starts: number; confirmed: number; attended: number; capacity: number }[]
}
export const demoProfiles = [
  'camila',
  'visitante',
  'killa',
  'urpi',
  'lucia',
  'ingreso',
  'admin',
] as const
export const HOLD_SECONDS = 600
export const pictures = [
  'wayra',
  'quinua',
  'retablo',
  'manta',
  'trenzado',
  'feria',
  'portada',
  'elena',
].map((name) => '/piezas/' + name + '.jpg')
export const money = (cents: number) => 'S/ ' + (cents / 100).toFixed(2)
export const stamp = (
  t: number,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
) => new Intl.DateTimeFormat('es-PE', { ...options, timeZone: 'America/Lima' }).format(t * 1000)
export const hour = (t: number) => stamp(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const fullDate = (t: number) =>
  stamp(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const dateTime = (t: number) => stamp(t) + ' · ' + hour(t) + ' h'
export const slotTime = (a: number, b: number) =>
  localISO(a).slice(0, 10) === localISO(b).slice(0, 10)
    ? fullDate(a) + ' · ' + hour(a) + ' – ' + hour(b) + ' h'
    : dateTime(a) + ' – ' + dateTime(b)
export const ticketPlace = (order: Summary) =>
  order.destination ||
  (order.starts && order.ends
    ? [order.place, slotTime(order.starts, order.ends)].filter(Boolean).join(' · ')
    : order.place || '')
export const localISO = (t: number) => new Date((t - 5 * 3600) * 1000).toISOString().slice(0, 16)
export const stateLabel = (o: Order) =>
  o.late_refund === 'pending'
    ? 'Devolución de pago tardío'
    : o.late_refund === 'refunded'
      ? 'Pago tardío devuelto'
      : o.cancellation === 'requested'
        ? 'Cancelación en revisión'
        : o.state !== 'paid'
          ? stateNames[o.state]
          : o.kind === 'ticket'
            ? o.admitted_at
              ? 'Entrada utilizada'
              : 'Entrada confirmada'
            : o.kind === 'booth'
              ? 'Puesto asignado'
              : deliveryNames[o.delivery]
