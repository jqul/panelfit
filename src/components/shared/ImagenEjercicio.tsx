import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { buscarIdImagen, construirIndiceConManiquies, esManiqui, urlsImagen } from '../../lib/imagenesEjercicio'

// Las tablas de cruces no van en el paquete inicial: se descargan la primera vez que se necesitan y se reutilizan.
// Una vez cargada, las tarjetas siguientes ya nacen con ella (sin parpadeo).
function crearBuscador(cargar: () => Promise<Map<string, string>>) {
  let promesa: Promise<Map<string, string>> | null = null
  let cargado: Map<string, string> | null = null
  const cargarIndice = () => (promesa ||= cargar().then(i => (cargado = i)))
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

/** Id de la imagen del ejercicio, maniquí o foto (o null si no hay una fiable / aún se están cargando las tablas). */
export const useIdImagen = crearBuscador(async () => {
  const [fotos, maniquies] = await Promise.all([import('../../lib/imagenesEjercicioMapa'), import('../../lib/maniquiesEjercicioMapa')])
  return construirIndiceConManiquies(fotos.IMAGENES_POR_ID, maniquies.MANIQUI_POR_FOTO, maniquies.MANIQUI_POR_NOMBRE)
})

/** El maniquí haciendo el ejercicio, en bucle y con pausa. Con «reducir movimiento» en el dispositivo empieza parado. */
function ManiquiAnimado({ nombre, fija, animada, onError }: { nombre: string; fija: string; animada: string; onError: () => void }) {
  const [enMarcha, setEnMarcha] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  return (
    <div className="relative w-full max-w-72 mx-auto">
      <img src={enMarcha ? animada : fija} alt={`${nombre}: cómo se hace`} decoding="async" onError={onError}
        className="w-full aspect-square object-contain rounded-xl bg-bg-alt" />
      <button type="button" onClick={() => setEnMarcha(m => !m)} aria-label={enMarcha ? 'Pausar el movimiento' : 'Ver el movimiento'}
        className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center">
        {enMarcha ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>
    </div>
  )
}

/**
 * Cómo se hace el ejercicio, si tenemos una imagen fiable: el maniquí en movimiento o, si no lo hay, dos fotos (inicio y final). Son orientativas: sirven para
 * reconocer el ejercicio, no sustituyen lo que el entrenador pide. Si no hay imagen o no carga, no ocupa sitio.
 */
export function ImagenEjercicio({ nombre, className = '', leyenda = 'Imagen orientativa: la técnica que pide tu entrenador manda.' }: { nombre?: string; className?: string; leyenda?: string }) {
  const id = useIdImagen(nombre)
  const [fallidas, setFallidas] = useState<string[]>([])
  const falla = (clave: string) => setFallidas(f => (f.includes(clave) ? f : [...f, clave]))

  if (!id || !nombre || fallidas.includes(id)) return null
  const [inicio, final] = urlsImagen(id)
  return (
    <figure className={className}>
      {esManiqui(id) ? <ManiquiAnimado key={id} nombre={nombre} fija={inicio} animada={final} onError={() => falla(id)} /> : <div className="grid grid-cols-2 gap-2">
        {[[inicio, 'posición inicial'], [final, 'posición final']].map(([src, pie]) => (
          <img key={src} src={src} alt={`${nombre}: ${pie}`} loading="lazy" decoding="async" referrerPolicy="no-referrer"
            onError={() => falla(id)}
            className="w-full aspect-[4/3] object-cover rounded-xl bg-bg-alt" />
        ))}
      </div>}
      <figcaption className="mt-1 text-[11px] text-muted text-center">{leyenda}</figcaption>
    </figure>
  )
}
