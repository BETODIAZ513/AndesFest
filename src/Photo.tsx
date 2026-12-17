import type { ImgHTMLAttributes } from 'react'
import { pictures } from '../shared/model'
import { base } from './api'

// Se conservan las rutas de las fichas al alternar entre D1 local y desarrollo.
export function Photo({ src, ...attrs }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  const remote = import.meta.env.ANDESFEST_CLOUD && pictures.includes(src)
  const resource = remote ? base + '/media' + src : src
  return (
    <img
      {...attrs}
      src={resource}
      onError={(event) => {
        const image = event.currentTarget
        if (remote && image.getAttribute('src') === resource) image.src = src
      }}
    />
  )
}
