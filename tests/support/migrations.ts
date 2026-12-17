import { env } from 'cloudflare:workers'
import { applyD1Migrations, reset, type D1Migration } from 'cloudflare:test'
import { beforeEach, inject } from 'vitest'

declare module 'vitest' {
  interface ProvidedContext {
    migrations: D1Migration[]
  }
}

// Cada caso parte de las migraciones de la aplicación y de datos ficticios independientes.
beforeEach(async () => {
  await reset()
  await applyD1Migrations(env.DB, inject('migrations'))
  // El calendario de muestra tiene fechas fijas. Los eventos deben seguir vigentes en cualquier año.
  await env.DB.prepare('UPDATE slots SET starts=unixepoch()+259200, ends=unixepoch()+266400').run()
})
