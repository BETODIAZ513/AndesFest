import { AppError } from '../db'
import type { Ports } from '../ports'

// Cada adaptador HTTP puede pasar la señal a fetch. Los reintentos se gestionan en la bandeja de tareas.
const waitMs = { gateway: 3000, billing: 3000, shipping: 3000, mail: 3000 }
async function call<T>(
  service: keyof typeof waitMs,
  execute: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const control = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(
          new AppError('El proveedor no respondió a tiempo. Revisa el estado de la operación.', 503)
        )
        control.abort()
      }, waitMs[service])
    })
    return await Promise.race([execute(control.signal), limit])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
export function withDeadlines(ports: Ports): Ports {
  const { gateway, billing, shipping, mail } = ports
  return {
    ...ports,
    gateway: {
      start: (p) => call('gateway', (signal) => gateway.start(p, signal)),
      check: (p) => call('gateway', (signal) => gateway.check(p, signal)),
      void: (p) => call('gateway', (signal) => gateway.void(p, signal)),
      refund: (p, key) => call('gateway', (signal) => gateway.refund(p, key, signal)),
      simulate: gateway.simulate?.bind(gateway),
    },
    billing: {
      issue: (o, kind, key, parent) =>
        call('billing', (signal) => billing.issue(o, kind, key, parent, signal)),
      file: (receipt, o) => call('billing', (signal) => billing.file(receipt, o, signal)),
    },
    shipping: {
      quote: (a) => call('shipping', (signal) => shipping.quote(a, signal)),
      dispatch: (o, key) => call('shipping', (signal) => shipping.dispatch(o, key, signal)),
      track: (o) => call('shipping', (signal) => shipping.track(o, signal)),
    },
    mail: {
      link: (email, purpose, token) =>
        call('mail', (signal) => mail.link(email, purpose, token, signal)),
      send: (u, k, s, m) => call('mail', (signal) => mail.send(u, k, s, m, signal)),
    },
  }
}
