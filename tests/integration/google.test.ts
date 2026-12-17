import { expect, it, vi } from 'vitest'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { Client, db, count } from '../support/api'
import type { Viewer } from '../../shared/model'

it('Google valida firma, audiencia, correo y nonce antes de abrir una sesión de comprador', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const key = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' }
  const client = new Client()
  const start = () => client.post<{ nonce: string; clientId: string }>('/auth/google/start', {})
  const { nonce, clientId } = await start()
  const email = 'google@ejemplo.test'
  const sign = (claims: Record<string, unknown> = {}) =>
    new SignJWT({
      email,
      nonce,
      email_verified: true,
      sub: '123',
      iss: 'https://accounts.google.com',
      aud: clientId,
      role: 'admin',
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey)
  const login = async (claims: Record<string, unknown>, status = 200) =>
    client.post('/auth/google', { credential: await sign(claims) }, status)
  const remote = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json({ keys: [key] }))
  try {
    await login({ aud: 'otro' }, 401)
    await login({ nonce: 'otro' }, 401)
    await login({ email_verified: false }, 401)
    await login({ iss: 'otro' }, 401)
    const token = await sign()
    await client.post(
      '/auth/google',
      { credential: token.split('.').slice(0, 2).join('.') + '.AA' },
      401
    )
    expect(await count('users WHERE email=?', email)).toBe(0)
    const replay = new Client()
    replay.cookie = client.cookie
    await login({})
    await replay.post('/auth/google', { credential: token }, 429)
    const { user } = await client.get<Viewer>('/me')
    expect(user).toMatchObject({ email, role: 'buyer', verified: 1 })
    await login({ nonce: (await start()).nonce, sub: 'otra' }, 409)
    await login({ nonce: (await start()).nonce })
    expect((await client.get<Viewer>('/me')).user?.id).toBe(user!.id)
    await db.run('UPDATE users SET enabled=0 WHERE id=?', user!.id)
    await login({ nonce: (await start()).nonce }, 403)
    expect(await count('users WHERE email=?', email)).toBe(1)
  } finally {
    remote.mockRestore()
  }
})
