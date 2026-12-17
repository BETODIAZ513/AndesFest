import type { Address, Bill, Order, Receipt } from '../shared/model'

export type Charge = Pick<Order, 'id' | 'merchant' | 'currency' | 'amount' | 'label'>
export interface Payment {
  approvedAt: number | null
  purchase: string
  reference: string
  provider: string
  merchant: string
  currency: string
  amount: number
  result: 'pending' | 'review' | 'approved' | 'declined' | 'void' | 'refunded'
}
export interface Gateway {
  // El identificador del pedido es también la clave de idempotencia para el proveedor.
  start(order: Charge, signal?: AbortSignal): Promise<Payment>
  // null significa ausencia confirmada. Una respuesta incierta debe generar una excepción.
  check(purchase: string, signal?: AbortSignal): Promise<Payment | null>
  void(purchase: string, signal?: AbortSignal): Promise<Payment | null>
  refund(purchase: string, key: string, signal?: AbortSignal): Promise<Payment>
  simulate?: (purchase: string, outcome: 'approved' | 'declined' | 'review' | 'void') => Promise<void>
}
export interface Billing {
  issue(order: Order, kind: Bill, key: string, original?: string, signal?: AbortSignal): Promise<string>
  file(receipt: Receipt, order: Order, signal?: AbortSignal): Promise<Response>
}
export interface Shipping {
  quote(address: Address, signal?: AbortSignal): Promise<number | null>
  dispatch(order: Order, key: string, signal?: AbortSignal): Promise<string>
  track(order: Order, signal?: AbortSignal): Promise<{ state: Order['delivery']; updated: number }>
}
export interface Mail {
  link(
    email: string,
    purpose: 'reset' | 'verify',
    token: string,
    signal?: AbortSignal
  ): Promise<{ token?: string }>
  send(user: string, key: string, subject: string, message: string, signal?: AbortSignal): Promise<void>
}
export interface Storage {
  put(key: string, file: File): Promise<void>
  photo(key: string): Promise<Response>
}
export interface PublicCache {
  read(key: string): Promise<Response | undefined>
  save(key: string, res: Response, ttl: number): Promise<void>
  remove(key: string): Promise<void>
}
export interface MapService {
  location(place: string, directions: string): { place: string; directions: string; link: string | null }
}
export interface Ports {
  gateway: Gateway
  billing: Billing
  shipping: Shipping
  mail: Mail
  media: Storage
  cache: PublicCache
  maps: MapService
}
