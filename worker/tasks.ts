import type { Ports } from './ports'
import { DB, insist, now, id } from './db'
import { orderById } from './repositories/orders'
import { release } from './domain/orders'
import { matches, reconcile } from './domain/payments'
import type { Receipt } from '../shared/model'
import type { Env } from './context'

interface Job {
  id: string
  task: 'invoice' | 'credit' | 'mail' | 'refund' | 'reminder' | 'reconcile'
  reference: string
  data: string
  attempts: number
}
async function perform(db: DB, ports: Ports, j: Job) {
  const data = JSON.parse(j.data) as { subject: string; message: string; late?: boolean }
  const key = j.reference
  if (j.task === 'mail') return ports.mail.send(key, j.id, data.subject, data.message)
  const o = await orderById(db, key)
  if (j.task === 'reconcile') {
    const cancelled = j.id.startsWith('void:')
    if (o.state !== 'pending' && o.state !== 'review' && !cancelled) return
    const current = await reconcile(db, ports, key, cancelled)
    insist(!['pending', 'review'].includes(current.state), 'Pago aún incierto.', 409)
  } else if (j.task === 'reminder') {
    const live = await db.first<{ place: string }>(
      `SELECT e.place FROM events e JOIN slots s ON e.id=s.event
    WHERE s.id=? AND s.starts>unixepoch() AND e.status<>'cancelled'`,
      o.slot
    )
    if (o.state === 'paid' && live)
      await ports.mail.send(
        o.buyer,
        j.id,
        'Tu actividad es mañana',
        o.label + ' · ' + live.place + '. Recuerda llevar tu entrada.'
      )
  } else if (j.task === 'invoice' || j.task === 'credit') {
    const kind = j.task === 'invoice' ? o.bill : 'nota'
    const doc = await db.one<Receipt>('SELECT * FROM documents WHERE purchase=? AND kind=?', key, kind)
    if (doc.status === 'issued') return
    const original =
      kind === 'nota'
        ? await db.one<Receipt>(
            "SELECT * FROM documents WHERE purchase=? AND kind<>'nota' AND status='issued'",
            key
          )
        : undefined
    const number = await ports.billing.issue(o, kind, j.id, original?.number ?? undefined)
    await db.atomic([
      db.sql("UPDATE documents SET status='issued',number=? WHERE id=?", number, doc.id),
      db.notify('receipt:' + doc.id, o.buyer, 'Comprobante disponible', number + ' · ' + o.label),
    ])
  } else if (j.task === 'refund') {
    if (o.state !== 'refunding' && !data.late) return
    const confirmation = await ports.gateway.refund(key, j.id)
    insist(
      matches(o, confirmation) && confirmation.result === 'refunded',
      'Reembolso por verificar.',
      409
    )
    if (data.late) {
      await db.atomic([
        db.sql(
          "UPDATE orders SET late_refund='refunded',updated=unixepoch() WHERE id=? AND late_refund='pending'",
          key
        ),
        db.log('sistema', key, 'Reembolso por pago tardío', 'Devuelto'),
        db.notify(
          'late-refund:' + key,
          o.buyer,
          'Reembolso confirmado',
          'Pago tardío de ' + o.label + ' devuelto.'
        ),
      ])
      return
    }
    await db.atomic([
      ...release(db, o, 'refunded', 'sistema'),
      db.sql(
        `INSERT INTO documents(id,purchase,kind,parent) SELECT ?,purchase,'nota',id FROM documents WHERE purchase=? AND kind<>'nota'`,
        id(),
        key
      ),
      db.job('credit:' + key, 'credit', key),
    ])
  }
}
export async function runJob(db: DB, ports: Ports, key: string) {
  const j = await db.first<Job>(
    `UPDATE outbox SET due=unixepoch()+60,queued_until=unixepoch()+60 WHERE id=? AND status='pending' AND due<=unixepoch() RETURNING *`,
    key
  )
  if (!j) return
  try {
    await perform(db, ports, j)
    await db.run("UPDATE outbox SET status='done' WHERE id=? AND status='pending'", key)
  } catch {
    const attempts = j.attempts + 1
    const limit = j.task === 'reconcile' ? 2 : 5
    await db.run(
      "UPDATE outbox SET attempts=?,due=?,status=?,queued_until=0 WHERE id=? AND status='pending'",
      attempts,
      now() + Math.min(300, 10 * 2 ** attempts),
      attempts >= limit ? 'failed' : 'pending',
      key
    )
    if (attempts >= limit)
      await db.run(
        "INSERT INTO audit(actor,reference,action,result) VALUES('sistema',?,?,'Revisión pendiente')",
        j.reference,
        j.task
      )
  }
}
export async function processDue(db: DB, ports: Ports, dispatcher?: Env['DISPATCHER']) {
  if (dispatcher) {
    // Solo se avisa al Worker privado. Ningún mensaje procede del navegador.
    const result = await dispatcher.fetch('https://andesfest.internal/dispatch', { method: 'POST' })
    if (!result.ok) throw new Error('Las tareas quedan pendientes en D1.')
    return
  }
  const jobs = await db.list<{ id: string }>(
    "SELECT id FROM outbox WHERE status='pending' AND due<=unixepoch() ORDER BY due,rowid LIMIT 15"
  )
  for (const job of jobs) await runJob(db, ports, job.id)
}
export async function housekeeping(db: DB, ports: Ports) {
  const due = await db.list<{ id: string }>(
    "SELECT id FROM orders WHERE state='pending' AND expires<=unixepoch() ORDER BY expires LIMIT 4"
  )
  await Promise.all(
    due.map(async (item) => {
      try {
        await reconcile(db, ports, item.id)
      } catch {
        // La tarea persistida también cubre una interrupción mientras se consulta un pago.
        await db.run(
          "UPDATE outbox SET due=unixepoch() WHERE id=? AND status='pending' AND attempts=0 AND due<=unixepoch()",
          'expire:' + item.id
        )
      }
    })
  )
}
