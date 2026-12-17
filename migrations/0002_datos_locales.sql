-- Escenario ficticio. Las cuentas de demostración sólo abren con el selector de desarrollo.
INSERT INTO users(id,email,name,role,shop,bio,verified,demo) VALUES
('camila','camila.quispe@ejemplo.pe','Camila Quispe','buyer','','',1,1),
('visitante','visitante@ejemplo.pe','Mateo Paredes','buyer','','',1,1),
('lucia','lucia.vargas@ejemplo.pe','Lucía Vargas','organizer','','',1,1),
('ingreso','ingreso@ejemplo.pe','Julia Prado','gate','','',1,1),
('admin','equipo@ejemplo.pe','Equipo Andesfest','admin','','',1,1),
('urpi','taller.urpi@ejemplo.pe','María Soto','artisan','Taller Urpi','Cerámica y piedra de Huamanga.',1,1),
('warpa','warpa@ejemplo.pe','Mateo Quispe','buyer','Taller Warpa','Solicitud de habilitación para vender tejidos. Incluye cuatro fotografías de sus piezas.',1,1),
('killa','killa@ejemplo.pe','Elena Huamán','artisan','Taller Killa','Desde 2016, Taller Killa reúne a cuatro tejedoras de Huamanga dedicadas al trenzado de fibras vegetales y al tejido en telar de cintura. Cada bolso y manta se tiñe en pequeños lotes con añil, tara y cochinilla.',1,1),
('huamanga','huamanga@ejemplo.pe','Lucio Flores','artisan','Cerámica Huamanga','Vasijas, iglesias de Quinua y piezas en barro cocido con decoración tradicional.',1,1),
('lopez','lopez@ejemplo.pe','Alonso López','artisan','Retablos López','Retablos de cedro, modelados en pasta de papa y policromados a mano.',1,1),
('taller0','taller0@ejemplo.pe','Micaela Medina','artisan','Tejidos Wari','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller1','taller1@ejemplo.pe','Rosa Torres','artisan','Piedra y luz','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller2','taller2@ejemplo.pe','Carmen Solís','artisan','Telar de Carmen','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller3','taller3@ejemplo.pe','Juan Rojas','artisan','Mates del Valle','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller4','taller4@ejemplo.pe','María Quispe','artisan','Manos de Quinua','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller5','taller5@ejemplo.pe','Luis Medina','artisan','Hilos del Sur','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller6','taller6@ejemplo.pe','Sofía Torres','artisan','Cerámica San Juan','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller7','taller7@ejemplo.pe','Jesús Solís','artisan','Retablos Ayacucho Sur','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller8','taller8@ejemplo.pe','Alba Rojas','artisan','Casa del Barro','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller9','taller9@ejemplo.pe','Marta Quispe','artisan','Taller de los Andes','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller10','taller10@ejemplo.pe','Ada Medina','artisan','Madera Viva','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller11','taller11@ejemplo.pe','Miguel Torres','artisan','Sumaq','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller12','taller12@ejemplo.pe','Eva Solís','artisan','Piedra de Huamanga','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller13','taller13@ejemplo.pe','Celso Rojas','artisan','Tejidos Inti','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1),
('taller14','taller14@ejemplo.pe','Ana Quispe','artisan','Casa Puka','Taller de artesanía local. Conoce las piezas y su proceso de elaboración en la feria.',1,1);
UPDATE users SET requested='artisan' WHERE id='warpa';
INSERT INTO addresses VALUES
('casa','camila','Casa Huamanga','Camila Quispe','Jr. 28 de Julio 418','Ayacucho','900000001','A dos cuadras de la Plaza Mayor'),
('familia','camila','Casa familiar','Camila Quispe','Av. Mariscal Cáceres 1120','Jesús Nazareno','900000001',''),
('anexo','camila','Anexo rural','Camila Quispe','Comunidad de Paccha','Vinchos','900000001','');
INSERT INTO categories(id,scope,name) VALUES
('fibras','product','Fibras trenzadas'),('ceramica','product','Cerámica de Quinua'),('retablos','product','Retablos'),('textiles','product','Textiles'),
('ferias','event','Encuentros artesanales'),('oficio','event','Talleres de oficio'),('muestra','event','Exposiciones');
INSERT INTO products(id,seller,category,name,description,details,photo,extra,price,stock,status,feedback) VALUES
('wayra','killa','fibras','Bolso Wayra','Tejido natural con franja geométrica azul y terracota. Asas trenzadas a mano y estructura firme para uso diario.','Fibra vegetal natural seleccionada y trenzada a mano. Franja tejida con tintes de añil y tierra terracota. 38 cm de ancho × 34 cm de alto × 12 cm de fuelle.','/piezas/wayra.jpg','["/piezas/trenzado.jpg","/piezas/portada.jpg"]',9800,3,'published',''),
('quinua','huamanga','ceramica','Vasija Quinua','Arcilla roja torneada a mano con trazos tradicionales en engobe blanco.','Barro cocido, acabado mate. 22 cm de alto. Mantener en un lugar seco.','/piezas/quinua.jpg','[]',11500,5,'published',''),
('festivo','lopez','retablos','Retablo Festivo','Caja de cedro con figuras de pasta de papa y flores ayacuchanas.','Pintura a mano sobre cedro. Dos puertas de madera. 24 × 30 cm.','/piezas/retablo.jpg','[]',16000,1,'published',''),
('manta','killa','textiles','Manta Churcampa','Tejido en telar de cintura con alpaca natural y tintes minerales.','Alpaca hilada a mano. 160 × 100 cm. Lavar a mano con agua fría.','/piezas/manta.jpg','["/piezas/trenzado.jpg"]',14500,2,'published',''),
('camino','killa','textiles','Camino de mesa Huamanga','Tejido en telar de cintura con guardas geométricas.','Tejido de lana. 45 × 120 cm.','/piezas/trenzado.jpg','[]',11500,4,'pending',''),
('faja','killa','textiles','Faja tradicional trenzada','Tejido en fibra natural con un borde de color terracota.','','/piezas/trenzado.jpg','[]',6800,0,'suspended','Indica el origen de los tintes y las medidas exactas.'),
('ceremonial','taller6','ceramica','Vasija ceremonial','Pieza decorativa de barro pulido con engobe.','','/piezas/quinua.jpg','[]',13000,2,'pending',''),
('cosecha','taller7','retablos','Retablo de cosecha','Retablo inspirado en la cosecha de maíz.','Cedro y pasta de papa.','/piezas/retablo.jpg','[]',18500,2,'pending','');
INSERT INTO events(id,owner,kind,category,name,description,place,directions,photo,status) VALUES
('feria','lucia','feria','ferias','Feria de Artesanos de Ayacucho','Encuentro al aire libre con talleres de la región. Recoge tus pedidos en los puestos o participa en los talleres demostrativos del día.','Plaza Mayor de Ayacucho','Ingresa por el Portal Constitución. Sigue el perímetro de la plaza hasta el pasillo de tu puesto.','/piezas/feria.jpg','published'),
('ceramica','lucia','taller','oficio','Taller de cerámica de Quinua','Aprende a modelar arcilla roja y a dibujar con engobe blanco junto a maestros ceramistas. Incluye los materiales.','Plaza Mayor de Ayacucho · Sala de talleres','Accede por el pasillo A hasta la sala T1. Llega quince minutos antes.','/piezas/quinua.jpg','published'),
('retablo','lucia','taller','oficio','Taller de retablo ayacuchano','Crea una escena en miniatura junto a Retablos López. Aprenderás tallado, modelado en pasta de papa y policromía. Incluye materiales.','Plaza Mayor de Ayacucho · Sala de talleres','Sigue la señalización a la sala T1. Llega quince minutos antes.','/piezas/retablo.jpg','published');
INSERT INTO slots VALUES
('feria-17','feria',unixepoch('2027-04-17T10:00:00-05:00'),unixepoch('2027-04-17T18:00:00-05:00'),600,0),
('quinua-17','ceramica',unixepoch('2027-04-17T11:00:00-05:00'),unixepoch('2027-04-17T12:00:00-05:00'),20,0),
('retablo-24','retablo',unixepoch('2027-04-24T15:00:00-05:00'),unixepoch('2027-04-24T17:00:00-05:00'),15,4500);
INSERT INTO gate_staff VALUES ('quinua-17','ingreso');
INSERT INTO booths(id,event,code,location,price) VALUES
('A12','feria','A12','Pasillo A · 3 × 2 m',0),
('B04','feria','B04','Pasillo B · 3 × 2 m',0),
('C02','feria','C02','Pasillo C · 3 × 2 m',0),
('A11','feria','A11','Pasillo A · 3 × 2 m',0),
('A01','feria','A01','Pasillo A · 3 × 2 m',0),
('A02','feria','A02','Pasillo A · 3 × 2 m',0),
('A03','feria','A03','Pasillo A · 3 × 2 m',0),
('A04','feria','A04','Pasillo A · 3 × 2 m',0),
('A05','feria','A05','Pasillo A · 3 × 2 m',0),
('B01','feria','B01','Pasillo B · 3 × 2 m',0),
('B02','feria','B02','Pasillo B · 3 × 2 m',0),
('B03','feria','B03','Pasillo B · 3 × 2 m',0),
('B05','feria','B05','Pasillo B · 3 × 2 m',0),
('C01','feria','C01','Pasillo C · 3 × 2 m',0),
('C03','feria','C03','Pasillo C · 3 × 2 m',0),
('C04','feria','C04','Pasillo C · 3 × 2 m',0),
('C05','feria','C05','Pasillo C · 3 × 2 m',0),
('C06','feria','C06','Pasillo C · 3 × 2 m',0),
('A13','feria','A13','Pasillo A · 3 × 2 m',12000),('B06','feria','B06','Pasillo B · 2 × 2 m',0);
INSERT INTO requests(id,booth,artisan,reason,status) VALUES
('puesto-A12','A12','killa','Expositor de la feria','assigned'),
('puesto-B04','B04','huamanga','Expositor de la feria','assigned'),
('puesto-C02','C02','lopez','Expositor de la feria','assigned'),
('puesto-A11','A11','taller0','Expositor de la feria','assigned'),
('puesto-A01','A01','taller1','Expositor de la feria','assigned'),
('puesto-A02','A02','taller2','Expositor de la feria','assigned'),
('puesto-A03','A03','taller3','Expositor de la feria','assigned'),
('puesto-A04','A04','taller4','Expositor de la feria','assigned'),
('puesto-A05','A05','taller5','Expositor de la feria','assigned'),
('puesto-B01','B01','taller6','Expositor de la feria','assigned'),
('puesto-B02','B02','taller7','Expositor de la feria','assigned'),
('puesto-B03','B03','taller8','Expositor de la feria','assigned'),
('puesto-B05','B05','taller9','Expositor de la feria','assigned'),
('puesto-C01','C01','taller10','Expositor de la feria','assigned'),
('puesto-C03','C03','taller11','Expositor de la feria','assigned'),
('puesto-C04','C04','taller12','Expositor de la feria','assigned'),
('puesto-C05','C05','taller13','Expositor de la feria','assigned'),
('puesto-C06','C06','taller14','Expositor de la feria','assigned'),
('urpi-A13','A13','urpi','Cerámica y piedra de Huamanga. Compartiremos una colección de piezas talladas a mano.','pending');
INSERT INTO orders(id,buyer,merchant,kind,label,issuer,operation_key,fingerprint,amount,fee,state,method,booth,destination,delivery,tracking,bill,created,paid_at,updated) VALUES
('AF-1042','camila','killa','goods','Bolso Wayra','Taller Killa','1042','demo',9800,0,'paid','pickup','A12','Plaza Mayor de Ayacucho · Puesto A12 · 17 de abril de 2027, 10:00 a 18:00 h','ready',NULL,'boleta',unixepoch('2027-04-15 15:12'),unixepoch('2027-04-15 15:14'),unixepoch('2027-04-17 14:05')),
('AF-1043','camila','killa','goods','Bolso Wayra','Taller Killa','1043','demo',11300,1500,'paid','delivery',NULL,'Camila Quispe · Jr. 28 de Julio 418, Ayacucho · Huamanga · 900000001','shipped','GUIA-AYAC-88421','factura',unixepoch('2027-04-16 14:30'),unixepoch('2027-04-16 14:31'),unixepoch('2027-04-17 16:30')),
('AF-1039','visitante','killa','goods','Manta Churcampa','Taller Killa','1039','demo',14500,0,'paid','pickup','A12','Plaza Mayor de Ayacucho · Puesto A12 · 17 de abril de 2027','preparing',NULL,'boleta',unixepoch('2027-04-14 12:00'),unixepoch('2027-04-14 12:02'),unixepoch('2027-04-15 14:30'));
UPDATE orders SET cancellation='requested',reason='No podré asistir a la feria.' WHERE id='AF-1039';
INSERT INTO items SELECT o.id,p.id,p.name,p.photo,1,p.price FROM orders o JOIN products p ON o.label=p.name;
INSERT INTO documents(id,purchase,kind,number,status) VALUES
('doc42','AF-1042','boleta','B001-00412','issued'),('doc43','AF-1043','factura','F001-00109','pending'),('doc39','AF-1039','boleta','B001-00409','issued');
INSERT INTO users(id,email,name,role,verified,demo) VALUES
('persona0','taller0@example.test','Hugo Torres','buyer',1,1),
('persona1','taller1@example.test','María León','buyer',1,1),
('persona2','taller2@example.test','Julia Poma','buyer',1,1),
('persona3','taller3@example.test','Raúl Quispe','buyer',1,1),
('persona4','taller4@example.test','Franco Soto','buyer',1,1),
('persona5','taller5@example.test','Rosa Flores','buyer',1,1),
('persona6','taller6@example.test','Adriana Robles','buyer',1,1),
('persona7','taller7@example.test','Jorge Ramos','buyer',1,1),
('persona8','taller8@example.test','Alicia Huamán','buyer',1,1),
('persona9','taller9@example.test','Eva Silva','buyer',1,1),
('persona10','taller10@example.test','Andrés Rojas','buyer',1,1);
INSERT INTO orders(id,buyer,merchant,kind,label,issuer,operation_key,fingerprint,slot,amount,state,method,token,created,paid_at,updated) VALUES
('AF-T018','camila','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T018','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T017','persona0','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T017','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T016','persona1','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T016','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T015','persona2','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T015','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T014','persona3','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T014','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T013','persona4','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T013','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T012','persona5','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T012','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T011','persona6','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T011','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T010','persona7','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T010','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T009','persona8','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T009','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T008','persona9','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T008','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T007','persona10','lucia','ticket','Taller de cerámica de Quinua','Lucía Vargas','AF-T007','demo','quinua-17',0,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T019','persona0','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T019','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T020','persona1','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T020','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T021','persona2','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T021','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T022','persona3','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T022','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T023','persona4','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T023','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T024','persona5','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T024','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T025','persona6','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T025','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T026','persona7','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T026','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01')),
('AF-T027','persona8','lucia','ticket','Taller de retablo ayacuchano','Lucía Vargas','AF-T027','demo','retablo-24',4500,'paid','ticket',lower(hex(randomblob(24))),unixepoch('2027-04-15 14:00'),unixepoch('2027-04-15 14:01'),unixepoch('2027-04-15 14:01'));
UPDATE orders SET admitted_by='ingreso',admitted_at=unixepoch('2027-04-17 16:02') WHERE id BETWEEN 'AF-T007' AND 'AF-T015';
INSERT INTO charges(purchase,reference,provider,merchant,currency,amount,result) SELECT id,'local-'||id,'local',merchant,'PEN',amount,'approved' FROM orders WHERE amount>0;
INSERT INTO documents(id,purchase,kind,number,status) SELECT 'doc-'||id,id,'boleta','B002-'||substr(id,5),'issued' FROM orders WHERE kind='ticket' AND amount>0;
INSERT INTO cart VALUES ('camila','wayra',1,9800);
INSERT INTO audit(actor,reference,action,result,created) VALUES
('camila','AF-1042','Reserva de Bolso Wayra','10 minutos',unixepoch('2027-04-15 15:12')),
('sistema','AF-1042','Confirmación del pago','Aprobado',unixepoch('2027-04-15 15:14')),
('killa','AF-1042','Pedido preparado','Listo para recojo en A12',unixepoch('2027-04-17 14:05')),
('killa','AF-1043','Despacho registrado','En tránsito',unixepoch('2027-04-17 16:30'));
