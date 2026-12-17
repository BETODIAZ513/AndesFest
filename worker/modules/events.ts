import { relocatePickups } from '../domain/pickup'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AppEnv, type Ctx, body, guarded, ref, note, word, cost, requireUser } from '../context'
import { insist, publicId, id, now } from '../db'
import { activeStates, createOrder, operation } from '../domain/orders'
import { startPayment } from '../domain/payments'
import { type Activity, type FairPoint, slotTime } from '../../shared/model'
import { ownImages, photo } from '../domain/photos'
import { cancelEvent } from '../domain/cancel-event'

const attendance = `(SELECT count(*) FROM orders o WHERE o.slot=s.id AND o.state='paid') AS confirmed,
 (SELECT count(*) FROM orders o WHERE o.slot=s.id AND o.admitted_at IS NOT NULL) AS attended`
const ownerSlots = `SELECT e.*,s.id AS slot,s.starts,s.ends,s.capacity,s.price,c.name AS category_name,
 (SELECT count(*) FROM orders o WHERE o.slot=s.id AND o.state IN ${activeStates}) AS occupied,${attendance}
 FROM events e JOIN slots s ON e.id=s.event JOIN categories c ON c.id=e.category`
const input = z.object({
  name: word,
  category: ref,
  kind: z.enum(['feria', 'taller', 'exposicion']),
  description: z.string().trim().min(8).max(1400),
  place: word,
  directions: z.string().trim().max(450),
  photo,
  starts: z.number().int().positive(),
  ends: z.number().int().positive(),
  price: cost,
  capacity: z.number().int().positive().max(50000),
  status: z.enum(['draft', 'pending']),
  revision: z.number().int().optional(),
})
export const events = new Hono<AppEnv>()
events.get('/events', async (c) => {
  const rows = await c
    .get('db')
    .list<Activity>('SELECT * FROM activities WHERE ends>unixepoch() ORDER BY starts')
  return c.json(rows)
})
events.get('/events/:id', async (c) => {
  const db = c.get('db'),
    key = c.req.param('id')
  const event = await db.one<Activity>(
    'SELECT * FROM activities WHERE id=? ORDER BY starts LIMIT 1',
    key
  )
  const points = await db.list<FairPoint>('SELECT * FROM points WHERE event=? ORDER BY code', key)
  const map = c.get('ports').maps.location(event.place, event.directions)
  return c.json({ event, points, map })
})
events.get('/organizer/events', async (c) => {
  const u = requireUser(c, 'organizer')
  return c.json(
    await c.get('db').list<Activity>(ownerSlots + ' WHERE e.owner=? ORDER BY s.starts', u.id)
  )
})
async function save(c: Ctx, key?: string) {
  const u = requireUser(c, 'organizer'),
    db = c.get('db'),
    p = await body(c, input)
  insist(
    p.starts < p.ends && p.ends > now(),
    'Comprueba que la fecha final sea posterior al inicio y siga vigente.'
  )
  ownImages(u.id, [p.photo])
  const event = key ?? id()
  const block = [
    guarded(db, u),
    db.expect("EXISTS(SELECT 1 FROM categories WHERE id=? AND scope='event' AND enabled=1)", p.category),
  ]
  if (key) {
    const current = await db.one<Activity>(ownerSlots + ' WHERE e.id=? AND e.owner=?', key, u.id)
    insist(current.status !== 'cancelled', 'El evento está cancelado.', 409)
    insist(p.capacity >= current.occupied, 'El aforo es menor que las plazas ya comprometidas.', 409)
    insist(p.kind === current.kind, 'No se puede cambiar el tipo de una actividad existente.')
    block.push(
      db.expect(
        "EXISTS (SELECT 1 FROM events WHERE id=? AND revision=? AND status<>'cancelled')",
        key,
        p.revision ?? -1
      ),
      db.expect(
        `(SELECT count(*) FROM orders WHERE slot=? AND state IN ${activeStates})<=?`,
        current.slot,
        p.capacity
      ),
      db.sql(
        `UPDATE events SET name=?,category=?,description=?,place=?,directions=?,photo=?,status=?,feedback='',updated=unixepoch(),revision=revision+1 WHERE id=?`,
        p.name,
        p.category,
        p.description,
        p.place,
        p.directions,
        p.photo,
        p.status,
        key
      ),
      db.sql(
        'UPDATE slots SET starts=?,ends=?,capacity=?,price=? WHERE id=?',
        p.starts,
        p.ends,
        p.capacity,
        p.price,
        current.slot
      )
    )
    if (p.starts !== current.starts || p.ends !== current.ends || p.place !== current.place) {
      block.push(
        db.sql(
          `UPDATE outbox SET due=?,queued_until=0,attempts=0,status=CASE WHEN ?>unixepoch() THEN 'pending' ELSE 'cancelled' END
     WHERE task='reminder' AND reference IN(SELECT id FROM orders WHERE slot=? AND state='paid') AND status<>'done'`,
          p.starts - 86400,
          p.starts - 86400,
          current.slot
        ),
        db.sql(
          `INSERT OR IGNORE INTO outbox(id,task,reference,due)
     SELECT 'reminder:'||id,'reminder',id,? FROM orders WHERE slot=? AND state='paid' AND ?>unixepoch()`,
          p.starts - 86400,
          current.slot,
          p.starts - 86400
        ),
        db.sql(
          `INSERT INTO outbox(id,task,reference,data)
     SELECT ?||id,'mail',buyer,json_object('subject','Cambio de fecha o lugar','message',?)
     FROM orders WHERE state IN ${activeStates} AND (slot=? OR (kind='booth' AND booth IN(SELECT id FROM booths WHERE event=?)))`,
          id() + ':',
          p.name + ' · ' + p.place + ' · ' + slotTime(p.starts, p.ends),
          current.slot,
          key
        ),
        ...relocatePickups(
          db,
          { event: key },
          p.name + ' cambió de fecha o lugar. Contacta al taller para acordar el recojo.'
        ),
        db.sql(
          `UPDATE orders SET destination=?,updated=unixepoch() WHERE slot=? AND state IN ${activeStates}`,
          p.place + ' · ' + slotTime(p.starts, p.ends),
          current.slot
        )
      )
    }
  } else {
    block.push(
      db.sql(
        'INSERT INTO events(id,owner,category,kind,name,description,place,directions,photo,status) VALUES(?,?,?,?,?,?,?,?,?,?)',
        event,
        u.id,
        p.category,
        p.kind,
        p.name,
        p.description,
        p.place,
        p.directions,
        p.photo,
        p.status
      ),
      db.sql('INSERT INTO slots VALUES(?,?,?,?,?,?)', id(), event, p.starts, p.ends, p.capacity, p.price)
    )
  }
  await db.atomic(
    [
      ...block,
      db.log(
        u.id,
        event,
        key ? 'Cambio de actividad' : 'Nueva actividad',
        p.status === 'pending' ? 'En revisión' : 'Borrador'
      ),
    ],
    'La actividad cambió. Revisa el aforo y la categoría.'
  )
  return c.json({ id: event })
}
events.post('/organizer/events', (c) => save(c))
events.put('/organizer/events/:id', (c) => save(c, c.req.param('id')))
events.post('/organizer/events/:id/cancel', async (c) => {
  const u = requireUser(c, 'organizer'),
    { reason } = await body(c, z.object({ reason: note }))
  await cancelEvent(c.get('db'), u, c.req.param('id'), reason)
  return c.json({ ok: true })
})
events.post('/enrolments', async (c) => {
  const u = requireUser(c),
    db = c.get('db'),
    data = await body(c, z.object({ slot: ref, price: cost, revision: z.number().int() }))
  const op = await operation(c, u.id, data),
    existing = await op.recover()
  if (existing) return c.json(await startPayment(db, c.get('ports'), existing))
  const duplicate = () =>
    db.first<{ id: string }>(
      `SELECT id FROM orders WHERE buyer=? AND slot=? AND state IN ${activeStates}`,
      u.id,
      data.slot
    )
  const previous = await duplicate()
  if (previous) return c.json({ id: previous.id })
  const s = await db.one<Activity>(
    'SELECT * FROM activities WHERE slot=? AND ends>unixepoch()',
    data.slot
  )
  insist(
    s.price === data.price && s.revision === data.revision,
    'Cambió la actividad. Revisa la fecha y el precio.',
    409
  )
  insist(s.occupied < s.capacity, 'Sin cupos disponibles.', 409)
  insist(s.owner !== u.id, 'No puedes inscribirte en tu propia actividad.')
  const key = publicId('T')
  try {
    await db.atomic(
      [
        guarded(db, u),
        db.expect(
          `EXISTS(SELECT 1 FROM activities WHERE slot=? AND capacity>occupied AND ends>unixepoch() AND price=? AND revision=?)`,
          s.slot,
          s.price,
          s.revision
        ),
        ...createOrder(db, {
          ...op,
          id: key,
          buyer: u.id,
          merchant: s.owner,
          kind: 'ticket',
          label: s.name,
          issuer: s.organizer,
          amount: s.price,
          method: 'ticket',
          slot: s.slot,
          destination: s.place + ' · ' + slotTime(s.starts, s.ends),
        }),
      ],
      'Sin cupos disponibles o la actividad cambió.'
    )
  } catch (err) {
    const previous = await duplicate()
    if (previous) return c.json({ id: previous.id })
    throw err
  }
  return c.json(await startPayment(db, c.get('ports'), key), 201)
})
events.get('/gate/slots', async (c) => {
  const u = requireUser(c, 'organizer', 'gate')
  const rule =
    u.role === 'organizer' ? 'e.owner=?' : 's.id IN (SELECT slot FROM gate_staff WHERE user=?)'
  return c.json(
    await c
      .get('db')
      .list<Activity>(
        ownerSlots + " WHERE e.status<>'cancelled' AND " + rule + ' ORDER BY s.starts',
        u.id
      )
  )
})
events.post('/gate/admit', async (c) => {
  const u = requireUser(c, 'organizer', 'gate'),
    db = c.get('db')
  const data = await body(c, z.object({ slot: ref, code: z.string().trim().min(3).max(130) }))
  const rule =
    u.role === 'organizer'
      ? 'e.owner=?'
      : 'EXISTS (SELECT 1 FROM gate_staff g WHERE g.slot=s.id AND g.user=?)'
  const authorized = `EXISTS(SELECT 1 FROM slots s JOIN events e ON e.id=s.event WHERE s.id=? AND e.status<>'cancelled' AND ${rule})`
  const access = await db.one<{ ok: number }>('SELECT ' + authorized + ' AS ok', data.slot, u.id)
  insist(access.ok, 'No tienes permiso para esta sesión.', 403)
  const code = data.code.replace(/^andesfest:/i, '')
  const order = await db.first<{
    id: string
    slot: string
    state: string
    name: string
    admitted_at: number | null
    token: string | null
  }>(
    `SELECT o.id,o.slot,o.state,o.token,o.admitted_at,u.name FROM orders o JOIN users u ON o.buyer=u.id
   WHERE o.kind='ticket' AND (o.token=? OR (?=1 AND o.id=?))`,
    code,
    Number(c.get('local')),
    code.toUpperCase()
  )
  insist(order, 'Entrada no válida o cancelada.', 404)
  insist(order.slot === data.slot, 'La entrada corresponde a otra sesión.', 409)
  insist(order.state === 'paid' && order.token, 'Entrada anulada o pendiente de confirmación.', 409)
  insist(!order.admitted_at, 'Entrada ya utilizada.', 409)
  await db.atomic(
    [
      guarded(db, u),
      db.expect(authorized, data.slot, u.id),
      db.expect(
        "EXISTS (SELECT 1 FROM orders WHERE id=? AND token=? AND state='paid' AND admitted_at IS NULL)",
        order.id,
        order.token
      ),
      db.sql(
        'UPDATE orders SET admitted_at=unixepoch(),admitted_by=?,updated=unixepoch() WHERE id=?',
        u.id,
        order.id
      ),
      db.log(u.id, order.id, 'Validación de entrada', 'Ingreso registrado'),
    ],
    'Entrada ya utilizada o anulada.'
  )
  return c.json({ name: order.name, id: order.id, time: now() })
})
