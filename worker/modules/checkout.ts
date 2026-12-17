import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, body, cost, ref, requireUser, guarded } from '../context'
import { insist, publicId } from '../db'
import { type Address, type FairPoint, slotTime } from '../../shared/model'
import { cartRows, reserveItems } from '../repositories/catalog'
import { createOrder, operation } from '../domain/orders'
import { startPayment } from '../domain/payments'

export const checkout = new Hono<AppEnv>()
checkout.post('/checkout', async (c) => {
  const u = requireUser(c),
    db = c.get('db'),
    ports = c.get('ports')
  const data = await body(
    c,
    z.object({
      seller: ref,
      method: z.enum(['pickup', 'delivery']),
      destination: ref,
      fee: cost,
      bill: z.enum(['factura', 'boleta']),
      fiscal: z.string().trim().max(11),
      lines: z
        .array(z.object({ id: ref, price: cost, qty: z.number().int().positive().max(50) }))
        .min(1)
        .max(25),
    })
  )
  insist(data.seller !== u.id, 'No puedes comprar en tu propia tienda.')
  insist(
    data.bill !== 'factura' || /^\d{11}$/.test(data.fiscal),
    'La factura requiere un RUC de 11 dígitos.'
  )
  const op = await operation(c, u.id, data),
    old = await op.recover()
  if (old) return c.json(await startPayment(db, ports, old))
  const items = (await cartRows(db, u.id)).filter((row) => row.seller === data.seller)
  insist(
    items.length > 0 && items.length === data.lines.length,
    'La bolsa cambió. Vuelve a revisarla.',
    409
  )
  let total = 0
  for (const item of items) {
    insist(
      item.available && item.stock >= item.qty,
      'Sin unidades suficientes de ' + item.name + '.',
      409
    )
    insist(
      item.price === item.previous &&
        data.lines.some((l) => l.id === item.id && l.qty === item.qty && l.price === item.price),
      'El precio o la cantidad cambió. Revisa tu bolsa.',
      409
    )
    total += item.qty * item.price
  }
  const block = [
    guarded(db, u),
    db.expect(
      '(SELECT count(*) FROM cart x JOIN products p ON p.id=x.product WHERE x.user=? AND p.seller=?)=?',
      u.id,
      data.seller,
      items.length
    ),
  ]
  let fee = 0,
    destination = '',
    booth: string | null = null
  if (data.method === 'pickup') {
    const point = await db.one<FairPoint>(
      'SELECT * FROM points WHERE id=? AND artisan=? AND pickup=1',
      data.destination,
      data.seller
    )
    booth = point.id
    destination = point.place + ' · Puesto ' + point.code + ' · ' + slotTime(point.starts, point.ends)
    block.push(
      db.expect(
        'EXISTS(SELECT 1 FROM points WHERE id=? AND artisan=? AND pickup=1 AND starts=? AND ends=? AND place=?)',
        booth,
        data.seller,
        point.starts,
        point.ends,
        point.place
      )
    )
  } else {
    const a = await db.one<Address>(
      'SELECT * FROM addresses WHERE id=? AND user=?',
      data.destination,
      u.id
    )
    const quote = await ports.shipping.quote(a)
    insist(quote !== null, 'Sin cobertura para esta dirección. Elige recojo u otro destino.')
    fee = quote
    destination = [a.recipient, a.line, a.district, a.phone, a.note].filter(Boolean).join(' · ')
    block.push(
      db.expect(
        'EXISTS(SELECT 1 FROM addresses WHERE id=? AND user=? AND recipient=? AND line=? AND district=? AND phone=? AND note=?)',
        data.destination,
        u.id,
        a.recipient,
        a.line,
        a.district,
        a.phone,
        a.note
      )
    )
  }
  insist(fee === data.fee, 'La tarifa de entrega cambió. Revisa el total.', 409)
  const key = publicId()
  block.push(
    ...createOrder(db, {
      ...op,
      id: key,
      buyer: u.id,
      merchant: data.seller,
      kind: 'goods',
      label: items.map((p) => p.name).join(', '),
      issuer: items[0].shop,
      amount: total + fee,
      fee,
      method: data.method,
      booth,
      destination,
      bill: data.bill,
      fiscal: data.bill === 'factura' ? data.fiscal : '',
    })
  )
  block.push(...reserveItems(db, u.id, data.seller, key, items))
  try {
    await db.atomic(block, 'Cambió el stock, la entrega o el precio. Actualiza la bolsa antes de pagar.')
  } catch (error) {
    const retry = await op.recover()
    if (retry) return c.json(await startPayment(db, ports, retry))
    throw error
  }
  return c.json(await startPayment(db, ports, key), 201)
})
