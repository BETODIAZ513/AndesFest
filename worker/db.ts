export class AppError extends Error {
  constructor(
    message: string,
    public status: 400 | 401 | 403 | 404 | 409 | 429 | 502 | 503 = 400
  ) {
    super(message)
  }
}
export function insist(
  value: unknown,
  message: string,
  status: AppError['status'] = 400
): asserts value {
  if (!value) throw new AppError(message, status)
}
export const now = () => Math.floor(Date.now() / 1000)
export const id = () => crypto.randomUUID()
export const publicId = (kind = '') => 'AF-' + kind + id().replaceAll('-', '').slice(0, 12).toUpperCase()
export async function digest(value: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(buf), (n) => n.toString(16).padStart(2, '0')).join('')
}
export type Param = string | number | null
export class DB {
  constructor(private readonly db: D1Database) {}
  sql(query: string, ...params: Param[]) {
    const stmt = this.db.prepare(query)
    return params.length ? stmt.bind(...params) : stmt
  }
  first<T>(query: string, ...params: Param[]) {
    return this.sql(query, ...params).first<T>()
  }
  async one<T>(query: string, ...params: Param[]) {
    const row = await this.first<T>(query, ...params)
    insist(row, 'No encontramos el registro solicitado.', 404)
    return row
  }
  async list<T>(query: string, ...params: Param[]) {
    return (await this.sql(query, ...params).all<T>()).results
  }
  run(query: string, ...params: Param[]) {
    return this.sql(query, ...params).run()
  }
  // Si se modificó algún dato desde la lectura, la restricción cancela todo el batch.
  expect(condition: string, ...params: Param[]) {
    return this.sql(
      'INSERT INTO preconditions(ok) SELECT 0 WHERE COALESCE((' + condition + '),0)=0',
      ...params
    )
  }
  log(actor: string, ref: string, action: string, result: string) {
    return this.sql(
      'INSERT INTO audit(actor,reference,action,result) VALUES(?,?,?,?)',
      actor,
      ref,
      action,
      result
    )
  }
  job(
    key: string,
    task: 'mail' | 'invoice' | 'credit' | 'refund' | 'reminder' | 'reconcile',
    ref: string,
    data: unknown = {},
    due = now()
  ) {
    return this.sql(
      'INSERT INTO outbox(id,task,reference,data,due) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
      key,
      task,
      ref,
      JSON.stringify(data),
      due
    )
  }
  notify(key: string, user: string, subject: string, message: string) {
    return this.job(key, 'mail', user, { subject, message })
  }
  async atomic(
    block: D1PreparedStatement[],
    conflict = 'Los datos cambiaron. Actualiza la vista e inténtalo otra vez.'
  ) {
    try {
      return await this.db.batch(block)
    } catch (err) {
      if (err instanceof Error && /constraint failed|SQLITE_CONSTRAINT|unchanged/i.test(err.message))
        throw new AppError(conflict, 409)
      throw err
    }
  }
}
