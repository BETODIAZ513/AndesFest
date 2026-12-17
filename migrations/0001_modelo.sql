-- Los montos están en céntimos de sol y los instantes en segundos UTC.
CREATE TABLE users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
 password_hash TEXT, phone TEXT NOT NULL DEFAULT '', shop TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '',
 role TEXT NOT NULL DEFAULT 'buyer' CHECK(role IN ('buyer','artisan','organizer','admin','gate')),
 requested TEXT CHECK(requested IN ('artisan','organizer')), verified INTEGER NOT NULL DEFAULT 0,
 enabled INTEGER NOT NULL DEFAULT 1, demo INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE sessions (
 hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user);
CREATE TABLE links (
 hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),
 expires INTEGER NOT NULL, UNIQUE(user,purpose)
);
CREATE TABLE throttles (key TEXT PRIMARY KEY, hits INTEGER NOT NULL, until_at INTEGER NOT NULL);
CREATE TABLE addresses (
 id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), label TEXT NOT NULL, recipient TEXT NOT NULL,
 line TEXT NOT NULL, district TEXT NOT NULL, phone TEXT NOT NULL, note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX address_owner ON addresses(user);
CREATE TABLE categories (
 id TEXT PRIMARY KEY, scope TEXT NOT NULL CHECK(scope IN ('product','event')), name TEXT NOT NULL COLLATE NOCASE,
 enabled INTEGER NOT NULL DEFAULT 1, UNIQUE(scope,name)
);
CREATE TABLE products (
 id TEXT PRIMARY KEY, seller TEXT NOT NULL REFERENCES users(id), category TEXT NOT NULL REFERENCES categories(id),
 name TEXT NOT NULL, description TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL,
 extra TEXT NOT NULL DEFAULT '[]', price INTEGER NOT NULL CHECK(price>0), stock INTEGER NOT NULL CHECK(stock>=0),
 status TEXT NOT NULL CHECK(status IN ('draft','pending','published','suspended','inactive')),
 feedback TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL DEFAULT (unixepoch()), revision INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX public_catalog ON products(status,category,price);
CREATE INDEX shop_products ON products(seller,status);
CREATE TABLE cart (
 user TEXT NOT NULL REFERENCES users(id), product TEXT NOT NULL REFERENCES products(id),
 qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 50), price INTEGER NOT NULL, PRIMARY KEY(user,product)
);
CREATE TABLE events (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), category TEXT NOT NULL REFERENCES categories(id),
 kind TEXT NOT NULL CHECK(kind IN ('feria','taller','exposicion')), name TEXT NOT NULL, description TEXT NOT NULL,
 place TEXT NOT NULL, directions TEXT NOT NULL, photo TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','pending','published','suspended','cancelled')),
 feedback TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL DEFAULT (unixepoch()), revision INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX events_owner ON events(owner,status);
