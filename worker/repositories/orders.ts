import type { DB } from '../db'
import type { User, Summary, Order, Line, Receipt, Purchase } from '../../shared/model'

// Las listas nunca incluyen un QR. El detalle solo lo revela al participante.
const summarySQL = (includeToken = false) => `SELECT
 ${includeToken ? "CASE WHEN o.buyer=? AND o.state='paid' THEN o.token END" : 'NULL'} AS token,
 o.id,o.buyer,o.merchant,o.issuer,o.label,o.kind,o.slot,o.booth,o.request,o.amount,o.fee,
 o.currency,o.state,o.late_refund,o.expires,o.method,o.destination,o.delivery,o.tracking,o.bill,o.fiscal,o.admitted_at,o.cancellation,o.reason,
 o.resolution,o.created,o.updated,o.paid_at,u.name AS customer,coalesce(e.id,b.event) AS event,e.place,s.starts,s.ends,b.code
 FROM orders o JOIN users u ON u.id=o.buyer LEFT JOIN slots s ON s.id=o.slot LEFT JOIN events e ON e.id=s.event LEFT JOIN booths b ON b.id=o.booth`

const docsSQL = `SELECT d.*,o.issuer,o.label,o.amount,parent.number AS original FROM documents d
 JOIN orders o ON o.id=d.purchase LEFT JOIN documents parent ON parent.id=d.parent`

const asMerchant = `(o.merchant=? AND ((o.kind='goods' AND ?='artisan') OR (o.kind IN ('ticket','booth') AND ?='organizer')))`
const entitled = '(o.buyer=? OR ' + asMerchant + ')'
const rights = (u: User) => [u.id, u.id, u.role, u.role]

export type StoredOrder = Order & { gateway_provider: string | null; gateway_reference: string | null }
export const orderById = (db: DB, key: string) =>
  db.one<StoredOrder>('SELECT * FROM orders WHERE id=?', key)
export const purchases = (db: DB, u: User) =>
  db.list<Summary>(summarySQL() + ' WHERE o.buyer=? ORDER BY o.rowid DESC', u.id)
export const sales = (db: DB, u: User) =>
  db.list<Summary>(
    summarySQL() + ' WHERE ' + asMerchant + ' ORDER BY o.rowid DESC',
    u.id,
    u.role,
    u.role
  )
export const receipts = (db: DB, u: User) =>
  db.list<Receipt>(docsSQL + ' WHERE o.buyer=? ORDER BY d.rowid DESC', u.id)
export const receiptFor = (db: DB, u: User, key: string) =>
  db.one<Receipt>(docsSQL + ' WHERE d.id=? AND ' + entitled, key, ...rights(u))

export async function details(db: DB, u: User, key: string): Promise<Purchase> {
  const order = await db.one<Summary>(
    summarySQL(true) + ' WHERE o.id=? AND ' + entitled,
    u.id,
    key,
    ...rights(u)
  )
  const [items, documents] = await Promise.all([
    db.list<Line>('SELECT * FROM items WHERE purchase=?', key),
    db.list<Receipt>(docsSQL + ' WHERE o.id=? ORDER BY d.created', key),
  ])
  return { ...order, items, documents }
}
