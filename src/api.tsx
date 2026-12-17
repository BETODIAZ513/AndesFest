import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import type { Viewer, Selection } from '../shared/model'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: false, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
})
const sessionEvents =
  typeof BroadcastChannel === 'function' ? new BroadcastChannel('andesfest-session') : null
if (sessionEvents)
  sessionEvents.onmessage = () => {
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== '/me' })
    void queryClient.invalidateQueries({ queryKey: ['/me'] })
  }
export const base = '/api/v1'
export class Problem extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}
export async function api<T>(
  path: string,
  method = 'GET',
  payload?: unknown,
  key?: string,
  signal?: AbortSignal
): Promise<T> {
  const headers = new Headers({ 'X-Andesfest': 'web' })
  if (key) headers.set('Idempotency-Key', key)
  const file = payload instanceof FormData
  if (payload !== undefined && !file) headers.set('Content-Type', 'application/json')
  const res = await fetch(base + path, {
    method,
    headers,
    signal,
    credentials: 'same-origin',
    body: file ? payload : JSON.stringify(payload),
  }).catch(() => {
    throw new Problem('No se pudo conectar con Andesfest. Revisa tu conexión a internet.', 0)
  })
  const result = (await res.json().catch(() => {
    throw new Problem(
      'No pudimos leer la respuesta de Andesfest. Vuelve a cargar la página.',
      res.status
    )
  })) as T & { message?: string }
  if (!res.ok) {
    if (path !== '/me' && (res.status === 401 || res.status === 403))
      void queryClient.invalidateQueries({ queryKey: ['/me'] })
    throw new Problem(result.message ?? 'No se pudo guardar el cambio.', res.status)
  }
  return result
}
export function useData<T>(path: string | null, refresh: number | false = false) {
  const user = queryClient.getQueryData<Viewer>(['/me'])?.user
  const shared = path === '/me' || !path || /^\/(selection|events|products|shops)(\/|\?|$)/.test(path)
  const queryKey = shared ? [path] : [path, user?.id, user?.role]
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => api<T>(path!, 'GET', undefined, undefined, signal),
    enabled: path !== null,
    refetchInterval: refresh,
  })
}
export const useViewer = () => useData<Viewer>('/me')
export const useSelection = () => useData<Selection>('/selection')

export function Remote<T>({
  query,
  children,
}: {
  query: ReturnType<typeof useData<T>>
  children: (value: T) => ReactNode
}) {
  if (query.isError)
    return (
      <section className="empty compact" role="alert">
        <AlertCircle />
        <h3>{query.error.message}</h3>
        <button className="btn outline" onClick={() => query.refetch()}>
          <RefreshCw />
          Volver a cargar
        </button>
      </section>
    )
  if (query.data === undefined)
    return (
      <div className="loading" aria-live="polite">
        <i />
        Cargando…
      </div>
    )
  return children(query.data)
}
export function useAction() {
  const [error, setError] = useState(''),
    [pending, setPending] = useState(false),
    lock = useRef(false)
  const client = useQueryClient()
  async function run<T>(work: () => Promise<T>, done?: (data: T) => void, sessionChange = false) {
    if (lock.current) return
    lock.current = true
    setPending(true)
    setError('')
    try {
      const result = await work()
      if (sessionChange) {
        await client.cancelQueries()
        client.removeQueries({ predicate: (q) => q.queryKey[0] !== '/me' })
        client.setQueryData(['/me'], await api<Viewer>('/me'))
        sessionEvents?.postMessage('updated')
      } else {
        await client.invalidateQueries()
      }
      done?.(result)
    } catch (err) {
      if (err instanceof Problem && err.status === 409) void client.invalidateQueries()
      setError(err instanceof Error ? err.message : 'No se pudo completar la operación.')
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  return { run, pending, error, clear: () => setError(''), setError }
}
export function useOperation() {
  const attempt = useRef({ key: '', data: '' })
  return (path: string, payload: unknown) => {
    const data = JSON.stringify([path, payload])
    if (attempt.current.data !== data) attempt.current = { key: crypto.randomUUID(), data }
    return api<{ id: string }>(path, 'POST', payload, attempt.current.key)
  }
}
export function form(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const data = new FormData(event.currentTarget)
  return (key: string) => String(data.get(key) ?? '').trim()
}
export const cents = (value: string) => Math.round(Number(value) * 100)
