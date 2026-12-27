import { useContext, useEffect, useState } from 'react'
import { buscarIdImagen, construirIndice, urlsImagen } from '../../lib/imagenesEjercicio'
import { urlsMovekit } from '../../lib/imagenesMovekit'
import { MovekitContext } from './movekitContexto'

// Las tablas de cruces no van en el paquete inicial: se descargan la primera vez que se necesitan y se reutilizan.
// Una vez cargada, las tarjetas siguientes ya nacen con ella (sin parpadeo).
function crearBuscador(cargar: () => Promise<Record<string, string[]>>) {
  let promesa: Promise<Map<string, string>> | null = null
  let cargado: Map<string, string> | null = null
  const cargarIndice = () => (promesa ||= cargar().then(t => (cargado = construirIndice(t))))
  return function useBuscador(nombre?: string): string | null {
    const [indice, setIndice] = useState<Map<string, string> | null>(cargado)
    useEffect(() => {
      if (!nombre?.trim() || indice) return
      let activo = true
      cargarIndice().then(i => { if (activo) setIndice(i) }).catch(() => {})
      return () => { activo = false }
    }, [nombre, indice])
    return nombre && indice ? buscarIdImagen(nombre, indice) : null
  }
}

/** Id de la foto del ejercicio (o null si no hay una fiable / aún se está cargando la tabla). */
export const useIdImagen = crearBuscador(() => import('../../lib/imagenesEjercicioMapa').then(m => m.IMAGENES_POR_ID))

/** Slug del vídeo de MoveKit. Pasa `undefined` si no está activado: así la tabla ni se descarga. */
export const useSlugMovekit = crearBuscador(() => import('../../lib/imagenesMovekitMapa').then(m => m.MOVEKIT_POR_SLUG))

/**
 * Las dos fotos (inicio y final del movimiento) del ejercicio, si tenemos una fiable. Son orientativas: sirven para
 * reconocer el ejercicio, no sustituyen lo que el entrenador pide. Si no hay foto o no carga, no ocupa sitio.
 * Con los vídeos de MoveKit activados (uso personal) sale el vídeo en su lugar, y si no carga, las fotos.
 */
export function ImagenEjercicio({ nombre, className = '', leyenda = 'Fotos orientativas: la técnica que pide tu entrenador manda.' }: { nombre?: string; className?: string; leyenda?: string }) {
  const movekit = useContext(MovekitContext)
  const slug = useSlugMovekit(movekit ? nombre : undefined)
  const id = useIdImagen(nombre)
  const [fallidas, setFallidas] = useState<string[]>([])
  const falla = (clave: string) => setFallidas(f => (f.includes(clave) ? f : [...f, clave]))

  if (slug && nombre && !fallidas.includes('mk:' + slug)) {
    const { video, poster } = urlsMovekit(slug)
    return (
      <figure className={className}>
        <video src={video} poster={poster} muted loop autoPlay playsInline preload="metadata" aria-label={`${nombre}: vídeo del movimiento`}
          onError={() => falla('mk:' + slug)} className="w-full max-h-72 object-contain rounded-xl bg-bg-alt" />
        <figcaption className="mt-1 text-[11px] text-muted text-center">Vídeo de MoveKit (vista previa, solo para ti). La técnica que pide tu entrenador manda.</figcaption>
      </figure>
    )
  }
  if (!id || !nombre || fallidas.includes(id)) return null
  const [inicio, final] = urlsImagen(id)
  return (
    <figure className={className}>
      <div className="grid grid-cols-2 gap-2">
        {[[inicio, 'posición inicial'], [final, 'posición final']].map(([src, pie]) => (
          <img key={src} src={src} alt={`${nombre}: ${pie}`} loading="lazy" decoding="async" referrerPolicy="no-referrer"
            onError={() => falla(id)}
            className="w-full aspect-[4/3] object-cover rounded-xl bg-bg-alt" />
        ))}
      </div>
      <figcaption className="mt-1 text-[11px] text-muted text-center">{leyenda}</figcaption>
    </figure>
  )
}
