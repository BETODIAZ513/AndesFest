import { describe, expect, it, vi, afterEach } from 'vitest'
import { matches, startPayment, reconcile } from '../../worker/domain/payments'
import { withDeadlines } from '../../worker/adapters/timeouts'
import { AppError, DB } from '../../worker/db'
import type { Payment, Ports } from '../../worker/ports'
import type { StoredOrder } from '../../worker/repositories/orders'

const order: StoredOrder = {
  id: 'AF-1',
  buyer: 'camila',
  merchant: 'killa',
  issuer: 'Taller Killa',
  label: 'Bolso Wayra',
  kind: 'goods',
  slot: null,
  booth: 'A12',
  request: null,
  amount: 9800,
  fee: 0,
  currency: 'PEN',
  state: 'pending',
  late_refund: null,
  expires: 2000,
  method: 'pickup',
  destination: 'Feria',
  delivery: 'preparing',
  tracking: null,
  bill: 'boleta',
  fiscal: '',
  token: null,
  admitted_at: null,
  cancellation: 'none',
  reason: '',
  resolution: '',
  created: 1400,
  updated: 1400,
  paid_at: null,
  gateway_provider: 'local',
  gateway_reference: 'cargo-1',
}
const payment: Payment = {
  purchase: 'AF-1',
  merchant: 'killa',
  amount: 9800,
  currency: 'PEN',
  provider: 'local',
  reference: 'cargo-1',
  result: 'approved',
  approvedAt: 1800,
}

describe('RF-12 · Conciliación de pagos', () => {
  it('Acepta el cargo original y permite enlazar la primera referencia recibida', () => {
    expect(matches(order, payment)).toBe(true)
    expect(matches({ ...order, gateway_reference: null, gateway_provider: null }, payment)).toBe(true)
  })
  it('Rechaza una diferencia de un céntimo en el importe', () => {
    expect(matches(order, { ...payment, amount: 9801 })).toBe(false)
  })
  it('Rechaza dólares en una compra acordada en soles', () => {
    expect(matches(order, { ...payment, currency: 'USD' })).toBe(false)
  })
  it('Rechaza el cargo destinado a otro vendedor', () => {
    expect(matches(order, { ...payment, merchant: 'urpi' })).toBe(false)
  })
  it('Rechaza un cobro de otro pedido por el mismo importe', () => {
    expect(matches(order, { ...payment, purchase: 'AF-2' })).toBe(false)
  })
  it('Rechaza una referencia distinta de la ya vinculada', () => {
    expect(matches(order, { ...payment, reference: 'cargo-2' })).toBe(false)
  })
  it('Rechaza la misma referencia procedente de otra pasarela', () => {
    expect(matches(order, { ...payment, provider: 'externo' })).toBe(false)
  })
  const unlinked = { ...order, gateway_reference: null, gateway_provider: null }
  it('La primera confirmación requiere una referencia', () => {
    expect(matches(unlinked, { ...payment, reference: '' })).toBe(false)
  })
  it('La primera confirmación requiere identificar al proveedor', () => {
    expect(matches(unlinked, { ...payment, provider: '' })).toBe(false)
  })
})

// Dobles limitados al repositorio de lectura y al puerto de pagos. No se inicia D1.
function paymentDoubles(change: Partial<StoredOrder>) {
  const db = { one: vi.fn().mockResolvedValue({ ...order, ...change }) } as unknown as DB
  const gateway = { start: vi.fn(), check: vi.fn(), void: vi.fn(), refund: vi.fn() }
  const ports = { gateway } as unknown as Ports
  return { db, gateway, ports }
}

it('RF-11 · Una operación gratuita no inicia, consulta ni anula un cargo', async () => {
  const { db, gateway, ports } = paymentDoubles({ amount: 0, state: 'paid', gateway_reference: null })
  await startPayment(db, ports, order.id)
  await reconcile(db, ports, order.id)
  expect(gateway.start).not.toHaveBeenCalled()
  expect(gateway.check).not.toHaveBeenCalled()
  expect(gateway.void).not.toHaveBeenCalled()
})
it('RF-11 · Reanudar una operación referenciada no inicia otro cobro', async () => {
  const { db, gateway, ports } = paymentDoubles({})
  expect(await startPayment(db, ports, order.id)).toEqual({ id: order.id })
  expect(gateway.start).not.toHaveBeenCalled()
})

afterEach(() => vi.useRealTimers())
it('RNF-05 · El límite de 3 segundos aborta la consulta y devuelve un error recuperable', async () => {
  vi.useFakeTimers()
  const { gateway, ports } = paymentDoubles({})
  let signal: AbortSignal | undefined
  gateway.check.mockImplementation((_key, control) => {
    signal = control
    return new Promise(() => {})
  })
  const outcome = withDeadlines(ports)
    .gateway.check(order.id)
    .catch((error) => error)
  await vi.advanceTimersByTimeAsync(2999)
  expect(signal?.aborted).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  expect(signal?.aborted).toBe(true)
  const error = await outcome
  expect(error).toBeInstanceOf(AppError)
  expect(error).toMatchObject({ status: 503 })
  expect(gateway.check).toHaveBeenCalledTimes(1)
})
it('RNF-05 · Una respuesta inmediata cancela el temporizador del proveedor', async () => {
  vi.useFakeTimers()
  const { gateway, ports } = paymentDoubles({})
  gateway.check.mockResolvedValue(payment)
  expect(await withDeadlines(ports).gateway.check(order.id)).toEqual(payment)
  expect(vi.getTimerCount()).toBe(0)
})
