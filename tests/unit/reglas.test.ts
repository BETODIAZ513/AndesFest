import { expect, it } from 'vitest'
import { mail, cost, ref, requireUser, type Ctx } from '../../worker/context'
import { ownImages, photo } from '../../worker/domain/photos'
import { localShipping, localMaps } from '../../worker/adapters/local'
import { AppError } from '../../worker/db'
import type { User } from '../../shared/model'

it('RF-01 · Normaliza correos y rechaza direcciones incompletas', () => {
  expect(mail.parse('  ARTESANO@Ejemplo.test ')).toBe('artesano@ejemplo.test')
  expect(mail.safeParse('sin-dominio').success).toBe(false)
})
it('RF-04 · Distingue la falta de sesión, la suspensión y el rol insuficiente', () => {
  function context(user: Partial<User> | null) {
    return { get: () => user } as unknown as Ctx
  }
  const user = { role: 'artisan', enabled: 1, verified: 1 } as const
  expect(() => requireUser(context(null))).toThrow(expect.objectContaining({ status: 401 }))
  for (const change of [{ verified: 0 }, { enabled: 0 }, { role: 'buyer' as const }]) {
    expect(() => requireUser(context({ ...user, ...change }), 'artisan')).toThrow(
      expect.objectContaining({ status: 403 })
    )
  }
  expect(requireUser(context(user), 'artisan')).toEqual(user)
})
it('RF-05 · Admite las fotos propias y las de muestra, impide mezclar fotos de otro taller', () => {
  const key = '/api/v1/media/killa/01234567-89ab-cdef-0123-456789abcdef'
  const photos = [photo.parse(key), photo.parse('/piezas/wayra.jpg')]
  expect(() => ownImages('killa', photos)).not.toThrow()
  expect(() => ownImages('kil', photos)).toThrow(AppError)
  expect(photo.safeParse('https://ejemplo.test/foto.png').success).toBe(false)
  expect(ref.safeParse('ruta/archivo').success).toBe(false)
})
it('RF-09 · Solo acepta importes enteros en el intervalo de céntimos previsto', () => {
  for (const amount of [0, 9800, 100000000]) expect(cost.parse(amount)).toBe(amount)
  for (const amount of [-1, 12.5, 100000001, NaN, '9800'])
    expect(cost.safeParse(amount).success).toBe(false)
})
function quote(district: string) {
  const address = {
    id: 'casa',
    label: 'Casa',
    recipient: 'Ana',
    line: 'Jr. Lima 123',
    district,
    phone: '900000000',
    note: '',
    fee: null,
  }
  return localShipping.quote(address)
}
it('RF-18 · Reconoce el distrito de Jesús Nazareno con tilde', async () => {
  expect(await quote('Jesús Nazareno')).toBe(1500)
})
it('RF-18 · Normaliza tildes y mayúsculas en Andrés Avelino Cáceres', async () => {
  expect(await quote('ANDRÉS AVELINO CÁCERES')).toBe(1500)
})
it('RF-18 · Aplica la tarifa local de quince soles en Ayacucho', async () => {
  expect(await quote('Ayacucho')).toBe(1500)
})
it('RF-18 · Distingue un distrito sin cobertura de un envío gratuito', async () => {
  expect(await quote('Vinchos')).toBeNull()
})
it('RF-28 · El modo local conserva lugar e indicaciones si no hay mapa en línea', () => {
  expect(localMaps.location('Plaza Mayor', 'Pasillo A')).toEqual({
    place: 'Plaza Mayor',
    directions: 'Pasillo A',
    link: null,
  })
})
