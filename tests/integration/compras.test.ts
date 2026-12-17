import { expect, it } from 'vitest'
import {
  addWayra,
  checkout,
  count,
  db,
  delivery,
  login,
  pay,
  pickup,
  stock,
  wayra,
} from '../support/api'
import type { CartItem, Purchase } from '../../shared/model'

it('RF-08 · Editar la bolsa respeta la cantidad disponible y aún no reserva existencias', async () => {
  const buyer = await login('camila')
  const set = (qty: number, add: boolean, status = 200) =>
    buyer.json('PUT', '/cart/wayra', { qty, add, price: 9800 }, status)
  await set(1, true)
  await set(-1, false, 400)
  await set(2, true, 409)
  const [row] = await buyer.get<CartItem[]>('/cart')
  expect(row.price * row.qty).toBe(19600)
  await set(1, false)
  expect(await buyer.get('/cart')).toMatchObject([{ qty: 1, price: 9800 }])
  await buyer.json('DELETE', '/cart/wayra')
  expect(await buyer.get('/cart')).toEqual([])
  expect(await stock()).toBe(3)
})

it('RF-09 · Solo reserva las piezas del taller confirmado y conserva el otro grupo', async () => {
  const buyer = await login('camila')
  await buyer.json('PUT', '/cart/quinua', { qty: 1, add: false, price: 11500 })
  await buyer.json('PUT', '/cart/manta', { qty: 2, add: false, price: 14500 })
  const { id } = await checkout(buyer, {
    ...pickup,
    lines: [wayra, { id: 'manta', qty: 2, price: 14500 }],
  })
  const order = await buyer.get<Purchase>('/orders/' + id)
  expect(order).toMatchObject({
    state: 'pending',
    merchant: 'killa',
    fee: 0,
    amount: 38800,
    booth: 'A12',
  })
  expect(order.items).toHaveLength(2)
  expect(order.destination).toContain('Puesto A12')
  expect(order.expires).toBe(order.created + 600)
  expect(await db.one('SELECT due FROM outbox WHERE id=?', 'expire:' + id)).toEqual({
    due: order.expires,
  })
  expect(await buyer.get('/cart')).toMatchObject([{ id: 'quinua', seller: 'huamanga' }])
  expect([await stock(), await stock('manta'), await stock('quinua')]).toEqual([2, 0, 5])
})

it('RF-10 · Dos compradores compiten por la última pieza y solo uno genera reserva y cargo', async () => {
  const a = await login('camila'),
    b = await login('visitante')
  await db.run("UPDATE products SET stock=1 WHERE id='wayra'")
  await addWayra(b)
  const attempts = await Promise.all(
    [a, b].map((c) => c.send('POST', '/checkout', pickup, { key: crypto.randomUUID() }))
  )
  expect(attempts.map((r) => r.status).sort()).toEqual([201, 409])
  const winner = attempts[0].status === 201 ? a : b
  const loser = winner === a ? b : a
  const { id } = await attempts.find((r) => r.status === 201)!.json<{ id: string }>()
  expect(await count("orders WHERE kind='goods' AND state='pending'")).toBe(1)
  expect(await count("charges WHERE result='pending'")).toBe(1)
  expect(await stock()).toBe(0)
  expect(await loser.get('/cart')).toMatchObject([{ id: 'wayra', stock: 0 }])
  expect(await winner.get('/cart')).toEqual([])
  await winner.post('/orders/' + id + '/cancel', { reason: 'Ya no lo necesito' })
  expect(await stock()).toBe(1)
  expect(await winner.get('/orders/' + id)).toMatchObject({ state: 'cancelled' })
  expect(await count("charges WHERE result='void' AND purchase=?", id)).toBe(1)
})

it('RF-10 · Un precio modificado impide cobrar y deja intactas todas las líneas de la bolsa', async () => {
  const buyer = await login('camila')
  await buyer.json('PUT', '/cart/manta', { qty: 1, add: false, price: 14500 })
  await db.run("UPDATE products SET price=15100 WHERE id='manta'")
  await buyer.post(
    '/checkout',
    { ...pickup, lines: [wayra, { id: 'manta', qty: 1, price: 14500 }] },
    409,
    crypto.randomUUID()
  )
  expect(await buyer.get('/cart')).toHaveLength(2)
  expect(await count("orders WHERE state='pending'")).toBe(0)
  expect(await stock()).toBe(3)
  expect(await stock('manta')).toBe(2)
})

it('RF-11 · Repetir la misma clave recupera el pedido y cambiar su contenido genera conflicto', async () => {
  const buyer = await login('camila')
  await buyer.post('/checkout', pickup, 400)
  const key = crypto.randomUUID()
  const first = await checkout(buyer, pickup, key)
  expect(await buyer.post('/checkout', pickup, 200, key)).toEqual(first)
  await buyer.post('/checkout', delivery, 409, key)
  expect(await count('orders WHERE operation_key=?', key)).toBe(1)
  expect(await count('charges WHERE purchase=?', first.id)).toBe(1)
  expect(await stock()).toBe(2)
})

