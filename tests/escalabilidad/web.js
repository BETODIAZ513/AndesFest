import http from 'k6/http'
import { check, sleep } from 'k6'
import { Trend, Rate, Counter } from 'k6/metrics'
import exec from 'k6/execution'

const url = 'https://andesfest-web.beto-diaz-27.workers.dev'
const sizes = [2, 10, 30]
const routes = ['html', 'css', 'catalogo', 'ficha']
const scenarios = {},
  metrics = {},
  thresholds = {
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '10s' }],
  }
for (const [i, n] of sizes.entries()) {
  const name = 'vu' + n
  scenarios[name] = {
    executor: 'constant-vus',
    vus: n,
    duration: '20s',
    startTime: i * 30 + 's',
    gracefulStop: '9s',
  }
  metrics[name] = {}
  for (const key of routes) {
    const suffix = name + '_' + key
    metrics[name][key] = {
      time: new Trend('ms_' + suffix, true),
      errors: new Rate('error_' + suffix),
      count: new Counter('n_' + suffix),
    }
    thresholds['error_' + suffix] = ['rate<0.01']
  }
}
export const options = {
  scenarios,
  thresholds,
  summaryTrendStats: ['avg', 'med', 'p(95)', 'max'],
  userAgent: 'AndesFest-k6/1.0',
}
const opts = { timeout: '4s', redirects: 0 }
export function setup() {
  const home = http.get(url + '/', opts)
  const css = home.body.match(/href="(\/assets\/index-[\w-]+\.css)"/)?.[1]
  if (!css) throw Error('No se encontró la hoja de estilos')
  return css
}
export default function (css) {
  const targets = ['/', css, '/api/v1/products', '/api/v1/products/wayra']
  const matches = [
    (r) => r.body.includes('id="root"'),
    (r) => r.headers['Content-Type'].includes('text/css') && r.body.length > 0,
    (r) => Array.isArray(r.json()) && r.json().length > 0,
    (r) => r.json().id === 'wayra',
  ]
  for (const [i, key] of routes.entries()) {
    const m = metrics[exec.scenario.name][key]
    const r = http.get(url + targets[i], opts)
    const ok = check(r, {
      [key]: (res) => {
        try {
          return res.status === 200 && matches[i](res)
        } catch {
          return false
        }
      },
    })
    m.time.add(r.timings.duration)
    m.errors.add(!ok)
    m.count.add(1)
    sleep(0.6)
  }
}
