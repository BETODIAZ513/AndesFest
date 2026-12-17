-- Solo para la base temporal de Playwright. Un pedido por cada intervalo de siete días.
WITH sample(id,days,qty) AS (VALUES ('ex1',23,4),('ex2',16,6),('ex3',9,8),('ex4',2,10))
INSERT INTO orders(id,buyer,merchant,kind,label,issuer,operation_key,fingerprint,amount,state,method,paid_at,created)
SELECT id,'camila','killa','goods','Bolso Wayra','Taller Killa',id,'example',9800*qty,'paid','pickup',unixepoch()-days*86400,unixepoch()-days*86400 FROM sample;
INSERT INTO items SELECT id,'wayra',label,'/piezas/wayra.jpg',amount/9800,9800 FROM orders WHERE id IN ('ex1','ex2','ex3','ex4');
