import { createRemoteJWKSet, jwtVerify, errors } from 'jose'
import { getCookie, setCookie } from 'hono/cookie'
import { z } from 'zod'
import { body, limit, mail, userCols, type Ctx } from '../context'
import { digest, id, insist } from '../db'
import type { User } from '../../shared/model'

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const challenge = (c: Ctx) => 'andesfest_google_' + c.env.APP_MODE

export function googleStart(c: Ctx) {
  const clientId = c.env.GOOGLE_CLIENT_ID
  if (!clientId) return c.json({ clientId: null })
  const nonce = id()
  setCookie(c, challenge(c), nonce, {
    path: '/api/v1/auth/google',
    httpOnly: true,
    sameSite: 'Strict',
    secure: c.req.url.startsWith('https:'),
    maxAge: 600,
  })
  return c.json({ clientId, nonce })
}

export async function googleAccount(c: Ctx) {
  const audience = c.env.GOOGLE_CLIENT_ID
  insist(audience, 'Google no está configurado.', 503)
  const { credential } = await body(c, z.object({ credential: z.string().min(50).max(8192) }))
  const nonce = getCookie(c, challenge(c))
  insist(nonce, 'El acceso venció. Vuelve a intentarlo.', 401)
  const invalid = 'Google no pudo confirmar tu identidad. Vuelve a intentarlo.'
  const { payload } = await jwtVerify(credential, keys, {
    issuer: ['accounts.google.com', 'https://accounts.google.com'],
    audience,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'iat', 'sub'],
    maxTokenAge: '10m',
    clockTolerance: 5,
  }).catch((error) => {
    if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout))
      insist(false, invalid, 401)
    insist(false, 'No pudimos conectar con Google. Intenta más tarde.', 503)
  })
  const email = mail.safeParse(payload.email)
  insist(
    payload.sub && email.success && payload.email_verified === true && payload.nonce === nonce,
    invalid,
    401
  )
  const db = c.get('db')
  await limit(db, 'google:' + (await digest(nonce)), 900, 1)
  // Identidad estable por proveedor y sub. Nunca se enlazan cuentas solo por correo.
  const key = 'google_' + (await digest(payload.sub))
  const name = typeof payload.name === 'string' ? payload.name.trim().slice(0, 100) : ''
  await db.run(
    'INSERT INTO users(id,email,name,verified) VALUES(?,?,?,1) ON CONFLICT DO NOTHING',
    key,
    email.data,
    name || email.data.split('@')[0]
  )
  const user = await db.first<User>(`SELECT ${userCols} FROM users WHERE id=? AND demo=0`, key)
  insist(user, 'Este correo ya tiene una cuenta. Inicia sesión con tu contraseña.', 409)
  insist(user.enabled && user.verified, 'Esta cuenta no está habilitada.', 403)
  insist(user.email === email.data, 'Cambió el correo de Google. Contacta con soporte.', 409)
  return user
}
