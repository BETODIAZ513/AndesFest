import { env } from 'cloudflare:workers'
import { expect, it, vi } from 'vitest'
import { developmentPorts } from '../../worker/adapters'
import { reconcile } from '../../worker/domain/payments'
import { checkout, count, db, delivery, login, pay, stock } from '../support/api'
import { executeJob } from '../support/tasks'
import type { Receipt, Purchase } from '../../shared/model'

it('RF-15 · Emite la factura para el taller correcto y conserva el número ante un reintento', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer, { ...delivery, bill: 'factura', fiscal: '20123456789' })
  await pay(buyer, id)
  await executeJob('invoice:' + id)
  const receipt = (await buyer.get<Receipt[]>('/receipts')).find((r) => r.purchase === id)!
  expect(receipt).toMatchObject({
    issuer: 'Taller Killa',
    amount: 11300,
    status: 'issued',
    number: expect.stringMatching(/^F001-/),
  })
  await buyer.post('/receipts/' + receipt.id + '/refresh')
  expect(await db.list('SELECT number FROM documents WHERE purchase=?', id)).toEqual([
    { number: receipt.number },
  ])
})

it('RF-16 · El comprobante se guarda en R2 privado y queda disponible solo para comprador y emisor', async () => {
  const buyer = await login('camila'),
    seller = await login('killa'),
    other = await login('visitante')
  const path = '/receipts/doc42/file'
  await buyer.get('/receipts/doc43/file', 409)
  await other.get(path, 404)
  expect(await env.MEDIA.head('private/documents/doc42')).toBeNull()
  const response = await buyer.send('GET', path)
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  expect(response.headers.get('Content-Disposition')).toContain('B001-00412.txt')
  const contents = await response.text()
  expect(contents).toContain('AF-1042')
  expect(contents).toContain('SIN VALIDEZ TRIBUTARIA')
  expect(await env.MEDIA.head('private/documents/doc42')).not.toBeNull()
  expect(await (await seller.send('GET', path)).text()).toBe(contents)
  await other.get(path, 404)
  await other.get('/media/private/documents/doc42', 404)
})

it('RF-14 y RF-15 · Aprobar dos veces la devolución emite una sola nota y restituye el stock una vez', async () => {
  const buyer = await login('camila'),
    seller = await login('killa')
  const { id } = await checkout(buyer)
  await pay(buyer, id)
  await executeJob('invoice:' + id)
  await buyer.post('/orders/' + id + '/cancel', { reason: 'Ya no puedo asistir' })
  await seller.post('/sales/' + id + '/delivery', { action: 'ready' }, 409)
  for (let i = 0; i < 2; i++)
    await seller.post('/sales/' + id + '/resolve', { approve: true, reason: 'Cancelación aceptada' })
  await executeJob('refund:' + id)
  await executeJob('credit:' + id)
  const order = await buyer.get<Purchase>('/orders/' + id)
  expect(order).toMatchObject({ state: 'refunded', cancellation: 'approved' })
  expect(await stock()).toBe(3)
  expect(await count("outbox WHERE reference=? AND task='refund'", id)).toBe(1)
  expect(order.documents).toHaveLength(2)
  const sale = order.documents.find((d) => d.kind === 'boleta')!
  expect(sale.number).toMatch(/^B001-/)
  expect(order.documents.find((d) => d.kind === 'nota')).toMatchObject({
    original: sale.number,
    status: 'issued',
    number: expect.stringMatching(/^NC01-/),
  })
})

it('RF-14 · El rechazo conserva el pago y comunica el motivo al titular', async () => {
  const buyer = await login('camila'),
    seller = await login('killa')
  await buyer.post('/orders/AF-1042/cancel', { reason: 'Cambio de fecha' })
  const reason = 'La pieza ya fue personalizada'
  await seller.post('/sales/AF-1042/resolve', { approve: false, reason })
  expect(await buyer.get('/orders/AF-1042')).toMatchObject({
    state: 'paid',
    cancellation: 'rejected',
    resolution: reason,
  })
  expect(await count("outbox WHERE task='refund'")).toBe(0)
  await executeJob('resolved:AF-1042')
  expect(await buyer.get('/notices')).toContainEqual(
    expect.objectContaining({ id: 'resolved:AF-1042', message: 'AF-1042 · ' + reason })
  )
})

it('RNF-05 · Una caída de facturación deja el pago confirmado y reintenta con la misma referencia', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer)
  const ports = developmentPorts(env, db)
  await ports.gateway.simulate!(id, 'approved')
  await reconcile(db, ports, id)
  const issue = vi
    .spyOn(ports.billing, 'issue')
    .mockRejectedValueOnce(new Error('Proveedor no disponible'))
  const key = 'invoice:' + id
  expect(await executeJob(key, ports)).toMatchObject({ status: 'pending', attempts: 1 })
  expect(await db.one('SELECT state FROM orders WHERE id=?', id)).toEqual({ state: 'paid' })
  expect(await db.one('SELECT status FROM documents WHERE purchase=?', id)).toEqual({
    status: 'pending',
  })
  expect((await executeJob(key, ports)).status).toBe('done')
  expect(issue.mock.calls.map((args) => args[2])).toEqual([key, key])
  expect(await db.list('SELECT status FROM documents WHERE purchase=?', id)).toEqual([
    { status: 'issued' },
  ])
  expect(await count('charges WHERE purchase=?', id)).toBe(1)
})
