// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../../src/App'
import { queryClient } from '../../src/api'
import type { Role } from '../../shared/model'

vi.hoisted(() => {
  vi.stubGlobal('BroadcastChannel', undefined)
})
configure({ asyncUtilTimeout: 4000 })
const item = {
  id: 'wayra',
  name: 'Bolso Wayra',
  category: 'fibras',
  price: 9800,
  stock: 3,
  photo: '/piezas/wayra.jpg',
  extra: '["/piezas/manta.jpg"]',
  details: 'Fibra vegetal',
  description: 'Hecho en Ayacucho',
  shop: 'Taller Killa',
  seller: 'killa',
  status: 'published',
  revision: 2,
  category_name: 'Fibras',
}
const activity = {
  id: 'ceramica',
  slot: 'quinua-17',
  name: 'Taller de cerámica de Quinua',
  place: 'Plaza Mayor de Ayacucho',
  category: 'oficio',
  kind: 'taller',
  capacity: 20,
  occupied: 15,
  price: 0,
  photo: '/piezas/quinua.jpg',
  starts: 1807977600,
  ends: 1807981200,
  confirmed: 12,
  attended: 9,
  status: 'published',
}
const sale = {
  id: 'AF-1042',
  buyer: 'camila',
  merchant: 'killa',
  issuer: item.shop,
  label: item.name,
  kind: 'goods',
  amount: item.price,
  state: 'paid',
  method: 'pickup',
  delivery: 'ready',
  fee: 0,
  destination: 'Puesto A12',
  cancellation: 'none',
  created: 1807977600,
  updated: 1807981200,
  items: [{ ...item, qty: 1, product: item.id }],
  documents: [],
}
type Mutation = { method: string; path: string; data: Record<string, unknown>; key: string | null }
type Respond = (change: Mutation) => unknown
const unexpected: string[] = []
beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  // jsdom carece de la presentación modal nativa en algunas versiones.
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
  }
})
afterEach(() => {
  cleanup()
  queryClient.clear()
  vi.unstubAllGlobals()
  expect(unexpected.splice(0)).toEqual([])
})

