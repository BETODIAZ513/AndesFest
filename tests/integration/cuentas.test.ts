import { expect, it } from 'vitest'
import { Client, count, db, login } from '../support/api'
import { digest } from '../../worker/db'
import type { Viewer } from '../../shared/model'

const user = {
  name: 'Ana Flores',
  email: 'ana@ejemplo.test',
  password: 'SoloPruebas-231',
  role: 'artisan',
  shop: 'Retablos de Ana',
}

it('RF-01 · Registra una sola cuenta, verifica el enlace una sola vez y deja pendiente el rol de artesano', async () => {
  const client = new Client()
  const { token } = await client.post<{ token: string }>('/auth/register', user, 201)
  const account = await db.one<{ password_hash: string; verified: number }>(
    'SELECT password_hash,verified FROM users WHERE email=?',
    user.email
  )
  expect(account.verified).toBe(0)
  expect(account.password_hash).not.toBe(user.password)
  expect(account.password_hash).toMatch(/^\$2[aby]\$12\$/)
  await client.post('/auth/login', user, 403)
  await client.post('/auth/register', { ...user, email: ' ANA@EJEMPLO.TEST ' }, 409)
  expect(await count('users WHERE email=?', user.email)).toBe(1)
  await client.post('/auth/consume', { token })
  await client.post('/auth/consume', { token }, 400)
  await client.post('/auth/login', user)
  const { user: profile } = await client.get<Viewer>('/me')
  expect(profile).toMatchObject({ role: 'buyer', requested: 'artisan', verified: 1 })
  expect(profile).not.toHaveProperty('password_hash')
  await client.get('/seller/products', 403)
  const admin = await login('admin')
  await admin.json('PUT', '/admin/users/' + profile!.id, {
    role: 'artisan',
    enabled: true,
    reason: 'Taller verificado',
    slots: [],
  })
  expect(await client.get('/seller/products')).toEqual([])
})

it('RF-02 · Restablecer la contraseña invalida el enlace, la contraseña antigua y la sesión anterior', async () => {
  const first = new Client(),
    second = new Client()
  const registration = await first.post<{ token: string }>(
    '/auth/register',
    { ...user, role: 'buyer' },
    201
  )
  await first.post('/auth/consume', registration)
  await first.post('/auth/login', user)
  await first.get('/orders')
  const link = await second.post<{ token: string }>('/auth/link', {
    email: user.email,
    purpose: 'reset',
  })
  const change = { token: link.token, password: 'ClaveNueva-456' }
  await second.post('/auth/consume', change)
  await second.post('/auth/consume', change, 400)
  await first.get('/orders', 401)
  await second.post('/auth/login', user, 401)
  await second.post('/auth/login', { email: user.email, password: change.password })
  await second.get('/orders')
  const oldCookie = second.cookie
  await second.post('/auth/logout')
  second.cookie = oldCookie
  await second.get('/orders', 401)
})
it('RF-01 · El registro público excluye administradores, talleres sin nombre y contraseñas cortas', async () => {
  const client = new Client()
  for (const change of [{ role: 'admin' }, { role: 'gate' }, { shop: '' }, { password: 'corta' }]) {
    await client.post('/auth/register', { ...user, ...change }, 400)
  }
  expect(await count('users WHERE email=?', user.email)).toBe(0)
})
it('RF-04 · Una suspensión revoca sesiones y retira la tienda del catálogo con registro de auditoría', async () => {
  const admin = await login('admin'),
    seller = await login('killa'),
    buyer = await login('camila')
  await seller.get('/seller/products')
  const edit = { role: 'artisan', enabled: false, reason: 'Suspensión temporal', slots: [] }
  await buyer.json('PUT', '/admin/users/killa', edit, 403)
  await admin.json('PUT', '/admin/users/admin', edit, 403)
  await admin.json('PUT', '/admin/users/killa', edit)
  await seller.get('/seller/products', 401)
  await buyer.get('/shops/killa', 404)
  await seller.post('/auth/demo', { account: 'killa' }, 403)
  expect(await count("sessions WHERE user='killa'")).toBe(0)
  expect(await admin.get('/admin/log?q=killa')).toContainEqual(
    expect.objectContaining({
      action: 'Cambio de permisos',
      actor: 'admin',
      reference: 'killa',
      result: expect.stringContaining(edit.reason),
    })
  )
})
it('RNF-04 · Cookies protegidas, sesión almacenada por hash y respuestas privadas sin caché pública', async () => {
  const client = new Client()
  const response = await client.send(
    'POST',
    '/auth/demo',
    { account: 'camila' },
    { host: 'https://localhost' }
  )
  expect(response.status).toBe(200)
  const cookie = response.headers.get('Set-Cookie')
  for (const flag of ['HttpOnly', 'SameSite=Lax', 'Secure']) expect(cookie).toContain(flag)
  const sid = client.cookie.split('=')[1]
  expect(await db.one("SELECT hash FROM sessions WHERE user='camila'")).toEqual({
    hash: await digest(sid),
  })
  const me = await client.send('GET', '/me')
  expect(me.headers.get('Cache-Control')).toBe('private, no-store')
  expect(me.headers.get('X-Content-Type-Options')).toBe('nosniff')
})
it('RNF-04 · El Worker de desarrollo bloquea host público, origen externo y solicitudes sin cabecera de la aplicación', async () => {
  const client = new Client()
  for (const options of [
    { host: 'https://sitio.test' },
    { origin: 'https://ajeno.test' },
    { headers: { 'X-Andesfest': '' } },
  ]) {
    const result = await client.send('POST', '/auth/demo', { account: 'admin' }, options)
    expect(result.status).toBe(403)
  }
  expect(await count('sessions')).toBe(0)
  await client.get('/admin/users', 401)
})
it('RF-03 · Guarda los datos de perfil y restringe la edición y eliminación de direcciones al dueño', async () => {
  const buyer = await login('camila'),
    other = await login('visitante')
  const data = { name: 'Camila Quispe', phone: '900000999', shop: '', bio: 'Coleccionista' }
  await buyer.json('PUT', '/me', data)
  const { id } = await buyer.post(
    '/addresses',
    {
      recipient: data.name,
      label: 'Taller',
      line: 'Calle 25',
      district: 'Vinchos',
      phone: data.phone,
      note: '',
    },
    201
  )
  await other.json('DELETE', '/addresses/' + id)
  const reopened = await login('camila')
  expect((await reopened.get<Viewer>('/me')).user).toMatchObject(data)
  expect(await reopened.get('/addresses')).toContainEqual(expect.objectContaining({ id, fee: null }))
  await reopened.json('DELETE', '/addresses/' + id)
  expect(await count('addresses WHERE id=?', id)).toBe(0)
})
it('RNF-04 · El límite de enlaces de recuperación se aplica por correo y se libera al vencer la ventana', async () => {
  const client = new Client()
  const request = { email: 'pendiente@ejemplo.test', purpose: 'reset' }
  for (let i = 0; i < 6; i++) await client.post('/auth/link', request)
  await client.post('/auth/link', { ...request, email: request.email.toUpperCase() }, 429)
  await client.post('/auth/link', { ...request, email: 'otro@ejemplo.test' })
  await db.run('UPDATE throttles SET until_at=unixepoch()-1')
  await client.post('/auth/link', request)
})
