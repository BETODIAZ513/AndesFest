import { Hono } from 'hono'
import { googleAccount, googleStart } from './google'
import { getCookie, deleteCookie, setCookie } from 'hono/cookie'
import { hash, compare } from 'bcryptjs'
import { z } from 'zod'
import {
  body,
  guarded,
  limit,
  mail,
  requireUser,
  userCols,
  word,
  type AppEnv,
  type Ctx,
} from '../context'
import { digest, id, insist, now } from '../db'
import { demoProfiles, type Address, type User, type Notice } from '../../shared/model'

const pass = z
  .string()
  .min(10, '«Contraseña» debe tener al menos 10 caracteres.')
  .refine((s) => new TextEncoder().encode(s).length <= 72, '«Contraseña» es demasiado larga.')
// Las cookies de un mismo host se comparten entre puertos.
const cookie = (c: Ctx) => (c.env.APP_MODE === 'development' ? 'andesfest_dev_sid' : 'andesfest_sid')
const address = z.object({
  label: word,
  recipient: word,
  line: z.string().trim().min(3).max(220),
  district: word,
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{7,18}$/),
  note: z.string().trim().max(180),
})
const member = z.object({
  name: word,
  phone: z.string().trim().max(25),
  bio: z.string().trim().max(700),
  shop: z.string().trim().max(90),
})
export async function viewer(c: Ctx) {
  const sid = getCookie(c, cookie(c))
  if (!sid) return null
  return c
    .get('db')
    .first<User>(
      `SELECT ${userCols} FROM users WHERE id=(SELECT user FROM sessions WHERE hash=? AND expires>unixepoch()) AND enabled=1 AND verified=1`,
      await digest(sid)
    )
}
async function open(c: Ctx, user: User) {
  const sid = id() + id(),
    db = c.get('db'),
    old = getCookie(c, cookie(c))
  const block = [
    guarded(db, user),
    db.sql('INSERT INTO sessions VALUES(?,?,?)', await digest(sid), user.id, now() + 86400),
  ]
  if (old) block.push(db.sql('DELETE FROM sessions WHERE hash=?', await digest(old)))
  await db.atomic(block)
  setCookie(c, cookie(c), sid, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: c.req.url.startsWith('https:'),
    maxAge: 86400,
  })
  return c.json({ ok: true })
}
async function issue(c: Ctx, u: User, purpose: 'verify' | 'reset') {
  const token = id() + id(),
    db = c.get('db')
  await db.run(
    `INSERT INTO links(hash,user,purpose,expires) VALUES(?,?,?,?) ON CONFLICT(user,purpose) DO UPDATE SET hash=excluded.hash,expires=excluded.expires`,
    await digest(token),
    u.id,
    purpose,
    now() + 1800
  )
  return c.get('ports').mail.link(u.email, purpose, token)
}
export const auth = new Hono<AppEnv>()
auth.post('/auth/google/start', googleStart)
auth.post('/auth/google', async (c) => open(c, await googleAccount(c)))
auth.get('/me', async (c) => {
  const user = c.get('user')
  const values = user
    ? await c.get('db').one(
        `SELECT COALESCE((SELECT sum(qty) FROM cart WHERE user=?),0) AS count,
  (SELECT count(*) FROM notices WHERE user=? AND seen=0) AS unread`,
        user.id,
        user.id
      )
    : { count: 0, unread: 0 }
  return c.json({
    user,
    local: c.get('local'),
    cloud: c.env.APP_MODE !== 'local',
    ...(values as object),
  })
})
auth.post('/auth/demo', async (c) => {
  insist(c.get('local') && c.env.APP_MODE !== 'preview', 'Acceso no disponible.', 403)
  const { account } = await body(c, z.object({ account: z.enum(demoProfiles) }))
  const u = await c.get('db').one<User>(`SELECT ${userCols} FROM users WHERE id=? AND demo=1`, account)
  insist(u.enabled, 'Este perfil está suspendido.', 403)
  return open(c, u)
})
auth.post('/auth/register', async (c) => {
  insist(c.env.APP_MODE !== 'preview', 'Usa Google para acceder.', 403)
  const data = await body(
    c,
    z.object({
      name: word,
      email: mail,
      password: pass,
      role: z.enum(['buyer', 'artisan', 'organizer']),
      shop: z.string().trim().max(90),
    })
  )
  insist(data.role !== 'artisan' || data.shop, 'Indica el nombre de tu taller.')
  const db = c.get('db'),
    key = id()
  await limit(db, 'register', 300, 20)
  const result = await db.run(
    `INSERT INTO users(id,email,name,password_hash,shop,requested) VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING`,
    key,
    data.email,
    data.name,
    await hash(data.password, 12),
    data.shop,
    data.role === 'buyer' ? null : data.role
  )
  insist(result.meta.changes, 'El correo ya está registrado. Inicia sesión o solicita otro enlace.', 409)
  const user = await db.one<User>(`SELECT ${userCols} FROM users WHERE id=?`, key)
  return c.json(await issue(c, user, 'verify'), 201)
})
auth.post('/auth/link', async (c) => {
  insist(c.env.APP_MODE !== 'preview', 'Usa Google para acceder.', 403)
  const { email, purpose } = await body(
    c,
    z.object({ email: mail, purpose: z.enum(['verify', 'reset']) })
  )
  const db = c.get('db')
  await limit(db, 'link:' + (await digest(email)), 300, 6)
  const user = await db.first<User>(
    `SELECT ${userCols} FROM users WHERE email=? AND enabled=1 AND demo=0 AND password_hash IS NOT NULL AND verified=?`,
    email,
    purpose === 'verify' ? 0 : 1
  )
  return c.json(user ? await issue(c, user, purpose) : {})
})
auth.post('/auth/consume', async (c) => {
  insist(c.env.APP_MODE !== 'preview', 'Usa Google para acceder.', 403)
  const { token, password } = await body(
    c,
    z.object({ token: z.string().min(64).max(90), password: pass.optional() })
  )
  const purpose = password ? 'reset' : 'verify',
    db = c.get('db'),
    fingerprint = await digest(token)
  const check = 'SELECT user FROM links WHERE hash=? AND purpose=? AND expires>unixepoch()'
  const link = await db.first<{ user: string }>(check, fingerprint, purpose)
  insist(link, 'El enlace ya se usó o ha vencido. Solicita otro.')
  await db.atomic(
    [
      db.expect('EXISTS(' + check + ')', fingerprint, purpose),
      password
        ? db.sql('UPDATE users SET password_hash=? WHERE id=?', await hash(password, 12), link.user)
        : db.sql('UPDATE users SET verified=1 WHERE id=?', link.user),
      db.sql('DELETE FROM links WHERE user=?', link.user),
      db.sql('DELETE FROM sessions WHERE user=?', link.user),
      db.log(
        link.user,
        link.user,
        password ? 'Recuperación de acceso' : 'Verificación de correo',
        'Completada'
      ),
    ],
    'El enlace ya no está disponible.'
  )
  return c.json({ ok: true })
})
auth.post('/auth/login', async (c) => {
  insist(c.env.APP_MODE !== 'preview', 'Usa Google para acceder.', 403)
  const { email, password } = await body(c, z.object({ email: mail, password: pass }))
  const db = c.get('db')
  await limit(db, 'login:' + (await digest(email)), 300, 10)
  const u = await db.first<User & { password_hash: string }>(
    `SELECT ${userCols},password_hash FROM users WHERE email=?`,
    email
  )
  insist(
    u?.password_hash && (await compare(password, u.password_hash)),
    'El correo o la contraseña son incorrectos.',
    401
  )
  insist(u.verified, 'Primero verifica tu correo.', 403)
  insist(u.enabled, 'Esta cuenta está suspendida.', 403)
  return open(c, u)
})
auth.post('/auth/logout', async (c) => {
  const sid = getCookie(c, cookie(c))
  if (sid) await c.get('db').run('DELETE FROM sessions WHERE hash=?', await digest(sid))
  deleteCookie(c, cookie(c), { path: '/' })
  return c.json({ ok: true })
})
auth.put('/me', async (c) => {
  const u = requireUser(c),
    v = await body(c, member)
  insist(!['artisan'].includes(u.role) || v.shop, 'El nombre del taller es obligatorio.')
  await c
    .get('db')
    .run('UPDATE users SET name=?,phone=?,shop=?,bio=? WHERE id=?', v.name, v.phone, v.shop, v.bio, u.id)
  return c.json({ ok: true })
})
auth.get('/addresses', async (c) => {
  const u = requireUser(c)
  const addresses = await c
    .get('db')
    .list<Address>('SELECT * FROM addresses WHERE user=? ORDER BY rowid', u.id)
  return c.json(
    await Promise.all(
      addresses.map(async (a) => {
        try {
          return { ...a, fee: await c.get('ports').shipping.quote(a) }
        } catch {
          return { ...a, fee: null, quoteUnavailable: true }
        }
      })
    )
  )
})
auth.post('/addresses', async (c) => {
  const u = requireUser(c),
    a = await body(c, address),
    key = id()
  await c
    .get('db')
    .run(
      'INSERT INTO addresses VALUES(?,?,?,?,?,?,?,?)',
      key,
      u.id,
      a.label,
      a.recipient,
      a.line,
      a.district,
      a.phone,
      a.note
    )
  return c.json({ id: key }, 201)
})
auth.put('/addresses/:id', async (c) => {
  const u = requireUser(c),
    a = await body(c, address)
  const result = await c
    .get('db')
    .run(
      'UPDATE addresses SET label=?,recipient=?,line=?,district=?,phone=?,note=? WHERE id=? AND user=?',
      a.label,
      a.recipient,
      a.line,
      a.district,
      a.phone,
      a.note,
      c.req.param('id'),
      u.id
    )
  insist(result.meta.changes, 'No se encontró la dirección.', 404)
  return c.json({ ok: true })
})
auth.delete('/addresses/:id', async (c) => {
  const u = requireUser(c)
  await c.get('db').run('DELETE FROM addresses WHERE id=? AND user=?', c.req.param('id'), u.id)
  return c.json({ ok: true })
})
auth.get('/notices', async (c) =>
  c.json(
    await c
      .get('db')
      .list<Notice>(
        'SELECT * FROM notices WHERE user=? ORDER BY created DESC LIMIT 100',
        requireUser(c).id
      )
  )
)
auth.post('/notices/seen', async (c) => {
  await c.get('db').run('UPDATE notices SET seen=1 WHERE user=? AND seen=0', requireUser(c).id)
  return c.json({ ok: true })
})
