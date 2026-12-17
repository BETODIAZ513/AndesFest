import { expect, it } from 'vitest'
import { count, db, enrol, free, login, pay, workshop } from '../support/api'
import type { Purchase, Summary } from '../../shared/model'

it('RF-22 · Dos participantes disputan el último cupo de pago y solo uno obtiene reserva y cargo', async () => {
  const a = await login('camila'),
    b = await login('visitante')
  await db.run(
    'UPDATE slots SET capacity=(SELECT occupied+1 FROM activities WHERE slot=?) WHERE id=?',
    workshop.slot,
    workshop.slot
  )
  const attempts = await Promise.all(
    [a, b].map((c) => c.send('POST', '/enrolments', workshop, { key: crypto.randomUUID() }))
  )
  expect(attempts.map((r) => r.status).sort()).toEqual([201, 409])
  expect(await count("charges WHERE result='pending'")).toBe(1)
  expect(await count("orders WHERE state='pending' AND slot=? AND token IS NULL", workshop.slot)).toBe(1)
  expect(
    await db.one('SELECT capacity-occupied AS free FROM activities WHERE slot=?', workshop.slot)
  ).toEqual({ free: 0 })
  const { id } = await attempts.find((r) => r.status === 201)!.json<{ id: string }>()
  await db.run('UPDATE orders SET expires=unixepoch()-20 WHERE id=?', id)
  const loser = attempts[0].status === 409 ? a : b
  await enrol(loser)
  expect(await db.one('SELECT state FROM orders WHERE id=?', id)).toEqual({ state: 'expired' })
  expect(await count("orders WHERE state='pending' AND slot=?", workshop.slot)).toBe(1)
})

it('RF-22 · Repetir una inscripción gratuita no genera cargo, otra entrada ni otro recordatorio', async () => {
  const client = await login('visitante')
  const first = await enrol(client, free)
  const second = await client.post('/enrolments', free, 200, crypto.randomUUID())
  expect(first).toEqual(second)
  const detail = await client.get<Purchase>('/orders/' + first.id)
  expect(detail).toMatchObject({ state: 'paid', amount: 0, expires: null, token: expect.any(String) })
  expect(await count('charges WHERE purchase=?', first.id)).toBe(0)
  expect(await count('orders WHERE buyer=? AND slot=?', 'visitante', free.slot)).toBe(1)
  expect(await count("outbox WHERE task='reminder' AND reference=?", first.id)).toBe(1)
  await pay(client, first.id, 'approved', 400)
})

it('RF-23 · El QR se emite al confirmar el cobro y solo el titular puede recuperarlo', async () => {
  const buyer = await login('camila'),
    organizer = await login('lucia'),
    other = await login('visitante')
  const { id } = await enrol(buyer)
  const path = '/orders/' + id
  expect(await buyer.get(path)).toMatchObject({ state: 'pending', token: null })
  const ticket = await pay(buyer, id)
  expect(ticket.token).toBeTruthy()
  expect(await buyer.get(path)).toMatchObject({ token: ticket.token })
  expect(await organizer.get(path)).toMatchObject({ token: null })
  await other.get(path, 404)
  for (const [c, url] of [
    [buyer, '/orders'],
    [organizer, '/sales'],
  ] as const) {
    const orders = await c.get<Summary[]>(url)
    expect(orders.find((o) => o.id === id)?.token).toBeNull()
  }
})

it('RF-24 · Dos lecturas simultáneas del mismo QR generan un solo ingreso con hora y responsable', async () => {
  const buyer = await login('camila'),
    gate = await login('ingreso')
  const { token } = await buyer.get<Purchase>('/orders/AF-T018')
  const data = { slot: free.slot, code: 'andesfest:' + token }
  const attempts = await Promise.all([
    gate.send('POST', '/gate/admit', data),
    gate.send('POST', '/gate/admit', data),
  ])
  expect(attempts.map((r) => r.status).sort()).toEqual([200, 409])
  expect(await attempts.find((r) => r.status === 409)!.text()).toContain('ya utilizada')
  expect(await count("audit WHERE reference='AF-T018' AND action='Validación de entrada'")).toBe(1)
  expect(await db.one("SELECT admitted_at,admitted_by FROM orders WHERE id='AF-T018'")).toMatchObject({
    admitted_at: expect.any(Number),
    admitted_by: 'ingreso',
  })
  await buyer.post('/orders/AF-T018/cancel', { reason: 'Entrada ya usada' }, 409)
})

it('RF-24 · La puerta requiere autorización de sesión y rechaza códigos ajenos o anulados', async () => {
  const buyer = await login('camila'),
    gate = await login('ingreso'),
    organizer = await login('lucia')
  const { token } = await buyer.get<Purchase>('/orders/AF-T018')
  await buyer.post('/gate/admit', { slot: free.slot, code: token }, 403)
  await gate.post('/gate/admit', { slot: workshop.slot, code: token }, 403)
  await organizer.post('/gate/admit', { slot: workshop.slot, code: token }, 409)
  await buyer.post('/orders/AF-T018/cancel', { reason: 'No puedo asistir' })
  await organizer.post('/sales/AF-T018/resolve', { approve: true, reason: 'Cancelado por solicitud' })
  await gate.post('/gate/admit', { slot: free.slot, code: token }, 404)
  expect(await buyer.get('/orders/AF-T018')).toMatchObject({
    state: 'cancelled',
    token: null,
    admitted_at: null,
  })
})
