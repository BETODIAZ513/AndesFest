import { env } from 'cloudflare:workers'
import { expect, it, vi } from 'vitest'
import { developmentPorts } from '../../worker/adapters'
import { reconcile } from '../../worker/domain/payments'
import { orderById } from '../../worker/repositories/orders'
import { addWayra, checkout, count, db, login, pay, stock } from '../support/api'
import { executeJob } from '../support/tasks'

it('RF-12 · Dos confirmaciones simultáneas conservan un documento y un solo descuento', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer)
  const answers = await Promise.all([pay(buyer, id), pay(buyer, id)])
  expect(answers.map((o) => o.state)).toEqual(['paid', 'paid'])
  expect(await stock()).toBe(2)
  expect(await count('documents WHERE purchase=?', id)).toBe(1)
  expect(await count("audit WHERE reference=? AND action='Confirmación de pago'", id)).toBe(1)
  expect(await count('outbox WHERE id=?', 'ok:' + id)).toBe(1)
})

it('RF-12 · Un importe distinto mantiene la reserva en revisión hasta conciliar el cargo original', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer)
  await db.run('UPDATE charges SET amount=9801 WHERE purchase=?', id)
  expect(await pay(buyer, id)).toMatchObject({ state: 'review', token: null, documents: [] })
  expect(await stock()).toBe(2)
  await db.run('UPDATE charges SET amount=9800 WHERE purchase=?', id)
  expect(await pay(buyer, id, 'check')).toMatchObject({ state: 'paid', amount: 9800 })
  expect(await count('charges WHERE purchase=?', id)).toBe(1)
})

it('RF-10 · Un rechazo libera existencias una vez y permite recomponer la bolsa', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer)
  expect((await pay(buyer, id, 'declined')).state).toBe('declined')
  await pay(buyer, id, 'declined')
  expect(await stock()).toBe(3)
  await buyer.post('/orders/' + id + '/repeat')
  expect(await buyer.get('/cart')).toMatchObject([{ id: 'wayra', qty: 1 }])
  expect(await count('documents WHERE purchase=?', id)).toBe(0)
})

it('RF-14 · Una autorización en plazo es válida aunque se reciba la confirmación más tarde', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer)
  await db.run('UPDATE orders SET created=unixepoch()-610,expires=unixepoch()-10 WHERE id=?', id)
  await db.run(
    "UPDATE charges SET result='approved', updated=(SELECT expires-1 FROM orders WHERE id=?) WHERE purchase=?",
    id,
    id
  )
  const o = await reconcile(db, developmentPorts(env, db), id)
  expect(o.state).toBe('paid')
  expect(o.paid_at).toBe(o.expires! - 1)
  expect(await stock()).toBe(2)
  expect(await count("outbox WHERE task='refund' AND reference=?", id)).toBe(0)
})

it('RF-14 · Un pago tardío se devuelve una sola vez sin quitar la última pieza al nuevo comprador', async () => {
  const original = await login('camila'),
    next = await login('visitante')
  const ports = developmentPorts(env, db)
  await db.run("UPDATE products SET stock=1 WHERE id='wayra'")
  const { id } = await checkout(original)
  await db.run('UPDATE orders SET expires=unixepoch()-30 WHERE id=?', id)
  expect((await reconcile(db, ports, id)).state).toBe('expired')
  expect(await stock()).toBe(1)
  await addWayra(next)
  const second = await checkout(next)
  await pay(next, second.id)
  // El proveedor reporta que finalmente sí cobró la primera operación.
  await db.run("UPDATE charges SET result='approved',updated=unixepoch() WHERE purchase=?", id)
  await reconcile(db, ports, id)
  await reconcile(db, ports, id)
  expect(await orderById(db, id)).toMatchObject({ state: 'expired', late_refund: 'pending' })
  expect(await count("outbox WHERE reference=? AND task='refund'", id)).toBe(1)
  await executeJob('late:' + id)
  await executeJob('late:' + id)
  expect(await orderById(db, id)).toMatchObject({ state: 'expired', late_refund: 'refunded' })
  expect(await orderById(db, second.id)).toMatchObject({ buyer: 'visitante', state: 'paid' })
  expect(await stock()).toBe(0)
  expect(await count("audit WHERE reference=? AND action='Reembolso por pago tardío'", id)).toBe(1)
})

it('RF-14 · Una autorización posterior al vencimiento no reactiva la reserva', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer)
  await db.run('UPDATE orders SET expires=unixepoch()-20 WHERE id=?', id)
  await db.run("UPDATE charges SET result='approved',updated=unixepoch() WHERE purchase=?", id)
  const result = await reconcile(db, developmentPorts(env, db), id)
  expect(result).toMatchObject({ state: 'expired', late_refund: 'pending' })
  expect(await stock()).toBe(3)
  expect(await count('documents WHERE purchase=?', id)).toBe(0)
  await executeJob('late:' + id)
  expect(await orderById(db, id)).toMatchObject({ late_refund: 'refunded' })
})

it('RNF-05 · Una interrupción de la pasarela conserva el stock reservado y recupera el pago sin cobrar otra vez', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer)
  const ports = developmentPorts(env, db)
  const start = vi.spyOn(ports.gateway, 'start')
  vi.spyOn(ports.gateway, 'check').mockRejectedValueOnce(new Error('Pasarela desconectada'))
  expect((await reconcile(db, ports, id)).state).toBe('review')
  expect(await stock()).toBe(2)
  expect(await count('documents WHERE purchase=?', id)).toBe(0)
  await ports.gateway.simulate!(id, 'approved')
  await executeJob('check:' + id, ports)
  // La confirmación cancela todas las consultas pendientes, incluida la que la obtuvo.
  expect(
    await count("outbox WHERE reference=? AND task='reconcile' AND status IN ('pending','failed')", id)
  ).toBe(0)
  expect(await count('documents WHERE purchase=?', id)).toBe(1)
  expect((await orderById(db, id)).state).toBe('paid')
  expect(start).not.toHaveBeenCalled()
  expect(await count('charges WHERE purchase=?', id)).toBe(1)
})
