import { useState } from 'react'
import { Play } from 'lucide-react'
import { useIdImagen } from '../../shared/ImagenEjercicio'
import { urlsImagen } from '../../../lib/imagenesEjercicio'
import { MuscleDiagram } from '../MuscleDiagram'
import type { LibraryExercise } from '../../../types'

function ytId(url: string) {
  const m = url.match(/(?:youtu\.be\/|v=|embed\/)([a-zA-Z0-9_-]{11})/)
  return m ? m[1] : null
}

/**
 * Miniatura: el fotograma del vídeo de YouTube del entrenador si lo hay (lo suyo manda); si no, el maniquí o la foto del
 * ejercicio cuando el nombre tiene un cruce fiable; y si tampoco, el pictograma del grupo muscular (con ▶ si
 * tiene un vídeo propio).
 */
export function MiniaturaBiblioteca({ ex, className = 'w-12 h-12' }: { ex: Pick<LibraryExercise, 'name' | 'category' | 'videos'>; className?: string }) {
  const first = ex.videos?.[0]
  const yt = first ? ytId(first.url) : null
  const idFoto = useIdImagen(yt ? undefined : ex.name)
  const [rotas, setRotas] = useState<string[]>([])
  const foto = idFoto && !rotas.includes(urlsImagen(idFoto)[0]) ? urlsImagen(idFoto)[0] : null
  return (
    <div className={`relative ${className} rounded-xl bg-bg-alt border border-border/60 flex items-center justify-center overflow-hidden flex-shrink-0`}>
      {yt
        ? <img src={`https://img.youtube.com/vi/${yt}/default.jpg`} alt="" loading="lazy" className="w-full h-full object-cover" />
        : foto
          ? <img src={foto} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setRotas(r => [...r, foto])} className="w-full h-full object-cover" />
          : <MuscleDiagram category={ex.category} name={ex.name} size={30} />}
      {first && !yt && <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-ink/80 text-white flex items-center justify-center"><Play className="w-2.5 h-2.5 fill-current" /></span>}
    </div>
  )
}

/** Miniatura pequeña para una fila del plan: solo si hay imagen fiable; es decorativa (el nombre está al lado). */
export function MiniaturaPlan({ nombre }: { nombre: string }) {
  const id = useIdImagen(nombre)
  const [rota, setRota] = useState<string | null>(null)
  if (!id || rota === id) return null
  return <img src={urlsImagen(id)[0]} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setRota(id)}
    className="hidden sm:block w-9 h-9 object-cover rounded-lg bg-bg-alt flex-shrink-0" />
}
