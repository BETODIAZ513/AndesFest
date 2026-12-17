import { developmentPorts } from './adapters'
import { DB, now } from './db'
import { runJob } from './tasks'

// La cola solo transporta referencias. El estado y el contenido se consultan en D1.
// El límite deja margen respecto a las 24 horas de retención de la cola de desarrollo.
const horizon = 20 * 3600
const lease = 90

async function publish(db: DB, jobs: JobBindings['JOBS']) {
  const rows = await db.list<{ id: string; due: number }>(
    `UPDATE outbox SET queued_until=min(max(due,unixepoch()),unixepoch()+?)+?
     WHERE id IN (
       SELECT id FROM outbox
       WHERE status='pending' AND queued_until<=unixepoch()
       ORDER BY due,rowid LIMIT 20
     ) RETURNING id,due`,
    horizon,
    lease
  )
  if (!rows.length) return
  try {
    await jobs.sendBatch(
      rows.map((row) => ({
        body: row.id,
        delaySeconds: Math.min(horizon, Math.max(0, row.due - now())),
      }))
    )
  } catch (error) {
    // El registro transaccional conserva cada tarea para el siguiente envío.
    await db.run(
      `UPDATE outbox SET queued_until=0 WHERE status='pending'
      AND id IN (SELECT value FROM json_each(?))`,
      JSON.stringify(rows.map((r) => r.id))
    )
    throw error
  }
}

export default {
  async fetch(request, env) {
    // Sin dominio, rutas, URL de vista previa ni acceso desde el navegador.
    if (request.method !== 'POST' || request.url !== 'https://andesfest.internal/dispatch') {
      return new Response(null, { status: 404 })
    }
    const db = new DB(env.DB)
    await publish(db, env.JOBS)
    return new Response(null, { status: 204 })
  },
  async queue(batch, env) {
    const db = new DB(env.DB)
    const ports = developmentPorts(env, db)
    for (const message of batch.messages) {
      if (typeof message.body !== 'string' || message.body.length > 256) {
        message.ack()
        continue
      }
      try {
        // Los recordatorios lejanos esperan en D1. Una entrega anticipada los reprograma.
        await db.run(
          `UPDATE outbox SET queued_until=0 WHERE id=? AND status='pending'
         AND due>unixepoch() AND queued_until<=unixepoch()+?`,
          message.body,
          lease
        )
        await runJob(db, ports, message.body)
        await publish(db, env.JOBS)
        message.ack()
      } catch {
        message.retry({ delaySeconds: lease })
      }
    }
  },
} satisfies ExportedHandler<JobBindings, string>
