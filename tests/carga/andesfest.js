import http from 'k6/http'
import { check, sleep } from 'k6'
import { Trend } from 'k6/metrics'

const consultas = [
  ['categorias', 'selection', (data) => data.categories?.length > 0],
  ['catalogo', 'products', (data) => Array.isArray(data) && data.length > 0],
  ['pieza', 'products/wayra', (data) => data.id === 'wayra'],
  ['agenda', 'events', (data) => Array.isArray(data) && data.length > 0],
].map(([nombre, ruta, validar]) => ({
  nombre,
  ruta,
  validar,
  tiempo: new Trend('duracion_' + nombre, true),
}))

export const options = {
  scenarios: {
    navegacion: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 5 },
        { duration: '15s', target: 20 },
        { duration: '25s', target: 20 },
        { duration: '10s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
    checks: ['rate==1'],
  },
}

export default function () {
  for (const { nombre, ruta, validar, tiempo } of consultas) {
    const res = http.get('http://127.0.0.1:5173/api/v1/' + ruta, {
      tags: { name: nombre },
      timeout: '5s',
      redirects: 0,
    })
    tiempo.add(res.timings.duration)
    check(res, {
      [nombre + ' devuelve 200 y datos válidos']: (r) => {
        try {
          return r.status === 200 && validar(r.json())
        } catch {
          return false
        }
      },
    })
    sleep(0.5)
  }
}