// El DOM, las rutas, el cliente HTTP y las invalidaciones son reales. Solo la respuesta de red es local.
function open(
  path: string,
  role: Role | null,
  responses: Record<string, unknown> = {},
  mutate?: Respond
) {
  const changes: Mutation[] = []
  const user = role
    ? {
        id: role === 'artisan' ? 'killa' : 'camila',
        name: 'Camila Quispe',
        email: 'camila@ejemplo.test',
        shop: role === 'artisan' ? item.shop : '',
        phone: '900000001',
        bio: '',
        role,
        verified: 1,
        enabled: 1,
        demo: 1,
      }
    : null
  const data: Record<string, unknown> = {
    '/me': { user, local: true, count: 1, unread: 0 },
    '/selection': {
      categories: [{ id: 'fibras', scope: 'product', name: 'Fibras' }],
      shops: [],
      points: [],
    },
    '/orders': [],
    '/cart': [],
    '/addresses': [],
    '/sales': [],
    '/products': [item],
    '/events': [activity],
    ...responses,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const method = init.method || 'GET'
      const headers = new Headers(init.headers)
      const route = url.replace(/^\/api\/v1/, '')
      if (
        !url.startsWith('/api/v1/') ||
        headers.get('X-Andesfest') !== 'web' ||
        init.credentials !== 'same-origin'
      ) {
        unexpected.push(method + ' ' + url)
        throw new Error('Solicitud fuera del contrato')
      }
      if (method !== 'GET') {
        const change = {
          method,
          path: route,
          data: JSON.parse(String(init.body || '{}')),
          key: headers.get('Idempotency-Key'),
        }
        changes.push(change)
        const result = mutate?.(change)
        return result instanceof Response ? result : Response.json(result ?? { ok: true })
      }
      const query = route.split('?')[0]
      const source = route in data ? data[route] : data[query]
      if (source === undefined) {
        unexpected.push(method + ' ' + route)
        return Response.json({ message: 'Falta una respuesta de prueba' }, { status: 404 })
      }
      return Response.json(
        typeof source === 'function' ? source(new URL(url, window.location.origin)) : source
      )
    })
  )
  window.history.replaceState({}, '', path)
  render(<App />)
  return { actions: userEvent.setup({ delay: null }), changes }
}
const button = (name: string | RegExp) => screen.findByRole('button', { name })
it('RF-04 · Un comprador ve la denegación de la vista de administración sin pedir datos restringidos', async () => {
  const { changes } = open('/administracion/usuarios', 'buyer')
  expect(await screen.findByText('Este perfil no tiene permiso')).toBeTruthy()
  expect(changes).toEqual([])
  expect(screen.queryByText('Guardar permisos')).toBeNull()
})
it('RF-02 · Sin sesión se conserva el destino solicitado y se informa el error de inicio de sesión', async () => {
  const { actions, changes } = open('/pedidos', null, {}, () =>
    Response.json({ message: 'Datos incorrectos' }, { status: 401 })
  )
  const address = await screen.findByLabelText('Correo electrónico')
  expect(new URLSearchParams(window.location.search).get('seguir')).toBe('/pedidos')
  await actions.type(address, 'ana@ejemplo.test')
  await actions.type(screen.getByPlaceholderText('Tu contraseña'), 'claveDePrueba23')
  await actions.click(await button('Iniciar sesión'))
  expect(await screen.findByText('Datos incorrectos')).toBeTruthy()
  expect(changes).toMatchObject([
    { method: 'POST', path: '/auth/login', data: { email: 'ana@ejemplo.test' } },
  ])
})
it('RF-01 · Al elegir artesano se pide un taller y las contraseñas distintas impiden el envío', async () => {
  const { actions, changes } = open('/crear-cuenta', null)
  await actions.type(await screen.findByLabelText('Nombre completo'), 'Ana Flores')
  await actions.selectOptions(screen.getByRole('combobox'), 'artisan')
  await actions.type(screen.getByLabelText('Nombre del taller'), 'Taller Ana')
  await actions.type(screen.getByLabelText('Correo electrónico'), 'ana@ejemplo.test')
  const passwords = screen.getAllByPlaceholderText('Mínimo 10 caracteres')
  await actions.type(passwords[0], 'ClaveDePrueba123')
  await actions.type(passwords[1], 'ClaveDePrueba124')
  await actions.click(await button('Crear mi cuenta'))
  expect(await screen.findByText('Las contraseñas no coinciden.')).toBeTruthy()
  expect(changes).toHaveLength(0)
  await actions.clear(passwords[1])
  await actions.type(passwords[1], 'ClaveDePrueba123')
  await actions.click(await button('Crear mi cuenta'))
  expect(await screen.findByText(/Revisa tu correo y abre/)).toBeTruthy()
  expect(changes).toMatchObject([
    { path: '/auth/register', data: { role: 'artisan', shop: 'Taller Ana' } },
  ])
})
it('RF-03 · El editor conserva el correo verificado y envía los datos de contacto al perfil', async () => {
  const { actions, changes } = open('/cuenta/editar', 'buyer')
  expect(((await screen.findByLabelText('Correo verificado')) as HTMLInputElement).readOnly).toBe(true)
  const phone = screen.getByLabelText('Teléfono')
  await actions.clear(phone)
  await actions.type(phone, '900123456')
  await actions.click(await button('Guardar cambios'))
  expect(await screen.findByRole('heading', { name: 'Camila Quispe' })).toBeTruthy()
  expect(changes).toMatchObject([{ method: 'PUT', path: '/me', data: { phone: '900123456' } }])
  expect(changes[0].data).not.toHaveProperty('email')
})
it('RF-08 · La ficha limita las unidades al stock y envía cantidad y precio antes de abrir la bolsa', async () => {
  const { actions, changes } = open('/piezas/wayra', 'buyer', { '/products/wayra': item })
  await actions.click(await button('Ver foto 2'))
  expect(screen.getByAltText('Bolso Wayra').getAttribute('src')).toBe('/piezas/manta.jpg')
  const up = await button('Aumentar cantidad')
  await actions.click(up)
  await actions.click(up)
  expect((up as HTMLButtonElement).disabled).toBe(true)
  await actions.click(await button('Agregar a la bolsa'))
  expect(await screen.findByText('Tu bolsa está vacía')).toBeTruthy()
  expect(changes).toMatchObject([
    { method: 'PUT', path: '/cart/wayra', data: { qty: 3, add: true, price: 9800 } },
  ])
  expect(window.location.search).toBe('?seller=killa')
})
it('RF-11 · Un fallo temporal de compra conserva la clave al reintentar y la cambia si se modifica la factura', async () => {
  const { actions, changes } = open(
    '/envio?seller=killa',
    'buyer',
    {
      '/cart': [{ ...item, available: 1, qty: 1, previous: 9800 }],
      '/addresses': [
        {
          id: 'casa',
          label: 'Casa',
          line: 'Calle 123',
          recipient: 'Ana',
          district: 'Ayacucho',
          fee: 1500,
        },
      ],
    },
    () => Response.json({ message: 'Vuelve a intentar' }, { status: 503 })
  )
  const pay = await button('Iniciar pago')
  await actions.click(pay)
  await screen.findByText('Vuelve a intentar')
  await actions.click(pay)
  await waitFor(() => expect(changes).toHaveLength(2))
  expect(changes[0].key).toMatch(/^[a-f0-9-]{36}$/)
  expect(changes[1].key).toBe(changes[0].key)
  await actions.selectOptions(screen.getByRole('combobox'), 'factura')
  expect((pay as HTMLButtonElement).disabled).toBe(true)
  await actions.type(screen.getByPlaceholderText('11 dígitos'), '20123456789')
  await actions.click(pay)
  await waitFor(() => expect(changes).toHaveLength(3))
  expect(changes[2].key).not.toBe(changes[0].key)
  expect(changes[2].data).toMatchObject({
    bill: 'factura',
    fiscal: '20123456789',
    fee: 1500,
    destination: 'casa',
    method: 'delivery',
  })
})
it('RF-14 · Enviar una cancelación guarda el motivo y vuelve a los detalles del pedido correcto', async () => {
  const { actions, changes } = open('/pedidos/AF-1042/cancelar', 'buyer', { '/orders/AF-1042': sale })
  await actions.type(await screen.findByLabelText('Motivo'), '  No podré ir a la feria  ')
  await actions.click(await button('Enviar solicitud'))
  await waitFor(() => expect(window.location.pathname).toBe('/pedidos/AF-1042'))
  expect(changes).toMatchObject([
    { method: 'POST', path: '/orders/AF-1042/cancel', data: { reason: 'No podré ir a la feria' } },
  ])
})
it('RF-24 · El control de ingreso procesa el código manual y distingue una lectura repetida', async () => {
  let used = false
  const { actions, changes } = open('/ingreso', 'gate', { '/gate/slots': [activity] }, () => {
    if (used) return Response.json({ message: 'Entrada ya utilizada.' }, { status: 409 })
    used = true
    return { id: 'AF-T018', name: 'Camila Quispe', time: 1807977600 }
  })
  const input = await screen.findByLabelText('Código de entrada')
  const admit = await button('Validar y registrar ingreso')
  await actions.type(input, 'AF-T018')
  await actions.click(admit)
  await screen.findByText('Ingreso registrado')
  expect((input as HTMLInputElement).value).toBe('')
  await actions.type(input, 'AF-T018')
  await actions.click(admit)
  await screen.findByText('Entrada ya utilizada.')
  expect(screen.queryByText('Ingreso registrado')).toBeNull()
  expect(changes[0]).toMatchObject({
    path: '/gate/admit',
    data: { slot: activity.slot, code: 'AF-T018' },
  })
})

