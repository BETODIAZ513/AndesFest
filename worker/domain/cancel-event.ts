import { relocatePickups } from './pickup'
import type { User } from '../../shared/model'
import { guarded } from '../context'
import { DB } from '../db'

export function cancelEvent(db: DB, user: User, key: string, reason: string) {
  const linked = `(slot IN (SELECT id FROM slots WHERE event=?1) OR booth IN (SELECT id FROM booths WHERE event=?1))`
  const target = `kind IN ('ticket','booth') AND ${linked} AND state IN ('pending','review','paid') AND admitted_at IS NULL`
  return db.atomic(
    [
      guarded(db, user),
      db.expect(
        "EXISTS(SELECT 1 FROM events WHERE id=? AND owner=? AND status<>'cancelled')",
        key,
        user.id
      ),
      db.sql(
        "UPDATE events SET status='cancelled',feedback=?,revision=revision+1,updated=unixepoch() WHERE id=?",
        reason,
        key
      ),
      db.sql(
        `INSERT OR IGNORE INTO outbox(id,task,reference,data) SELECT 'cancel-event:'||id,'mail',buyer,
   json_object('subject','Actividad cancelada','message',label||' · '||?2) FROM orders WHERE ${target}`,
        key,
        reason
      ),
      db.sql(
        `UPDATE outbox SET status='cancelled' WHERE task IN ('reminder','reconcile') AND reference IN(SELECT id FROM orders WHERE ${target})`,
        key
      ),
      db.sql(
        `INSERT OR IGNORE INTO outbox(id,task,reference) SELECT 'refund:'||id,'refund',id FROM orders WHERE ${target} AND state='paid' AND amount>0`,
        key
      ),
      db.sql(
        `INSERT OR IGNORE INTO outbox(id,task,reference) SELECT 'void:'||id,'reconcile',id FROM orders WHERE ${target} AND state IN ('pending','review')`,
        key
      ),
      db.sql(
        `UPDATE orders SET state=CASE WHEN state='paid' AND amount>0 THEN 'refunding' ELSE 'cancelled' END,token=NULL,
   cancellation='approved',resolution=?2,updated=unixepoch() WHERE ${target}`,
        key,
        reason
      ),
      ...relocatePickups(db, { event: key }, reason),
      db.sql(
        `UPDATE requests SET status='removed',note=? WHERE booth IN (SELECT id FROM booths WHERE event=?) AND status IN ('pending','held','assigned')`,
        reason,
        key
      ),
      db.log(user.id, key, 'Cancelación de evento', 'Inscripciones cerradas'),
    ],
    'El evento ya se canceló o no pertenece a tu cuenta.'
  )
}
