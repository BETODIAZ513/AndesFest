import type { CartItem, Category, FairPoint, Shop, Selection, Product } from '../../shared/model'
import type { DB } from '../db'
import type { PublicCache } from '../ports'

async function activeCategories(db: DB, cache: PublicCache) {
  const cached = await cache.read('public-categories')
  if (cached) return cached.json<Category[]>()
  const categories = await db.list<Category>('SELECT * FROM categories WHERE enabled=1 ORDER BY rowid')
  await cache.save('public-categories', Response.json(categories), 120)
  return categories
}
export async function selection(db: DB, cache: PublicCache): Promise<Selection> {
  const [categories, shops, points] = await Promise.all([
    activeCategories(db, cache),
    db.list<Shop>('SELECT * FROM storefronts WHERE id IN (SELECT seller FROM catalog) ORDER BY shop'),
    db.list<FairPoint>('SELECT * FROM points ORDER BY starts,code'),
  ])
  return { categories, shops, points }
}
export function cartRows(db: DB, user: string) {
  return db.list<CartItem>(
    `SELECT p.*,u.shop,c.name AS category_name,x.qty,x.price AS previous,
   EXISTS(SELECT 1 FROM catalog WHERE id=p.id) AS available FROM cart x JOIN products p ON p.id=x.product
   JOIN users u ON u.id=p.seller JOIN categories c ON c.id=p.category WHERE x.user=? ORDER BY p.seller,p.id`,
    user
  )
}
export interface Filters {
  q?: string
  seller?: string
  category?: string
  min?: number
  max?: number
}
export function search(db: DB, { q = '', seller, category, min, max }: Filters, page?: number) {
  const values: (number | string)[] = [],
    where = ['1=1']
  if (q.trim()) {
    where.push('(instr(lower(name), lower(?))>0 OR instr(lower(shop),lower(?))>0)')
    values.push(q.trim().slice(0, 140), q.trim().slice(0, 140))
  }
  if (seller) {
    where.push('seller=?')
    values.push(seller)
  }
  if (category) {
    where.push('category=?')
    values.push(category)
  }
  if (min !== undefined) {
    where.push('price>=?')
    values.push(min)
  }
  if (max !== undefined) {
    where.push('price<=?')
    values.push(max)
  }
  return db.list<Product>(
    `SELECT * FROM catalog WHERE ${where.join(' AND ')}
 ORDER BY CASE id WHEN 'wayra' THEN 0 WHEN 'quinua' THEN 1 WHEN 'festivo' THEN 2 WHEN 'manta' THEN 3 ELSE 4 END,updated DESC,name,id LIMIT ? OFFSET ?`,
    ...values,
    page ? 25 : 24,
    ((page ?? 1) - 1) * 24
  )
}

// Cuatro sentencias para el grupo completo. Todas se ejecutan en el mismo lote que la reserva.
export function reserveItems(db: DB, user: string, seller: string, key: string, items: CartItem[]) {
  const snapshot = JSON.stringify(
    items.map(({ id, price, qty, revision }) => ({ id, price, qty, revision }))
  )
  return [
    db.expect(
      `(SELECT count(*) FROM json_each(?) AS requested
    JOIN catalog p ON p.id=json_extract(requested.value,'$.id')
    JOIN cart x ON x.product=p.id AND x.user=?
    WHERE p.seller=? AND p.stock>=x.qty AND p.price=x.price
    AND p.price=json_extract(requested.value,'$.price')
    AND x.qty=json_extract(requested.value,'$.qty')
    AND p.revision=json_extract(requested.value,'$.revision'))=?`,
      snapshot,
      user,
      seller,
      items.length
    ),
    db.sql(
      `INSERT INTO items(purchase,product,name,photo,qty,price)
    SELECT ?,p.id,p.name,p.photo,x.qty,p.price FROM products p JOIN cart x ON x.product=p.id
    WHERE x.user=? AND p.seller=?`,
      key,
      user,
      seller
    ),
    db.sql(
      `UPDATE products SET stock=stock-(SELECT i.qty FROM items i WHERE i.purchase=? AND i.product=products.id),
    revision=revision+1 WHERE id IN(SELECT product FROM items WHERE purchase=?)`,
      key,
      key
    ),
    db.sql(
      'DELETE FROM cart WHERE user=? AND product IN(SELECT product FROM items WHERE purchase=?)',
      user,
      key
    ),
  ]
}
