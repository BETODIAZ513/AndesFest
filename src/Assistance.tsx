import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, TrendingUp, MessageCircle } from 'lucide-react'
import { api, useData } from './api'
import { money, type Product } from '../shared/model'
import './assistance.css'

export function DescriptionHelp({ draft, apply }: { draft: string; apply: (s: string) => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [proposal, set] = useState<{ source: string; text: string; original: string }>()
  async function improve() {
    setError('')
    if (draft.trim().length < 3) return setError('Escribe primero un borrador de la descripción.')
    setBusy(true)
    try {
      set({
        ...(await api<{ source: string; text: string }>('/seller/assist', 'POST', {
          kind: 'text',
          draft,
        })),
        original: draft,
      })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="assist">
      <button type="button" disabled={busy} onClick={improve}>
        <Sparkles />
        {busy ? 'Revisando…' : 'Mejorar descripción'}
      </button>
      {error && <span role="alert">{error}</span>}
      {proposal && proposal.original === draft && (
        <>
          <strong>{proposal.source} · Revisa la propuesta</strong>
          <textarea
            aria-label="Descripción sugerida"
            rows={4}
            value={proposal.text}
            maxLength={1400}
            onChange={(e) => set({ ...proposal, text: e.target.value })}
          />
          <div>
            <button
              type="button"
              disabled={proposal.text.trim().length < 8}
              onClick={() => {
                apply(proposal.text)
                set(undefined)
              }}
            >
              Usar descripción
            </button>
            <button type="button" onClick={() => set(undefined)}>
              Descartar
            </button>
          </div>
        </>
      )}
    </section>
  )
}

export function PhotoHelp({
  src,
  disabled,
  save,
}: {
  src: string
  disabled: boolean
  save: (file: File) => Promise<void>
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [copy, setCopy] = useState<{ url: string; source: string }>()
  async function enhance() {
    setBusy(true)
    setError('')
    try {
      const img = new Image()
      img.src = src
      await img.decode()
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')!
      canvas.width = canvas.height = 64
      ctx.drawImage(img, 0, 0, 64, 64)
      const pixels = ctx.getImageData(0, 0, 64, 64).data
      let mean = 0,
        squares = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const y = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
        mean += y / 4096
        squares += (y * y) / 4096
      }
      const spread = Math.sqrt(Math.max(0, squares - mean * mean))
      const settings = await api<{ source: string; brightness: number; contrast: number }>(
        '/seller/assist',
        'POST',
        { kind: 'photo', mean: Math.round(mean), spread: Math.round(spread) }
      )
      const scale = Math.min(1, 2200 / Math.max(img.width, img.height))
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.filter = 'brightness(' + settings.brightness + ') contrast(' + settings.contrast + ')'
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      setCopy({ source: settings.source, url: canvas.toDataURL('image/jpeg', 0.91) })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function accept() {
    setBusy(true)
    try {
      const blob = await (await fetch(copy!.url)).blob()
      await save(new File([blob], 'portada.jpg', { type: 'image/jpeg' }))
    } catch {
      setError('No se pudo preparar la copia.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="assist">
      {!copy ? (
        <button type="button" disabled={busy || disabled} onClick={enhance}>
          <Sparkles />
          {busy ? 'Ajustando luz…' : 'Mejorar iluminación'}
        </button>
      ) : (
        <>
          <strong>{copy.source} · Luz y contraste</strong>
          <div className="comparison">
            <figure>
              <img src={src} alt="Portada original" />
              Original
            </figure>
            <figure>
              <img src={copy.url} alt="Portada ajustada" />
              Propuesta
            </figure>
          </div>
          <div>
            <button type="button" disabled={busy || disabled} onClick={accept}>
              Usar copia
            </button>
            <button type="button" disabled={busy} onClick={() => setCopy(undefined)}>
              Conservar original
            </button>
          </div>
        </>
      )}
      {error && <span role="alert">{error}</span>}
    </section>
  )
}

export function Forecast() {
  const { data, isError } = useData<{ weeks: number[]; estimate: number | null }>('/seller/forecast')
  return (
    <section className="assist projection">
      <h3 className="inline">
        <TrendingUp />
        Pronóstico de ventas
      </h3>
      {data ? (
        <>
          <strong>
            {data.estimate === null
              ? 'Aún falta historial'
              : data.estimate + ' unidades estimadas para los próximos 7 días'}
          </strong>
          <div>
            {data.weeks.map((v, i) => (
              <span key={i}>
                Hace {4 - i} {i === 3 ? 'semana' : 'semanas'} · <b>{v} uds.</b>
              </span>
            ))}
          </div>
          <small>
            {data.estimate === null
              ? 'Necesitas ventas pagadas en al menos dos de las últimas cuatro semanas.'
              : 'Promedio de las últimas cuatro semanas de ventas pagadas, con más peso para las recientes.'}
          </small>
        </>
      ) : isError ? (
        'No se pudo consultar el historial.'
      ) : (
        'Consultando ventas…'
      )}
    </section>
  )
}

export function Questions({ id }: { id: string }) {
  const [answer, setAnswer] = useState(''),
    [busy, setBusy] = useState(false)
  const options: [string, (p: Product) => string][] = [
    [
      'Disponibilidad',
      (p) => (p.stock ? 'Disponibles ahora: ' + p.stock + ' unidades.' : 'Esta pieza está agotada.'),
    ],
    ['Precio', (p) => 'Precio por unidad: ' + money(p.price) + '.'],
    ['Materiales y medidas', (p) => p.details || 'El taller aún no indicó estos detalles.'],
    ['Sobre la pieza', (p) => p.description + ' · ' + p.shop],
  ]
  async function ask(format: (p: Product) => string) {
    setBusy(true)
    try {
      setAnswer(format(await api<Product>('/products/' + id)))
    } catch {
      setAnswer('No pudimos verificar esta pieza. Actualiza el catálogo.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="assist">
      <strong className="inline">
        <MessageCircle />
        Consulta sobre esta pieza
      </strong>
      <div>
        {options.map(([name, format]) => (
          <button type="button" key={name} disabled={busy} onClick={() => ask(format)}>
            {name}
          </button>
        ))}
      </div>
      <output aria-live="polite">{busy ? 'Consultando…' : answer}</output>
      <Link to="/pedidos">Ver el estado de mi pedido →</Link>
    </section>
  )
}
