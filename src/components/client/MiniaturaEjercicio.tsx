import { useState } from 'react'
import { Dumbbell, ExternalLink, Play } from 'lucide-react'
import { Exercise } from '../../types'
import { useIdImagen } from '../shared/ImagenEjercicio'
import { esManiqui, urlsImagen } from '../../lib/imagenesEjercicio'
import { etiquetaVideo, portadaYoutube, videosDeEjercicio, type VideoEjercicio } from '../../lib/medioEjercicio'
import { useVideoEjercicio } from './useVideoEjercicio'

const TAMANOS = { sm: 'w-10 h-10', md: 'w-12 h-8', lg: 'w-20 h-14' } as const
// El maniquí es una imagen cuadrada: en un marco apaisado se le cortarían la cabeza y los pies
const TAMANOS_MANIQUI = { sm: 'w-10 h-10', md: 'w-12 h-12', lg: 'w-20 h-20' } as const

/** Qué se enseña como portada: el fotograma del vídeo del entrenador si lo hay; si no, el maniquí o la foto orientativa; si no, nada. */
function usePortada(ex: Pick<Exercise, 'name' | 'videoUrl' | 'videoUrls'>) {
  const videos = videosDeEjercicio(ex)
  const yt = videos.find((v): v is Extract<VideoEjercicio, { tipo: 'youtube' }> => v.tipo === 'youtube')
  const idFoto = useIdImagen(ex.name)
  const [rotas, setRotas] = useState<string[]>([])
  const foto = idFoto && !rotas.includes(urlsImagen(idFoto)[0]) ? urlsImagen(idFoto)[0] : null
  const romper = (src: string) => setRotas(r => (r.includes(src) ? r : [...r, src]))
  const fotograma = yt ? portadaYoutube(yt.id) : null
  return { videos, foto, portada: fotograma && !rotas.includes(fotograma) ? fotograma : foto, maniqui: !!foto && esManiqui(idFoto!), romper }
}

/**
 * Miniatura de un ejercicio para el cliente. Orden de preferencia: vídeo del entrenador (su fotograma de YouTube, o la foto con
 * el botón de play si es un fichero propio) > maniquí o foto orientativa > pictograma (solo si se pide). Con vídeo, al tocarla se
 * reproduce; sin vídeo es solo una imagen (o abre `alTocar`, si se da). Sin nada que enseñar no ocupa sitio.
 */
export function MiniaturaEjercicio({ ex, tam = 'sm', pictograma = false, alTocar, etiquetaAlTocar, className = '' }: {
  ex: Pick<Exercise, 'name' | 'videoUrl' | 'videoUrls'>
  tam?: keyof typeof TAMANOS
  pictograma?: boolean
  alTocar?: () => void
  etiquetaAlTocar?: string
  className?: string
}) {
  const { videos, foto, portada, maniqui, romper } = usePortada(ex)
  const { abrir, modal } = useVideoEjercicio()
  const principal = videos[0]

  if (!principal && !portada && !pictograma) return null

  const imagen = portada
    ? <img src={portada} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => romper(portada)} className="absolute inset-0 w-full h-full object-cover" />
    : <span className="absolute inset-0 flex items-center justify-center text-muted"><Dumbbell className="w-4 h-4" /></span>
  const marco = `relative block flex-shrink-0 rounded-lg overflow-hidden bg-bg-alt ${(maniqui && !principal ? TAMANOS_MANIQUI : TAMANOS)[tam]} ${className}`
  const contenido = (
    <>
      {imagen}
      {principal && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/25" aria-hidden="true">
          <span className="w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
            {principal.tipo === 'enlace' ? <ExternalLink className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5 ml-px" />}
          </span>
        </span>
      )}
    </>
  )

  if (principal) {
    return (
      <>
        <button type="button" onClick={() => abrir(principal.url, ex.name, foto ?? undefined)}
          aria-label={etiquetaVideo(ex.name, 0, videos.length)} className={`${marco} active:scale-95 transition-transform`}>
          {contenido}
        </button>
        {modal}
      </>
    )
  }
  if (alTocar) {
    return <button type="button" onClick={alTocar} aria-label={etiquetaAlTocar ?? `Ver cómo se hace ${ex.name}`} className={`${marco} active:scale-95 transition-transform`}>{contenido}</button>
  }
  return <span aria-hidden="true" className={marco}>{contenido}</span>
}

/** Un vídeo del ejercicio a tamaño de tarjeta (para la ficha): portada, play y nombre accesible. */
export function TarjetaVideo({ nombre, video, indice, total, portada, alTocar }: {
  nombre: string
  video: VideoEjercicio
  indice: number
  total: number
  /** Portada de reserva si el vídeo no trae fotograma propio (un fichero subido) */
  portada?: string | null
  alTocar: (v: VideoEjercicio) => void
}) {
  const [rota, setRota] = useState(false)
  const src = video.tipo === 'youtube' ? portadaYoutube(video.id, true) : portada
  return (
    <button type="button" onClick={() => alTocar(video)} aria-label={etiquetaVideo(nombre, indice, total)}
      className="relative aspect-video rounded-xl overflow-hidden bg-bg-alt flex items-center justify-center active:scale-[0.98] transition-transform">
      {src && !rota && <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setRota(true)} className="absolute inset-0 w-full h-full object-cover" />}
      <span className="relative w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center" aria-hidden="true">
        {video.tipo === 'enlace' ? <ExternalLink className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
      </span>
    </button>
  )
}