it('RF-17 · Rechaza tarifa antigua, destino sin cobertura, punto ajeno y factura sin RUC', async () => {
  const buyer = await login('camila')
  await buyer.post('/checkout', { ...delivery, fee: 0 }, 409, crypto.randomUUID())
  await buyer.post('/checkout', { ...delivery, destination: 'anexo' }, 400, crypto.randomUUID())
  await buyer.post('/checkout', { ...pickup, destination: 'B04' }, 404, crypto.randomUUID())
  await buyer.post('/checkout', { ...pickup, bill: 'factura', fiscal: '1234' }, 400, crypto.randomUUID())
  expect(await count("charges WHERE result='pending'")).toBe(0)
  expect(await stock()).toBe(3)
  expect(await buyer.get('/cart')).toHaveLength(1)
})

it('RF-03 · El pedido conserva la dirección acordada aunque el titular edite su libreta', async () => {
  const buyer = await login('camila'),
    other = await login('visitante')
  const { id } = await checkout(buyer, delivery)
  const address = {
    label: 'Hogar',
    recipient: 'Camila',
    line: 'Nueva dirección 222',
    district: 'Ayacucho',
    phone: '900000001',
    note: '',
  }
  await other.json('PUT', '/addresses/casa', address, 404)
  await buyer.json('PUT', '/addresses/casa', address)
  const order = await buyer.get<Purchase>('/orders/' + id)
  expect(order).toMatchObject({ amount: 11300, fee: 1500 })
  expect(order.destination).toContain('28 de Julio')
  expect(order.destination).not.toContain(address.line)
  const reentry = await login('camila')
  expect(await reentry.get('/addresses')).toContainEqual(
    expect.objectContaining({ id: 'casa', line: address.line })
  )
})

it('RF-13 · Solo el taller titular completa el recojo y el segundo intento no duplica la entrega', async () => {
  const buyer = await login('camila'),
    seller = await login('killa'),
    other = await login('urpi')
  const path = '/sales/AF-1042/delivery'
  await other.get('/orders/AF-1042', 404)
  await other.post(path, { action: 'delivered' }, 404)
  await seller.post(path, { action: 'delivered' })
  await seller.post(path, { action: 'delivered' })
  expect(await buyer.get('/orders/AF-1042')).toMatchObject({ delivery: 'delivered' })
  expect(await count("audit WHERE reference='AF-1042' AND action='Estado de entrega'")).toBe(1)
  await buyer.post('/orders/AF-1042/cancel', { reason: 'Cambio de planes' }, 409)
})

it('RF-18 y RF-19 · El despacho exige pago y conserva una sola guía visible por ambas partes', async () => {
  const seller = await login('killa'),
    buyer = await login('camila')
  const { id } = await checkout(buyer, delivery)
  const path = '/sales/' + id + '/delivery'
  await seller.post(path, { action: 'shipped' }, 409)
  await pay(buyer, id)
  await seller.post(path, { action: 'ready' }, 409)
  await seller.post(path, { action: 'shipped' })
  const dispatched = await buyer.get<Purchase>('/orders/' + id)
  expect(dispatched.tracking).toMatch(/^GUIA-AYAC-/)
  await seller.post(path, { action: 'shipped' })
  expect(await seller.get('/orders/' + id)).toMatchObject({
    delivery: 'shipped',
    tracking: dispatched.tracking,
    updated: dispatched.updated,
  })
  expect(await count("audit WHERE reference=? AND action='Estado de entrega'", id)).toBe(1)
  await seller.post(path, { action: 'delivered' })
  for (const client of [seller, buyer])
    expect(await client.get('/orders/' + id)).toMatchObject({
      delivery: 'delivered',
      tracking: dispatched.tracking,
    })
})

it('RF-11 · Dos solicitudes simultáneas con la misma clave comparten el pedido y el cargo', async () => {
  const buyer = await login('camila')
  const key = crypto.randomUUID()
  const attempts = await Promise.all([
    buyer.send('POST', '/checkout', pickup, { key }),
    buyer.send('POST', '/checkout', pickup, { key }),
  ])
  expect(attempts.map((r) => r.status).sort()).toEqual([200, 201])
  const [a, b] = await Promise.all(attempts.map((r) => r.json<{ id: string }>()))
  expect(a.id).toEqual(b.id)
  expect(await stock()).toBe(2)
  expect(await count('orders WHERE operation_key=?', key)).toBe(1)
  expect(await count('charges WHERE purchase=?', a.id)).toBe(1)
})
