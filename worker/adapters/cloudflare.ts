import type { Billing, Storage, PublicCache } from '../ports'
import { insist } from '../db'

export function objectStore(bucket: R2Bucket): Storage {
  return {
    async put(key, file) {
      await bucket.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } })
    },
    async photo(key) {
      const file = await bucket.get(key)
      insist(file, 'No se encontró la foto.', 404)
      return new Response(file.body, {
        headers: {
          'Content-Type': file.httpMetadata?.contentType ?? 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=31536000, immutable',
          ETag: file.httpEtag,
        },
      })
    },
  }
}

export function publicCache(): PublicCache {
  const url = (key: string) => 'https://andesfest.local/catalog/' + encodeURIComponent(key)
  return {
    async read(key) {
      return caches.default.match(url(key)).catch(() => undefined)
    },
    async save(key, res, ttl) {
      const copy = new Response(res.body, res)
      copy.headers.set('Cache-Control', 'public, max-age=' + ttl)
      await caches.default.put(url(key), copy).catch(() => undefined)
    },
    async remove(key) {
      await caches.default.delete(url(key)).catch(() => false)
    },
  }
}

// El prefijo privado tiene tres segmentos y nunca se publica por la ruta de imágenes.
// La primera descarga autorizada conserva el archivo para descargas posteriores.
export function privateReceipts(bucket: R2Bucket, provider: Billing): Billing {
  return {
    issue: (order, kind, key, original, signal) => provider.issue(order, kind, key, original, signal),
    async file(receipt, order, signal) {
      const key = 'private/documents/' + receipt.id
      const saved = await bucket.get(key)
      const headers = new Headers({
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      if (saved) {
        saved.writeHttpMetadata(headers)
        return new Response(saved.body, { headers })
      }
      const response = await provider.file(receipt, order, signal)
      insist(response.ok, 'El archivo aún no está disponible.', 503)
      const bytes = await response.arrayBuffer()
      const contentType = response.headers.get('Content-Type') ?? 'application/octet-stream'
      const contentDisposition = response.headers.get('Content-Disposition') ?? 'attachment'
      headers.set('Content-Type', contentType)
      headers.set('Content-Disposition', contentDisposition)
      await bucket
        .put(key, bytes, { httpMetadata: { contentType, contentDisposition } })
        .catch(() => undefined)
      return new Response(bytes, { headers })
    },
  }
}
