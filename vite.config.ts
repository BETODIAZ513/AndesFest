import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'

const e2e = process.env.ANDESFEST_E2E_STATE
const localAI = !process.env.CLOUDFLARE_ENV && process.env.ANDESFEST_AI === '1'
const cloud = process.env.CLOUDFLARE_ENV === 'desarrollo'
export default defineConfig({
  plugins: [
    react(),
    cloudflare({
      remoteBindings: cloud || localAI,
      config: localAI ? { ai: { binding: 'AI', remote: true } } : undefined,
      persistState: e2e ? { path: e2e } : cloud ? { path: '.wrangler/state-desarrollo' } : true,
      inspectorPort: false,
    }),
  ],
  cacheDir: e2e ? 'node_modules/.vite-e2e' : cloud ? 'node_modules/.vite-cloud' : 'node_modules/.vite',
  define: {
    'import.meta.env.ANDESFEST_CLOUD': JSON.stringify(cloud),
    'import.meta.env.ANDESFEST_WEB': JSON.stringify(process.env.CLOUDFLARE_ENV === 'web'),
  },
  server: {
    host: '127.0.0.1',
    port: cloud ? 5174 : 5173,
    strictPort: true,
    cors: false,
    fs: {
      strict: true,
      deny: [
        '.env',
        '.env.*',
        '.dev.vars*',
        '**/.wrangler/**',
        '**/*.sql',
        '**/*.pem',
        '**/*.key',
        '**/.git/**',
      ],
    },
  },
  build: { sourcemap: false },
})
