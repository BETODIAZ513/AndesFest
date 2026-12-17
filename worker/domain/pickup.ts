import { type DB, id } from '../db'

type Target = { event: string } | { booth: string; merchant: string }

// El pedido se conserva. Un punto retirado exige acordar otro lugar con el comprador.
export function relocatePickups(db: DB, target: Target, reason: string) {
  const event = 'event' in target
  const match = event ? 'booth IN (SELECT id FROM booths WHERE event=?)' : 'booth=? AND merchant=?'
  const params = event ? [target.event] : [target.booth, target.merchant]
  const affected = `kind='goods' AND method='pickup' AND ${match} AND state IN ('paid','pending','review') AND delivery IN ('preparing','ready')`
  const batch = id()
  return [
    db.sql(
      `INSERT INTO outbox(id,task,reference,data) SELECT ?||id,'mail',buyer,
   json_object('subject','Coordina un nuevo recojo','message',id||' · '||?)
   FROM orders WHERE ${affected}`,
      batch + ':customer:',
      reason,
      ...params
    ),
    db.sql(
      `INSERT INTO outbox(id,task,reference,data) SELECT ?||id,'mail',merchant,
   json_object('subject','Punto de recojo modificado','message',id||' · Acuerda un nuevo punto con el comprador.')
   FROM orders WHERE ${affected}`,
      batch + ':seller:',
      ...params
    ),
    db.sql(`UPDATE orders SET delivery='reschedule',updated=unixepoch() WHERE ${affected}`, ...params),
  ]
}
