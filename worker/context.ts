import type { Context } from 'hono'
import type { Role, User } from '../shared/model'
import { DB, insist, now } from './db'
import type { Ports } from './ports'
import { z } from 'zod'

export type Env = AndesfestBindings
export type AppEnv = {
  Bindings: Env
  Variables: { db: DB; ports: Ports; user: User | null; local: boolean }
}
export type Ctx = Context<AppEnv>
export function requireUser(c: Ctx, ...roles: Role[]) {
  const user = c.get('user')
  insist(user, 'Inicia sesión para continuar.', 401)
  insist(user.enabled && user.verified, 'Esta cuenta no está habilitada.', 403)
  insist(
    !roles.length || roles.includes(user.role),
    'Este perfil no tiene permiso para realizar la operación.',
    403
  )
  return user
}
export const userCols = 'id,name,email,phone,shop,bio,role,requested,enabled,verified,demo'
export const guarded = (db: DB, u: User) =>
  db.expect(
    'EXISTS(SELECT 1 FROM users WHERE id=? AND enabled=1 AND verified=1 AND role=?)',
    u.id,
    u.role
  )
export const word = z.string().trim().min(1).max(140)
export const ref = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
export const cost = z.number().int().min(0).max(100000000)
export const note = z.string().trim().min(3).max(700)
export const mail = z.string().trim().toLowerCase().email().max(254)
export async function body<T>(c: Ctx, schema: z.ZodType<T>): Promise<T> {
  const result = schema.safeParse(await c.req.json().catch(() => null))
  if (!result.success) {
    const issue = result.error.issues[0]
    const label = issue?.message.startsWith('«')
      ? issue.message
      : 'Revisa los campos obligatorios y sus valores.'
    insist(false, label)
  }
  return result.data
}
export async function limit(db: DB, scope: string, seconds: number, max: number) {
  const item = await db.one<{ hits: number }>(
    `INSERT INTO throttles(key,hits,until_at) VALUES(?,1,?)
 ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN until_at<=unixepoch() THEN 1 ELSE hits+1 END,
 until_at=CASE WHEN until_at<=unixepoch() THEN excluded.until_at ELSE until_at END RETURNING hits`,
    scope,
    now() + seconds
  )
  insist(item.hits <= max, 'Has hecho demasiados intentos. Espera unos minutos.', 429)
}
