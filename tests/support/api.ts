import { env } from 'cloudflare:workers'
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test'
import { expect } from 'vitest'
import worker from '../../worker'
import { DB } from '../../worker/db'
import type { demoProfiles, Purchase } from '../../shared/model'

export const db = new DB(env.DB)
type Profile = (typeof demoProfiles)[number]
type Options = { key?: string; headers?: Record<string, string>; origin?: string; host?: string }

// Una sesión por cliente. Se llama al mismo manejador HTTP que ejecuta el Worker.
export class Client {
  cookie = ''
  async send(method: string, path: string, data?: unknown, options: Options = {}) {
    const headers = new Headers({ 'X-Andesfest': 'web', ...options.headers })
    if (this.cookie) headers.set('Cookie', this.cookie)
    if (options.key) headers.set('Idempotency-Key', options.key)
    if (options.origin) headers.set('Origin', options.origin)
    const body = data instanceof FormData ? data : JSON.stringify(data)
    if (typeof body === 'string') headers.set('Content-Type', 'application/json')
    const ctx = createExecutionContext()
    const req = new Request((options.host ?? 'http://localhost') + '/api/v1' + path, {
      method,
      headers,
      body,
    })
    const response = await worker.fetch(req, env, ctx)
    await waitOnExecutionContext(ctx)
    const cookie = response.headers.get('Set-Cookie')
    if (cookie) this.cookie = cookie.split(';')[0]
    return response
  }
  async json<T = unknown>(method: string, path: string, data?: unknown, status = 200, key?: string) {
    const response = await this.send(method, path, data, { key })
    const result = await response.json<T>()
    expect(response.status, method + ' ' + path + ' · ' + JSON.stringify(result)).toBe(status)
    return result
  }
  get<T = unknown>(path: string, status = 200) {
    return this.json<T>('GET', path, undefined, status)
  }
  post<T = { id: string }>(path: string, data?: unknown, status = 200, key?: string) {
    return this.json<T>('POST', path, data, status, key)
  }
}

export async function login(account: Profile) {
  const client = new Client()
  await client.post('/auth/demo', { account })
  expect(client.cookie).toMatch(/^andesfest_sid=.+/)
  return client
}

export const wayra = { id: 'wayra', qty: 1, price: 9800 }
export const pickup = {
  seller: 'killa',
  method: 'pickup',
  destination: 'A12',
  fee: 0,
  bill: 'boleta',
  fiscal: '',
  lines: [wayra],
}
export const delivery = { ...pickup, method: 'delivery', destination: 'casa', fee: 1500 }
export const workshop = { slot: 'retablo-24', revision: 1, price: 4500 }
export const free = { slot: 'quinua-17', revision: 1, price: 0 }

export function checkout(client: Client, data = pickup, key: string = crypto.randomUUID()) {
  return client.post('/checkout', data, 201, key)
}
export function enrol(client: Client, data = workshop, key: string = crypto.randomUUID()) {
  return client.post('/enrolments', data, 201, key)
}
export const count = async (query: string, ...params: (string | number)[]) =>
  (await db.one<{ n: number }>('SELECT count(*) AS n FROM ' + query, ...params)).n

export function pay(client: Client, id: string, outcome = 'approved', status = 200) {
  return client.post<Purchase>('/orders/' + id + '/payment', { outcome }, status)
}
export const stock = async (id = 'wayra') =>
  (await db.one<{ stock: number }>('SELECT stock FROM products WHERE id=?', id)).stock

export async function addWayra(client: Client) {
  await client.json('PUT', '/cart/wayra', { qty: 1, price: 9800, add: false })
}
