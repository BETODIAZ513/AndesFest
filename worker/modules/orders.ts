import { Hono } from 'hono'
import { z } from 'zod'
import { body, guarded, note, ref, requireUser, type AppEnv, type Ctx } from '../context'
import { insist, now } from '../db'
import { refund } from '../domain/orders'
import { details, orderById, purchases, sales, receipts, receiptFor } from '../repositories/orders'
import { reconcile, simulatePayment } from '../domain/payments'
import { slotTime, type Order, type FairPoint } from '../../shared/model'

export const orders = new Hono<AppEnv>()
orders.get('/orders', async (c) => {
  const u = requireUser(c),
    db = c.get('db')
  return c.json(await purchases(db, u))
})
orders.get('/sales', async (c) => {
  const u = requireUser(c, 'artisan', 'organizer')
  return c.json(await sales(c.get('db'), u))
})
orders.get('/orders/:id', async (c) => {
  const u = requireUser(c),
    db = c.get('db'),
    key = c.req.param('id')
  const order = await details(db, u, key)
  if (order.state === 'pending' && order.expires && order.expires <= now()) {
    await reconcile(db, c.get('ports'), key)
    return c.json(await details(db, u, key))
  }
  if (order.tracking) {
    const info = await c
      .get('ports')
      .shipping.track(order)
      .catch(() => null)
    if (!info) return c.json({ ...order, trackingUnavailable: true })
    if (info.state === 'delivered' && order.delivery === 'shipped') {
      const result = await db.run(
        "UPDATE orders SET delivery='delivered',updated=? WHERE id=? AND tracking=? AND delivery='shipped'",
        info.updated,
        order.id,
        order.tracking
      )
      if (result.meta.changes)
        await db.atomic([
          db.log('sistema', key, 'Estado de entrega', 'Entregado'),
          db.notify(
            'delivery:' + key + ':delivered:null',
            order.buyer,
            'Entregado',
            order.label + ' · ' + key
          ),
        ])
      return c.json({ ...order, delivery: 'delivered', updated: info.updated })
    }
    if (info.state === order.delivery) return c.json({ ...order, updated: info.updated })
  }
  return c.json(order)
})
async function owned(c: Ctx, key: string) {
  const u = requireUser(c),
    o = await orderById(c.get('db'), key)
  insist(o.buyer === u.id, 'No se encontró el pedido.', 404)
  return o
}
orders.post('/orders/:id/repeat', async (c) => {
  const o = await owned(c, c.req.param('id')),
    db = c.get('db')
  insist(
    o.kind === 'goods' && ['cancelled', 'expired', 'declined'].includes(o.state),
    'Este pedido no se puede volver a agregar.',
    409
  )
  await db.atomic(
    [
      db.expect(
        `NOT EXISTS(SELECT 1 FROM items i LEFT JOIN catalog p ON p.id=i.product
    WHERE i.purchase=? AND (p.id IS NULL OR p.stock<i.qty OR p.seller=?))`,
        o.id,
        o.buyer
      ),
      db.sql(
        `INSERT INTO cart(user,product,qty,price) SELECT ?,product,qty,price FROM items WHERE purchase=?
    ON CONFLICT(user,product) DO UPDATE SET qty=max(cart.qty,excluded.qty)`,
        o.buyer,
        o.id
      ),
      db.expect('(SELECT count(*) FROM cart WHERE user=?)<=25', o.buyer),
    ],
    'Alguna pieza ya no tiene stock o no cabe en la bolsa. Revisa el catálogo.'
  )
  return c.json({ ok: true })
})
orders.post('/orders/:id/payment', async (c) => {
  const o = await owned(c, c.req.param('id'))
  const { outcome } = await body(
    c,
    z.object({ outcome: z.enum(['approved', 'declined', 'review', 'void', 'check']) })
  )
  const ports = c.get('ports'),
    db = c.get('db')
  insist(o.amount > 0, 'Esta actividad es gratuita.')
  if (outcome === 'check') await reconcile(db, ports, o.id)
  else {
    insist(c.get('local') || c.env.APP_MODE === 'preview', 'Solo para el entorno local.', 403)
    await simulatePayment(db, ports, o, o.buyer, outcome)
  }
  return c.json(await details(db, requireUser(c), o.id))
})
orders.post('/orders/:id/cancel', async (c) => {
  const db = c.get('db'),
    o = await owned(c, c.req.param('id')),
    u = requireUser(c)
  const { reason } = await body(c, z.object({ reason: note }))
  if (o.state === 'pending' || o.state === 'review') {
    const result = await reconcile(db, c.get('ports'), o.id, true)
    insist(
      result.state !== 'review',
      'Aún debemos verificar el cobro. Conservamos tu reserva mientras tanto.',
      409
    )
    return c.json({ id: o.id })
  }
  if (o.cancellation === 'requested') return c.json({ id: o.id })
  await db.atomic(
    [
      guarded(db, u),
      db.expect(
        `EXISTS(SELECT 1 FROM orders WHERE id=? AND state='paid' AND cancellation='none' AND
    delivery NOT IN ('shipped','delivered') AND admitted_at IS NULL)`,
        o.id
      ),
      db.sql(
        "UPDATE orders SET cancellation='requested',reason=?,updated=unixepoch() WHERE id=?",
        reason,
        o.id
      ),
      db.log(u.id, o.id, 'Solicitud de cancelación', 'Por resolver'),
      db.notify('cancel:' + o.id, o.merchant, 'Solicitud de cancelación', o.id + ' · ' + o.label),
    ],
    'Solo puedes solicitar la cancelación antes del despacho, recojo o ingreso.'
  )
  return c.json({ id: o.id })
})
orders.post('/sales/:id/resolve', async (c) => {
  const u = requireUser(c, 'artisan', 'organizer'),
    db = c.get('db'),
    o = await orderById(db, c.req.param('id'))
  insist(
    u.id === o.merchant && u.role === (o.kind === 'goods' ? 'artisan' : 'organizer'),
    'Pedido no disponible.',
    404
  )
  const { approve, reason } = await body(c, z.object({ approve: z.boolean(), reason: note }))
  if (o.cancellation === 'approved' || o.cancellation === 'rejected') return c.json({ id: o.id })
  await db.atomic(
    [
      guarded(db, u),
      db.expect(
        "EXISTS(SELECT 1 FROM orders WHERE id=? AND state='paid' AND cancellation='requested')",
        o.id
      ),
      ...(approve
        ? refund(db, o, u.id, reason)
        : [
            db.sql(
              "UPDATE orders SET cancellation='rejected',resolution=?,updated=unixepoch() WHERE id=?",
              reason,
              o.id
            ),
            db.log(u.id, o.id, 'Cancelación no aprobada', 'Rechazada'),
          ]),
      db.notify(
        'resolved:' + o.id,
        o.buyer,
        approve ? 'Cancelación aceptada' : 'Solicitud no aprobada',
        o.id + ' · ' + reason
      ),
    ],
    'La solicitud ya se resolvió o cambió el pedido.'
  )
  return c.json({ id: o.id })
})
orders.post('/sales/:id/delivery', async (c) => {
  const u = requireUser(c, 'artisan'),
    db = c.get('db'),
    o = await orderById(db, c.req.param('id'))
  insist(o.merchant === u.id && o.kind === 'goods', 'Pedido no disponible.', 404)
  const { action, booth } = await body(
    c,
    z.object({ action: z.enum(['ready', 'shipped', 'delivered', 'reschedule']), booth: ref.optional() })
  )
  if (o.delivery === action && action !== 'reschedule') return c.json({ id: o.id })
  insist(
    o.state === 'paid' && o.cancellation !== 'requested',
    'El pedido tiene que estar pagado y sin solicitudes pendientes.',
    409
  )
  const block = [
    guarded(db, u),
    db.expect(
      `EXISTS (SELECT 1 FROM orders WHERE id=? AND merchant=? AND state='paid'
   AND cancellation<>'requested' AND delivery=?)`,
      o.id,
      u.id,
      o.delivery
    ),
  ]
  let tracking = o.tracking,
    destination = o.destination,
    point = o.booth
  let next: Order['delivery'] = action === 'reschedule' ? 'preparing' : action
  if (action === 'reschedule') {
    insist(o.delivery === 'reschedule' && booth, 'Elige otro punto de recojo.')
    const p = await db.one<FairPoint>(
      'SELECT * FROM points WHERE id=? AND artisan=? AND pickup=1',
      booth,
      u.id
    )
    block.push(
      db.expect(
        'EXISTS(SELECT 1 FROM points WHERE id=? AND artisan=? AND pickup=1 AND starts=? AND ends=? AND place=?)',
        booth,
        u.id,
        p.starts,
        p.ends,
        p.place
      )
    )
    point = booth
    destination = p.place + ' · Puesto ' + p.code + ' · ' + slotTime(p.starts, p.ends)
  } else if (action === 'shipped') {
    insist(
      o.method === 'delivery' && o.delivery === 'preparing',
      'El pedido no está listo para despacho.',
      409
    )
    tracking = await c.get('ports').shipping.dispatch(o, 'shipping:' + o.id)
  } else if (action === 'ready')
    insist(o.method === 'pickup' && o.delivery === 'preparing', 'No es un pedido para recojo.', 409)
  else
    insist(
      o.delivery === 'ready' || (o.delivery === 'shipped' && c.get('local')),
      'Primero confirma la preparación o el envío.',
      409
    )
  const label = {
    preparing: 'Recojo actualizado',
    ready: 'Listo para recojo',
    shipped: 'En tránsito',
    delivered: 'Entregado',
  }[next]
  await db.atomic([
    ...block,
    db.sql(
      'UPDATE orders SET delivery=?,tracking=?,destination=?,booth=?,updated=unixepoch() WHERE id=?',
      next,
      tracking,
      destination,
      point,
      o.id
    ),
    db.log(u.id, o.id, 'Estado de entrega', label),
    db.notify('delivery:' + o.id + ':' + next + ':' + point, o.buyer, label, o.label + ' · ' + o.id),
  ])
  return c.json({ id: o.id })
})
orders.get('/receipts', async (c) => {
  const u = requireUser(c)
  return c.json(await receipts(c.get('db'), u))
})
orders.get('/receipts/:id/file', async (c) => {
  const u = requireUser(c),
    db = c.get('db'),
    r = await receiptFor(db, u, c.req.param('id'))
  insist(r.status === 'issued', 'El comprobante aún está en proceso.', 409)
  return c.get('ports').billing.file(r, await orderById(db, r.purchase))
})
orders.post('/receipts/:id/refresh', async (c) => {
  const u = requireUser(c),
    db = c.get('db'),
    r = await receiptFor(db, u, c.req.param('id'))
  if (r.status !== 'issued') {
    const task = r.kind === 'nota' ? 'credit' : 'invoice'
    const key = task + ':' + r.purchase
    await db.atomic([
      db.job(key, task, r.purchase),
      db.sql(
        "UPDATE outbox SET due=unixepoch(),queued_until=0,attempts=0,status='pending' WHERE id=? AND status='failed'",
        key
      ),
    ])
  }
  return c.json({ ok: true })
})
