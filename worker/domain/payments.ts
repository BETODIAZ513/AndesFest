import { AppError, DB, id, now, insist } from '../db'
import type { Ports, Payment } from '../ports'
import { orderById, type StoredOrder } from '../repositories/orders'
import { afterPaid, release } from './orders'

export function matches(o: StoredOrder, p: Payment) {
  return (
    Boolean(p.reference && p.provider) &&
    p.purchase === o.id &&
    p.merchant === o.merchant &&
    o.amount === p.amount &&
    o.currency === p.currency &&
    (!o.gateway_reference || (o.gateway_reference === p.reference && o.gateway_provider === p.provider))
  )
}
const held = (o: StoredOrder) => o.state === 'pending' || o.state === 'review'
const expired = (o: StoredOrder) => o.expires !== null && o.expires <= now()

async function review(db: DB, o: StoredOrder, reason: string) {
  if (o.state === 'pending')
    await db.atomic([
      db.expect("EXISTS(SELECT 1 FROM orders WHERE id=? AND state='pending')", o.id),
      db.sql("UPDATE orders SET state='review',updated=unixepoch() WHERE id=?", o.id),
      db.log('sistema', o.id, 'Revisión de cobro', reason),
      db.job('check:' + o.id, 'reconcile', o.id, {}, now() + 10),
      db.notify(
        'review:' + o.id,
        o.buyer,
        'Pago por verificar',
        o.id + ' · Tu reserva se mantiene mientras consultamos el resultado. Evita repetir el pago.'
      ),
    ])
  return orderById(db, o.id)
}

// Una confirmación tardía nunca altera una asignación posterior.
function lateRefund(db: DB, o: StoredOrder) {
  return [
    db.sql(
      "UPDATE orders SET late_refund='pending',updated=unixepoch() WHERE id=? AND late_refund IS NULL",
      o.id
    ),
    db.job('late:' + o.id, 'refund', o.id, { late: true }),
    db.notify(
      'late-notice:' + o.id,
      o.buyer,
      'Devolución en proceso',
      'Recibimos un pago fuera de plazo para ' + o.id + '. Se solicitará su devolución.'
    ),
  ]
}

async function settle(db: DB, o: StoredOrder, result: Payment | null, cancel: boolean) {
  const key = o.id
  if (!held(o)) {
    if (
      result?.result === 'approved' &&
      matches(o, result) &&
      !o.late_refund &&
      ['cancelled', 'expired', 'declined'].includes(o.state)
    ) {
      await db.atomic(lateRefund(db, o))
    } else if (cancel && result && ['pending', 'review'].includes(result.result)) {
      throw new AppError('Anulación por verificar.', 503)
    }
    return orderById(db, key)
  }

  // La pasarela debe confirmar expresamente la ausencia del cargo para soltar una reserva vencida.
  if (!result) {
    if (!cancel && !expired(o)) return review(db, o, 'No se encontró la referencia')
    await db.atomic(release(db, o, expired(o) ? 'expired' : 'cancelled', 'sistema'))
    return orderById(db, key)
  }
  if (!matches(o, result))
    return review(db, o, 'Importe, moneda, responsable o referencia inconsistente')
  if (result.result === 'review' || (result.result === 'pending' && (cancel || expired(o)))) {
    return review(db, o, 'Pendiente de respuesta')
  }
  const steps = [
    db.expect(
      'EXISTS(SELECT 1 FROM orders WHERE id=? AND state=? AND (gateway_reference IS NULL OR (gateway_reference=? AND gateway_provider=?)))',
      key,
      o.state,
      result.reference,
      result.provider
    ),
  ]
  if (!o.gateway_reference)
    steps.push(
      db.sql(
        'UPDATE orders SET gateway_reference=?,gateway_provider=? WHERE id=?',
        result.reference,
        result.provider,
        key
      )
    )

  if (result.result === 'approved') {
    if (!result.approvedAt) return review(db, o, 'Falta la hora de autorización')
    // Importa cuándo se aprobó el cobro. El aviso puede recibirse más tarde.
    if (o.expires !== null && result.approvedAt > o.expires) {
      steps.push(...release(db, o, 'expired', 'sistema'), ...lateRefund(db, o))
    } else {
      steps.push(
        db.sql(
          "UPDATE orders SET state='paid',paid_at=?,updated=unixepoch(),token=? WHERE id=?",
          result.approvedAt,
          o.kind === 'ticket' ? id() + id() : null,
          key
        ),
        db.sql(
          "UPDATE outbox SET status='cancelled' WHERE reference=? AND task='reconcile' AND status='pending'",
          key
        ),
        ...afterPaid(db, o),
        db.log('sistema', key, 'Confirmación de pago', 'Aprobado')
      )
      if (o.kind === 'booth')
        steps.push(
          db.expect("EXISTS(SELECT 1 FROM requests WHERE id=? AND status='held')", o.request),
          db.sql("UPDATE requests SET status='assigned' WHERE id=?", o.request),
          db.log('sistema', o.request!, 'Asignación de puesto', key)
        )
    }
  } else if (result.result === 'declined' || result.result === 'void' || result.result === 'refunded') {
    const state = result.result === 'declined' ? 'declined' : expired(o) ? 'expired' : 'cancelled'
    steps.push(...release(db, o, state, 'sistema'))
  }
  if (steps.length > 1) await db.atomic(steps)
  return orderById(db, key)
}

