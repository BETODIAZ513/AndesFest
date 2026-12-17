import type { DB } from '../db'
import { insist, id, now, digest } from '../db'
import { type Order, HOLD_SECONDS } from '../../shared/model'
import type { Ctx } from '../context'
import { relocatePickups } from './pickup'

export const activeStates = "('pending','review','paid','refunding')"
type Draft = Pick<
  Order,
  'id' | 'buyer' | 'merchant' | 'kind' | 'label' | 'issuer' | 'amount' | 'method' | 'destination'
> &
  Partial<Pick<Order, 'slot' | 'booth' | 'request' | 'fee' | 'bill' | 'fiscal'>> & {
    operation: string
    fingerprint: string
  }
export function createOrder(db: DB, p: Draft) {
  // El pedido y la tarea de vencimiento comparten el mismo instante de referencia.
  const paid = p.amount === 0,
    created = now(),
    expires = created + HOLD_SECONDS
  return [
    db.sql(
      `INSERT INTO orders(id,buyer,merchant,kind,label,issuer,operation_key,fingerprint,slot,booth,request,
  amount,fee,state,expires,method,destination,bill,fiscal,paid_at,token,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      p.id,
      p.buyer,
      p.merchant,
      p.kind,
      p.label,
      p.issuer,
      p.operation,
      p.fingerprint,
      p.slot ?? null,
      p.booth ?? null,
      p.request ?? null,
      p.amount,
      p.fee ?? 0,
      paid ? 'paid' : 'pending',
      paid ? null : expires,
      p.method,
      p.destination,
      p.bill ?? 'boleta',
      p.fiscal ?? '',
      paid ? created : null,
      paid && p.kind === 'ticket' ? id() + id() : null,
      created,
      created
    ),
    db.log(
      p.buyer,
      p.id,
      paid ? 'Confirmación sin cobro' : 'Reserva temporal',
      paid ? 'Confirmada' : '10 minutos'
    ),
    ...(paid ? afterPaid(db, p) : [db.job('expire:' + p.id, 'reconcile', p.id, {}, expires)]),
  ]
}
export function afterPaid(
  db: DB,
  p: Pick<Draft, 'id' | 'buyer' | 'merchant' | 'amount' | 'kind' | 'label' | 'slot' | 'bill'>
) {
  const result = [
    db.notify(
      'ok:' + p.id,
      p.buyer,
      'Confirmación · ' + p.id,
      p.label + ' se confirmó. Revisa los detalles en tu cuenta.'
    ),
    db.notify('sale:' + p.id, p.merchant, 'Nueva operación · ' + p.id, p.label + ' se confirmó.'),
  ]
  if (p.amount > 0)
    result.push(
      db.sql('INSERT INTO documents(id,purchase,kind) VALUES(?,?,?)', id(), p.id, p.bill ?? 'boleta'),
      db.job('invoice:' + p.id, 'invoice', p.id)
    )
  if (p.kind === 'ticket')
    result.push(
      db.sql(
        `INSERT INTO outbox(id,task,reference,due) SELECT ?,'reminder',?,starts-86400 FROM slots WHERE id=? AND starts>unixepoch()+86400`,
        'reminder:' + p.id,
        p.id,
        p.slot ?? null
      )
    )
  return result
}
export async function operation(c: Ctx, buyer: string, payload: unknown) {
  const operation = c.req.header('Idempotency-Key')
  insist(operation && /^[a-zA-Z0-9-]{16,90}$/.test(operation), 'Falta la referencia de la operación.')
  const fingerprint = await digest(JSON.stringify(payload))
  const recover = async () => {
    const old = await c
      .get('db')
      .first<{ id: string; fingerprint: string }>(
        'SELECT id,fingerprint FROM orders WHERE buyer=? AND operation_key=?',
        buyer,
        operation
      )
    if (old) insist(old.fingerprint === fingerprint, 'Esta referencia pertenece a otra operación.', 409)
    return old?.id
  }
  return { operation, fingerprint, recover }
}
export function release(
  db: DB,
  o: Order,
  state: 'declined' | 'cancelled' | 'expired' | 'refunded',
  actor: string
) {
  const block = [
    db.expect(
      'EXISTS(SELECT 1 FROM orders WHERE id=? AND state=? AND admitted_at IS NULL)',
      o.id,
      o.state
    ),
    db.sql('UPDATE orders SET state=?,token=NULL,updated=unixepoch() WHERE id=?', state, o.id),
    db.sql(
      "UPDATE outbox SET status='cancelled' WHERE reference=? AND task IN ('reconcile','reminder') AND status='pending'",
      o.id
    ),
    db.log(
      actor,
      o.id,
      'Liberación de reserva',
      {
        declined: 'Pago rechazado',
        expired: 'Vencida',
        cancelled: 'Cancelada',
        refunded: 'Reembolsada',
      }[state]
    ),
    db.notify(
      'end:' + o.id,
      o.buyer,
      'Operación finalizada · ' + o.id,
      o.label +
        ' · ' +
        {
          declined: 'Pago rechazado',
          expired: 'Reserva vencida',
          cancelled: 'Cancelada',
          refunded: 'Reembolso confirmado',
        }[state]
    ),
  ]
  if (o.kind === 'goods')
    block.push(
      db.sql(
        `UPDATE products SET stock=stock+(SELECT qty FROM items WHERE purchase=? AND product=products.id),revision=revision+1
   WHERE id IN (SELECT product FROM items WHERE purchase=?)`,
        o.id,
        o.id
      )
    )
  if (o.kind === 'booth')
    block.push(
      db.sql(
        "UPDATE requests SET status=? WHERE id=? AND status IN ('held','assigned')",
        state === 'expired' ? 'expired' : 'removed',
        o.request
      )
    )
  return block
}
export function refund(db: DB, o: Order, actor: string, reason: string) {
  return [
    db.expect(
      "EXISTS(SELECT 1 FROM orders WHERE id=? AND state='paid' AND admitted_at IS NULL AND delivery NOT IN ('shipped','delivered'))",
      o.id
    ),
    db.sql(
      "UPDATE orders SET cancellation='approved',resolution=?,updated=unixepoch() WHERE id=?",
      reason,
      o.id
    ),
    ...(o.kind === 'booth' && o.booth
      ? [
          db.sql(
            "UPDATE requests SET status='removed',note=? WHERE id=? AND status='assigned'",
            reason,
            o.request
          ),
          ...relocatePickups(db, { booth: o.booth, merchant: o.buyer }, reason),
        ]
      : []),
    ...(o.amount > 0
      ? [
          db.sql("UPDATE orders SET state='refunding',token=NULL WHERE id=?", o.id),
          db.job('refund:' + o.id, 'refund', o.id),
        ]
      : release(db, o, 'cancelled', actor)),
    db.log(actor, o.id, 'Cancelación aprobada', o.amount ? 'Reembolso pendiente' : 'Sin cobro'),
  ]
}
