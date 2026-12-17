import { afterEach, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '../../src/api'
import { Agenda } from '../../src/pages/Agenda'
import { Basket, Payment } from '../../src/pages/Checkout'

// Se renderizan los componentes del proyecto con el router y el almacén de React Query.
// Los datos de la sesión se preparan en memoria, sin abrir un navegador ni llamar al servidor.
afterEach(() => queryClient.clear())
function view(path: string) {
  queryClient.setQueryData(['/me'], { user: { id: 'camila', role: 'buyer' }, count: 1, unread: 0 })
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/eventos" element={<Agenda />} />
          <Route path="/bolsa" element={<Basket />} />
          <Route path="/envio" element={<Basket shipping />} />
          <Route path="/pago/:id" element={<Payment />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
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
  starts: Date.parse('2027-04-17T11:00:00-05:00') / 1000,
  ends: Date.parse('2027-04-17T12:00:00-05:00') / 1000,
}
it('RF-21 · La agenda combina categoría, lugar, gratuidad y fecha y descuenta las reservas del aforo', () => {
  queryClient.setQueryData(['/selection'], {
    categories: [{ scope: 'event', name: 'Talleres', id: 'oficio' }],
  })
  queryClient.setQueryData(
    ['/events'],
    [
      activity,
      { ...activity, id: 'otro', slot: 'otro', price: 3000, name: 'Taller de retablo de pago' },
      { ...activity, id: 'lejos', slot: 'lejos', place: 'Quinua', name: 'Taller fuera de la ciudad' },
    ]
  )
  const route = '/eventos?q=Taller&tipo=taller&cat=oficio&lugar=ayacucho&precio=gratis&dia='
  const html = view(route + '2027-04-17')
  expect(html).toContain(activity.name)
  expect(html).toContain('5 cupos')
  expect(html).not.toContain('Taller de retablo de pago')
  expect(html).not.toContain('Taller fuera de la ciudad')
  expect(view(route + '2027-04-18')).toContain('No hay actividades con estos filtros')
})

function seedCart(fee: number | null = 1500, previous = 9800) {
  const item = {
    id: 'wayra',
    name: 'Bolso Wayra',
    price: 9800,
    qty: 1,
    stock: 3,
    photo: '/piezas/wayra.jpg',
    available: 1,
    previous,
    shop: 'Taller Killa',
    seller: 'killa',
  }
  queryClient.setQueryData(
    ['/cart', 'camila', 'buyer'],
    [
      item,
      {
        ...item,
        id: 'vasija',
        name: 'Vasija',
        seller: 'urpi',
        shop: 'Taller Urpi',
        qty: 2,
        price: 7000,
        previous: 7000,
      },
    ]
  )
  queryClient.setQueryData(['/selection'], {
    points: [
      {
        id: 'A12',
        code: 'A12',
        pickup: 1,
        artisan: 'killa',
        event: 'feria',
        place: activity.place,
        starts: activity.starts,
        ends: activity.ends,
        location: 'Pasillo A',
      },
    ],
  })
  queryClient.setQueryData(
    ['/addresses', 'camila', 'buyer'],
    [
      {
        id: 'casa',
        label: 'Casa',
        line: 'Calle 123',
        district: 'Ayacucho',
        recipient: 'Camila',
        phone: '900000000',
        fee,
      },
    ]
  )
}
it('RF-09 y RF-17 · La bolsa muestra los talleres por separado y recalcula el total al cambiar a envío', () => {
  seedCart()
  const pickup = view('/bolsa?seller=killa')
  expect(pickup).toContain('Taller Killa')
  expect(pickup).toContain('Taller Urpi')
  expect(pickup).toContain('Puesto A12')
  expect(pickup).toContain('<strong>Total</strong><strong>S/ 98.00</strong>')
  const delivery = view('/envio?seller=killa')
  expect(delivery).toContain('<strong>Total</strong><strong>S/ 113.00</strong>')
  expect(delivery).not.toMatch(/<button[^>]*disabled[^>]*>Iniciar pago/)
})
it('RF-18 · Si el distrito carece de cobertura, el pago queda deshabilitado y se ofrece recojo', () => {
  seedCart(null)
  const html = view('/envio?seller=killa')
  expect(html).toContain('Sin cobertura para este destino')
  expect(html).toContain('Recojo en feria')
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Iniciar pago/)
})
it('RF-08 · Al cambiar el precio de la pieza se exige aceptar el nuevo antes de pagar', () => {
  seedCart(1500, 9000)
  const html = view('/bolsa?seller=killa')
  expect(html).toContain('Aceptar precio actual')
  expect(html).toContain('S/ 90.00')
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Iniciar pago/)
})
it('RF-12 · La vista de un cobro en revisión pide evitar un pago repetido', () => {
  queryClient.setQueryData(['/orders/AF-1', 'camila', 'buyer'], {
    id: 'AF-1',
    state: 'review',
    buyer: 'camila',
    label: 'Bolso Wayra',
    issuer: 'Taller Killa',
    destination: 'Plaza Mayor',
    amount: 9800,
    kind: 'goods',
  })
  const html = view('/pago/AF-1')
  expect(html).toContain('No vuelvas a pagar')
  expect(html).toContain('S/ 98.00')
})
