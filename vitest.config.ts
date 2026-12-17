import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    maxWorkers: 3,
    coverage: {
      provider: 'istanbul',
      include: ['worker/**/*.ts', 'shared/**/*.ts', 'src/**/*.{ts,tsx}'],
      exclude: ['**/*.d.ts'],
      reporter: ['text-summary', 'json-summary', 'html'],
      reportsDirectory: 'reportes/cobertura',
    },
    projects: [
      { test: { name: 'Unitarias', include: ['tests/unit/**/*.test.ts'] } },
      {
        test: {
          name: 'React',
          include: ['tests/integration/**/*.test.tsx'],
          env: { ANDESFEST_CLOUD: '' },
          testTimeout: 12000,
        },
      },
      {
        plugins: [
          cloudflareTest({
            // Los recursos son efímeros y se declaran aquí, sin cargar el entorno de desarrollo.
            remoteBindings: false,
            miniflare: {
              compatibilityDate: '2026-07-01',
              compatibilityFlags: ['nodejs_compat'],
              bindings: { APP_MODE: 'local', GOOGLE_CLIENT_ID: 'andesfest-test' },
              d1Databases: ['DB'],
              r2Buckets: ['MEDIA'],
              outboundService: () => {
                throw new Error('Las pruebas no permiten conexiones externas.')
              },
            },
          }),
        ],
        test: {
          name: 'Worker',
          include: ['tests/integration/**/*.test.ts'],
          setupFiles: ['./tests/support/migrations.ts'],
          provide: { migrations: await readD1Migrations('./migrations') },
          testTimeout: 20000,
        },
      },
    ],
  },
})
