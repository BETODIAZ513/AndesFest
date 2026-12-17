import { relocatePickups } from '../domain/pickup'
import { Hono } from 'hono'
import { z } from 'zod'
import { body, guarded, note, cost, word, ref, requireUser, type AppEnv } from '../context'
import { DB, insist, id, publicId, digest } from '../db'
import { orderById } from '../repositories/orders'
import { createOrder, refund } from '../domain/orders'
import { startPayment } from '../domain/payments'
import type { Booth, BoothRequest } from '../../shared/model'

const boothsSQL = `SELECT b.*,u.shop,r.status AS state,r.id AS request_id,e.name AS fair,e.owner
 FROM booths b JOIN events e ON b.event=e.id LEFT JOIN requests r ON b.id=r.booth AND r.status IN ('held','assigned')
 LEFT JOIN users u ON r.artisan=u.id`
const requestsSQL = `SELECT r.*,b.code,b.location,b.price,b.event,e.name AS fair,e.owner,u.shop,o.id AS purchase,o.expires
 FROM requests r JOIN booths b ON b.id=r.booth JOIN users u ON u.id=r.artisan JOIN events e ON e.id=b.event LEFT JOIN orders o ON o.request=r.id`
const available = `b.enabled=1 AND e.kind='feria' AND EXISTS(SELECT 1 FROM activities a WHERE a.id=e.id AND a.ends>unixepoch())
 AND NOT EXISTS(SELECT 1 FROM requests r WHERE r.booth=b.id AND r.status IN ('held','assigned'))
 AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.booth=b.id AND o.kind='booth' AND o.state='refunding')`
const free = (db: DB, booth: string) =>
  db.expect(
    `EXISTS(SELECT 1 FROM booths b JOIN events e ON b.event=e.id WHERE b.id=? AND ${available})`,
    booth
  )
export const booths = new Hono<AppEnv>()

