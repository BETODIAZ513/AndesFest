import { env } from 'cloudflare:workers'
import { developmentPorts } from '../../worker/adapters'
import { runJob } from '../../worker/tasks'
import { db } from './api'

// Adelantar solo la tarea indicada permite probar reintentos sin pausas ni reloj de pared.
export async function executeJob(key: string, ports = developmentPorts(env, db)) {
  await db.run("UPDATE outbox SET due=unixepoch()-1 WHERE id=? AND status='pending'", key)
  await runJob(db, ports, key)
  return db.one<{ status: string; attempts: number }>(
    'SELECT status,attempts FROM outbox WHERE id=?',
    key
  )
}