it('RF-05 · El editor del artesano convierte soles a céntimos y envía la revisión original', async () => {
  const { actions, changes } = open('/artesano/productos/wayra', 'artisan', {
    '/seller/products': [item],
  })
  const field = await screen.findByLabelText('Precio en soles')
  fireEvent.change(field, { target: { value: '99.90' } })
  await actions.click(await button('Enviar a revisión'))
  await screen.findByRole('heading', { name: 'Mis productos' })
  expect(changes).toMatchObject([
    {
      method: 'PUT',
      path: '/seller/products/wayra',
      data: { price: 9990, status: 'pending', revision: 2, stock: 3 },
    },
  ])
})

it('RF-26 · El organizador recibe la advertencia de reserva de pago antes de aprobar un puesto', async () => {
  const { actions, changes } = open('/organizador/puestos', 'organizer', {
    '/organizer/events': [{ ...activity, kind: 'feria', id: 'feria' }],
    '/booths': {
      booths: [],
      requests: [
        {
          id: 'r1',
          event: 'feria',
          code: 'A13',
          price: 12000,
          shop: 'Taller Urpi',
          status: 'pending',
          reason: 'Deseo exponer',
        },
      ],
    },
  })
  await actions.click(await button('Aprobar y reservar'))
  const panel = await screen.findByRole('dialog')
  expect(within(panel).getByText(/exclusiva durante diez minutos/)).toBeTruthy()
  expect(changes).toHaveLength(0)
  await actions.click(within(panel).getByRole('button', { name: 'Confirmar aprobación' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(changes).toMatchObject([{ path: '/requests/r1/resolve', data: { action: 'approve' } }])
})
it('RF-30 · Administración envía la suspensión con su motivo y la versión de la publicación', async () => {
  const { actions, changes } = open('/administracion/publicaciones', 'admin', {
    '/admin/listings': { categories: [], events: [], products: [{ ...item, status: 'pending' }] },
  })
  await actions.click(await button('Revisar'))
  const panel = within(await screen.findByRole('dialog'))
  await actions.selectOptions(panel.getByRole('combobox'), 'suspended')
  await actions.type(panel.getByLabelText('Motivo si se suspende'), 'Falta una medida')
  await actions.click(panel.getByRole('button', { name: 'Confirmar revisión' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(changes).toMatchObject([
    {
      path: '/admin/review',
      data: {
        id: 'wayra',
        scope: 'product',
        status: 'suspended',
        revision: 2,
        reason: 'Falta una medida',
      },
    },
  ])
})
it('RF-31 · El periodo de los reportes empieza y acaba a medianoche de Lima', async () => {
  const periods: string[][] = []
  open('/reportes', 'artisan', {
    '/reports': (url: URL) => {
      periods.push([url.searchParams.get('from')!, url.searchParams.get('to')!])
      return {
        orders: 1,
        fees: 1500,
        gross: 11300,
        requests: 0,
        events: [],
        items: [{ name: item.name, units: 1, total: 9800 }],
      }
    },
  })
  const metrics = (await screen.findByText('Total cobrado', { selector: 'small' })).closest('article')!
  expect(within(metrics).getByText('S/ 113.00')).toBeTruthy()
  expect(
    within(screen.getByText('Envíos', { selector: 'small' }).closest('article')!).getByText('S/ 15.00')
  ).toBeTruthy()
  expect(screen.queryByText('Puestos ocupados')).toBeNull()
  fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: '2028-02' } })
  await waitFor(() => expect(periods).toHaveLength(2))
  expect(periods[1].map((t) => new Date(Number(t) * 1000).toISOString())).toEqual([
    '2028-02-01T05:00:00.000Z',
    '2028-03-01T05:00:00.000Z',
  ])
})