async function applyResult(db: DB, o: StoredOrder, result: Payment | null, cancel: boolean) {
  try {
    return await settle(db, o, result, cancel)
  } catch (error) {
    if (!(error instanceof AppError && error.status === 409)) throw error
    const latest = await orderById(db, o.id)
    // Si dos avisos coinciden, el segundo recoge el resultado que ya se guardó.
    if (latest.state === o.state) throw error
    if (['paid', 'refunding', 'refunded'].includes(latest.state)) return latest
    return settle(db, latest, result, cancel)
  }
}

export async function reconcile(db: DB, ports: Ports, key: string, cancel = false) {
  const o = await orderById(db, key)
  if (!o.amount || ['paid', 'refunded', 'refunding'].includes(o.state)) return o
  let result: Payment | null
  try {
    // Consultar o anular nunca inicia un nuevo cobro.
    result = cancel || expired(o) ? await ports.gateway.void(key) : await ports.gateway.check(key)
  } catch (error) {
    if (!held(o)) throw error
    return review(db, o, 'Pasarela sin respuesta')
  }
  return applyResult(db, o, result, cancel)
}

export async function startPayment(db: DB, ports: Ports, key: string) {
  const o = await orderById(db, key)
  if (o.state !== 'pending' || !o.amount || o.gateway_reference) return { id: key }
  if (expired(o)) {
    await reconcile(db, ports, key)
    return { id: key }
  }
  let result: Payment
  try {
    const { id, merchant, currency, amount, label } = o
    result = await ports.gateway.start({ id, merchant, currency, amount, label })
  } catch {
    await review(db, o, 'Inicio de pago por verificar')
    return { id: key }
  }
  await applyResult(db, o, result, false)
  return { id: key }
}

export async function simulatePayment(
  db: DB,
  ports: Ports,
  o: StoredOrder,
  actor: string,
  outcome: 'approved' | 'declined' | 'review' | 'void'
) {
  insist(ports.gateway.simulate, 'Servicio de demostración no disponible.', 403)
  if (o.state === 'pending' && expired(o)) return reconcile(db, ports, o.id)
  if (!held(o)) return o
  await ports.gateway.simulate(o.id, outcome)
  const result = await reconcile(db, ports, o.id)
  if (result.state !== o.state)
    await db.run(
      'INSERT INTO audit(actor,reference,action,result) VALUES(?,?,?,?)',
      actor,
      o.id,
      'Pasarela local',
      result.state
    )
  return result
}
