import { getPlatformProxy } from 'wrangler'
import { unstable_splitSqlQuery as split } from 'wrangler'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const mf = await getPlatformProxy({
  persist: false,
  configPath: 'wrangler.jsonc',
  remoteBindings: false,
})
const report = { date: new Date().toISOString(), volume: [], parallel: [], stock: [] }
const round = (n) => Number(n.toFixed(3))
const p95 = (a) => round([...a].sort((a, b) => a - b)[Math.ceil(a.length * 0.95) - 1])
try {
  const db = mf.env.DB
  for (const f of readdirSync('migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const sql = split(readFileSync('migrations/' + f, 'utf8'))
    await db.batch(sql.map((q) => db.prepare(q)))
  }
  await db.prepare('DROP INDEX IF EXISTS catalog_page').run()
  const order =
    "CASE id WHEN 'wayra' THEN 0 WHEN 'quinua' THEN 1 WHEN 'festivo' THEN 2 WHEN 'manta' THEN 3 ELSE 4 END,updated DESC,name,id"
  const query = 'SELECT * FROM catalog WHERE 1=1 ORDER BY ' + order
  const page = query + ' LIMIT 24'
  const index = split(readFileSync('migrations/0005_catalogo.sql', 'utf8'))[0]
  let before = 0
  for (const n of [100, 10000, 50000]) {
    await db
      .prepare(
        "WITH RECURSIVE seq(i) AS (SELECT CAST(? AS INTEGER) UNION ALL SELECT i+1 FROM seq WHERE i<CAST(? AS INTEGER)) INSERT INTO products(id,seller,category,name,description,photo,price,stock,status) SELECT 'bench'||i,'killa','fibras',printf('Pieza %06d',i),'Ayacucho','/piezas/wayra.jpg',1000+i,1,'published' FROM seq"
      )
      .bind(before + 1, n)
      .run()
    before = n
    let expected
    for (const [kind, q, reps] of [
      ['actual', query, 5],
      ['pagina', page, 30],
      ['indice', page, 30],
    ]) {
      if (kind === 'indice') await db.prepare(index).run()
      const plan = (await db.prepare('EXPLAIN QUERY PLAN ' + q).all()).results.map((x) => x.detail)
      const s = db.prepare(q),
        warm = (await s.all()).results
      if (!expected) expected = warm.slice(0, 24).map((x) => x.id)
      assert.deepEqual(
        warm.slice(0, 24).map((x) => x.id),
        expected
      )
      const t = []
      for (let i = 0; i < reps; i++) {
        const start = performance.now(),
          r = await s.all()
        t.push(performance.now() - start)
        assert.equal(r.results.length, warm.length)
      }
      const row = {
        n,
        kind,
        reps,
        rows: warm.length,
        bytes: Buffer.byteLength(JSON.stringify(warm)),
        median: round(t.sort((a, b) => a - b)[Math.floor(reps / 2)]),
        plan,
      }
      report.volume.push(row)
      console.log(n, kind, row.rows, row.median, row.bytes)
    }
    if (n < 50000) await db.prepare('DROP INDEX catalog_page').run()
  }
  for (const c of [1, 10, 30, 60]) {
    const times = []
    const start = performance.now()
    let cursor = 0
    await Promise.all(
      Array.from({ length: c }, async () => {
        while (cursor < 600) {
          const id = ++cursor,
            t = performance.now()
          const r = await db
            .prepare('SELECT stock,price,revision,shop,category_name FROM catalog WHERE id=?')
            .bind('bench' + id)
            .first()
          times.push(performance.now() - t)
          assert.equal(r.price, 1000 + id)
        }
      })
    )
    report.parallel.push({
      c,
      count: times.length,
      p95: p95(times),
      rps: round((times.length * 1000) / (performance.now() - start)),
    })
  }
  for (const c of [10, 50, 200]) {
    const key = 'bench' + c
    const r = await Promise.all(
      Array.from({ length: c }, () =>
        db.prepare('UPDATE products SET stock=stock-1 WHERE id=? AND stock>0').bind(key).run()
      )
    )
    const sold = r.reduce((s, x) => s + x.meta.changes, 0)
    const left = await db.prepare('SELECT stock FROM products WHERE id=?').bind(key).first('stock')
    assert.equal(sold, 1)
    assert.equal(left, 0)
    report.stock.push({ c, sold, left, rejected: c - sold })
  }
  console.table(report.parallel)
  console.table(report.stock)
  mkdirSync('reportes/escalabilidad', { recursive: true })
  writeFileSync('reportes/escalabilidad/d1.json', JSON.stringify(report, null, 2))
} finally {
  await mf.dispose()
}
