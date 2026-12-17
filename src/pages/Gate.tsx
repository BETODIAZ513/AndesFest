import { useState } from 'react'
import { ImagePlus, ScanLine, CheckCircle2, ShieldCheck } from 'lucide-react'
import { api, useAction, useData, useViewer, Remote } from '../api'
import { type Activity, dateTime, slotTime } from '../../shared/model'
import { Page, Empty, Button, Notice, Badge } from '../ui'

async function readQr(file: File) {
  if (file.size > 6 * 1024 * 1024) throw new Error('La imagen debe pesar menos de 6 MB.')
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 1400 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Tu navegador no puede leer imágenes.')
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const jsQR = (await import('jsqr')).default
  const qr = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
  if (!qr?.data.startsWith('andesfest:'))
    throw new Error('No se encontró una entrada QR de Andesfest en la foto.')
  return qr.data
}
export function Gate() {
  const role = useViewer().data?.user?.role
  const q = useData<Activity[]>('/gate/slots'),
    action = useAction()
  const [choice, select] = useState(''),
    [code, type] = useState(''),
    [success, save] = useState<{ name: string; id: string; time: number }>(),
    [reading, read] = useState(false)
  function reset() {
    action.clear()
    save(undefined)
    type('')
  }
  return (
    <Page
      narrow
      title="Control de ingreso"
      back={role === 'organizer' ? ['/organizador', 'Panel del organizador'] : ['/cuenta', 'Mi cuenta']}
      info="Cada entrada permite un solo ingreso a su sesión."
    >
      <Remote query={q}>
        {(list) => {
          const event =
            list.find((e) => e.slot === choice) ?? list.find((e) => e.kind === 'taller') ?? list[0]
          return event ? (
            <form
              className="card pad stack"
              onSubmit={(e) => {
                e.preventDefault()
                save(undefined)
                void action.run(
                  () =>
                    api<{ name: string; id: string; time: number }>('/gate/admit', 'POST', {
                      slot: event.slot,
                      code,
                    }),
                  (result) => {
                    save(result)
                    type('')
                  }
                )
              }}
            >
              <label>
                Sesión autorizada
                <select
                  value={event.slot}
                  onChange={(e) => {
                    select(e.target.value)
                    reset()
                  }}
                >
                  {list.map((e) => (
                    <option key={e.slot} value={e.slot}>
                      {e.name} · {dateTime(e.starts)}
                    </option>
                  ))}
                </select>
              </label>
              <small className="capitalize">
                {slotTime(event.starts, event.ends)} · {event.place}
              </small>
              <div className="scan-zone">
                <ScanLine />
                <strong>
                  {code.startsWith('andesfest:')
                    ? 'QR leído y listo para validar'
                    : 'Leer una entrada QR'}
                </strong>
                <label className="btn paper file">
                  <ImagePlus />
                  {reading ? 'Leyendo…' : 'Elegir foto del QR'}
                  <input
                    type="file"
                    disabled={reading}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      e.target.value = ''
                      reset()
                      read(true)
                      try {
                        type(await readQr(f))
                      } catch (err) {
                        action.setError((err as Error).message)
                      } finally {
                        read(false)
                      }
                    }}
                  />
                </label>
                <small>La foto se procesa en este dispositivo.</small>
              </div>
              <label>
                Código de entrada
                <input
                  placeholder="AF-T018"
                  autoComplete="off"
                  maxLength={130}
                  value={code}
                  required
                  onChange={(e) => {
                    action.clear()
                    save(undefined)
                    type(e.target.value)
                  }}
                />
              </label>
              <Notice text={action.error} />
              {success && (
                <div className="callout stack smallgap" role="status">
                  <h3 className="inline">
                    <CheckCircle2 />
                    Ingreso registrado
                  </h3>
                  <strong>
                    {success.name} · {success.id}
                  </strong>
                  <p>{dateTime(success.time)}</p>
                </div>
              )}
              <Button type="submit" busy={action.pending} disabled={!code.trim() || reading}>
                <ShieldCheck />
                Validar y registrar ingreso
              </Button>
              <div className="row apart">
                <span>Asistencia</span>
                <Badge>
                  {event.attended} de {event.confirmed} inscritos
                </Badge>
              </div>
            </form>
          ) : (
            <Empty title="No tienes sesiones asignadas" icon={<ScanLine />} />
          )
        }}
      </Remote>
    </Page>
  )
}