booths.get('/booths', async (c) => {
  const u = requireUser(c, 'organizer', 'artisan'),
    db = c.get('db')
  const organizer = u.role === 'organizer'
  const [booths, requests] = await Promise.all([
    db.list<Booth>(
      boothsSQL +
        ' WHERE ' +
        (organizer ? "e.owner=? AND e.status<>'cancelled'" : available) +
        ' ORDER BY e.name,b.code',
      ...(organizer ? [u.id] : [])
    ),
    db.list<BoothRequest>(
      requestsSQL + ' WHERE ' + (organizer ? 'e.owner' : 'r.artisan') + '=? ORDER BY r.rowid DESC',
      u.id
    ),
  ])
  return c.json({ booths, requests })
})
booths.post('/booths', async (c) => {
  const u = requireUser(c, 'organizer'),
    db = c.get('db')
  const v = await body(
    c,
    z.object({
      id: ref.optional(),
      event: ref,
      code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9-]{1,12}$/),
      location: word,
      price: cost,
      pickup: z.boolean(),
      enabled: z.boolean(),
    })
  )
  const key = v.id ?? id()
  await db.atomic(
    [
      guarded(db, u),
      db.expect(
        "EXISTS(SELECT 1 FROM events WHERE id=? AND kind='feria' AND owner=? AND status<>'cancelled')",
        v.event,
        u.id
      ),
      ...(v.id
        ? [
            db.expect(
              `EXISTS(SELECT 1 FROM booths WHERE id=? AND event=?) AND NOT EXISTS(SELECT 1 FROM requests WHERE booth=? AND status IN ('pending','held','assigned'))`,
              key,
              v.event,
              key
            ),
            db.sql(
              'UPDATE booths SET code=?,location=?,price=?,pickup=?,enabled=? WHERE id=?',
              v.code,
              v.location,
              v.price,
              Number(v.pickup),
              Number(v.enabled),
              key
            ),
          ]
        : [
            db.sql(
              'INSERT INTO booths(id,event,code,location,price,pickup,enabled) VALUES(?,?,?,?,?,?,?)',
              key,
              v.event,
              v.code,
              v.location,
              v.price,
              Number(v.pickup),
              Number(v.enabled)
            ),
          ]),
      db.log(u.id, key, v.id ? 'Edición de puesto' : 'Creación de puesto', v.code),
    ],
    'El código ya existe, el puesto está comprometido o la feria no admite cambios.'
  )
  return c.json({ id: key })
})
booths.post('/requests', async (c) => {
  const u = requireUser(c, 'artisan'),
    db = c.get('db'),
    key = id()
  const v = await body(c, z.object({ booth: ref, reason: note, price: cost }))
  await db.atomic(
    [
      guarded(db, u),
      free(db, v.booth),
      db.expect('EXISTS(SELECT 1 FROM booths WHERE id=? AND price=?)', v.booth, v.price),
      db.sql(
        'INSERT INTO requests(id,booth,artisan,reason) VALUES(?,?,?,?)',
        key,
        v.booth,
        u.id,
        v.reason
      ),
      db.log(u.id, key, 'Solicitud de puesto', 'Por revisar'),
    ],
    'El puesto cambió o ya tienes una solicitud para ese espacio.'
  )
  return c.json({ id: key })
})
booths.post('/requests/:id/resolve', async (c) => {
  const u = requireUser(c, 'organizer'),
    db = c.get('db'),
    ports = c.get('ports')
  const v = await body(
    c,
    z.object({ action: z.enum(['approve', 'reject', 'remove']), reason: z.string().trim().max(450) })
  )
  const r = await db.one<BoothRequest>(
    requestsSQL + ' WHERE r.id=? AND e.owner=?',
    c.req.param('id'),
    u.id
  )
  const block = [guarded(db, u)]
  if (v.action === 'remove') {
    insist(v.reason.length >= 3, 'Indica el motivo del retiro.')
    insist(r.status === 'assigned', 'El puesto no está asignado.', 409)
    block.push(
      db.expect("EXISTS(SELECT 1 FROM requests WHERE id=? AND status='assigned')", r.id),
      db.sql("UPDATE requests SET status='removed',note=? WHERE id=?", v.reason, r.id)
    )
    if (r.purchase) block.push(...refund(db, await orderById(db, r.purchase), u.id, v.reason))
    block.push(
      ...(!r.purchase ? relocatePickups(db, { booth: r.booth, merchant: r.artisan }, v.reason) : []),
      db.notify('withdraw:' + r.id, r.artisan, 'Puesto retirado', r.code + ' · ' + v.reason),
      db.log(u.id, r.id, 'Retiro de expositor', r.code)
    )
  } else {
    if (r.purchase && v.action === 'approve') return c.json({ id: r.purchase })
    block.push(db.expect("EXISTS(SELECT 1 FROM requests WHERE id=? AND status='pending')", r.id))
    if (v.action === 'reject') {
      insist(v.reason.length >= 3, 'Indica el motivo del rechazo.')
      block.push(
        db.sql("UPDATE requests SET status='rejected',note=? WHERE id=?", v.reason, r.id),
        db.notify('rejected:' + r.id, r.artisan, 'Solicitud rechazada', r.code + ' · ' + v.reason),
        db.log(u.id, r.id, 'Solicitud rechazada', r.code)
      )
    } else {
      const key = publicId('P')
      block.push(
        free(db, r.booth),
        db.expect('EXISTS(SELECT 1 FROM storefronts WHERE id=?)', r.artisan),
        db.sql('UPDATE requests SET status=? WHERE id=?', r.price ? 'held' : 'assigned', r.id),
        ...createOrder(db, {
          id: key,
          buyer: r.artisan,
          merchant: u.id,
          issuer: u.name,
          kind: 'booth',
          method: 'booth',
          label: 'Puesto ' + r.code + ' · ' + r.fair,
          amount: r.price,
          request: r.id,
          booth: r.booth,
          destination: r.location,
          operation: 'stand-' + r.id,
          fingerprint: await digest(r.id),
        }),
        db.log(u.id, r.id, r.price ? 'Reserva de puesto' : 'Asignación de puesto', r.code)
      )
      if (r.price)
        block.push(
          db.notify(
            'hold:' + r.id,
            r.artisan,
            'Confirma tu puesto',
            r.code + ' · Tienes 10 minutos para confirmar el pago en Mis pedidos.'
          )
        )
      await db.atomic(block, 'El puesto ya se asignó o cambió su disponibilidad.')
      return c.json(await startPayment(db, ports, key))
    }
  }
  await db.atomic(block)
  return c.json({ ok: true })
})
