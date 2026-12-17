import { expect, it } from 'vitest'
import { login, checkout, pay } from '../support/api'
import type { Sales, Log } from '../../shared/model'

it('RF-31 · Consolida las ventas según el rol y respeta los límites del periodo', async () => {
  const seller = await login('killa'),
    other = await login('urpi'),
    buyer = await login('camila')
  const admin = await login('admin'),
    organizer = await login('lucia')
  const period = '/reports?from=0&to=4102444800'
  await buyer.get(period, 403)
  await admin.get('/reports?from=12&to=11', 400)
  expect(await seller.get('/reports?from=1&to=2')).toMatchObject({ orders: 0, gross: 0 })
  expect(await other.get(period)).toMatchObject({ orders: 0, gross: 0, items: [] })
  const baseline = await seller.get<Sales>(period)
  const { id } = await checkout(buyer)
  expect((await seller.get<Sales>(period)).gross).toBe(baseline.gross)
  await pay(buyer, id)
  const artisanal = await seller.get<Sales>(period)
  const events = await organizer.get<Sales>(period)
  const total = await admin.get<Sales>(period)
  expect(artisanal.gross).toBe(baseline.gross + 9800)
  expect(artisanal.events).toEqual([])
  expect(events.events).toContainEqual(
    expect.objectContaining({ name: 'Taller de cerámica de Quinua', confirmed: 12, attended: 9 })
  )
  expect(events).toMatchObject({ booths: 20, occupied: 18 })
  expect(total.gross).toBe(artisanal.gross + events.gross)
  expect(total.orders).toBe(artisanal.orders + events.orders)
})
it('RF-32 · Solo administración consulta la secuencia de auditoría por referencia y acción', async () => {
  const buyer = await login('camila'),
    admin = await login('admin'),
    seller = await login('killa')
  const path = '/admin/log?q=AF-1042'
  await buyer.get(path, 403)
  await seller.get(path, 403)
  const rows = await admin.get<Log[]>(path)
  expect(rows.map((r) => r.actor)).toEqual(['camila', 'sistema', 'killa'])
  expect(
    rows.every(
      (row, i) =>
        row.reference === 'AF-1042' &&
        row.result &&
        row.created > 0 &&
        (!i || row.created >= rows[i - 1].created)
    )
  ).toBe(true)
  expect(await admin.get(path + '&action=preparado')).toMatchObject([
    { actor: 'killa', result: 'Listo para recojo en A12' },
  ])
})