CREATE TABLE slots (
 id TEXT PRIMARY KEY, event TEXT NOT NULL REFERENCES events(id), starts INTEGER NOT NULL,
 ends INTEGER NOT NULL CHECK(ends>starts), capacity INTEGER NOT NULL CHECK(capacity>0),
 price INTEGER NOT NULL DEFAULT 0 CHECK(price>=0), UNIQUE(event,starts)
);
CREATE INDEX slots_calendar ON slots(starts,ends);
CREATE TABLE gate_staff (
 slot TEXT NOT NULL REFERENCES slots(id), user TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(slot,user)
);
CREATE TABLE booths (
 id TEXT PRIMARY KEY, event TEXT NOT NULL REFERENCES events(id), code TEXT NOT NULL COLLATE NOCASE,
 location TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>=0), enabled INTEGER NOT NULL DEFAULT 1,
 pickup INTEGER NOT NULL DEFAULT 1, UNIQUE(event,code)
);
CREATE TABLE requests (
 id TEXT PRIMARY KEY, booth TEXT NOT NULL REFERENCES booths(id), artisan TEXT NOT NULL REFERENCES users(id),
 reason TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','held','assigned','rejected','expired','removed')),
 created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX request_once ON requests(booth,artisan) WHERE status IN ('pending','held','assigned');
CREATE UNIQUE INDEX allocation_once ON requests(booth) WHERE status IN ('held','assigned');
CREATE INDEX request_artisan ON requests(artisan,status);
CREATE TABLE orders (
 id TEXT PRIMARY KEY, buyer TEXT NOT NULL REFERENCES users(id), merchant TEXT NOT NULL REFERENCES users(id),
 kind TEXT NOT NULL CHECK(kind IN ('goods','ticket','booth')), label TEXT NOT NULL, issuer TEXT NOT NULL,
 operation_key TEXT NOT NULL, fingerprint TEXT NOT NULL, slot TEXT REFERENCES slots(id),
 booth TEXT REFERENCES booths(id), request TEXT UNIQUE REFERENCES requests(id),
 amount INTEGER NOT NULL CHECK(amount>=0), fee INTEGER NOT NULL DEFAULT 0 CHECK(fee>=0 AND fee<=amount),
 currency TEXT NOT NULL DEFAULT 'PEN' CHECK(currency='PEN'),
 state TEXT NOT NULL CHECK(state IN ('pending','review','paid','declined','expired','cancelled','refunding','refunded')),
 expires INTEGER, method TEXT NOT NULL CHECK(method IN ('pickup','delivery','ticket','booth')),
 destination TEXT NOT NULL DEFAULT '', delivery TEXT NOT NULL DEFAULT 'preparing' CHECK(delivery IN ('preparing','ready','shipped','delivered','reschedule')),
 tracking TEXT UNIQUE, bill TEXT NOT NULL DEFAULT 'boleta' CHECK(bill IN ('boleta','factura')),
 fiscal TEXT NOT NULL DEFAULT '', token TEXT UNIQUE, admitted_at INTEGER, admitted_by TEXT REFERENCES users(id),
 cancellation TEXT NOT NULL DEFAULT 'none' CHECK(cancellation IN ('none','requested','approved','rejected')),
 reason TEXT NOT NULL DEFAULT '', resolution TEXT NOT NULL DEFAULT '', paid_at INTEGER,
 created INTEGER NOT NULL DEFAULT (unixepoch()), updated INTEGER NOT NULL DEFAULT (unixepoch()),
 UNIQUE(buyer,operation_key),
 CHECK((kind='ticket' AND slot IS NOT NULL AND method='ticket') OR
       (kind='booth' AND booth IS NOT NULL AND request IS NOT NULL AND method='booth') OR
       (kind='goods' AND method IN ('pickup','delivery')))
);
CREATE UNIQUE INDEX active_enrolment ON orders(buyer,slot) WHERE kind='ticket' AND state IN ('pending','review','paid','refunding');
CREATE UNIQUE INDEX active_booth ON orders(booth) WHERE kind='booth' AND state IN ('pending','review','paid','refunding');
CREATE INDEX by_slot ON orders(slot,state);
CREATE INDEX by_booth ON orders(booth,state);
CREATE INDEX by_buyer ON orders(buyer,created DESC);
CREATE INDEX by_seller ON orders(merchant,created DESC);
CREATE INDEX by_expiry ON orders(state,expires);
CREATE TABLE items (
 purchase TEXT NOT NULL REFERENCES orders(id), product TEXT NOT NULL REFERENCES products(id), name TEXT NOT NULL,
 photo TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty>0), price INTEGER NOT NULL CHECK(price>0), PRIMARY KEY(purchase,product)
);
CREATE TABLE charges (
 purchase TEXT PRIMARY KEY REFERENCES orders(id), reference TEXT NOT NULL UNIQUE,
 provider TEXT NOT NULL, merchant TEXT NOT NULL, currency TEXT NOT NULL, amount INTEGER NOT NULL,
 result TEXT NOT NULL CHECK(result IN ('pending','review','approved','declined','void','refunded')),
 refund_ref TEXT UNIQUE, updated INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE documents (
 id TEXT PRIMARY KEY, purchase TEXT NOT NULL REFERENCES orders(id), kind TEXT NOT NULL CHECK(kind IN ('boleta','factura','nota')),
 number TEXT UNIQUE, parent TEXT REFERENCES documents(id), status TEXT NOT NULL DEFAULT 'pending',
 created INTEGER NOT NULL DEFAULT (unixepoch()), UNIQUE(purchase,kind)
);
CREATE TABLE audit (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, reference TEXT NOT NULL, action TEXT NOT NULL,
 result TEXT NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX timeline ON audit(reference,created,seq);
CREATE TABLE notices (
 id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), subject TEXT NOT NULL, message TEXT NOT NULL,
 created INTEGER NOT NULL DEFAULT (unixepoch()), seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX inbox ON notices(user,created DESC);
CREATE TABLE outbox (
 id TEXT PRIMARY KEY, task TEXT NOT NULL CHECK(task IN ('invoice','credit','refund','mail','reminder','reconcile')),
 reference TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', due INTEGER NOT NULL DEFAULT (unixepoch()),
 attempts INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done','failed','cancelled'))
);
CREATE INDEX scheduled ON outbox(status,due);
-- Las precondiciones fallidas insertan 0, abortando por completo el lote de D1.
CREATE TABLE preconditions (ok INTEGER NOT NULL CONSTRAINT unchanged CHECK(ok=1));
CREATE VIEW storefronts AS
 SELECT id,shop,name,bio FROM users WHERE role='artisan' AND enabled=1 AND verified=1;
CREATE VIEW catalog AS
 SELECT p.*,u.shop,c.name AS category_name FROM products p JOIN storefronts u ON u.id=p.seller
 JOIN categories c ON c.id=p.category AND c.enabled=1 WHERE p.status='published';
CREATE VIEW activities AS
 SELECT e.*,u.name AS organizer,c.name AS category_name,s.id AS slot,s.starts,s.ends,s.price,s.capacity,
 (SELECT count(*) FROM orders o WHERE o.slot=s.id AND o.state IN ('pending','review','paid','refunding')) AS occupied
 FROM events e JOIN slots s ON s.event=e.id JOIN users u ON u.id=e.owner JOIN categories c ON c.id=e.category
 WHERE e.status='published' AND u.verified=1 AND u.enabled=1 AND u.role='organizer' AND c.enabled=1;
CREATE VIEW points AS
 SELECT b.id,b.code,b.event,b.location,b.pickup,r.artisan,u.shop,u.bio,e.name AS fair,e.place,e.directions,s.starts,s.ends
 FROM booths b JOIN requests r ON r.booth=b.id AND r.status='assigned' JOIN storefronts u ON u.id=r.artisan
 JOIN events e ON e.id=b.event JOIN slots s ON s.event=e.id JOIN users org ON org.id=e.owner
 JOIN categories c ON c.id=e.category
 WHERE b.enabled=1 AND e.status='published' AND org.enabled=1 AND org.role='organizer' AND c.enabled=1 AND s.ends>unixepoch();
