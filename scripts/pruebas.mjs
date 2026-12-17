import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dir = join(root, 'reportes')
const require = createRequire(import.meta.url)
const vitest = require('vitest/package.json')
const bin = join(dirname(require.resolve('vitest/package.json')), vitest.bin.vitest)
const json = join(dir, 'vitest.json')
const html = join(dir, 'Andesfest.html')
const xml = join(dir, 'junit.xml')
const summary = join(dir, 'cobertura', 'coverage-summary.json')
const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'))
const local = (path) => relative(root, path).replaceAll('\\', '/')
mkdirSync(dir, { recursive: true })
// Un fallo de arranque nunca debe mostrar como actual un informe antiguo.
for (const file of [json, html, xml, summary]) rmSync(file, { force: true })
const run = spawnSync(
  process.execPath,
  [
    bin,
    'run',
    '--coverage',
    '--reporter=default',
    '--reporter=json',
    '--reporter=junit',
    '--outputFile.json=' + json,
    '--outputFile.junit=' + xml,
  ],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, CLOUDFLARE_ENV: '', WRANGLER_SEND_METRICS: 'false' },
  }
)
if (run.error) throw run.error
if (!existsSync(json)) throw new Error('Vitest no generó resultados. Revisa los mensajes de la consola.')
const raw = readJSON(json)
const tests = raw.testResults.flatMap((file) => {
  const path = local(file.name)
  const kind = path.startsWith('tests/unit/') ? 'Unitaria' : 'Integración'
  const cases = file.assertionResults.map((test) => ({
    kind,
    path,
    title: test.fullName,
    status: test.status,
    ms: test.duration == null ? null : Math.round(test.duration),
    detail: test.failureMessages.join('\n'),
  }))
  if (file.status === 'failed' && !cases.some((t) => t.status === 'failed')) {
    cases.push({
      kind,
      path,
      title: 'Error al ejecutar el archivo',
      status: 'failed',
      ms: null,
      detail: file.message,
    })
  }
  return cases
})
const coverage = []
if (existsSync(summary)) {
  const coverageMap = readJSON(summary)
  for (const [scope, label] of [
    ['worker', 'Backend'],
    ['src', 'Interfaz'],
    ['shared', 'Código compartido'],
    ['total', 'Proyecto completo'],
  ]) {
    const lines =
      scope === 'total'
        ? [coverageMap.total.lines]
        : Object.entries(coverageMap)
            .filter(([path]) => local(path).startsWith(scope + '/'))
            .map(([, met]) => met.lines)
    const covered = lines.reduce((s, l) => s + l.covered, 0)
    const total = lines.reduce((s, l) => s + l.total, 0)
    if (total) coverage.push({ label, total, covered })
  }
}
const data = {
  tests,
  coverage,
  date: raw.startTime,
  version: vitest.version,
  success:
    run.status === 0 && raw.success && raw.numTotalTests > 0 && raw.numPassedTests === raw.numTotalTests,
}
const template = readFileSync(new URL('./informe-pruebas.html', import.meta.url), 'utf8')
const safeJSON = JSON.stringify(data).replaceAll('<', '\\u003c')
if (!template.includes('<!--RESULTS-->')) throw new Error('Falta la zona de resultados en la plantilla.')
writeFileSync(
  html,
  template.replace('<!--RESULTS-->', () => safeJSON)
)
console.log('\nInforme de Andesfest · ' + html)
process.exitCode = data.success ? 0 : 1
