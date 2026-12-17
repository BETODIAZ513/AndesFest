import { expect, it } from 'vitest'
import type { Activity, Booth, BoothRequest, Purchase, FairPoint, Product } from '../../shared/model'
import { Client, count, db, enrol, free, login, pay } from '../support/api'
import { executeJob } from '../support/tasks'

type Booths = { booths: Booth[]; requests: BoothRequest[] }
const approve = { action: 'approve', reason: '' }
const cancel = { reason: 'La plaza estará en mantenimiento' }

it('RF-20 · Rechaza fechas invertidas, un aforo inferior al comprometido y cambios sin revisión vigente', async () => {
  const organizer = await login('lucia')
  const current = (await organizer.get<Activity[]>('/organizer/events')).find(
    (e) => e.slot === free.slot
  )!
  const edit = { ...current, status: 'pending' }
  await organizer.post('/organizer/events', { ...edit, ends: current.starts - 10 }, 400)
  const path = '/organizer/events/' + current.id
  await organizer.json('PUT', path, { ...edit, capacity: current.occupied - 1 }, 409)
  await organizer.json('PUT', path, { ...edit, revision: 0 }, 409)
  expect(await db.one('SELECT capacity FROM slots WHERE id=?', free.slot)).toEqual({ capacity: 20 })
  await organizer.json('PUT', path, { ...edit, capacity: current.occupied })
  expect(await db.one('SELECT capacity FROM slots WHERE id=?', free.slot)).toEqual({ capacity: 12 })
})

it('RF-20 y RF-29 · Cancelar el taller retira la sesión, anula el QR y el recordatorio y avisa al participante', async () => {
  const buyer = await login('visitante'),
    organizer = await login('lucia')
  const { id } = await enrol(buyer, free)
  expect(await count("outbox WHERE reference=? AND task='reminder' AND status='pending'", id)).toBe(1)
  await organizer.post('/organizer/events/ceramica/cancel', cancel)
  await buyer.get('/events/ceramica', 404)
  await buyer.post('/enrolments', free, 404, crypto.randomUUID())
  expect(await buyer.get('/orders/' + id)).toMatchObject({ state: 'cancelled', token: null })
  expect(await count("outbox WHERE reference=? AND task='reminder' AND status='cancelled'", id)).toBe(1)
  await executeJob('cancel-event:' + id)
  expect(await buyer.get('/notices')).toContainEqual(
    expect.objectContaining({
      subject: 'Actividad cancelada',
      message: expect.stringContaining(cancel.reason),
    })
  )
  await organizer.post('/organizer/events/ceramica/cancel', cancel, 409)
})

it('RF-20 · Cancelar una feria conserva la venta y exige acordar otro recojo sin afectar el despacho', async () => {
  const organizer = await login('lucia'),
    buyer = await login('camila')
  await organizer.post('/organizer/events/feria/cancel', cancel)
  expect(await buyer.get('/orders/AF-1042')).toMatchObject({ state: 'paid', delivery: 'reschedule' })
  expect(await buyer.get('/orders/AF-1043')).toMatchObject({ state: 'paid', delivery: 'shipped' })
  expect(await count("points WHERE event='feria'")).toBe(0)
  expect(await count("requests WHERE status IN ('assigned','held','pending')")).toBe(0)
})

it('RF-25 · Impide repetir el código de un puesto en la misma feria y permite usarlo en otra', async () => {
  const organizer = await login('lucia')
  const booth = {
    event: 'feria',
    code: 'a12',
    location: 'Pasillo A',
    price: 0,
    pickup: true,
    enabled: true,
  }
  await organizer.post('/booths', booth, 409)
  const fair = (await organizer.get<Activity[]>('/organizer/events')).find((e) => e.id === 'feria')!
  const next = await organizer.post('/organizer/events', {
    ...fair,
    name: 'Segunda feria',
    status: 'draft',
  })
  const created = await organizer.post('/booths', { ...booth, event: next.id })
  expect(await db.one('SELECT event,code FROM booths WHERE id=?', created.id)).toEqual({
    event: next.id,
    code: 'A12',
  })
  await organizer.post('/booths', { ...booth, id: 'A12', enabled: false }, 409)
})

it('RF-26 · Dos aprobaciones concurrentes de un puesto gratuito dejan un único titular y ningún cargo', async () => {
  const killa = await login('killa'),
    urpi = await login('urpi'),
    organizer = await login('lucia')
  const request = { booth: 'B06', reason: 'Exposición de artesanía', price: 0 }
  const requests = await Promise.all([killa.post('/requests', request), urpi.post('/requests', request)])
  await killa.post('/requests', request, 409)
  const results = await Promise.all(
    requests.map((r) => organizer.send('POST', '/requests/' + r.id + '/resolve', approve))
  )
  expect(results.map((r) => r.status).sort()).toEqual([200, 409])
  expect(await count("requests WHERE booth='B06' AND status='assigned'")).toBe(1)
  expect(await count("orders WHERE booth='B06' AND state='paid'")).toBe(1)
  expect(await count("charges c JOIN orders o ON o.id=c.purchase WHERE o.booth='B06'")).toBe(0)
  expect((await urpi.get<Booths>('/booths')).booths.some((b) => b.id === 'B06')).toBe(false)
})

it('RF-26 · Un puesto pagado pasa de reservado a asignado únicamente tras confirmar el cargo', async () => {
  const organizer = await login('lucia'),
    seller = await login('urpi')
  const path = '/requests/urpi-A13/resolve'
  const { id } = await organizer.post(path, approve)
  expect(await organizer.post(path, approve)).toEqual({ id })
  const state = async () =>
    (await seller.get<Booths>('/booths')).requests.find((r) => r.booth === 'A13')?.status
  expect(await state()).toBe('held')
  expect(await count("points WHERE id='A13'")).toBe(0)
  const paid = await pay(seller, id)
  expect(paid).toMatchObject({ state: 'paid', amount: 12000, kind: 'booth' })
  expect(await state()).toBe('assigned')
  expect(await db.one("SELECT artisan FROM points WHERE id='A13'")).toEqual({ artisan: 'urpi' })
  await organizer.post(path, { action: 'remove', reason: 'Puesto cerrado' })
  await executeJob('refund:' + id)
  expect(await state()).toBe('removed')
  expect((await seller.get<Purchase>('/orders/' + id)).state).toBe('refunded')
})

it('RF-27 y RF-28 · Retirar al expositor quita el recojo de la feria y conserva su tienda y ventas', async () => {
  const visitor = new Client(),
    organizer = await login('lucia'),
    seller = await login('killa')
  const fair = () =>
    visitor.get<{ points: FairPoint[]; map: { place: string; directions: string } }>('/events/feria')
  const initial = await fair()
  expect(initial.map.place).toContain('Ayacucho')
  expect(initial.map.directions.length).toBeGreaterThan(0)
  const point = initial.points.find((p) => p.id === 'A12')!
  expect(point).toMatchObject({ artisan: 'killa', shop: 'Taller Killa', pickup: 1 })
  const shop = await visitor.get<{ products: Product[] }>('/shops/' + point.artisan)
  expect(shop.products.some((p) => p.id === 'wayra')).toBe(true)
  await organizer.post('/requests/puesto-A12/resolve', {
    action: 'remove',
    reason: 'Cierre del pasillo',
  })
  expect((await fair()).points.some((p) => p.id === 'A12')).toBe(false)
  await visitor.get('/shops/killa')
  expect(await seller.get('/orders/AF-1042')).toMatchObject({ state: 'paid', delivery: 'reschedule' })
})
