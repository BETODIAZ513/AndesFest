-- Orden estable de las páginas públicas, incluido el desempate por identificador.
CREATE INDEX catalog_page ON products(
  status, CASE id WHEN 'wayra' THEN 0 WHEN 'quinua' THEN 1 WHEN 'festivo' THEN 2 WHEN 'manta' THEN 3 ELSE 4 END,
  updated DESC, name, id
);
