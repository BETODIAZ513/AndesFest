import { Hono } from 'hono'
import { z } from 'zod'
import { body, guarded, note, ref, requireUser, userCols, word, type AppEnv } from '../context'
import { id, insist } from '../db'
import type { Category, User, Activity, Product, Log } from '../../shared/model'
import { roleNames, statusNames } from '../../shared/model'

export const admin = new Hono<AppEnv>()
admin.use('/admin/*', async (c, next) => {
  requireUser(c, 'admin')
  await next()
})
admin.get('/admin/users', async (c) => {
  const db = c.get('db')
  const [users, slots, assignments] = await Promise.all([
    db.list<User>(`SELECT ${userCols} FROM users ORDER BY requested IS NULL,name`),
    db.list<Activity>(
      "SELECT s.id AS slot,s.starts,e.name FROM slots s JOIN events e ON e.id=s.event WHERE e.status<>'cancelled'"
    ),
    db.list<{ slot: string; user: string }>('SELECT * FROM gate_staff'),
  ])
  return c.json({ users, slots, assignments })
})
admin.put('/admin/users/:id', async (c) => {
  const db = c.get('db'),
    u = requireUser(c, 'admin'),
    key = c.req.param('id')
  insist(key !== u.id, 'No puedes cambiar tus propios permisos.', 403)
  const v = await body(
    c,
    z.object({
      role: z.enum(['buyer', 'artisan', 'organizer', 'gate', 'admin']),
      enabled: z.boolean(),
      reason: note,
      slots: z.array(ref).max(35),
    })
  )
  const target = await db.one<User>(`SELECT ${userCols} FROM users WHERE id=?`, key)
  insist(target.verified || v.role === 'buyer', 'El correo aún no ha sido verificado.')
  insist(
    v.role !== 'artisan' || target.shop,
    'El perfil necesita un nombre de taller antes de habilitarlo.'
  )
  const summary = roleNames[v.role] + (v.enabled ? ' · Habilitado' : ' · Suspendido')
  await db.atomic([
    guarded(db, u),
    db.sql(
      'UPDATE users SET role=?,enabled=?,requested=NULL WHERE id=?',
      v.role,
      Number(v.enabled),
      key
    ),
    db.sql('DELETE FROM gate_staff WHERE user=?', key),
    ...(v.role === 'gate'
      ? [...new Set(v.slots)].map((slot) =>
          db.sql('INSERT INTO gate_staff(slot,user) VALUES(?,?)', slot, key)
        )
      : []),
    ...(!v.enabled ? [db.sql('DELETE FROM sessions WHERE user=?', key)] : []),
    db.log(u.id, key, 'Cambio de permisos', summary + ' · ' + v.reason),
    db.notify(id(), key, 'Se actualizó tu acceso', summary + ' · ' + v.reason),
  ])
  return c.json({ ok: true })
})
admin.get('/admin/listings', async (c) => {
  const db = c.get('db')
  const [categories, products, events] = await Promise.all([
    db.list<Category>('SELECT * FROM categories ORDER BY scope,name'),
    db.list<Product>(
      `SELECT p.*,u.shop,c.name AS category_name FROM products p JOIN users u ON u.id=p.seller JOIN categories c ON c.id=p.category WHERE p.status<>'draft' ORDER BY p.status='pending' DESC,p.updated DESC`
    ),
    db.list<Activity>(`SELECT e.*,u.name AS organizer,s.id AS slot,s.price,s.starts,s.ends,s.capacity,
   (SELECT count(*) FROM orders o WHERE o.slot=s.id AND o.state IN ('paid','pending','review','refunding')) AS occupied FROM events e
   JOIN slots s ON s.event=e.id JOIN users u ON u.id=e.owner WHERE e.status<>'draft' ORDER BY s.starts`),
  ])
  return c.json({ categories, products, events })
})
admin.post('/admin/categories', async (c) => {
  const db = c.get('db'),
    u = requireUser(c, 'admin')
  const v = await body(
    c,
    z.object({
      id: ref.optional(),
      scope: z.enum(['product', 'event']),
      name: word,
      enabled: z.boolean(),
    })
  )
  const key = v.id ?? id()
  await db.atomic(
    [
      guarded(db, u),
      v.id
        ? db.sql(
            'UPDATE categories SET name=?,enabled=? WHERE id=? AND scope=?',
            v.name,
            Number(v.enabled),
            key,
            v.scope
          )
        : db.sql('INSERT INTO categories VALUES(?,?,?,?)', key, v.scope, v.name, Number(v.enabled)),
      db.log(u.id, key, 'Categoría', v.name + ' · ' + (v.enabled ? 'Activa' : 'Inactiva')),
    ],
    'Ya existe una categoría con ese nombre.'
  )
  await c.get('ports').cache.remove('public-categories')
  return c.json({ id: key })
})
admin.post('/admin/review', async (c) => {
  const db = c.get('db'),
    admin = requireUser(c, 'admin')
  const v = await body(
    c,
    z.object({
      id: ref,
      scope: z.enum(['product', 'event']),
      status: z.enum(['published', 'suspended']),
      reason: z.string().trim().max(600),
      revision: z.number().int(),
    })
  )
  insist(v.status === 'published' || v.reason.length > 2, 'Indica qué debe corregir el responsable.')
  const table = v.scope === 'product' ? 'products' : 'events',
    owner = table === 'products' ? 'seller' : 'owner'
  const p = await db.one<{ name: string; author: string }>(
    `SELECT name,${owner} AS author FROM ${table} WHERE id=?`,
    v.id
  )
  await db.atomic([
    guarded(db, admin),
    db.expect(
      `EXISTS(SELECT 1 FROM ${table} WHERE id=? AND revision=? AND status IN ('pending','suspended','published'))`,
      v.id,
      v.revision
    ),
    db.sql(
      `UPDATE ${table} SET status=?,feedback=?,updated=unixepoch(),revision=revision+1 WHERE id=?`,
      v.status,
      v.reason,
      v.id
    ),
    db.log(admin.id, v.id, 'Moderación de publicación', statusNames[v.status]),
    db.notify(
      id(),
      p.author,
      p.name + ' · ' + statusNames[v.status],
      v.reason || 'Tu publicación está aprobada.'
    ),
  ])
  return c.json({ ok: true })
})
admin.get('/admin/log', async (c) => {
  const db = c.get('db'),
    { q = '', action = '', day = '' } = c.req.query()
  const pattern = q.trim().slice(0, 100)
  return c.json(
    await db.list<Log>(
      `SELECT * FROM (SELECT a.*,u.name FROM audit a LEFT JOIN users u ON a.actor=u.id
  WHERE (instr(lower(a.reference),lower(?)) OR instr(lower(coalesce(u.name,a.actor)),lower(?)))
  AND instr(lower(a.action),lower(?)) AND (?='' OR date(a.created,'unixepoch','-5 hours')=?)
  ORDER BY a.created DESC,a.seq DESC LIMIT 300) ORDER BY created,seq`,
      pattern,
      pattern,
      action,
      day,
      day
    )
  )
})
admin.get('/reports', async (c) => {
  const u = requireUser(c, 'admin', 'artisan', 'organizer'),
    db = c.get('db')
  const { from, to } = z
    .object({ from: z.coerce.number().int().nonnegative(), to: z.coerce.number().int().positive() })
    .parse(c.req.query())
  insist(to > from, 'El final del periodo debe ser posterior a su inicio.')
  const all = Number(u.role === 'admin'),
    owner = u.id
  const filter =
    "o.created>=? AND o.created<? AND (?=1 OR o.merchant=?) AND o.state IN ('paid','refunding')"
  const [totals, items, events, booths] = await Promise.all([
    db.one<Record<string, number>>(
      `SELECT count(*) AS orders,coalesce(sum(o.amount),0) AS gross,coalesce(sum(o.fee),0) AS fees,
    count(*) FILTER(WHERE o.cancellation='requested') AS requests FROM orders o WHERE ${filter}`,
      from,
      to,
      all,
      owner
    ),
    db.list(
      `SELECT i.name,sum(i.qty) AS units,sum(i.qty*i.price) AS total FROM items i JOIN orders o ON i.purchase=o.id
    WHERE ${filter} GROUP BY i.product,i.name ORDER BY total DESC`,
      from,
      to,
      all,
      owner
    ),
    db.list<{ confirmed: number; attended: number }>(
      `SELECT e.name,s.starts,s.capacity,
   (SELECT count(*) FROM orders WHERE slot=s.id AND state='paid') AS confirmed,
   (SELECT count(*) FROM orders WHERE slot=s.id AND admitted_at IS NOT NULL) AS attended
   FROM slots s JOIN events e ON s.event=e.id WHERE s.starts>=? AND s.starts<? AND (?=1 OR e.owner=?) AND e.status<>'cancelled' ORDER BY s.starts`,
      from,
      to,
      all,
      owner
    ),
    db.one<Record<string, number>>(
      `SELECT count(*) AS booths,count(r.id) AS occupied FROM booths b JOIN events e ON b.event=e.id
   LEFT JOIN requests r ON r.booth=b.id AND r.status='assigned' WHERE b.enabled=1 AND e.status<>'cancelled' AND (?=1 OR e.owner=?)
   AND EXISTS(SELECT 1 FROM slots WHERE event=e.id AND starts>=? AND starts<?)`,
      all,
      owner,
      from,
      to
    ),
  ])
  return c.json({
    ...totals,
    items,
    events,
    ...booths,
    participants: events.reduce((n, s) => n + s.confirmed, 0),
    attendance: events.reduce((n, s) => n + s.attended, 0),
  })
})
