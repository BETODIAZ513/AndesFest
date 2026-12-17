import { z } from 'zod'
import { pictures } from '../../shared/model'
import { insist } from '../db'

// La colección se sirve como archivos estáticos, sin solicitar copias a R2.
const publicPhotos = new Set([
  ...pictures,
  ...`sol-azul jara rombos plaza granate campanas buho jardin rosetas paja joyero cobalto
     cerros estrella zigzag medianoche puna rostros luna lumbre picaflor trenza boton musicos
     semillas camino laguna ronda turquesa paloma cantores nevado mascara olivo noche brote
     ramo llama primavera gotas luz torito vuelo faja cuchara roseton amapola espejo`
    .split(/\s+/)
    .map((slug) => '/piezas/' + slug + '.webp'),
  ...`manos-huamanga flores-hilo cajas-historias torno-rojo color-carnaval telar-wari
     barro-quinua plata-hilos piedra-luz aves-mate cesto-espiral fibras-santa-ana
     colibri-cedro paisaje-telar noche-oficios tintes-cochinilla abrigo-andino pincel-azul`
    .split(/\s+/)
    .map((slug) => '/agenda-fotos/' + slug + '.webp'),
])

export const photo = z
  .string()
  .max(150)
  .refine(
    (v) => publicPhotos.has(v) || /^\/api\/v1\/media\/[a-zA-Z0-9_-]{1,80}\/[a-f0-9-]{36}$/.test(v),
    '«Foto» Elige una imagen válida.'
  )

export function ownImages(user: string, images: string[]) {
  for (const image of images) {
    insist(
      publicPhotos.has(image) || image.startsWith('/api/v1/media/' + user + '/'),
      'Usa imágenes que hayas subido desde tu cuenta.'
    )
  }
}
