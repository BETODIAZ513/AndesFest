import { z } from 'zod'
import { pictures } from '../../shared/model'
import { insist } from '../db'

export const photo = z
  .string()
  .max(150)
  .refine(
    (v) => pictures.includes(v) || /^\/api\/v1\/media\/[a-zA-Z0-9_-]{1,80}\/[a-f0-9-]{36}$/.test(v),
    '«Foto» Elige una imagen válida.'
  )

export function ownImages(user: string, images: string[]) {
  for (const image of images) {
    insist(
      pictures.includes(image) || image.startsWith('/api/v1/media/' + user + '/'),
      'Usa imágenes que hayas subido desde tu cuenta.'
    )
  }
}
