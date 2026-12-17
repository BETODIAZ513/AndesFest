-- El envío a Queues se reserva por separado de la ejecución de cada tarea.
-- Una interrupción deja el trabajo en D1 para recuperarlo sin perder la operación.
ALTER TABLE outbox ADD COLUMN queued_until INTEGER NOT NULL DEFAULT 0;
CREATE INDEX pending_queue ON outbox(queued_until,due) WHERE status='pending';
