import { env } from 'cloudflare:workers'
import {
  createExecutionContext,
  createMessageBatch,
  getQueueResult,
  createScheduledController,
} from 'cloudflare:test'
import { expect, it, vi } from 'vitest'
import background from '../../worker/background'
import worker from '../../worker'
import { now } from '../../worker/db'
import { processDue } from '../../worker/tasks'
import { developmentPorts } from '../../worker/adapters'
import { checkout, count, db, login, stock } from '../support/api'
import { executeJob } from '../support/tasks'

function jobsEnv() {
  return {
    APP_MODE: 'development',
    DB: env.DB,
    MEDIA: env.MEDIA,
    JOBS: { metrics: vi.fn(), send: vi.fn(), sendBatch: vi.fn() },
  } satisfies JobBindings
}
const dispatch = (method = 'POST') =>
  new Request<unknown, IncomingRequestCfProperties>('https://andesfest.internal/dispatch', { method })

it('RF-29 · El despachador privado acepta solo la ruta interna y publica referencias sin contenido personal', async () => {
  const jobs = jobsEnv()
  await db.atomic([
    db.notify('mail-1', 'camila', 'Atención', 'Mensaje privado'),
    db.job('futuro', 'reminder', 'AF-T018', {}, now() + 3 * 86400),
  ])
  const denied = await background.fetch(dispatch('GET'), jobs)
  expect(denied.status).toBe(404)
  expect(jobs.JOBS.sendBatch).not.toHaveBeenCalled()
  expect((await background.fetch(dispatch(), jobs)).status).toBe(204)
  await background.fetch(dispatch(), jobs)
  expect(jobs.JOBS.sendBatch).toHaveBeenCalledTimes(1)
  const sent = jobs.JOBS.sendBatch.mock.calls[0][0]
  expect(sent).toHaveLength(2)
  expect(sent).toContainEqual({ body: 'mail-1', delaySeconds: 0 })
  expect(sent).toContainEqual({ body: 'futuro', delaySeconds: 72000 })
  expect(JSON.stringify(sent)).not.toContain('camila')
})

it('RNF-05 · Una caída al publicar en la cola deja la tarea disponible para el reenvío', async () => {
  const jobs = jobsEnv()
  await db.atomic([db.notify('aviso', 'camila', 'Nuevo pedido', 'Confirmación')])
  jobs.JOBS.sendBatch.mockRejectedValueOnce(new Error('Cola no disponible'))
  await expect(background.fetch(dispatch(), jobs)).rejects.toThrow('Cola no disponible')
  expect(await db.one("SELECT queued_until,status FROM outbox WHERE id='aviso'")).toEqual({
    queued_until: 0,
    status: 'pending',
  })
  await background.fetch(dispatch(), jobs)
  expect(jobs.JOBS.sendBatch).toHaveBeenCalledTimes(2)
  expect(await count("outbox WHERE id='aviso' AND queued_until>unixepoch()")).toBe(1)
})

it('RF-29 · Recibir dos veces el mismo mensaje deja un solo aviso para el destinatario', async () => {
  const jobs = jobsEnv()
  await db.atomic([db.notify('aviso', 'camila', 'Inscripción', 'Lista')])
  await db.run("UPDATE outbox SET due=unixepoch()-1 WHERE id='aviso'")
  const batch = createMessageBatch(
    'local',
    ['aviso', 'aviso', 'x'.repeat(257)].map((body, i) => ({
      id: 'entrega-' + i,
      timestamp: new Date(),
      body,
      attempts: 1,
    }))
  )
  const ctx = createExecutionContext()
  await background.queue(batch, jobs)
  const result = await getQueueResult(batch, ctx)
  expect(result.explicitAcks.sort()).toEqual(['entrega-0', 'entrega-1', 'entrega-2'])
  expect(result.retryMessages).toEqual([])
  expect(await count("notices WHERE user='camila' AND id='aviso'")).toBe(1)
  expect(await count("outbox WHERE id='aviso' AND status='done'")).toBe(1)
})

it('RNF-05 · Al agotar cinco intentos la tarea queda registrada para revisión y conserva la entrada', async () => {
  const ports = developmentPorts(env, db)
  const send = vi.spyOn(ports.mail, 'send').mockRejectedValue(new Error('Servicio sin respuesta'))
  const before = await db.one("SELECT token,state FROM orders WHERE id='AF-T018'")
  await db.atomic([db.notify('aviso', 'camila', 'Entrada', 'Confirmada')])
  for (let n = 1; n <= 5; n++) {
    const job = await executeJob('aviso', ports)
    expect(job).toEqual({ status: n === 5 ? 'failed' : 'pending', attempts: n })
  }
  await processDue(db, ports)
  expect(send).toHaveBeenCalledTimes(5)
  expect(
    await count("audit WHERE action='mail' AND result='Revisión pendiente' AND reference='camila'")
  ).toBe(1)
  expect(await db.one("SELECT token,state FROM orders WHERE id='AF-T018'")).toEqual(before)
})

it('RF-10 · El proceso programado libera la reserva vencida y limpia solo las credenciales caducadas', async () => {
  const buyer = await login('camila')
  const { id } = await checkout(buyer)
  await db.atomic([
    db.sql('UPDATE orders SET expires=unixepoch()-20 WHERE id=?', id),
    db.sql("INSERT INTO sessions VALUES('caducada','camila',unixepoch()-10)"),
    db.sql("INSERT INTO links VALUES('enlace','camila','reset',unixepoch()-10)"),
    db.sql("INSERT INTO throttles VALUES('límite',1,unixepoch()-10)"),
  ])
  for (let i = 0; i < 2; i++)
    await worker.scheduled(createScheduledController({ cron: '* * * * *' }), env)
  expect(await count('sessions')).toBe(1)
  expect(await count('links')).toBe(0)
  expect(await count('throttles')).toBe(0)
  expect(await stock()).toBe(3)
  expect(await buyer.get('/orders/' + id)).toMatchObject({ state: 'expired' })
  expect(await count("audit WHERE reference=? AND action='Liberación de reserva'", id)).toBe(1)
})

it('RNF-03 · D1 revierte el lote completo si falla una condición, incluidas existencias y avisos', async () => {
  await expect(
    db.atomic([
      db.sql("UPDATE products SET stock=0 WHERE id='wayra'"),
      db.notify('incompleto', 'camila', 'Prueba', 'No debería enviarse'),
      db.expect("EXISTS(SELECT 1 FROM products WHERE id='wayra' AND stock>0)"),
    ])
  ).rejects.toMatchObject({ status: 409 })
  expect(await stock()).toBe(3)
  expect(await count("outbox WHERE id='incompleto'")).toBe(0)
})
