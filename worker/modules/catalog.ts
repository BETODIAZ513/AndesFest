import { Hono } from 'hono'
import { z } from 'zod'
import { body, cost, guarded, ref, requireUser, word, type AppEnv, type Ctx } from '../context'
import { id, insist } from '../db'
import { cartRows, search, selection } from '../repositories/catalog'
import { type Product, type Shop, pictures } from '../../shared/model'

import { ownImages, photo } from '../domain/photos'
const listing = z.object({
  name: word,
  description: z.string().trim().min(8).max(1400),
  details: z.string().trim().max(1100),
  category: ref,
  price: cost.positive(),
  stock: z.number().int().min(0).max(99999),
  photo,
  extra: z.array(photo).max(4),
  status: z.enum(['draft', 'pending']),
  revision: z.number().int().optional(),
})
import { assistance } from './assistance'
export const catalog = new Hono<AppEnv>()
catalog.route('/', assistance)
catalog.get('/selection', async (c) => c.json(await selection(c.get('db'), c.get('ports').cache)))
catalog.get('/products', async (c) => {
  const { q, seller, category, min, max } = c.req.query()
  const page = z.coerce.number().int().min(1).max(100000).optional().parse(c.req.query('page'))
  const rows = await search(
    c.get('db'),
    {
      q,
      seller,
      category,
      min: min ? cost.parse(Number(min)) : undefined,
      max: max ? cost.parse(Number(max)) : undefined,
    },
    page
  )
  return c.json(page ? { items: rows.slice(0, 24), hasNext: rows.length > 24 } : rows)
})
catalog.get('/products/:id', async (c) => {
  const key = ref.parse(c.req.param('id')),
    db = c.get('db'),
    cache = c.get('ports').cache
  // Siempre se valida la visibilidad y el stock, incluso si la ficha está en caché.
  const live = await db.one<Pick<Product, 'stock' | 'price' | 'revision' | 'shop' | 'category_name'>>(
    'SELECT stock,price,revision,shop,category_name FROM catalog WHERE id=?',
    key
  )
  const cacheKey = key + '-' + live.revision
  const copy = await cache.read(cacheKey)
  if (copy) return c.json({ ...(await copy.json<Product>()), ...live })
  const product = await db.one<Product>('SELECT * FROM catalog WHERE id=?', key)
  c.executionCtx.waitUntil(cache.save(key + '-' + product.revision, Response.json(product), 180))
  return c.json(product)
})
catalog.get('/shops/:id', async (c) => {
  const db = c.get('db'),
    shop = await db.one<Shop>('SELECT * FROM storefronts WHERE id=?', c.req.param('id'))
  return c.json({
    shop,
    products: await db.list<Product>('SELECT * FROM catalog WHERE seller=? ORDER BY name', shop.id),
  })
})
catalog.get('/media/piezas/:name', async (c) => {
  const path = '/piezas/' + c.req.param('name')
  insist(pictures.includes(path), 'Imagen no disponible.', 404)
  return c.get('ports').media.photo(path.slice(1))
})
catalog.get('/media/:owner/:id', async (c) =>
  c.get('ports').media.photo(ref.parse(c.req.param('owner')) + '/' + ref.parse(c.req.param('id')))
)
catalog.post('/media', async (c) => {
  const u = requireUser(c, 'artisan', 'organizer')
  const file = (await c.req.parseBody()).file
  insist(
    file instanceof File && file.size > 0 && file.size <= 4 * 1024 * 1024,
    'Sube una foto de 4 MB como máximo.'
  )
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const head = String.fromCharCode(...bytes)
  insist(
    (file.type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
      (file.type === 'image/png' && bytes[0] === 137 && head.slice(1, 4) === 'PNG') ||
      (file.type === 'image/webp' && head.startsWith('RIFF') && head.slice(8) === 'WEBP'),
    'Usa fotos JPEG, PNG o WebP.'
  )
  const key = u.id + '/' + id()
  await c.get('ports').media.put(key, file)
  return c.json({ url: '/api/v1/media/' + key }, 201)
})
catalog.get('/seller/products', async (c) => {
  const u = requireUser(c, 'artisan')
  return c.json(
    await c.get('db').list<Product>(
      `SELECT p.*,c.name AS category_name FROM products p JOIN categories c ON c.id=p.category
 WHERE p.seller=? ORDER BY p.updated DESC,p.rowid`,
      u.id
    )
  )
})
async function save(c: Ctx, key?: string) {
  const u = requireUser(c, 'artisan'),
    db = c.get('db'),
    p = await body(c, listing)
  ownImages(u.id, [p.photo, ...p.extra])
  const product = key ?? id()
  await db.atomic(
    [
      guarded(db, u),
      db.expect(
        "EXISTS (SELECT 1 FROM categories WHERE id=? AND scope='product' AND enabled=1)",
        p.category
      ),
      ...(key
        ? [
            db.expect(
              'EXISTS (SELECT 1 FROM products WHERE id=? AND seller=? AND revision=?)',
              key,
              u.id,
              p.revision ?? -1
            ),
          ]
        : []),
      key
        ? db.sql(
            `UPDATE products SET name=?,description=?,details=?,category=?,price=?,stock=?,photo=?,extra=?,status=?,feedback='',updated=unixepoch(),revision=revision+1
    WHERE id=? AND seller=?`,
            p.name,
            p.description,
            p.details,
            p.category,
            p.price,
            p.stock,
            p.photo,
            JSON.stringify(p.extra),
            p.status,
            key,
            u.id
          )
        : db.sql(
            `INSERT INTO products(id,seller,name,description,details,category,price,stock,photo,extra,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
            product,
            u.id,
            p.name,
            p.description,
            p.details,
            p.category,
            p.price,
            p.stock,
            p.photo,
            JSON.stringify(p.extra),
            p.status
          ),
      db.log(
        u.id,
        product,
        key ? 'Edición de producto' : 'Nuevo producto',
        p.status === 'draft' ? 'Borrador' : 'En revisión'
      ),
    ],
    'El stock o la ficha cambiaron. Vuelve a abrir el editor antes de guardar.'
  )
  return c.json({ id: product })
}
catalog.post('/seller/products', (c) => save(c))
catalog.put('/seller/products/:id', (c) => save(c, c.req.param('id')))
catalog.post('/seller/products/:id/deactivate', async (c) => {
  const u = requireUser(c, 'artisan'),
    db = c.get('db'),
    key = c.req.param('id')
  await db.atomic([
    guarded(db, u),
    db.expect('EXISTS(SELECT 1 FROM products WHERE id=? AND seller=?)', key, u.id),
    db.sql(
      "UPDATE products SET status='inactive',revision=revision+1,updated=unixepoch() WHERE id=?",
      key
    ),
    db.log(u.id, key, 'Desactivación de producto', 'No disponible'),
  ])
  return c.json({ ok: true })
})
catalog.get('/cart', async (c) => c.json(await cartRows(c.get('db'), requireUser(c).id)))
catalog.put('/cart/:id', async (c) => {
  const u = requireUser(c),
    db = c.get('db'),
    pid = c.req.param('id')
  const { qty, add, price } = await body(
    c,
    z.object({ qty: z.number().int().min(1).max(50), add: z.boolean(), price: cost })
  )
  const result = await db.run(
    `INSERT INTO cart(user,product,qty,price)
 SELECT ?,id,?,price FROM catalog WHERE id=? AND price=? AND seller<>? AND stock>=?
 AND (EXISTS(SELECT 1 FROM cart WHERE product=? AND user=?) OR (SELECT count(*) FROM cart WHERE user=?)<25)
 ON CONFLICT(user,product) DO UPDATE SET qty=CASE WHEN ?=1 THEN cart.qty+excluded.qty ELSE excluded.qty END,price=excluded.price
 WHERE (CASE WHEN ?=1 THEN cart.qty+excluded.qty ELSE excluded.qty END)<=min(50,(SELECT stock FROM catalog WHERE id=?))`,
    u.id,
    qty,
    pid,
    price,
    u.id,
    qty,
    pid,
    u.id,
    u.id,
    Number(add),
    Number(add),
    pid
  )
  insist(
    result.meta.changes,
    'Comprueba el precio, el stock y las cantidades de la bolsa. Máximo 25 piezas distintas.',
    409
  )
  return c.json({ ok: true })
})
catalog.delete('/cart/:id', async (c) => {
  const u = requireUser(c)
  await c.get('db').run('DELETE FROM cart WHERE product=? AND user=?', c.req.param('id'), u.id)
  return c.json({ ok: true })
})
