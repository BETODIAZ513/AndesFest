import { it, expect } from 'vitest'
import { login, db, Client } from '../support/api'
import { suggest, forecast } from '../../worker/modules/assistance'

it('HU1 y HU2 · restringe las sugerencias a artesanos y valida métricas', async () => {
  const seller = await login('killa'),
    buyer = await login('camila')
  await buyer.post('/seller/assist', { kind: 'text', draft: 'hola' }, 403)
  await seller.post('/seller/assist', { kind: 'photo', mean: -1, spread: 55 }, 400)
  await seller.post('/seller/assist', { kind: 'text', draft: '  ' }, 400)
  expect(await seller.post('/seller/assist', { kind: 'photo', mean: 15, spread: 20 })).toMatchObject({
    brightness: 1.45,
  })
})
it('HU1 y HU2 · valida el resultado del adaptador de IA y tolera fallos', async () => {
  const stub = (response: string) => ({ run: async () => ({ response }) }) as unknown as Ai
  const chat = {
    run: async () => ({ choices: [{ message: { content: 'Bolso de fibra vegetal.' } }] }),
  } as unknown as Ai
  expect(await suggest({ kind: 'text', draft: 'bolso de fibra vegetal' }, chat)).toMatchObject({
    source: 'Workers AI',
    text: 'Bolso de fibra vegetal.',
  })
  const photo = { kind: 'photo' as const, mean: 50, spread: 23 }
  expect(await suggest(photo, stub('{"brightness":1.15,"contrast":1.05}'))).toMatchObject({
    source: 'Workers AI',
    brightness: 1.15,
  })
  expect(await suggest(photo, stub('{"brightness":55,"contrast":1.05}'))).toMatchObject({
    source: 'Ajuste automático',
  })
  expect(await suggest({ kind: 'text', draft: 'bolso tejido' }, stub('Bolso tejido.'))).toMatchObject({
    source: 'Workers AI',
    text: 'Bolso tejido.',
  })
})
it('HU3 · pondera las cuatro semanas e incluye intervalos vacíos', () => {
  expect(
    forecast([
      { week: 0, units: 10 },
      { week: 3, units: 20 },
    ])
  ).toEqual({ weeks: [10, 0, 0, 20], estimate: 9 })
  expect(forecast([{ week: 2, units: 15 }]).estimate).toBeNull()
})
it('HU3 · D1 excluye otros talleres, reembolsos y pedidos sin pago', async () => {
  await new Client().get('/seller/forecast', 401)
  const seller = await login('killa')
  await db.run("UPDATE orders SET paid_at=NULL WHERE merchant='killa'")
  for (const [index, state] of ['paid', 'paid', 'refunded', 'pending', 'paid'].entries()) {
    const id = 'forecast' + index
    await db.run(
      "INSERT INTO orders(id,buyer,merchant,kind,label,issuer,operation_key,fingerprint,amount,state,method,paid_at) VALUES(?,'camila',?,'goods','Pieza','Taller',?,'test',100,?,'pickup',unixepoch()-?)",
      id,
      index === 4 ? 'camila' : 'killa',
      id,
      state,
      (index === 0 ? 9 : 2) * 86400
    )
    await db.run("INSERT INTO items VALUES(?,'wayra','Pieza','foto',10,10)", id)
  }
  expect(await seller.get('/seller/forecast')).toEqual({ weeks: [0, 0, 10, 10], estimate: 7 })
})
