// Elegir el entorno antes de importar Vite impide mezclar los datos de ambos modos.
process.env.CLOUDFLARE_ENV = 'desarrollo'
process.env.WRANGLER_SEND_METRICS = 'false'
const { createServer } = await import('vite')
const server = await createServer({
  mode: 'desarrollo',
  server: { open: process.argv.includes('--open') },
})
await server.listen()
server.printUrls()
