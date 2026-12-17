-- La clave del proveedor se conserva aparte de la referencia pública del pedido.
ALTER TABLE orders ADD COLUMN gateway_provider TEXT;
ALTER TABLE orders ADD COLUMN gateway_reference TEXT;
ALTER TABLE orders ADD COLUMN late_refund TEXT CHECK(late_refund IN ('pending','refunded'));
UPDATE orders SET gateway_provider=(SELECT provider FROM charges WHERE purchase=orders.id),
 gateway_reference=(SELECT reference FROM charges WHERE purchase=orders.id)
WHERE EXISTS(SELECT 1 FROM charges WHERE purchase=orders.id);
CREATE UNIQUE INDEX provider_reference ON orders(gateway_provider,gateway_reference)
 WHERE gateway_reference IS NOT NULL;

-- Evita volver a seleccionar dos veces los mismos pendientes al cerrar una feria.
CREATE INDEX outbox_reference ON outbox(reference,task,status);
CREATE INDEX by_order_issuer ON orders(merchant,kind,state,paid_at);
