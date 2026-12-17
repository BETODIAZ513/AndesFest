import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const state = '.wrangler/e2e/' + randomUUID()
const baseURL = 'http://127.0.0.1:5186'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 45000,
  expect: { timeout: 12000 },
  outputDir: 'reportes/e2e-results',
  reporter: [['list'], ['html', { outputFolder: 'reportes/e2e', open: 'never' }]],
  use: {
    baseURL,
    channel: existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined,
    screenshot: 'on',
    trace: 'retain-on-failure',
    locale: 'es-PE',
  },
  webServer: {
    command:
      'npx wrangler d1 migrations apply DB --local --config wrangler.jsonc --persist-to ' +
      state +
      (process.env.ANDESFEST_SALES_SAMPLE === '1'
        ? ' && npx wrangler d1 execute DB --local --config wrangler.jsonc --persist-to ' +
          state +
          ' --file tests/e2e/ventas-ejemplo.sql'
        : '') +
      ' && npx vite --host 127.0.0.1 --port 5186 --strictPort',
    env: {
      ANDESFEST_E2E_STATE: state,
      CLOUDFLARE_ENV: '',
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_HIDE_BANNER: 'true',
    },
    url: baseURL + '/api/v1/me',
    reuseExistingServer: false,
    timeout: 90000,
  },
})
