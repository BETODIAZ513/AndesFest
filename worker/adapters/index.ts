import { AppError, type DB } from '../db'
import type { Env } from '../context'
import type { Ports } from '../ports'
import { localBilling, localShipping, localGateway, localMail, localMaps } from './local'
import { objectStore, publicCache, privateReceipts } from './cloudflare'
import { withDeadlines } from './timeouts'

// Único lugar donde se eligen los proveedores. El modo local nunca pide credenciales.
export function connect(env: Env, db: DB, loopback: boolean): Ports {
  if (env.APP_MODE === 'preview') return developmentPorts(env, db)
  if (!loopback || !['local', 'development'].includes(env.APP_MODE))
    throw new AppError('La web de desarrollo solo está disponible desde este equipo.', 403)
  if (env.APP_MODE === 'development' && !env.DISPATCHER)
    throw new AppError('Falta conectar el servicio de tareas de desarrollo.', 503)
  return developmentPorts(env, db)
}

// El consumidor privado comparte la base y los adaptadores, sin registrar las rutas de la web.
export function developmentPorts(env: Pick<Env, 'DB' | 'MEDIA'>, db: DB): Ports {
  return withDeadlines({
    gateway: localGateway(db),
    billing: privateReceipts(env.MEDIA, localBilling),
    shipping: localShipping,
    mail: localMail(db),
    maps: localMaps,
    media: objectStore(env.MEDIA),
    cache: publicCache(),
  })
}
