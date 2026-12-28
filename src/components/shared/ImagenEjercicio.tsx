import { useEffect, useState } from 'react'
import { buscarIdImagen, construirIndice, urlsImagen } from '../../lib/imagenesEjercicio'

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

/**
 * Las dos fotos (inicio y final del movimiento) del ejercicio, si tenemos una fiable. Son orientativas: sirven para
 * reconocer el ejercicio, no sustituyen lo que el entrenador pide. Si no hay foto o no carga, no ocupa sitio.
 */
export function ImagenEjercicio({ nombre, className = '', leyenda = 'Fotos orientativas: la técnica que pide tu entrenador manda.' }: { nombre?: string; className?: string; leyenda?: string }) {
  const id = useIdImagen(nombre)
  const [fallidas, setFallidas] = useState<string[]>([])
  const falla = (clave: string) => setFallidas(f => (f.includes(clave) ? f : [...f, clave]))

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
