import { useEffect, useRef, useState } from 'react'
import { api, useAction } from './api'
import { Notice, useNext } from './ui'

type Identity = {
  initialize(options: {
    client_id: string
    nonce: string
    callback: (response: { credential: string }) => void
  }): void
  renderButton(element: HTMLElement, options: Record<string, string | number>): void
}
type Challenge = { clientId: string; nonce: string }
const identity = () =>
  (window as Window & { google?: { accounts: { id: Identity } } }).google?.accounts.id
let loading: Promise<Identity> | undefined
function loadGoogle() {
  const current = identity()
  if (current) return Promise.resolve(current)
  return (loading ??= new Promise<Identity>((resolve, reject) => {
    const script = document.createElement('script')
    const failure = () => {
      clearTimeout(timeout)
      loading = undefined
      script.remove()
      reject(new Error('No se pudo cargar Google.'))
    }
    const timeout = window.setTimeout(failure, 12000)
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.referrerPolicy = 'strict-origin-when-cross-origin'
    script.onload = () => {
      clearTimeout(timeout)
      const sdk = identity()
      if (sdk) resolve(sdk)
      else failure()
    }
    script.onerror = failure
    document.head.append(script)
  }))
}

export function GoogleAccess() {
  const target = useRef<HTMLDivElement>(null)
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState(false)
  const action = useAction()
  const next = useNext()
  const submit = useRef((_: string) => {})
  submit.current = (credential) => {
    void action
      .run(() => api('/auth/google', 'POST', { credential }), next.go, true)
      .finally(() => retry((x) => x + 1))
  }
  useEffect(() => {
    const el = target.current!
    let active = true
    setFailed(false)
    async function mount() {
      const google = await loadGoogle()
      if (!active) return
      const config = await api<Challenge>('/auth/google/start', 'POST', {})
      if (!active) return
      if (!config.clientId) throw new Error()
      google.initialize({
        client_id: config.clientId,
        nonce: config.nonce,
        callback: ({ credential }) => {
          if (active) submit.current(credential)
        },
      })
      google.renderButton(el, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        locale: 'es',
        width: Math.min(400, el.clientWidth || 300),
      })
    }
    void mount().catch(() => {
      if (active) setFailed(true)
    })
    return () => {
      active = false
      el.replaceChildren()
    }
  }, [attempt])
  return (
    <div className="stack smallgap">
      <div
        ref={target}
        style={{ display: 'grid', justifyItems: 'center', minHeight: failed ? 0 : 40 }}
        hidden={failed}
      />
      {failed && (
        <button type="button" className="btn outline" onClick={() => retry((x) => x + 1)}>
          Reintentar acceso con Google
        </button>
      )}
      {action.pending && <span role="status">Verificando tu cuenta de Google…</span>}
      <Notice text={action.error} />
      <small className="muted">Con Google, tu primera visita crea una cuenta de comprador.</small>
    </div>
  )
}
