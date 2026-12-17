import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { ZodError } from 'zod'
import { type AppEnv, type Env } from './context'
import { DB, AppError, insist } from './db'
import { connect } from './adapters'
import { auth, viewer } from './modules/auth'
import { catalog } from './modules/catalog'
import { checkout } from './modules/checkout'
import { orders } from './modules/orders'
import { events } from './modules/events'
import { booths } from './modules/booths'
import { admin } from './modules/admin'
import { housekeeping, processDue } from './tasks'

const api = new Hono<AppEnv>().basePath('/api/v1')
api.use(
  '*',
  bodyLimit({
    maxSize: 4 * 1024 * 1024 + 4096,
    onError: (c) => c.json({ message: 'El archivo excede el tamaño permitido.' }, 413),
  })
)
api.use('*', async (c, next) => {
  const url = new URL(c.req.url)
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  c.header('Cache-Control', 'private, no-store')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'same-origin')
  if (!['GET', 'HEAD'].includes(c.req.method)) {
    const origin = c.req.header('Origin')
    insist(
      !origin ||
        origin === url.origin ||
        (local &&
          /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin) &&
          c.req.header('Sec-Fetch-Site') === 'same-origin'),
      'Origen no permitido.',
      403
    )
    insist(c.req.header('X-Andesfest') === 'web', 'Solicitud no permitida.', 403)
  }
  const db = new DB(c.env.DB),
    ports = connect(c.env, db, local)
  c.set('db', db)
  c.set('ports', ports)
  c.set('local', local)
  if (c.req.path.includes('/media/')) {
    await next()
    return
  }
  const resource = url.pathname.slice('/api/v1'.length)
  const isPublic = c.req.method === 'GET' && /^\/(selection|products|shops|events)(\/|$)/.test(resource)
  c.set('user', isPublic ? null : await viewer(c))
  if (/^\/(products|events|shops|booths|checkout|cart|enrolments|requests|orders)(\/|$)/.test(resource))
    await housekeeping(db, ports)
  await next()
  if (c.req.method !== 'GET' || /\/(me|receipts|orders|notices)$/.test(url.pathname)) {
    c.executionCtx.waitUntil(processDue(db, ports, c.env.DISPATCHER))
  }
})
for (const router of [auth, catalog, checkout, orders, events, booths, admin]) api.route('/', router)
api.notFound((c) => c.json({ message: 'Recurso no encontrado.' }, 404))
api.onError((err, c) => {
  if (err instanceof AppError) return c.json({ message: err.message }, err.status)
  if (err instanceof ZodError) return c.json({ message: 'Revisa los datos enviados.' }, 400)
  console.error('Fallo interno', c.req.method, c.req.routePath, err.name)
  return c.json(
    { message: 'No pudimos completar la operación. Consulta tu cuenta antes de repetirla.' },
    500
  )
})

export default {
  fetch: api.fetch,
  async scheduled(_event, env) {
    const db = new DB(env.DB),
      ports = connect(env, db, env.APP_MODE === 'local')
    await housekeeping(db, ports)
    await processDue(db, ports, env.DISPATCHER)
    await db.atomic([
      db.sql('DELETE FROM sessions WHERE expires<=unixepoch()'),
      db.sql('DELETE FROM links WHERE expires<=unixepoch()'),
      db.sql('DELETE FROM throttles WHERE until_at<=unixepoch()'),
    ])
  },
} satisfies ExportedHandler<Env>
