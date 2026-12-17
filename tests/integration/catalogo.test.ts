import { expect, it } from 'vitest'
import { Client, db, login } from '../support/api'
import type { Product } from '../../shared/model'

it('RF-06 · Combina texto, taller, categoría y límites de precio en céntimos', async () => {
  const visitor = new Client()
  const filters = '/products?q=Wayra&seller=killa&category=fibras&min=9000&max='
  const rows = await visitor.get<Product[]>(filters + '10000')
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ id: 'wayra', shop: 'Taller Killa', price: 9800 })
  expect(await visitor.get(filters + '9500')).toEqual([])
  expect(await visitor.get('/products?min=-1', 400)).toHaveProperty('message')
})

it('RF-05 · Desactivar la pieza invalida su ficha y conserva los pedidos históricos', async () => {
  const seller = await login('killa')
  const buyer = await login('camila')
  await buyer.get('/products/wayra')
  await seller.post('/seller/products/wayra/deactivate')
  await buyer.get('/products/wayra', 404)
  await buyer.json('PUT', '/cart/wayra', { qty: 1, add: false, price: 9800 }, 409)
  expect(await db.first("SELECT state FROM orders WHERE id='AF-1042'")).toEqual({ state: 'paid' })
  expect(await buyer.get('/orders/AF-1042')).toMatchObject({ label: 'Bolso Wayra' })
})

it('RF-07 · La tienda pública muestra la autoría sin datos privados ni borradores', async () => {
  const visitor = new Client()
  const page = await visitor.get<{ shop: Record<string, unknown>; products: Product[] }>('/shops/killa')
  expect(page.shop).toMatchObject({ id: 'killa', shop: 'Taller Killa', name: 'Elena Huamán' })
  for (const field of ['email', 'phone', 'password_hash']) expect(page.shop).not.toHaveProperty(field)
  expect(page.products.every((p) => p.seller === 'killa' && p.status === 'published')).toBe(true)
  expect(page.products.map((p) => p.id)).toContain('wayra')
  expect(page.products.map((p) => p.id)).not.toContain('camino')
  await visitor.get('/products/camino', 404)
})

it('RF-05 · R2 guarda y sirve una imagen válida y el servidor rechaza un archivo con tipo fingido', async () => {
  const seller = await login('killa')
  const png = Uint8Array.from(
    atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),
    (c) => c.charCodeAt(0)
  )
  const form = new FormData()
  form.set('file', new File(['texto'], 'foto.png', { type: 'image/png' }))
  await seller.post('/media', form, 400)
  form.set('file', new File([png], 'foto.png', { type: 'image/png' }))
  const { url } = await seller.post<{ url: string }>('/media', form, 201)
  expect(url).toMatch(/^\/api\/v1\/media\/killa\//)
  const response = await new Client().send('GET', url.slice('/api/v1'.length))
  expect(response.headers.get('Content-Type')).toBe('image/png')
  expect(response.headers.get('Cache-Control')).toContain('immutable')
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(png)
})

it('RF-05 y RF-30 · Valida precio y existencias, exige revisión actual y respeta la moderación', async () => {
  const seller = await login('killa'),
    admin = await login('admin'),
    visitor = new Client()
  const data = {
    name: 'Sombrero',
    category: 'fibras',
    price: 5500,
    stock: 2,
    photo: '/piezas/wayra.jpg',
    extra: [],
    description: 'Hecho a mano en Ayacucho',
    details: 'Fibra vegetal',
    status: 'pending',
  }
  for (const patch of [{ price: 0 }, { stock: -1 }])
    await seller.post('/seller/products', { ...data, ...patch }, 400)
  const { id } = await seller.post('/seller/products', data)
  await visitor.get('/products/' + id, 404)
  const edit = { ...data, price: 5600, revision: 1 }
  await seller.json('PUT', '/seller/products/' + id, edit)
  await seller.json('PUT', '/seller/products/' + id, edit, 409)
  const review = { id, scope: 'product', revision: 2, status: 'published', reason: '' }
  await admin.post('/admin/review', review)
  expect(await visitor.get('/products/' + id)).toMatchObject({ status: 'published', price: 5600 })
  const reason = 'Revisar descripción'
  await admin.post('/admin/review', { ...review, revision: 3, status: 'suspended', reason })
  await visitor.get('/products/' + id, 404)
  expect(await seller.get('/seller/products')).toContainEqual(
    expect.objectContaining({ id, feedback: reason, status: 'suspended' })
  )
})

it('RF-30 · Deshabilitar una categoría refresca la selección y oculta las fichas ya almacenadas en caché', async () => {
  const admin = await login('admin'),
    visitor = new Client()
  const categories = async () =>
    (await visitor.get<{ categories: { id: string }[] }>('/selection')).categories.map((c) => c.id)
  expect(await categories()).toContain('fibras')
  await visitor.get('/products/wayra')
  const saved = await caches.default.match('https://andesfest.local/catalog/wayra-1')
  expect(saved?.headers.get('Cache-Control')).toContain('max-age=180')
  await admin.post('/admin/categories', {
    id: 'fibras',
    name: 'Fibras trenzadas',
    scope: 'product',
    enabled: false,
  })
  expect(await categories()).not.toContain('fibras')
  await visitor.get('/products/wayra', 404)
})

it('RF-10 · Incluso con la ficha en caché se lee el stock vigente de D1', async () => {
  const visitor = new Client()
  expect(await visitor.get('/products/wayra')).toMatchObject({ stock: 3 })
  await db.run("UPDATE products SET stock=0 WHERE id='wayra'")
  expect(await visitor.get('/products/wayra')).toMatchObject({ stock: 0 })
})

it('RF-06 · Pagina sin duplicar piezas, conserva el filtro y limita la consulta pública', async () => {
  const client = new Client()
  await db.run(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<26)
    INSERT INTO products(id,seller,category,name,description,photo,price,stock,status)
    SELECT 'pag'||n,'killa','fibras','Muestra paginada','Test','/piezas/wayra.jpg',1000,1,'published' FROM seq`)
  const path = '/products?q=paginada&page='
  const a = await client.get<{ items: Product[]; hasNext: boolean }>(path + '1')
  const b = await client.get<{ items: Product[]; hasNext: boolean }>(path + '2')
  expect(a.items).toHaveLength(24)
  expect(a.hasNext).toBe(true)
  expect(b.items).toHaveLength(2)
  expect(b.hasNext).toBe(false)
  expect(new Set([...a.items, ...b.items].map((p) => p.id)).size).toBe(26)
  expect(await client.get('/products')).toHaveLength(24)
  await client.get(path + '0', 400)
})
