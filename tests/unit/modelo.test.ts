import { expect, it } from 'vitest'
import { money, hour, localISO, slotTime, stateLabel, type Order } from '../../shared/model'

it('RF-09 · Presenta soles y céntimos sin perder ceros en el subtotal, la tarifa y el total', () => {
  expect([0, 1, 9800, 9800 * 2, 9800 + 1500].map(money)).toEqual([
    'S/ 0.00',
    'S/ 0.01',
    'S/ 98.00',
    'S/ 196.00',
    'S/ 113.00',
  ])
})
it('RF-20 · Una actividad que cruza medianoche usa los dos días de Lima', () => {
  const t = Date.parse('2027-04-18T04:30:00Z') / 1000
  expect(localISO(t)).toBe('2027-04-17T23:30')
  expect(hour(t + 3600)).toBe('00:30')
  expect(slotTime(t, t + 3600)).toMatch(/17.*23:30.*18.*00:30/)
  expect(slotTime(t - 3600, t)).toContain('22:30 – 23:30 h')
})
it('RF-14 · La devolución tardía y la revisión de cancelación tienen prioridad en pantalla', () => {
  const status = (data: Partial<Order>) => stateLabel({ state: 'expired', ...data } as Order)
  expect(status({ late_refund: 'pending' })).toBe('Devolución de pago tardío')
  expect(status({ late_refund: 'refunded' })).toBe('Pago tardío devuelto')
  expect(status({ state: 'paid', cancellation: 'requested' })).toBe('Cancelación en revisión')
  expect(status({ state: 'refunding' })).toBe('Reembolso pendiente')
})
it('RF-23 · Distingue entradas sin pagar, confirmadas y ya utilizadas', () => {
  const state = (state: Order['state'], admitted_at: number | null = null) =>
    stateLabel({ state, kind: 'ticket', admitted_at } as Order)
  expect(state('pending')).toBe('Pendiente de pago')
  expect(state('paid')).toBe('Entrada confirmada')
  expect(state('paid', 123)).toBe('Entrada utilizada')
})
